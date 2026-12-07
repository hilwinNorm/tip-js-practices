import { ApiError } from "./api-client.js";
import { validateTaskDraft } from "./form-validation.js";

export function messageForError(error) {
  if (!(error instanceof ApiError)) return "Не удалось выполнить операцию.";
  if (error.kind === "timeout") return "Сервер не ответил вовремя. Попробуйте ещё раз.";
  if (error.kind === "network") return "Нет соединения с учебным API. Проверьте, запущен ли npm start.";
  if (error.kind === "invalid-response") return "Сервер вернул ответ неожиданного формата.";
  if (error.kind === "http" && error.status === 404) return "Запись уже отсутствует на сервере. Обновите список.";
  if (error.kind === "http") return error.message || `Сервер вернул ошибку ${error.status}.`;
  return "Не удалось выполнить операцию.";
}

const API_METHODS = [
  "loadInitialData", "getTasks", "createTask", "updateTask",
  "setTaskCompleted", "deleteTask", "resetDemoData",
];
const VIEW_METHODS = [
  "setListState", "setTasks", "setCategories", "setTotal", "setFormTask",
  "showFormErrors", "setMutationPending", "notify",
];

export function createAppController({ api, view, validateDraft = validateTaskDraft } = {}) {
  if (!api || API_METHODS.some((method) => typeof api[method] !== "function")) {
    throw new TypeError("api должен предоставлять все методы предметного API задач.");
  }
  if (!view || VIEW_METHODS.some((method) => typeof view[method] !== "function")) {
    throw new TypeError("view должен предоставлять все методы DOM-представления.");
  }
  if (typeof validateDraft !== "function") {
    throw new TypeError("validateDraft должен быть функцией.");
  }

  let tasks = [];
  let categories = [];
  let filters = {};
  let editingId = null;
  let categoriesLoaded = false;
  let activeLoadController = null;
  let loadSequence = 0;
  let destroyed = false;
  let mutationPending = false;

  function isCurrent(sequence, controller) {
    return !destroyed
      && sequence === loadSequence
      && activeLoadController === controller
      && !controller.signal.aborted;
  }

  async function loadCurrentTasks() {
    if (destroyed) return null;

    activeLoadController?.abort();
    const controller = new AbortController();
    activeLoadController = controller;
    const sequence = ++loadSequence;
    const requestedFilters = { ...filters };
    view.setListState("loading");

    try {
      const result = categoriesLoaded
        ? await api.getTasks(requestedFilters, { signal: controller.signal })
        : await api.loadInitialData(requestedFilters, { signal: controller.signal });

      if (!isCurrent(sequence, controller)) return null;

      if (!categoriesLoaded) {
        if (!Array.isArray(result.categories)) {
          throw new ApiError("Начальный ответ не содержит категории.", { kind: "invalid-response" });
        }
        categories = result.categories;
        categoriesLoaded = true;
        view.setCategories(categories);
      }

      if (!Array.isArray(result.tasks)) {
        throw new ApiError("Ответ не содержит список задач.", { kind: "invalid-response" });
      }
      tasks = result.tasks;
      view.setTasks(tasks, categories);
      view.setTotal(Number.isSafeInteger(result.meta?.total) ? result.meta.total : tasks.length);
      view.setListState(tasks.length > 0 ? "ready" : "empty");
      return { tasks, categories, meta: result.meta ?? { total: tasks.length } };
    } catch (error) {
      if (!isCurrent(sequence, controller)) return null;
      if (error instanceof ApiError && error.kind === "aborted") return null;
      view.setListState("error", messageForError(error));
      return null;
    } finally {
      if (activeLoadController === controller) activeLoadController = null;
    }
  }

  async function runMutation(action, successMessage) {
    if (destroyed || mutationPending) return false;
    mutationPending = true;
    view.setMutationPending(true);
    try {
      await action();
      view.notify(successMessage, "success");
      await loadCurrentTasks();
      return true;
    } catch (error) {
      if (!(error instanceof ApiError && error.kind === "aborted")) {
        view.notify(messageForError(error), "error");
      }
      return false;
    } finally {
      mutationPending = false;
      view.setMutationPending(false);
    }
  }

  async function start(initialFilters = {}) {
    if (!initialFilters || typeof initialFilters !== "object" || Array.isArray(initialFilters)) {
      throw new TypeError("initialFilters должен быть объектом.");
    }
    filters = { ...initialFilters };
    return loadCurrentTasks();
  }

  async function applyFilters(nextFilters = {}) {
    if (!nextFilters || typeof nextFilters !== "object" || Array.isArray(nextFilters)) {
      throw new TypeError("filters должен быть объектом.");
    }
    filters = { ...nextFilters };
    return loadCurrentTasks();
  }

  async function refresh() {
    return loadCurrentTasks();
  }

  function beginEdit(id) {
    const task = tasks.find((item) => item.id === id);
    if (!task || mutationPending || destroyed) return false;
    editingId = id;
    view.showFormErrors({});
    view.setFormTask(task);
    return true;
  }

  function cancelEdit() {
    if (mutationPending || destroyed) return false;
    editingId = null;
    view.showFormErrors({});
    view.setFormTask(null);
    return true;
  }

  async function submit(draft) {
    if (destroyed || mutationPending) return false;
    const validation = validateDraft(draft, categories);
    if (!validation || typeof validation !== "object") {
      throw new TypeError("validateDraft должен возвращать результат проверки формы.");
    }
    if (!validation.valid) {
      view.showFormErrors(validation.errors ?? {});
      return false;
    }

    const value = validation.value;
    const currentEditingId = editingId;
    const succeeded = await runMutation(
      async () => {
        if (currentEditingId === null) await api.createTask(value);
        else await api.updateTask(currentEditingId, value);
        editingId = null;
        view.showFormErrors({});
        view.setFormTask(null);
      },
      currentEditingId === null ? "Задача создана." : "Изменения сохранены.",
    );
    return succeeded;
  }

  async function toggleTask(id) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return false;
    return runMutation(
      () => api.setTaskCompleted(id, !task.completed),
      task.completed ? "Задача возвращена в работу." : "Задача отмечена выполненной.",
    );
  }

  async function deleteTask(id) {
    if (!tasks.some((item) => item.id === id)) return false;
    return runMutation(async () => {
      await api.deleteTask(id);
      if (editingId === id) {
        editingId = null;
        view.setFormTask(null);
      }
    }, "Задача удалена.");
  }

  async function resetData() {
    return runMutation(
      () => api.resetDemoData(),
      "Учебные данные восстановлены.",
    );
  }

  function destroy() {
    destroyed = true;
    loadSequence += 1;
    activeLoadController?.abort();
    activeLoadController = null;
  }

  return Object.freeze({
    start,
    applyFilters,
    refresh,
    submit,
    beginEdit,
    cancelEdit,
    toggleTask,
    deleteTask,
    resetData,
    destroy,
  });
}
