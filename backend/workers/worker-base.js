const amqplib = require("amqplib");
require("dotenv").config();
const { QUEUES } = require("../lib/queues");
const { connectRedis } = require("../lib/status-store");

let rabbitChannel = null;
let rabbitConnection = null;
let reconnectTimer = null;

const connectRabbit = async (onReady) => {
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

    if (onReady) {
      await onReady(channel);
    }

    connection.on("close", () => {
      rabbitChannel = null;
      rabbitConnection = null;
      scheduleReconnect(onReady);
    });

    connection.on("error", (err) => {
      console.error("RabbitMQ connection error:", err.message);
    });
  } catch (error) {
    rabbitChannel = null;
    rabbitConnection = null;
    console.error("Failed to connect to RabbitMQ:", error.message);
    scheduleReconnect(onReady);
  }
};

const scheduleReconnect = (onReady) => {
  if (reconnectTimer) return;
  reconnectTimer = setInterval(async () => {
    if (rabbitChannel) {
      clearInterval(reconnectTimer);
      reconnectTimer = null;
      return;
    }
    await connectRabbit(onReady);
  }, 3000);
};

const buildErrorPayload = ({ queue, id, error, log, stack, extra }) => ({
  queue,
  id,
  error,
  log,
  stack,
  at: new Date().toISOString(),
  ...(extra || {})
});

const sendError = (channel, data) => {
  channel.sendToQueue(
    "Erro",
    Buffer.from(JSON.stringify(buildErrorPayload(data))),
    { persistent: true }
  );
};

const startConsumer = async (queueName, handler) => {
  await connectRedis();
  await connectRabbit(async (channel) => {
    await channel.consume(queueName, async (msg) => {
      if (!msg) return;
      const raw = msg.content.toString();
      let payload = null;
      try {
        payload = JSON.parse(raw);
      } catch (error) {
        console.error(`[${queueName}] invalid payload`);
        const errorMessage = error?.message || "Invalid payload";
        const errorStack = error?.stack || "";
        sendError(channel, {
          queue: queueName,
          error: "Invalid payload",
          log: errorMessage,
          stack: errorStack,
          extra: { raw }
        });
        channel.ack(msg);
        return;
      }

      const id = payload.id || "unknown";
      console.log(`[${queueName}] received id=${id}`);

      try {
        await handler({ payload, channel });
        channel.ack(msg);
        console.log(`[${queueName}] ack id=${id}`);
      } catch (error) {
        console.error(`[${queueName}] error id=${id}:`, error.message);
        channel.nack(msg, false, true);
      }
    });
  });
};

module.exports = {
  startConsumer,
  sendError,
  buildErrorPayload
};
