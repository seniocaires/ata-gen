const fs = require("fs");
const path = require("path");
const axios = require("axios");
const FormData = require("form-data");
const { startConsumer, sendError } = require("./worker-base");
const { NEXT_QUEUE } = require("../lib/queues");
const { setStatus } = require("../lib/status-store");
const { uploadDir } = require("../lib/paths");

startConsumer("Gerando .docx", async ({ payload, channel }) => {
  const id = payload.id;
  if (!id) {
    sendError(channel, {
      queue: "Gerando .docx",
      error: "Missing id",
      log: "Missing id",
      stack: ""
    });
    return;
  }

  const ataStruct = payload.ataStructFilename || `${id}.ata_estruturada.txt`;
  const ataFalas = payload.ataFalasFilename || `${id}.ata_falas.txt`;
  const ataResumo = payload.ataResumoFilename || `${id}.ata_resumo.txt`;
  const inputs = [ataStruct, ataFalas, ataResumo];
  const outputs = [
    `${id}.ata_estruturada.docx`,
    `${id}.ata_falas.docx`,
    `${id}.ata_resumo.docx`
  ];

  const convertUrl = process.env.CONVERT_SERVER_URL || "http://localhost:8003/convert";
  const referenceDoc = path.join(__dirname, "..", "..", "build", "modelo.docx");
  const hasReference = fs.existsSync(referenceDoc);

  try {
    for (let i = 0; i < inputs.length; i += 1) {
      const inputPath = path.join(uploadDir, inputs[i]);
      const outputPath = path.join(uploadDir, outputs[i]);

      if (!fs.existsSync(inputPath)) {
        sendError(channel, {
          queue: "Gerando .docx",
          id,
          error: "Arquivo nao encontrado",
          log: `Arquivo nao encontrado: ${inputs[i]}`,
          stack: ""
        });
        await setStatus(id, "Erro");
        return;
      }

      const form = new FormData();
      form.append("txt", fs.createReadStream(inputPath), {
        filename: inputs[i]
      });
      if (hasReference) {
        form.append("modelo", fs.createReadStream(referenceDoc), {
          filename: "modelo.docx"
        });
      }

      const response = await axios.post(convertUrl, form, {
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
    }
  } catch (error) {
    sendError(channel, {
      queue: "Gerando .docx",
      id,
      error: "Falha ao gerar DOCX",
      log: error?.message || "Falha ao gerar DOCX",
      stack: error?.stack || ""
    });
    await setStatus(id, "Erro");
    return;
  }

  const nextQueue = NEXT_QUEUE["Gerando .docx"];
  const nextPayload = {
    ...payload,
    docxStructFilename: outputs[0],
    docxFalasFilename: outputs[1],
    docxResumoFilename: outputs[2]
  };
  channel.sendToQueue(nextQueue, Buffer.from(JSON.stringify(nextPayload)), {
    persistent: true
  });
  await setStatus(id, nextQueue);
});
