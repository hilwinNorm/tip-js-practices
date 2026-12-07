// Дополнительные самостоятельные проверки сверх предоставленного набора.
import assert from "node:assert/strict";
import { ApiError, buildUrl, createApiClient } from "../src/api-client.js";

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

await check("01. query корректно кодирует кириллицу, плюс, амперсанд и слэш", () => {
  const url = new URL(buildUrl("https://example.test/api", "/tasks", {
    q: "C++ & API/клиент",
  }));
  assert.equal(url.searchParams.get("q"), "C++ & API/клиент");
});

await check("02. дополнительная HTTP-ошибка 429 сохраняет статус и не становится network", async () => {
  const client = createApiClient({
    baseUrl: "https://example.test/api",
    fetchFn: async () => new Response("Too Many Requests", {
      status: 429,
      headers: { "Content-Type": "text/plain" },
    }),
  });

  await assert.rejects(
    () => client.requestJson("/tasks"),
    (error) => error instanceof ApiError
      && error.kind === "http"
      && error.status === 429,
  );
});

await check("03. сигнал, отменённый до вызова, не запускает fetch", async () => {
  let calls = 0;
  const controller = new AbortController();
  controller.abort();

  const client = createApiClient({
    baseUrl: "https://example.test/api",
    fetchFn: async () => {
      calls += 1;
      return Response.json({ data: [] });
    },
  });

  await assert.rejects(
    () => client.requestJson("/tasks", { signal: controller.signal }),
    (error) => error instanceof ApiError && error.kind === "aborted",
  );
  assert.equal(calls, 0);
});

console.log(`\nИтог собственных проверок: успешно ${passed}, ошибок ${failed}.`);
if (failed > 0) process.exitCode = 1;
