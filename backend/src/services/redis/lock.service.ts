import { randomUUID } from "node:crypto";
import { getBullMqConnection } from "../../config/redis.js";

export interface LockHolder {
  userId: string;
  username: string;
  lockedAt: number;
}

export const workspaceLockService = {
  async acquireLock(roomId: string, user: { userId: string; username: string }, ttlMs = 30_000) {
    const holder: LockHolder = { ...user, lockedAt: Date.now() };
    const lease = JSON.stringify({ id: randomUUID(), holder });
    const redis = getBullMqConnection();
    const key = "workspace:lock:" + roomId;
    const acquired = await redis.set(key, lease, "PX", ttlMs, "NX");
    if (acquired === "OK") return { acquired: true as const, holder, lease };
    return { acquired: false as const, holder: (await this.getLockStatus(roomId)).holder };
  },

  async renewLock(roomId: string, lease: string) {
    return await getBullMqConnection().eval(
      "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('PEXPIRE', KEYS[1], 30000) end return 0",
      1, "workspace:lock:" + roomId, lease,
    ) === 1;
  },

  async releaseLock(roomId: string, lease: string) {
    await getBullMqConnection().eval(
      "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0",
      1, "workspace:lock:" + roomId, lease,
    );
  },

  async getLockStatus(roomId: string): Promise<{ isLocked: boolean; holder?: LockHolder }> {
    const lease = await getBullMqConnection().get("workspace:lock:" + roomId);
    if (!lease) return { isLocked: false };
    const { holder } = JSON.parse(lease) as { holder: LockHolder };
    return { isLocked: true, holder };
  },
};

