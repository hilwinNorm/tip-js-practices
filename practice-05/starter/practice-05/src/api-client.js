export class ApiError extends Error {
  constructor(message, {
    kind,
    status = null,
    code = null,
    details = null,
    url = null,
    cause,
  } = {}) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.code = code;
    this.details = details;
    this.url = url;
  }
}

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

function normalizeBaseUrl(baseUrl) {
  if (typeof baseUrl !== "string" || baseUrl.trim() === "") {
    throw new TypeError("baseUrl должен быть непустой абсолютной URL-строкой.");
  }

  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch (cause) {
    throw new TypeError("baseUrl должен быть корректным абсолютным URL.", { cause });
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new TypeError("baseUrl должен использовать протокол http или https.");
  }
  if (parsed.search || parsed.hash) {
    throw new TypeError("baseUrl не должен содержать query-параметры или hash.");
  }
  if (parsed.username || parsed.password) {
    throw new TypeError("baseUrl не должен содержать учётные данные.");
  }

  const pathname = parsed.pathname.replace(/\/+$/, "");
  return `${parsed.origin}${pathname}`;
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isAbortSignal(value) {
  return Boolean(
    value
    && typeof value === "object"
    && typeof value.aborted === "boolean"
    && typeof value.addEventListener === "function"
    && typeof value.removeEventListener === "function",
  );
}

function isResponseLike(value) {
  return Boolean(
    value
    && typeof value === "object"
    && Number.isInteger(value.status)
    && typeof value.ok === "boolean"
    && value.headers
    && typeof value.headers.get === "function"
    && typeof value.json === "function",
  );
}

function makeAbortError({ timedOut, url, cause } = {}) {
  if (timedOut) {
    return new ApiError("Превышено время ожидания ответа от API.", {
      kind: "timeout",
      url,
      cause,
    });
  }

  return new ApiError("Запрос к API был отменён.", {
    kind: "aborted",
    url,
    cause,
  });
}

function createTimeoutError() {
  return new DOMException("Время ожидания запроса истекло.", "TimeoutError");
}

// Создаёт URL относительно baseUrl и добавляет непустые параметры query.
// Значения кодируются средствами URL и URLSearchParams, а не вручную.
export function buildUrl(baseUrl, path, query = {}) {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);

  if (typeof path !== "string" || path.trim() === "") {
    throw new TypeError("path должен быть непустой относительной строкой.");
  }

  const normalizedPath = path.trim().replace(/^\/+/, "");
  if (normalizedPath === "") {
    throw new TypeError("path должен указывать на ресурс, а не быть пустым.");
  }
  if (
    normalizedPath.startsWith("//")
    || /^[a-z][a-z\d+.-]*:/i.test(normalizedPath)
    || normalizedPath.includes("?")
    || normalizedPath.includes("#")
    || normalizedPath.split("/").some((segment) => segment === "..")
  ) {
    throw new TypeError("path должен быть относительным путём без query, hash и перехода к родительской папке.");
  }

  if (!isPlainObject(query)) {
    throw new TypeError("query должен быть обычным объектом.");
  }

  const url = new URL(`${normalizedBaseUrl}/${normalizedPath}`);

  for (const [name, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    if (!["string", "number", "boolean"].includes(typeof value)) {
      throw new TypeError(`Параметр query "${name}" должен быть строкой, числом или boolean.`);
    }
    if (typeof value === "number" && !Number.isFinite(value)) {
      throw new TypeError(`Параметр query "${name}" должен быть конечным числом.`);
    }
    url.searchParams.set(name, String(value));
  }

  return url.toString();
}

// fetchFn передаётся явно, чтобы модуль можно было проверить без реальной сети.
// Возвращаемый объект: { requestJson(path, { query, signal, timeoutMs } = {}) }.
export function createApiClient({
  baseUrl,
  fetchFn = globalThis.fetch,
  timeoutMs = 2000,
} = {}) {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);

  if (typeof fetchFn !== "function") {
    throw new TypeError("fetchFn должен быть функцией.");
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError("timeoutMs должен быть положительным целым числом.");
  }

  async function requestJson(path, options = {}) {
    if (!isPlainObject(options)) {
      throw new TypeError("Параметры requestJson должны быть обычным объектом.");
    }

    const {
      query = {},
      signal: externalSignal,
      timeoutMs: requestTimeoutMs = timeoutMs,
    } = options;

    if (!Number.isSafeInteger(requestTimeoutMs) || requestTimeoutMs <= 0) {
      throw new TypeError("timeoutMs запроса должен быть положительным целым числом.");
    }
    if (externalSignal !== undefined && externalSignal !== null && !isAbortSignal(externalSignal)) {
      throw new TypeError("signal должен быть объектом AbortSignal.");
    }

    const url = buildUrl(normalizedBaseUrl, path, query);
    if (externalSignal?.aborted) {
      throw makeAbortError({ url, cause: externalSignal.reason });
    }

    const controller = new AbortController();
    let timedOut = false;
    let externallyAborted = false;

    const handleExternalAbort = () => {
      externallyAborted = true;
      controller.abort(externalSignal.reason);
    };

    if (externalSignal) {
      externalSignal.addEventListener("abort", handleExternalAbort, { once: true });
    }

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort(createTimeoutError());
    }, requestTimeoutMs);

    const getAbortError = (cause) => makeAbortError({
      timedOut,
      url,
      cause: cause ?? controller.signal.reason,
    });

    try {
      let response;
      try {
        response = await fetchFn(url, {
          method: "GET",
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
      } catch (cause) {
        if (timedOut || externallyAborted || controller.signal.aborted) {
          throw getAbortError(cause);
        }
        if (cause?.name === "TimeoutError") {
          throw makeAbortError({ timedOut: true, url, cause });
        }
        if (cause?.name === "AbortError") {
          throw new ApiError("Запрос к API был отменён.", {
            kind: "aborted",
            url,
            cause,
          });
        }
        throw new ApiError("Не удалось выполнить сетевой запрос к API.", {
          kind: "network",
          url,
          cause,
        });
      }

      if (!isResponseLike(response)) {
        throw new ApiError("Сервер вернул объект, не соответствующий формату Response.", {
          kind: "invalid-response",
          url,
        });
      }

      if (!response.ok) {
        let errorPayload = null;
        try {
          const responseForError = typeof response.clone === "function"
            ? response.clone()
            : response;
          errorPayload = await responseForError.json();
        } catch (cause) {
          if (timedOut || externallyAborted || controller.signal.aborted) {
            throw getAbortError(cause);
          }
          // HTTP-статус важнее отсутствующего или некорректного JSON-тела.
        }

        const apiError = errorPayload?.error;
        const message = typeof apiError?.message === "string" && apiError.message.trim()
          ? apiError.message
          : `HTTP ${response.status}: сервер отклонил запрос.`;

        throw new ApiError(message, {
          kind: "http",
          status: response.status,
          code: typeof apiError?.code === "string" ? apiError.code : null,
          details: apiError?.details ?? null,
          url,
        });
      }

      if (response.status === 204) return null;

      const contentType = response.headers.get("content-type") ?? "";
      if (!/\bapplication\/(?:[a-z0-9.+-]*\+)?json\b/i.test(contentType)) {
        throw new ApiError("Успешный ответ API должен содержать JSON (Content-Type: application/json).", {
          kind: "invalid-response",
          url,
        });
      }

      try {
        return await response.json();
      } catch (cause) {
        if (timedOut || externallyAborted || controller.signal.aborted) {
          throw getAbortError(cause);
        }
        throw new ApiError("Не удалось разобрать JSON в ответе API.", {
          kind: "invalid-response",
          url,
          cause,
        });
      }
    } finally {
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", handleExternalAbort);
      }
    }
  }

  return Object.freeze({ requestJson });
}
