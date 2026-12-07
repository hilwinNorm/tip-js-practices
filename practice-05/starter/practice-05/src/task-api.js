import { ApiError } from "./api-client.js";

const ALLOWED_PRIORITIES = new Set(["low", "medium", "high"]);
const ALLOWED_FILTERS = new Set(["completed", "priority", "categoryId", "q"]);

function invalidResponse(message, cause) {
  return new ApiError(message, {
    kind: "invalid-response",
    cause,
  });
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isPositiveSafeInteger(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function isTask(value) {
  return Boolean(
    value
    && typeof value === "object"
    && !Array.isArray(value)
    && isPositiveSafeInteger(value.id)
    && typeof value.title === "string"
    && value.title.trim().length >= 1
    && value.title.trim().length <= 100
    && typeof value.completed === "boolean"
    && ALLOWED_PRIORITIES.has(value.priority)
    && isPositiveSafeInteger(value.categoryId),
  );
}

function isCategory(value) {
  return Boolean(
    value
    && typeof value === "object"
    && !Array.isArray(value)
    && isPositiveSafeInteger(value.id)
    && typeof value.name === "string"
    && value.name.trim().length >= 1
    && value.name.trim().length <= 100,
  );
}

function assertUniqueIds(items, label) {
  const ids = new Set();
  for (const item of items) {
    if (ids.has(item.id)) {
      throw invalidResponse(`Ответ API содержит повторяющийся id в коллекции ${label}: ${item.id}.`);
    }
    ids.add(item.id);
  }
}

function normalizeFilters(filters = {}) {
  if (!isPlainObject(filters)) {
    throw new TypeError("Фильтры должны быть обычным объектом.");
  }

  const normalized = {};
  for (const [name, value] of Object.entries(filters)) {
    if (!ALLOWED_FILTERS.has(name)) {
      throw new TypeError(`Неизвестный фильтр задач: ${name}.`);
    }

    if (name === "completed") {
      if (typeof value !== "boolean") {
        throw new TypeError("Фильтр completed должен иметь логическое значение.");
      }
      normalized.completed = value;
      continue;
    }

    if (name === "priority") {
      if (!ALLOWED_PRIORITIES.has(value)) {
        throw new TypeError("Фильтр priority должен быть low, medium или high.");
      }
      normalized.priority = value;
      continue;
    }

    if (name === "categoryId") {
      if (!isPositiveSafeInteger(value)) {
        throw new TypeError("Фильтр categoryId должен быть положительным безопасным целым числом.");
      }
      normalized.categoryId = value;
      continue;
    }

    if (name === "q") {
      if (typeof value !== "string") {
        throw new TypeError("Фильтр q должен быть строкой.");
      }
      const trimmed = value.trim();
      if (trimmed.length > 100) {
        throw new TypeError("Фильтр q не должен быть длиннее 100 символов.");
      }
      if (trimmed !== "") normalized.q = trimmed;
    }
  }

  return normalized;
}

function validateTaskCollection(payload) {
  if (
    !isPlainObject(payload)
    || !Array.isArray(payload.data)
    || !isPlainObject(payload.meta)
    || !Number.isSafeInteger(payload.meta.total)
    || payload.meta.total < 0
    || payload.meta.total !== payload.data.length
    || !isPlainObject(payload.meta.filters)
  ) {
    throw invalidResponse("Ответ списка задач не соответствует контракту data/meta.");
  }

  if (!payload.data.every(isTask)) {
    throw invalidResponse("Одна или несколько задач имеют неверную структуру.");
  }
  assertUniqueIds(payload.data, "задач");

  return { tasks: payload.data, meta: payload.meta };
}

function validateCategoryCollection(payload) {
  if (
    !isPlainObject(payload)
    || !Array.isArray(payload.data)
    || !isPlainObject(payload.meta)
    || !Number.isSafeInteger(payload.meta.total)
    || payload.meta.total < 0
    || payload.meta.total !== payload.data.length
  ) {
    throw invalidResponse("Ответ списка категорий не соответствует контракту data/meta.");
  }

  if (!payload.data.every(isCategory)) {
    throw invalidResponse("Одна или несколько категорий имеют неверную структуру.");
  }
  assertUniqueIds(payload.data, "категорий");

  return payload.data;
}

// client — объект, созданный createApiClient.
// Контракт результата:
// getTasks(filters) -> Promise<{ tasks, meta }>
// getTaskById(id) -> Promise<task>
// getCategories() -> Promise<category[]>
// loadInitialData(filters) -> Promise<{ tasks, categories, meta }>
export function createTaskApi(client) {
  if (!client || typeof client !== "object" || typeof client.requestJson !== "function") {
    throw new TypeError("createTaskApi ожидает клиент с методом requestJson.");
  }

  async function getTasks(filters = {}) {
    const query = normalizeFilters(filters);
    const payload = await client.requestJson("/tasks", { query });
    return validateTaskCollection(payload);
  }

  async function getTaskById(id) {
    if (!isPositiveSafeInteger(id)) {
      throw new TypeError("id задачи должен быть положительным безопасным целым числом.");
    }

    const payload = await client.requestJson(`/tasks/${id}`);
    if (!isPlainObject(payload) || !isTask(payload.data)) {
      throw invalidResponse("Ответ одной задачи не соответствует ожидаемой схеме.");
    }
    return payload.data;
  }

  async function getCategories() {
    const payload = await client.requestJson("/categories");
    return validateCategoryCollection(payload);
  }

  async function loadInitialData(filters = {}) {
    const normalizedFilters = normalizeFilters(filters);

    // Оба независимых запроса запускаются до ожидания общего результата.
    const tasksPromise = getTasks(normalizedFilters);
    const categoriesPromise = getCategories();
    const [taskResult, categories] = await Promise.all([
      tasksPromise,
      categoriesPromise,
    ]);

    return {
      tasks: taskResult.tasks,
      categories,
      meta: taskResult.meta,
    };
  }

  return Object.freeze({
    getTasks,
    getTaskById,
    getCategories,
    loadInitialData,
  });
}
