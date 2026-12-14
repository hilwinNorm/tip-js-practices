// Чистые функции предметной области: не изменяют входные данные и не зависят от React/DOM.

const PRIORITIES = new Set(['low', 'medium', 'high']);

/** Проверяет черновик формы и возвращает нормализованные значения. */
export function validateTaskDraft(draft, categories) {
  const source = draft && typeof draft === 'object' ? draft : {};
  const errors = {};

  const title = typeof source.title === 'string' ? source.title.trim() : '';
  if (!title) {
    errors.title = 'Введите название задачи.';
  } else if (title.length > 100) {
    errors.title = 'Название не должно превышать 100 символов.';
  }

  const priority = source.priority;
  if (typeof priority !== 'string' || !PRIORITIES.has(priority)) {
    errors.priority = 'Выберите допустимый приоритет.';
  }

  let categoryId = null;
  if (typeof source.categoryId === 'number') {
    categoryId = source.categoryId;
  } else if (typeof source.categoryId === 'string' && /^\d+$/.test(source.categoryId.trim())) {
    categoryId = Number(source.categoryId.trim());
  }

  const categoryExists = Number.isInteger(categoryId)
    && Array.isArray(categories)
    && categories.some(category => category.id === categoryId);

  if (!categoryExists) {
    errors.categoryId = 'Выберите существующую категорию.';
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    value: valid ? { title, priority, categoryId } : null,
    errors,
  };
}

/** Возвращает задачи, удовлетворяющие всем непустым фильтрам, сохраняя порядок. */
export function selectTasks(tasks, filters = {}) {
  const query = typeof filters.q === 'string' ? filters.q.trim().toLocaleLowerCase() : '';
  const completed = filters.completed ?? '';
  const priority = filters.priority ?? '';
  const categoryId = filters.categoryId ?? '';

  return tasks.filter(task => {
    if (query && !task.title.toLocaleLowerCase().includes(query)) return false;
    if (completed === 'true' && task.completed !== true) return false;
    if (completed === 'false' && task.completed !== false) return false;
    if (priority && task.priority !== priority) return false;
    if (categoryId !== '' && String(task.categoryId) !== String(categoryId)) return false;
    return true;
  });
}

/** Считает статистику по всему набору, а не только по текущей выборке. */
export function getTaskStats(tasks) {
  const completed = tasks.reduce((count, task) => count + (task.completed === true ? 1 : 0), 0);
  return {
    total: tasks.length,
    completed,
    active: tasks.length - completed,
  };
}

/** Возвращает новый массив с новой невыполненной задачей в конце. */
export function addTask(tasks, value, id) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new TypeError('Идентификатор задачи должен быть положительным целым числом.');
  }
  if (tasks.some(task => task.id === id)) {
    throw new Error(`Задача с id ${id} уже существует.`);
  }

  const task = {
    id,
    title: value.title,
    priority: value.priority,
    categoryId: value.categoryId,
    completed: false,
  };
  return [...tasks, task];
}

/** Обновляет только редактируемые поля, сохраняя id и completed. */
export function updateTask(tasks, id, value) {
  const index = tasks.findIndex(task => task.id === id);
  if (index === -1) return tasks;

  return tasks.map(task => task.id === id
    ? { ...task, title: value.title, priority: value.priority, categoryId: value.categoryId }
    : task);
}

/** Переключает статус найденной задачи. */
export function toggleTask(tasks, id) {
  if (!tasks.some(task => task.id === id)) return tasks;
  return tasks.map(task => task.id === id ? { ...task, completed: !task.completed } : task);
}

/** Удаляет задачу; если id не найден, возвращает исходный массив. */
export function removeTask(tasks, id) {
  if (!tasks.some(task => task.id === id)) return tasks;
  return tasks.filter(task => task.id !== id);
}
