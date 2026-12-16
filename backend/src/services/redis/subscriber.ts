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

  public async unsubscribe(channel: string, handler?: MessageHandler): Promise<void> {
    if (!this.handlers.has(channel)) return;

    if (handler) {
      this.handlers.get(channel)!.delete(handler);
      if (this.handlers.get(channel)!.size === 0) {
        this.handlers.delete(channel);
        if (this.client) await this.client.unsubscribe(channel);
      }
    } else {
      this.handlers.delete(channel);
      if (this.client) await this.client.unsubscribe(channel);
    }
  }

  public async close(): Promise<void> {
    if (this.client) {
      await this.client.quit();
      this.client = null;
      this.handlers.clear();
    }
  }
}

export const subscriber = new RedisSubscriber();
