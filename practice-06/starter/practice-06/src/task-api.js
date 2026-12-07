import { ApiError } from "./api-client.js";

const ALLOWED_PRIORITIES = new Set(["low", "medium", "high"]);
const ALLOWED_FILTERS = new Set(["completed", "priority", "categoryId", "q"]);

function invalidResponse(message) {
  return new ApiError(message, { kind: "invalid-response" });
}

function isPositiveSafeInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function isTask(value) {
  return Boolean(
    value
    && typeof value === "object"
    && isPositiveSafeInteger(value.id)
    && typeof value.title === "string"
    && value.title.trim().length >= 1
    && value.title.trim().length <= 100
    && typeof value.completed === "boolean"
    && ALLOWED_PRIORITIES.has(value.priority)
    && isPositiveSafeInteger(value.categoryId),
  );
}

export function isCategory(value) {
  return Boolean(
    value
    && typeof value === "object"
    && isPositiveSafeInteger(value.id)
    && typeof value.name === "string"
    && value.name.trim().length >= 1
    && value.name.trim().length <= 100,
  );
}

function requireId(id, label = "id") {
  if (!isPositiveSafeInteger(id)) {
    throw new TypeError(`${label} должен быть положительным безопасным целым числом.`);
  }
}

function normalizeFilters(filters = {}) {
  if (!isPlainObject(filters)) throw new TypeError("filters должен быть обычным объектом.");
  const result = {};
  for (const key of Object.keys(filters)) {
    if (!ALLOWED_FILTERS.has(key)) throw new TypeError(`Неизвестный фильтр: ${key}.`);
  }

  if (filters.completed !== undefined) {
    if (typeof filters.completed !== "boolean") throw new TypeError("completed должен быть boolean.");
    result.completed = filters.completed;
  }
  if (filters.priority !== undefined) {
    if (!ALLOWED_PRIORITIES.has(filters.priority)) throw new TypeError("Недопустимый priority.");
    result.priority = filters.priority;
  }
  if (filters.categoryId !== undefined) {
    requireId(filters.categoryId, "categoryId");
    result.categoryId = filters.categoryId;
  }
  if (filters.q !== undefined) {
    if (typeof filters.q !== "string") throw new TypeError("q должен быть строкой.");
    const q = filters.q.trim();
    if (q.length > 100) throw new TypeError("q не должен превышать 100 символов.");
    if (q) result.q = q;
  }
  return result;
}

function normalizeOptions(options = {}) {
  if (!isPlainObject(options)) throw new TypeError("options должен быть обычным объектом.");
  if (options.signal !== undefined && options.signal !== null) {
    const signal = options.signal;
    if (typeof signal.aborted !== "boolean" || typeof signal.addEventListener !== "function") {
      throw new TypeError("signal должен быть объектом AbortSignal.");
    }
  }
  return options.signal ? { signal: options.signal } : {};
}

function requireTask(payload, description = "задачи") {
  if (!payload || !isTask(payload.data)) {
    throw invalidResponse(`Ответ API не содержит корректную ${description}.`);
  }
  return payload.data;
}

function requireCollection(payload, predicate, name) {
  if (!payload || !Array.isArray(payload.data) || !payload.meta || !Number.isSafeInteger(payload.meta.total)) {
    throw invalidResponse(`Ответ API для ${name} имеет неверную структуру.`);
  }
  if (payload.meta.total !== payload.data.length || !payload.data.every(predicate)) {
    throw invalidResponse(`Ответ API для ${name} содержит некорректные данные или meta.total.`);
  }
  const ids = payload.data.map((item) => item.id);
  if (new Set(ids).size !== ids.length) {
    throw invalidResponse(`Ответ API для ${name} содержит повторяющиеся id.`);
  }
  return payload.data;
}

function normalizeDraft(draft, { partial = false } = {}) {
  if (!isPlainObject(draft)) throw new TypeError("Данные задачи должны быть обычным объектом.");
  const allowed = new Set(partial
    ? ["title", "completed", "priority", "categoryId"]
    : ["title", "priority", "categoryId"]);
  for (const key of Object.keys(draft)) {
    if (!allowed.has(key)) throw new TypeError(`Поле ${key} нельзя передавать в этом запросе.`);
  }
  if (!partial && ["title", "priority", "categoryId"].some((key) => !(key in draft))) {
    throw new TypeError("Для создания задачи нужны title, priority и categoryId.");
  }
  if (partial && Object.keys(draft).length === 0) {
    throw new TypeError("Для PATCH необходимо передать хотя бы одно изменяемое поле.");
  }

  // Значения предметных полей проверяет сервер: это сохраняет единый контракт
  // валидации и позволяет клиенту показать возвращённые сервером details.
  const body = { ...draft };
  if (typeof body.title === "string") body.title = body.title.trim();
  return body;
}

export function createTaskApi(client) {
  if (!client || typeof client.requestJson !== "function") {
    throw new TypeError("client должен предоставлять requestJson(path, options).");
  }

  async function getTasks(filters = {}, options = {}) {
    const query = normalizeFilters(filters);
    const requestOptions = normalizeOptions(options);
    const payload = await client.requestJson("/tasks", { query, ...requestOptions });
    const tasks = requireCollection(payload, isTask, "задач");
    return { tasks, meta: payload.meta };
  }

  async function getTaskById(id, options = {}) {
    requireId(id);
    const payload = await client.requestJson(`/tasks/${id}`, normalizeOptions(options));
    return requireTask(payload);
  }

  async function getCategories(options = {}) {
    const payload = await client.requestJson("/categories", normalizeOptions(options));
    const categories = requireCollection(payload, isCategory, "категорий");
    return categories;
  }

  async function loadInitialData(filters = {}, options = {}) {
    const requestOptions = normalizeOptions(options);
    const [taskResult, categories] = await Promise.all([
      getTasks(filters, requestOptions),
      getCategories(requestOptions),
    ]);
    return {
      tasks: taskResult.tasks,
      categories,
      meta: taskResult.meta,
    };
  }

  async function createTask(draft, options = {}) {
    const body = normalizeDraft(draft);
    const payload = await client.requestJson("/tasks", {
      method: "POST",
      body,
      ...normalizeOptions(options),
    });
    return requireTask(payload, "созданную задачу");
  }

  async function updateTask(id, changes, options = {}) {
    requireId(id);
    const body = normalizeDraft(changes, { partial: true });
    const payload = await client.requestJson(`/tasks/${id}`, {
      method: "PATCH",
      body,
      ...normalizeOptions(options),
    });
    return requireTask(payload, "обновлённую задачу");
  }

  async function setTaskCompleted(id, completed, options = {}) {
    if (typeof completed !== "boolean") throw new TypeError("completed должен быть boolean.");
    return updateTask(id, { completed }, options);
  }

  async function deleteTask(id, options = {}) {
    requireId(id);
    const result = await client.requestJson(`/tasks/${id}`, {
      method: "DELETE",
      ...normalizeOptions(options),
    });
    if (result !== null) {
      throw invalidResponse("DELETE /tasks/:id должен возвращать 204 без тела.");
    }
    return null;
  }

  async function resetDemoData(options = {}) {
    const payload = await client.requestJson("/debug/reset", {
      method: "POST",
      ...normalizeOptions(options),
    });
    if (
      !payload
      || !payload.data
      || payload.data.reset !== true
      || !Number.isSafeInteger(payload.data.total)
      || payload.data.total < 0
    ) {
      throw invalidResponse("Ответ сброса учебных данных имеет неверную структуру.");
    }
    return payload.data;
  }

  return Object.freeze({
    getTasks,
    getTaskById,
    getCategories,
    loadInitialData,
    createTask,
    updateTask,
    setTaskCompleted,
    deleteTask,
    resetDemoData,
  });
}
