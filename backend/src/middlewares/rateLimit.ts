import type { Request, Response, NextFunction } from "express";
import { createHash } from "node:crypto";
import { getBullMqConnection } from "../config/redis.js";

export async function withinQuota(scope: string, identity: string, limit: number, seconds: number) {
  const identityHash = createHash("sha256").update(identity).digest("hex");
  const key = "quota:" + scope + ":" + identityHash + ":" + Math.floor(Date.now() / (seconds * 1000));
  const count = await getBullMqConnection().eval(
    "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return count",
    1, key, seconds,
  );
  return typeof count === "number" && count <= limit;
}

export function rateLimit(scope: string, limit: number, seconds = 60) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (await withinQuota(scope, req.userId || req.ip || "unknown", limit, seconds)) return next();
      res.set("Retry-After", String(seconds)).status(429).json({ message: "Too many requests. Try again shortly." });
    } catch (error) {
      next(error);
    }
  };
}
