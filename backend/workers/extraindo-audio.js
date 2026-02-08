const fs = require("fs");
const path = require("path");
const axios = require("axios");
const FormData = require("form-data");
const { startConsumer, sendError } = require("./worker-base");
const { NEXT_QUEUE } = require("../lib/queues");
const { setStatus } = require("../lib/status-store");
const { uploadDir } = require("../lib/paths");

startConsumer("Extraindo áudio", async ({ payload, channel }) => {
  const id = payload.id;
  if (!id) {
    sendError(channel, {
      queue: "Extraindo áudio",
      error: "Missing id",
      log: "Missing id",
      stack: ""
    });
    return;
  }

  const filename = payload.filename || `${id}.mp4`;
  const inputPath = path.join(uploadDir, filename);
  const outputPath = path.join(uploadDir, `${id}.mp3`);
  const serverUrl = process.env.AUDIO_SERVER_URL || "http://localhost:8002/convert";

  if (!fs.existsSync(inputPath)) {
    sendError(channel, {
      queue: "Extraindo áudio",
      id,
      filename,
      error: "Arquivo nao encontrado",
      log: "Arquivo nao encontrado",
      stack: ""
    });
    await setStatus(id, "Erro");
    return;
  }

  const form = new FormData();
  form.append("file", fs.createReadStream(inputPath), {
    filename
  });

  const response = await axios.post(serverUrl, form, {
    headers: form.getHeaders(),
    responseType: "stream",
    maxBodyLength: Infinity,
    maxContentLength: Infinity
  });

  await new Promise((resolve, reject) => {
    const writer = fs.createWriteStream(outputPath);
    response.data.pipe(writer);
    writer.on("finish", resolve);
    writer.on("error", reject);
  });

  const nextQueue = NEXT_QUEUE["Extraindo áudio"];
  const nextPayload = {
    ...payload,
    audioFilename: `${id}.mp3`
  };
  channel.sendToQueue(nextQueue, Buffer.from(JSON.stringify(nextPayload)), {
    persistent: true
  });
  await setStatus(id, nextQueue);
});
