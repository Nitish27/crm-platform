import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;
  private connecting: Promise<void> | undefined;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.client = new Redis(config.REDIS_URL, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      connectTimeout: 1500,
      commandTimeout: 2000,
      retryStrategy: () => null,
    });
    // Readiness reports safe states; never log errors containing connection URLs.
    this.client.on('error', () => {});
  }

  async check(): Promise<boolean> {
    await this.connect();
    return (await this.client.ping()) === 'PONG';
  }

  private async connect(): Promise<void> {
    if (this.client.status === 'wait' || this.client.status === 'end') {
      this.connecting = this.client.connect();
    }
    if (this.connecting) {
      try {
        await this.connecting;
      } finally {
        this.connecting = undefined;
      }
    }
  }

  async consume(
    key: string,
    limit: number,
    seconds: number,
  ): Promise<{ allowed: boolean; retryAfter: number }> {
    await this.connect();
    const result = await this.client.eval(
      `local n = redis.call('INCR', KEYS[1])
       if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
       return {n, redis.call('TTL', KEYS[1])}`,
      1,
      key,
      seconds,
    );
    if (
      !Array.isArray(result) ||
      typeof result[0] !== 'number' ||
      typeof result[1] !== 'number'
    )
      throw new Error('Invalid rate limiter result');
    return { allowed: result[0] <= limit, retryAfter: Math.max(1, result[1]) };
  }

  onModuleDestroy(): void {
    this.client.disconnect();
  }
}
