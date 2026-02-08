const fs = require("fs");
const path = require("path");
const { startConsumer, sendError } = require("./worker-base");
const { NEXT_QUEUE } = require("../lib/queues");
const { setStatus } = require("../lib/status-store");
const { uploadDir, ensureUploadDir } = require("../lib/paths");

ensureUploadDir();

startConsumer("Validando", async ({ payload, channel }) => {
  const id = payload.id;
  const filename = payload.filename || (id ? `${id}.mp4` : "");
  const filePath = path.join(uploadDir, filename);

  if (!id) {
    sendError(channel, {
      queue: "Validando",
      error: "Missing id",
      log: "Missing id",
      stack: ""
    });
    return;
  }

  if (!fs.existsSync(filePath)) {
    const errorPayload = {
      id,
      filename,
      error: "Arquivo nao encontrado",
      log: "Arquivo nao encontrado",
      stack: ""
    };
    sendError(channel, { queue: "Validando", ...errorPayload });
    await setStatus(id, "Erro");
    return;
  }

  const nextQueue = NEXT_QUEUE["Validando"];
  channel.sendToQueue(nextQueue, Buffer.from(JSON.stringify(payload)), {
    persistent: true
  });
  await setStatus(id, nextQueue);
});
