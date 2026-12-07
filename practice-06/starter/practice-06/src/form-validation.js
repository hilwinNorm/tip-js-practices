const ALLOWED_PRIORITIES = new Set(["low", "medium", "high"]);

// Возвращает { valid, value, errors }, не изменяя исходные данные.
export function validateTaskDraft(draft, categories) {
  const source = draft && typeof draft === "object" && !Array.isArray(draft) ? draft : {};
  const knownCategories = Array.isArray(categories) ? categories : [];
  const errors = {};

  const title = typeof source.title === "string" ? source.title.trim() : "";
  if (title.length < 1 || title.length > 100) {
    errors.title = "Введите название длиной от 1 до 100 символов.";
  }

  const priority = source.priority;
  if (!ALLOWED_PRIORITIES.has(priority)) {
    errors.priority = "Выберите допустимый приоритет.";
  }

  const rawCategoryId = source.categoryId;
  const categoryId = typeof rawCategoryId === "number"
    ? rawCategoryId
    : typeof rawCategoryId === "string" && rawCategoryId.trim() !== ""
      ? Number(rawCategoryId)
      : NaN;
  const categoryExists = Number.isSafeInteger(categoryId)
    && categoryId > 0
    && knownCategories.some((category) => category && category.id === categoryId);
  if (!categoryExists) {
    errors.categoryId = "Выберите существующую категорию.";
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    value: valid ? { title, priority, categoryId } : null,
    errors,
  };
}
