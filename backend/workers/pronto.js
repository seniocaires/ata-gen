const { startConsumer } = require("./worker-base");
const { setStatus } = require("../lib/status-store");

startConsumer("Pronto para download", async ({ payload }) => {
  const id = payload.id;
  if (!id) {
    throw new Error("Missing id");
  }
  await setStatus(id, "Pronto para download");
});
