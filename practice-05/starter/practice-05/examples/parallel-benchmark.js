const baseUrl = process.env.API_URL ?? "http://127.0.0.1:5505/api";
const delayMs = 150;
const runs = 3;

async function requestDelay() {
  const url = new URL(`${baseUrl.replace(/\/+$/, "")}/debug/delay`);
  url.searchParams.set("ms", String(delayMs));
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function measure(action) {
  const startedAt = performance.now();
  await action();
  return Number((performance.now() - startedAt).toFixed(1));
}

const sequential = [];
const parallel = [];

try {
  for (let index = 0; index < runs; index += 1) {
    sequential.push(await measure(async () => {
      await requestDelay();
      await requestDelay();
    }));

    parallel.push(await measure(async () => {
      await Promise.all([requestDelay(), requestDelay()]);
    }));
  }

  console.log(`Задержка каждого запроса: ${delayMs} мс; повторов: ${runs}`);
  console.log("Два последовательных await:", sequential);
  console.log("Два запроса через Promise.all:", parallel);
  console.log("Среднее, последовательно:", average(sequential), "мс");
  console.log("Среднее, Promise.all:", average(parallel), "мс");
} catch (error) {
  console.error("Не удалось выполнить измерение:", error.message);
  process.exitCode = 1;
}

function average(values) {
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1));
}
