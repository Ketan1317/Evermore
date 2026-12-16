import { createHash } from "node:crypto";
import { getBullMqConnection } from "../config/redis.js";

const revisionKey = "catalog:revision";

export async function catalogResult<T>(criteria: object, load: () => Promise<T>) {
  const redis = getBullMqConnection();
  let key: string;
  try {
    const version = await redis.get(revisionKey) ?? "0";
    const filter = createHash("sha256").update(JSON.stringify(criteria)).digest("hex");
    key = "catalog:" + version + ":" + filter;
    const cached = await redis.get(key);
    if (cached) return JSON.parse(cached) as T;
  } catch {
    return load();
  }
  const result = await load();
  await redis.set(key, JSON.stringify(result), "EX", 30).catch(() => {});
  return result;
}

export function invalidateCatalog() {
  return getBullMqConnection().incr(revisionKey).catch(() => {
    console.error("Catalog cache invalidation failed");
  });
}

