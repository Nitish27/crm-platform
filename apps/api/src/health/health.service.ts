import { Inject, Injectable } from '@nestjs/common';
import type { Liveness, Readiness } from '@crm/contracts';
import { DatabaseService } from '../infrastructure/database.service.js';
import { RedisService } from '../infrastructure/redis.service.js';

@Injectable()
export class HealthService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  liveness(): Liveness {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  async readiness(): Promise<Readiness> {
    const checks = await Promise.allSettled([
      this.database.check(),
      this.redis.check(),
    ]);
    const up = (result: PromiseSettledResult<boolean> | undefined) =>
      result?.status === 'fulfilled' && result.value;
    const database = up(checks[0]) ? 'up' : 'down';
    const redis = up(checks[1]) ? 'up' : 'down';
    return {
      status: database === 'up' && redis === 'up' ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      dependencies: { database, redis },
    };
  }
}
