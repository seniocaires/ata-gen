const { createClient } = require("redis");

const statusKey = (id) => `status:${id}`;
const historyKey = (id) => `status_history:${id}`;
const errorKey = (id) => `status_error:${id}`;
const statusTtlSeconds = Number(process.env.STATUS_TTL_SECONDS || "604800");

let redisClient = null;
let redisReady = false;
let reconnectTimer = null;

const connectRedis = async () => {
  const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
  try {
    redisClient = createClient({ url: redisUrl });
    redisClient.on("error", (err) => {
      redisReady = false;
      console.error("Redis error:", err.message);
    });
    redisClient.on("ready", () => {
      redisReady = true;
      console.log("Connected to Redis");
    });
    await redisClient.connect();
  } catch (error) {
    redisReady = false;
    console.error("Failed to connect to Redis:", error.message);
    scheduleReconnect();
  }
};

const scheduleReconnect = () => {
  if (reconnectTimer) return;
  reconnectTimer = setInterval(async () => {
    if (redisReady) {
      clearInterval(reconnectTimer);
      reconnectTimer = null;
      return;
    }
    await connectRedis();
  }, 3000);
};

const ensureReady = () => {
  if (!redisReady || !redisClient) {
    throw new Error("Redis not connected");
  }
};

const setStatus = async (id, status) => {
  ensureReady();
  const payload = JSON.stringify({
    status,
    at: new Date().toISOString()
  });
  await redisClient.set(statusKey(id), status, { EX: statusTtlSeconds });
  await redisClient.rPush(historyKey(id), payload);
  await redisClient.expire(historyKey(id), statusTtlSeconds);
};

const getStatus = async (id) => {
  ensureReady();
  return redisClient.get(statusKey(id));
};

const getHistory = async (id) => {
  ensureReady();
  const entries = await redisClient.lRange(historyKey(id), 0, -1);
  if (!entries.length) return null;
  return entries.map((item) => {
    try {
      return JSON.parse(item);
    } catch {
      return { status: item };
    }
  });
};

const listStatuses = async () => {
  ensureReady();
  const keys = [];
  let cursor = "0";
  do {
    const result = await redisClient.scan(cursor, {
      MATCH: "status:*",
      COUNT: 100
    });
    cursor = result.cursor;
    keys.push(...result.keys);
  } while (cursor !== "0");

  if (!keys.length) return [];

  const values = await redisClient.mGet(keys);
  return keys.map((key, index) => ({
    id: key.replace("status:", ""),
    status: values[index]
  }));
};

module.exports = {
  connectRedis,
  ensureReady,
  setStatus,
  getStatus,
  getHistory,
  listStatuses,
  errorKey,
  setError: async (id, errorPayload) => {
    ensureReady();
    await redisClient.set(errorKey(id), JSON.stringify(errorPayload), {
      EX: statusTtlSeconds
    });
  },
  getError: async (id) => {
    ensureReady();
    const raw = await redisClient.get(errorKey(id));
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return { error: raw };
    }
  }
};
