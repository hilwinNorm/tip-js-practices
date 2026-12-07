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
const ALLOWED_METHODS = new Set(["GET", "POST", "PATCH", "DELETE"]);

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

// Соединяет абсолютный baseUrl, относительный путь и непустые query-параметры.
export function buildUrl(baseUrl, path, query = {}) {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);

  if (typeof path !== "string" || path.trim() === "") {
    throw new TypeError("path должен быть непустой относительной строкой.");
  }

  const normalizedPath = path.trim().replace(/^\/+/, "");
  if (
    normalizedPath === ""
    || normalizedPath.startsWith("//")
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

// fetchFn передаётся явно для модульной проверки без реальной сети.
export function createApiClient({
  baseUrl,
  fetchFn = globalThis.fetch,
  timeoutMs = 3000,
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
      method: requestedMethod = "GET",
      query = {},
      body,
      signal: externalSignal,
      timeoutMs: requestTimeoutMs = timeoutMs,
    } = options;

    if (typeof requestedMethod !== "string") {
      throw new TypeError("method должен быть строкой.");
    }
    const method = requestedMethod.toUpperCase();
    if (!ALLOWED_METHODS.has(method)) {
      throw new TypeError(`HTTP-метод ${method} не поддерживается.`);
    }
    if (method === "GET" && body !== undefined) {
      throw new TypeError("GET-запрос не должен содержать body.");
    }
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

    const headers = new Headers({ Accept: "application/json" });
    let serializedBody;
    if (body !== undefined) {
      try {
        serializedBody = JSON.stringify(body);
      } catch (cause) {
        throw new TypeError("Не удалось сериализовать body в JSON.", { cause });
      }
      if (serializedBody === undefined) {
        throw new TypeError("body должен быть сериализуемым значением JSON.");
      }
      headers.set("Content-Type", "application/json");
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
          method,
          headers,
          ...(serializedBody === undefined ? {} : { body: serializedBody }),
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
          throw makeAbortError({ url, cause });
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

      // HTTP-статус важнее формата тела ошибки и Content-Type.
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
        }

        const payloadError = errorPayload?.error;
        const message = typeof payloadError?.message === "string" && payloadError.message.trim()
          ? payloadError.message
          : `HTTP ${response.status}: сервер отклонил запрос.`;
        throw new ApiError(message, {
          kind: "http",
          status: response.status,
          code: typeof payloadError?.code === "string" ? payloadError.code : null,
          details: payloadError?.details ?? null,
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
