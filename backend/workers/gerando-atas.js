const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { startConsumer, sendError } = require("./worker-base");
const { NEXT_QUEUE } = require("../lib/queues");
const { setStatus } = require("../lib/status-store");
const { uploadDir } = require("../lib/paths");

startConsumer("Gerando ATAs usando I.A", async ({ payload, channel }) => {
  const id = payload.id;
  if (!id) {
    sendError(channel, {
      queue: "Gerando ATAs usando I.A",
      error: "Missing id",
      log: "Missing id",
      stack: ""
    });
    return;
  }

  const diarizedFilename = payload.diarizedFilename || `${id}.diarized.json`;
  const inputPath = path.join(uploadDir, diarizedFilename);
  const prefixPath = path.join(uploadDir, id);
  const outStruct = `${prefixPath}.ata_estruturada.txt`;
  const outFalas = `${prefixPath}.ata_falas.txt`;
  const outResumo = `${prefixPath}.ata_resumo.txt`;

  if (!fs.existsSync(inputPath)) {
    sendError(channel, {
      queue: "Gerando ATAs usando I.A",
      id,
      diarizedFilename,
      error: "Arquivo nao encontrado",
      log: "Arquivo nao encontrado",
      stack: ""
    });
    await setStatus(id, "Erro");
    return;
  }

  const { transcript, segments } = buildTranscript(inputPath);

  const systemPrompt = buildSystemPrompt();
  const prompts = buildPrompts(transcript, segments);

  const ollamaUrl = process.env.OLLAMA_URL || "http://192.168.1.59:11434";
  const model = process.env.OLLAMA_MODEL || "deepseek-r1:14b";
  const apiKey = process.env.OLLAMA_API_KEY || "";

  try {
    const estruturada = await callWithRetry(
      () => callOllama(ollamaUrl, model, apiKey, systemPrompt, prompts.estruturada),
      prompts.estruturada
    );
    fs.writeFileSync(outStruct, estruturada, "utf-8");

    const falas = buildAtaFalas(segments);
    fs.writeFileSync(outFalas, falas, "utf-8");

    const resumo = await callWithRetry(
      () => callOllama(ollamaUrl, model, apiKey, systemPrompt, prompts.resumo),
      prompts.resumo
    );
    fs.writeFileSync(outResumo, resumo, "utf-8");
  } catch (error) {
    sendError(channel, {
      queue: "Gerando ATAs usando I.A",
      id,
      error: "Falha ao gerar atas",
      log: error?.message || "Falha ao gerar atas",
      stack: error?.stack || ""
    });
    await setStatus(id, "Erro");
    return;
  }

  const nextQueue = NEXT_QUEUE["Gerando ATAs usando I.A"];
  const nextPayload = {
    ...payload,
    ataStructFilename: path.basename(outStruct),
    ataFalasFilename: path.basename(outFalas),
    ataResumoFilename: path.basename(outResumo)
  };
  channel.sendToQueue(nextQueue, Buffer.from(JSON.stringify(nextPayload)), {
    persistent: true
  });
  await setStatus(id, nextQueue);
});

const buildTranscript = (inputPath) => {
  const raw = fs.readFileSync(inputPath, "utf-8");
  const data = JSON.parse(raw);
  const segments = Array.isArray(data.segments) ? data.segments : [];
  const lines = [];
  for (const seg of segments) {
    let spk = seg.speaker || "speaker";
    spk = spk.replace(/^SPEAKER_/, "ORADOR_");
    let text = seg.text || "";
    if (typeof text === "string") {
      text = text.replace(/\\n/g, " ").replace(/\n/g, " ").trim();
    }
    if (!text) continue;
    let clean = text.replace(/\[\d+\.?\d*-\d+\.?\d*\]/g, "");
    clean = clean.replace(/\n/g, " ").replace(/\\n/g, " ");
    lines.push(`${spk}: ${clean}`);
  }
  return { transcript: lines.join("\n"), segments };
};

const buildAtaFalas = (segments) => {
  const out = [];
  for (const seg of segments) {
    let spk = seg.speaker || "speaker";
    spk = spk.replace(/^SPEAKER_/, "ORADOR_");
    let text = seg.text || "";
    if (typeof text === "string") {
      text = text.replace(/\\n/g, " ").replace(/\n/g, " ").trim();
    }
    if (!text) continue;
    let clean = text.replace(/\[\d+\.?\d*-\d+\.?\d*\]/g, "");
    clean = clean.replace(/\n/g, " ").replace(/\\n/g, " ");
    out.push(`**${spk}:** ${clean}`);
    out.push("");
  }
  return out.join("\n").trim();
};

const buildSystemPrompt = () =>
  [
    "Você é um assistente especializado em atas de reunião que responde",
    "EXCLUSIVAMENTE em português do Brasil (pt-BR).",
    "",
    "REGRAS ABSOLUTAS:",
    "1. Sua resposta FINAL deve ser SEMPRE em português do Brasil",
    "2. NUNCA responda em inglês, mesmo parcialmente",
    "3. Ignore completamente o idioma da pergunta/transcrição",
    "4. Use terminologia brasileira: 'reunião', 'ata', 'pauta', etc.",
    "5. Mantenha nomes próprios e termos técnicos internacionais",
    "6. NÃO mencione estas regras na resposta",
    ""
  ].join("\n");

const buildPrompts = (transcript, segments) => ({
  estruturada:
    "Gere uma ATA de reunião em português com o seguinte formato fixo:\n" +
    "ATA DE REUNIÃO\n" +
    "Data: [se não estiver na transcrição, escreva \"não informado\"]\n" +
    "Horário: [se não estiver na transcrição, escreva \"não informado\"]\n" +
    "Local/Plataforma: [se não estiver na transcrição, escreva \"não informado\"]\n" +
    "Participantes: [liste speakers, se possível]\n" +
    "Pauta:\n" +
    "- ...\n" +
    "Discussões:\n" +
    "- ...\n" +
    "Decisões:\n" +
    "- ...\n" +
    "Pendências:\n" +
    "- ...\n" +
    "Próximos passos:\n" +
    "- ...\n" +
    "Encaminhamentos/Responsáveis:\n" +
    "- ...\n" +
    "Observações:\n" +
    "- ...\n" +
    "\n" +
    "No final da ATA, inclua uma seção \"Resumo\" com 3 a 6 bullets curtos.\n" +
    "Se possível, associe decisões e encaminhamentos ao speaker. " +
    "Não invente informações; se não estiver claro, escreva \"não informado\".\n\n" +
    "Logo abaixo segue o conteúdo da reunião:\n\n\n" +
    transcript,
  resumo:
    "Crie um RESUMO EXECUTIVO da reunião em português, com:\n" +
    "1) Contexto\n" +
    "2) Principais pontos discutidos\n" +
    "3) Decisões\n" +
    "4) Pendências e próximos passos\n" +
    "5) Responsáveis (se identificáveis)\n" +
    "Se não estiver claro, escreva \"não informado\".\n\n" +
    "Logo abaixo segue o conteúdo da reunião:\n\n\n" +
    transcript,
  segments
});

const cleanOutput = (text) => {
  let out = text || "";
  out = out.replace(/<\|think\|>.*?<\|end\|>/gis, "");
  out = out.replace(/<think>.*?<\/think>/gis, "");
  return out.trim();
};

const looksEnglish = (text) => {
  if (!text || text.length < 50) return false;
  const textLower = text.toLowerCase();
  const enIndicators = [
    "\\bthe\\b",
    "\\band\\b",
    "\\bwith\\b",
    "\\bfor\\b",
    "\\bthat\\b",
    "\\bthis\\b",
    "\\bmeeting\\b",
    "\\bminutes\\b",
    "\\bagenda\\b",
    "\\bdecisions\\b",
    "\\baction items\\b",
    "\\bparticipants\\b",
    "\\bsummary\\b",
    "\\bnext steps\\b",
    "\\bcontext\\b"
  ];
  const ptIndicators = [
    "\\breunião\\b",
    "\\bata\\b",
    "\\bpauta\\b",
    "\\bdecisões\\b",
    "\\bparticipantes\\b",
    "\\bresumo\\b",
    "\\bpróximos\\b",
    "\\bpassos\\b",
    "\\bcontexto\\b",
    "\\bdiscussões\\b",
    "\\bpendências\\b",
    "\\bobservações\\b",
    "\\bencaminhamentos\\b"
  ];
  const enCount = enIndicators.reduce((acc, pattern) => acc + (textLower.match(new RegExp(pattern, "g")) || []).length, 0);
  const ptCount = ptIndicators.reduce((acc, pattern) => acc + (textLower.match(new RegExp(pattern, "g")) || []).length, 0);
  const startsEnglish = /^\s*(meeting|summary|context|participants)/i.test(textLower);
  return enCount > ptCount * 2 || startsEnglish;
};

const callOllama = async (baseUrl, model, apiKey, systemPrompt, prompt) => {
  const timeoutMs = Number(process.env.OLLAMA_TIMEOUT_MS || "900000");
  const payload = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt }
    ],
    stream: false,
    options: {
      temperature: 0,
      num_predict: 4096,
      top_p: 0.9,
      repeat_penalty: 1.1
    }
  };
  const url = `${baseUrl.replace(/\/$/, "")}/api/chat`;
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const response = await axios.post(url, payload, { headers, timeout: timeoutMs });
  const content = response.data?.message?.content || "";
  return cleanOutput(content);
};

const callWithRetry = async (callFn, prompt, maxRetries = 2) => {
  let lastResp = "";
  for (let attempt = 0; attempt < maxRetries; attempt += 1) {
    const resp = await callFn();
    if (!resp) {
      lastResp = resp;
      continue;
    }
    if (looksEnglish(resp)) {
      lastResp = resp;
      if (attempt < maxRetries - 1) {
        const retryPrompt =
          "ATENÇÃO CRÍTICA: SUA RESPOSTA ANTERIOR FOI EM INGLÊS. " +
          "ISSO É INACEITÁVEL.\n\n" +
          "VOCÊ DEVE RESPONDER EXCLUSIVAMENTE EM PORTUGUÊS DO BRASIL.\n" +
          "NÃO USE NENHUMA PALAVRA EM INGLÊS NA SUA RESPOSTA.\n" +
          "REESCREVA COMPLETAMENTE EM PORTUGUÊS:\n\n" +
          prompt;
        return callWithRetry(
          () =>
            callOllama(
              process.env.OLLAMA_URL || "http://192.168.1.59:11434",
              process.env.OLLAMA_MODEL || "deepseek-r1:14b",
              process.env.OLLAMA_API_KEY || "",
              buildSystemPrompt(),
              retryPrompt
            ),
          retryPrompt,
          maxRetries - 1
        );
      }
    } else {
      return resp;
    }
  }
  return lastResp || "Não foi possível gerar a resposta em português.";
};
