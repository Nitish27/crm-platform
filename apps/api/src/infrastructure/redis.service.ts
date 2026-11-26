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
    return (await this.client.ping()) === 'PONG';
  }

  onModuleDestroy(): void {
    this.client.disconnect();
  }
}
