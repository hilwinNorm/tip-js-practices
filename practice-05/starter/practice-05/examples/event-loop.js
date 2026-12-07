const log = (label) => console.log(label);

log("A: синхронный код");

setTimeout(() => {
  log("F: задача таймера");
}, 0);

Promise.resolve().then(() => {
  log("D: обработчик Promise");
});

async function demonstrateAwait() {
  log("B: начало async-функции");
  await null;
  log("E: продолжение после await");
}

demonstrateAwait();

// Дополнительная микрозадача для самостоятельного наблюдения.
Promise.resolve().then(() => {
  log("G: собственная микрозадача");
});

log("C: конец синхронного кода");

// Прогноз для расширенного примера: A → B → C → D → E → G → F.
// Микрозадача G добавлена после вызова async-функции, поэтому выполняется после E.
