import { createRedisConnection } from "../../config/redis.js";
import type { Redis } from "ioredis";

export type MessageHandler<T = any> = (data: T, channel: string) => void | Promise<void>;

class RedisSubscriber {
  private client: Redis | null = null;
  private handlers: Map<string, Set<MessageHandler>> = new Map();

  private getClient(): Redis {
    if (!this.client) {
      this.client = createRedisConnection("subscriber");
      this.client.on("message", (channel, message) => {
        const channelHandlers = this.handlers.get(channel);
        if (!channelHandlers || channelHandlers.size === 0) return;

        let parsed: any = message;
        try {
          parsed = JSON.parse(message);
        } catch {
          // payload was not json, use raw string
        }

        for (const handler of channelHandlers) {
          try {
            handler(parsed, channel);
          } catch (err) {
            console.error(`[RedisSubscriber] Handler error for ${channel}:`, err);
          }
        }
      });
    }
    return this.client;
  }

  public async subscribe<T = any>(channel: string, handler: MessageHandler<T>): Promise<void> {
    const client = this.getClient();
    if (!this.handlers.has(channel)) {
      this.handlers.set(channel, new Set());
      await client.subscribe(channel);
    }
    this.handlers.get(channel)!.add(handler as MessageHandler);
  }

}

export const subscriber = new RedisSubscriber();
