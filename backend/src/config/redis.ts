import { Redis } from "ioredis";

const clients = new Set<Redis>();

export function createRedisConnection(name: string, worker = false) {
  const url = process.env.REDIS_URL;
  if (!url) throw new Error("REDIS_URL is required.");
  const client = new Redis(url, {
    lazyConnect: true,
    connectTimeout: 2000,
    commandTimeout: worker ? undefined : 3000,
    maxRetriesPerRequest: worker ? null : 1,
    retryStrategy: attempt => Math.min(attempt * 200, 3000),
  });
  clients.add(client);
  client.on("error", error => console.error("Redis connection error", name, error.name));
  return client;
}

let primary: Redis | undefined;
export function getBullMqConnection() {
  primary ??= createRedisConnection("commands");
  return primary;
}

export async function ensureRedisServer() {
  const status = await getBullMqConnection().ping();
  if (status !== "PONG") throw new Error("Redis is unavailable");
}

export async function stopRedis() {
  for (const client of clients) client.disconnect();
  clients.clear();
  primary = undefined;
}
