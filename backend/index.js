const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const cors = require("cors");
const amqplib = require("amqplib");
require("dotenv").config();
const { QUEUES } = require("./lib/queues");
const { uploadDir, ensureUploadDir } = require("./lib/paths");
const {
  connectRedis,
  ensureReady,
  setStatus,
  getStatus,
  getHistory,
  listStatuses,
  getError
} = require("./lib/status-store");

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

ensureUploadDir();

let rabbitChannel = null;
let rabbitConnection = null;
let reconnectTimer = null;

const connectRabbit = async () => {
  const rabbitUrl = process.env.RABBITMQ_URL || "amqp://localhost:5672";
  try {
    const connection = await amqplib.connect(rabbitUrl);
    const channel = await connection.createChannel();
    await channel.prefetch(1);
    for (const queue of QUEUES) {
      await channel.assertQueue(queue, { durable: true });
    }
    rabbitConnection = connection;
    rabbitChannel = channel;
    console.log("Connected to RabbitMQ");

    connection.on("close", () => {
      rabbitChannel = null;
      rabbitConnection = null;
      scheduleReconnect();
    });

    connection.on("error", (err) => {
      console.error("RabbitMQ connection error:", err.message);
    });
  } catch (error) {
    rabbitChannel = null;
    rabbitConnection = null;
    console.error("Failed to connect to RabbitMQ:", error.message);
    scheduleReconnect();
  }
};

const scheduleReconnect = () => {
  if (reconnectTimer) return;
  reconnectTimer = setInterval(async () => {
    if (rabbitChannel) {
      clearInterval(reconnectTimer);
      reconnectTimer = null;
      return;
    }
    await connectRabbit();
  }, 3000);
};

connectRedis();
connectRabbit();

process.on("SIGINT", async () => {
  try {
    if (rabbitChannel) {
      await rabbitChannel.close();
    }
    if (rabbitConnection) {
      await rabbitConnection.close();
    }
  } finally {
    process.exit(0);
  }
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${crypto.randomUUID()}.mp4`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const isMp4 = file.mimetype === "video/mp4" || file.originalname.toLowerCase().endsWith(".mp4");
    if (!isMp4) {
      return cb(new Error("Only .mp4 files are allowed"));
    }
    cb(null, true);
  }
});

app.get("/", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/queues", (req, res) => {
  res.json({ queues: QUEUES });
});

app.post("/upload", upload.single("video"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }
  if (!rabbitChannel) {
    return res.status(503).json({ error: "RabbitMQ not connected" });
  }
  try {
    ensureReady();
  } catch (error) {
    return res.status(503).json({ error: "Redis not connected" });
  }

  const id = path.parse(req.file.filename).name;
  const payload = {
    id,
    filename: req.file.filename,
    originalName: req.file.originalname
  };

  try {
    rabbitChannel.sendToQueue(
      "Validando",
      Buffer.from(JSON.stringify(payload)),
      { persistent: true }
    );
    await setStatus(id, "Validando");
  } catch (error) {
    try {
      await setStatus(id, "Erro");
    } catch (redisError) {
      console.error("Failed to set status in Redis:", redisError.message);
    }
    return res.status(500).json({ error: "Failed to enqueue job" });
  }

  res.json({
    id,
    status: "Validando",
    filename: req.file.filename,
    originalName: req.file.originalname
  });
});

app.get("/status/:id", async (req, res) => {
  const { id } = req.params;
  try {
    ensureReady();
  } catch (error) {
    return res.status(503).json({ error: "Redis not connected" });
  }
  const status = await getStatus(id);
  if (!status) {
    return res.status(404).json({ error: "Not found" });
  }
  if (status === "Erro") {
    const errorPayload = await getError(id);
    return res.json({ id, status, error: errorPayload });
  }
  res.json({ id, status });
});

app.get("/status/:id/history", async (req, res) => {
  const { id } = req.params;
  try {
    ensureReady();
  } catch (error) {
    return res.status(503).json({ error: "Redis not connected" });
  }
  const history = await getHistory(id);
  if (!history) {
    return res.status(404).json({ error: "Not found" });
  }
  res.json({
    id,
    history
  });
});

app.get("/status/:id/error", async (req, res) => {
  const { id } = req.params;
  try {
    ensureReady();
  } catch (error) {
    return res.status(503).json({ error: "Redis not connected" });
  }
  const errorPayload = await getError(id);
  if (!errorPayload) {
    return res.status(404).json({ error: "Not found" });
  }
  res.json({ id, error: errorPayload });
});

app.get("/statuses", async (req, res) => {
  try {
    ensureReady();
  } catch (error) {
    return res.status(503).json({ error: "Redis not connected" });
  }
  const statuses = await listStatuses();
  res.json({ statuses });
});

app.get("/download/:id/:type", (req, res) => {
  const { id, type } = req.params;
  const map = {
    estruturada: `${id}.ata_estruturada.docx`,
    falas: `${id}.ata_falas.docx`,
    resumo: `${id}.ata_resumo.docx`
  };
  const filename = map[type];
  if (!filename) {
    return res.status(400).json({ error: "Invalid type" });
  }
  const filePath = path.join(uploadDir, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File not found" });
  }
  res.download(filePath, filename);
});

app.post("/status/:id", async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  if (!status || !QUEUES.includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }
  try {
    ensureReady();
  } catch (error) {
    return res.status(503).json({ error: "Redis not connected" });
  }
  const currentStatus = await getStatus(id);
  if (!currentStatus) {
    return res.status(404).json({ error: "Not found" });
  }

  const currentIndex = QUEUES.indexOf(currentStatus);
  const nextIndex = QUEUES.indexOf(status);
  const isError = status === "Erro";
  const isForward = nextIndex >= 0 && nextIndex > currentIndex;

  if (!isError && !isForward) {
    return res.status(400).json({ error: "Invalid status transition" });
  }

  await setStatus(id, status);
  res.json({ id, status });
});

app.use((err, req, res, next) => {
  if (err) {
    return res.status(400).json({ error: err.message });
  }
  next();
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
