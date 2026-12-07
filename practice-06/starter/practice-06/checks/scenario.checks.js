// Дополнительный сквозной сценарий: вариант 4 + контроллер + реальный API.
import assert from "node:assert/strict";
import { createApiServer } from "../api/server.mjs";
import { createApiClient } from "../src/api-client.js";
import { createAppController } from "../src/app-controller.js";
import { createTaskApi } from "../src/task-api.js";
import { getVariantFilters, variantNumber } from "../src/variant.js";

let passed = 0;
let failed = 0;

async function check(name, action) {
  try {
    await action();
    passed += 1;
    console.log(`OK: ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(error.stack ?? error.message);
  }
}

const server = createApiServer();
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolve);
});
const { port } = server.address();
const api = createTaskApi(createApiClient({ baseUrl: `http://127.0.0.1:${port}/api` }));
const view = {
  tasks: [], categories: [], states: [], pending: [], forms: [], notices: [],
  setListState(...args) { this.states.push(args); },
  setTasks(tasks, categories) { this.tasks.push({ tasks, categories }); },
  setCategories(categories) { this.categories.push(categories); },
  setTotal() {},
  setFormTask(task) { this.forms.push(task); },
  showFormErrors() {},
  setMutationPending(value) { this.pending.push(value); },
  notify(...args) { this.notices.push(args); },
};

try {
  const controller = createAppController({ api, view });
  await check("вариант 4 использует фильтр priority=medium и начальный список", async () => {
    assert.equal(variantNumber, 4);
    assert.deepEqual(getVariantFilters(variantNumber), { priority: "medium" });
    await controller.start(getVariantFilters(variantNumber));
    assert.deepEqual(view.tasks.at(-1).tasks.map((task) => task.id), [1, 10, 19, 28]);
  });

  await check("создание задачи среднего приоритета добавляет её в выборку", async () => {
    await controller.submit({
      title: "Проверить сценарий браузерного клиента",
      priority: "medium",
      categoryId: "2",
    });
    assert.deepEqual(view.tasks.at(-1).tasks.map((task) => task.id), [1, 10, 19, 28, 35]);
    assert.equal(view.forms.at(-1), null);
  });

  await check("редактирование сохраняется и повторно загружает список", async () => {
    assert.equal(controller.beginEdit(35), true);
    await controller.submit({ title: "Отредактированная задача", priority: "medium", categoryId: "2" });
    assert.equal(view.tasks.at(-1).tasks.find((task) => task.id === 35).title, "Отредактированная задача");
  });

  await check("переключение статуса подтверждается сервером", async () => {
    await controller.toggleTask(35);
    assert.equal(view.tasks.at(-1).tasks.find((task) => task.id === 35).completed, true);
  });

  await check("удаление убирает задачу после повторного GET", async () => {
    await controller.deleteTask(35);
    assert.ok(!view.tasks.at(-1).tasks.some((task) => task.id === 35));
    assert.deepEqual(view.pending.slice(-2), [true, false]);
  });
} finally {
  await new Promise((resolve) => server.close(resolve));
}

console.log(`\nИтог сквозного сценария: успешно ${passed}, ошибок ${failed}.`);
if (failed > 0) process.exitCode = 1;
