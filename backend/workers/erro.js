const { startConsumer } = require("./worker-base");
const { setStatus, setError } = require("../lib/status-store");

startConsumer("Erro", async ({ payload }) => {
  const id = payload.id;
  if (!id) {
    console.error("[Erro] payload without id");
    return;
  }
  await setStatus(id, "Erro");
  await setError(id, payload);
});
