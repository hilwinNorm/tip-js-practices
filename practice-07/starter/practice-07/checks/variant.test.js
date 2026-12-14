import test from 'node:test';
import assert from 'node:assert/strict';
import { tasks } from '../src/data.js';
import { variant, createInitialFilters } from '../src/variant.js';
import { addTask, getTaskStats, selectTasks } from '../src/domain/task-service.js';

test('индивидуальный вариант 4 начинает работу с фильтром среднего приоритета', () => {
  assert.equal(variant, 4);
  assert.deepEqual(createInitialFilters(), {
    q: '', completed: '', priority: 'medium', categoryId: '',
  });
  assert.deepEqual(selectTasks(tasks, createInitialFilters()).map(task => task.id), [1, 10, 19, 28]);
});

test('сценарий варианта 4: новая задача среднего приоритета появляется в выборке', () => {
  const filters = createInitialFilters();
  const next = addTask(tasks, {
    title: 'Проверить React-компоненты',
    priority: 'medium',
    categoryId: 1,
  }, 35);

  assert.deepEqual(selectTasks(next, filters).map(task => task.id), [1, 10, 19, 28, 35]);
  assert.deepEqual(getTaskStats(next), { total: 13, completed: 5, active: 8 });
});
