import { Router } from 'express';
import { ApiError } from './errors.js';
import { parsePositiveId, parseFilters } from './validation.js';

export function createRouter(store) {
  const router = Router({ caseSensitive: true });

  router.get('/health', (req, res) => res.json({ data: { status: 'ok' } }));

  router.get('/categories', (req, res) => {
    const data = store.listCategories();
    return res.json({ data, meta: { total: data.length } });
  });

  router.get('/tasks', (req, res) => {
    const url = new URL(req.originalUrl, 'http://localhost');
    const filters = parseFilters(url.searchParams);
    const data = store.listTasks(filters);

    return res.json({
      data,
      meta: {
        total: data.length,
        filters,
      },
    });
  });

  router.get('/tasks/:id', (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (id === null) {
      throw new ApiError(400, 'INVALID_ID', 'Идентификатор задачи должен быть положительным целым числом.');
    }

    const data = store.getTask(id);
    if (!data) {
      throw new ApiError(404, 'TASK_NOT_FOUND', 'Задача не найдена.', { id });
    }

    return res.json({ data });
  });

  // Известные ресурсы поддерживают только GET, HEAD и OPTIONS в ПР9.
  // OPTIONS перехватывается общим middleware в app.js, а HEAD обслуживается GET.
  // Все остальные методы для известных путей завершаются 405.
  const allowedMethods = 'GET, HEAD, OPTIONS';
  for (const path of ['/health', '/categories', '/tasks', '/tasks/:id']) {
    router.all(path, (req, res) => {
      res.set('Allow', allowedMethods);
      throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Метод не поддерживается для этого ресурса.');
    });
  }

  return router;
}
