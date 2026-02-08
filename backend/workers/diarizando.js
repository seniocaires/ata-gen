const fs = require("fs");
const path = require("path");
const axios = require("axios");
const FormData = require("form-data");
const { startConsumer, sendError } = require("./worker-base");
const { NEXT_QUEUE } = require("../lib/queues");
const { setStatus } = require("../lib/status-store");
const { uploadDir } = require("../lib/paths");

startConsumer("Diarizando", async ({ payload, channel }) => {
  const id = payload.id;
  if (!id) {
    sendError(channel, {
      queue: "Diarizando",
      error: "Missing id",
      log: "Missing id",
      stack: ""
    });
    return;
  }

  const audioFilename = payload.audioFilename || `${id}.mp3`;
  const inputPath = path.join(uploadDir, audioFilename);
  const outputPath = path.join(uploadDir, `${id}.diarized.json`);
  const apiUrl = process.env.WHISPER_API_URL || "http://localhost:8000";

  if (!fs.existsSync(inputPath)) {
    sendError(channel, {
      queue: "Diarizando",
      id,
      audioFilename,
      error: "Arquivo nao encontrado",
      log: "Arquivo nao encontrado",
      stack: ""
    });
    await setStatus(id, "Erro");
    return;
  }

  const form = new FormData();
  form.append("file", fs.createReadStream(inputPath), {
    filename: audioFilename
  });
  form.append("model", "large");
  form.append("compute_type", "float16");
  form.append("diarize", "true");

  try {
    const response = await axios.post(`${apiUrl}/transcribe`, form, {
      headers: form.getHeaders(),
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
      responseType: "stream",
      timeout: 7200000
    });

    await new Promise((resolve, reject) => {
      const writer = fs.createWriteStream(outputPath);
      response.data.pipe(writer);
      writer.on("finish", resolve);
      writer.on("error", reject);
    });
  } catch (error) {
    const errorMessage = error?.message || "Falha ao diarizar audio";
    const errorStack = error?.stack || "";
    sendError(channel, {
      queue: "Diarizando",
      id,
      error: "Falha ao diarizar audio",
      log: errorMessage,
      stack: errorStack
    });
    await setStatus(id, "Erro");
    return;
  }

  const nextQueue = NEXT_QUEUE["Diarizando"];
  const nextPayload = {
    ...payload,
    diarizedFilename: `${id}.diarized.json`
  };
  channel.sendToQueue(nextQueue, Buffer.from(JSON.stringify(nextPayload)), {
    persistent: true
  });
  await setStatus(id, nextQueue);
});
