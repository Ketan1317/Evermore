import { createRedisConnection } from "../../config/redis.js";
import type { Redis } from "ioredis";

export const CHANNELS = {
  EXECUTION_COMPLETED: "execution:completed",
  BATTLE_EVENTS: "battle:events",
} as const;

class RedisPublisher {
  private client: Redis | null = null;

  private getClient(): Redis {
    if (!this.client) {
      this.client = createRedisConnection("publisher");
    }
    return this.client;
  }

  public async publish<T = any>(channel: string, message: T): Promise<number> {
    try {
      const payload = typeof message === "string" ? message : JSON.stringify(message);
      return await this.getClient().publish(channel, payload);
    } catch (error) {
      console.error(`[RedisPublisher] Failed to publish to ${channel}:`, error);
      return 0;
    }
  }

  public async close(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
    }
  }
}

export const publisher = new RedisPublisher();
