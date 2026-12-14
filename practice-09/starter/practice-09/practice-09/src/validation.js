import { ApiError } from './errors.js';

const ALLOWED_FILTERS = new Set(['completed', 'priority', 'categoryId', 'q']);
const ALLOWED_PRIORITIES = new Set(['low', 'medium', 'high']);

function invalidQuery(message) {
  throw new ApiError(400, 'INVALID_QUERY', message);
}

// raw: строка; результат: безопасное положительное целое либо null.
export function parsePositiveId(raw) {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) {
    return null;
  }

  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

// URLSearchParams -> { completed: boolean|null, priority: string|null,
// categoryId: number|null, q: string }. Ошибка: ApiError(400, 'INVALID_QUERY', ...).
// Неизвестные и повторяющиеся параметры запрещены.
export function parseFilters(searchParams) {
  if (!(searchParams instanceof URLSearchParams)) {
    invalidQuery('Некорректный формат параметров запроса.');
  }

  // Проверяем имена и повторы до чтения значений, чтобы не потерять дубликаты.
  for (const [name] of searchParams) {
    if (!ALLOWED_FILTERS.has(name)) {
      invalidQuery(`Неизвестный параметр: ${name}.`);
    }

    if (searchParams.getAll(name).length > 1) {
      invalidQuery(`Параметр ${name} не должен повторяться.`);
    }
  }

  let completed = null;
  if (searchParams.has('completed')) {
    const raw = searchParams.get('completed');
    if (raw !== 'true' && raw !== 'false') {
      invalidQuery('Параметр completed должен быть true или false.');
    }
    completed = raw === 'true';
  }

  let priority = null;
  if (searchParams.has('priority')) {
    const raw = searchParams.get('priority');
    if (!ALLOWED_PRIORITIES.has(raw)) {
      invalidQuery('Параметр priority должен быть low, medium или high.');
    }
    priority = raw;
  }

  let categoryId = null;
  if (searchParams.has('categoryId')) {
    const raw = searchParams.get('categoryId');
    categoryId = parsePositiveId(raw);
    if (categoryId === null) {
      invalidQuery('Параметр categoryId должен быть положительным целым без ведущих нулей.');
    }
  }

  let q = '';
  if (searchParams.has('q')) {
    q = searchParams.get('q').trim();
    if (q.length > 100) {
      invalidQuery('Параметр q не должен превышать 100 символов.');
    }
  }

  return { completed, priority, categoryId, q };
}
