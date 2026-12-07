const PRIORITY_LABELS = Object.freeze({
  low: "Низкий",
  medium: "Средний",
  high: "Высокий",
});

function createAction(label, action, taskId) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.action = action;
  button.dataset.taskId = String(taskId);
  const text = document.createElement("span");
  text.className = "action-label";
  text.textContent = label;
  button.append(text);
  return button;
}

export function createTaskElement(task, category) {
  if (!task || !Number.isSafeInteger(task.id)) {
    throw new TypeError("Для карточки требуется задача с корректным id.");
  }

  const item = document.createElement("li");
  item.className = "task-card";
  item.dataset.taskId = String(task.id);
  if (task.completed) item.classList.add("is-completed");

  const heading = document.createElement("h3");
  heading.className = "task-title";
  heading.textContent = String(task.title ?? "");

  const meta = document.createElement("div");
  meta.className = "task-meta";

  const status = document.createElement("span");
  status.className = "task-status";
  status.textContent = task.completed ? "Выполнена" : "В работе";

  const priority = document.createElement("span");
  priority.className = "task-priority";
  priority.textContent = `Приоритет: ${PRIORITY_LABELS[task.priority] ?? "Неизвестен"}`;

  const categoryName = document.createElement("span");
  categoryName.className = "task-category";
  categoryName.textContent = category?.name ?? "Неизвестная категория";

  meta.append(status, priority, categoryName);

  const actions = document.createElement("div");
  actions.className = "task-actions";
  actions.append(
    createAction(task.completed ? "Вернуть в работу" : "Завершить", "toggle", task.id),
    createAction("Изменить", "edit", task.id),
    createAction("Удалить", "delete", task.id),
  );

  item.append(heading, meta, actions);
  return item;
}

export function renderTaskList(list, tasks, categories) {
  if (!list || typeof list.replaceChildren !== "function") {
    throw new TypeError("list должен быть DOM-элементом списка.");
  }
  const categoryById = new Map((Array.isArray(categories) ? categories : [])
    .map((category) => [category.id, category]));
  const fragment = document.createDocumentFragment();
  for (const task of Array.isArray(tasks) ? tasks : []) {
    fragment.append(createTaskElement(task, categoryById.get(task.categoryId)));
  }
  list.replaceChildren(fragment);
}
