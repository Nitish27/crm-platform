import { Inject, Injectable } from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import { RedisService } from '../infrastructure/redis.service.js';
import { AuthError } from './auth-error.js';

@Injectable()
export class RateLimiter {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}
  async enforce(action: string, ip: string, email?: string): Promise<void> {
    const buckets = [
      { subject: `ip:${ip}`, max: action === 'login' ? 150 : 50 },
    ];
    if (email)
      buckets.push({
        subject: `account:${email}`,
        max:
          action === 'login' ? 10 : action.startsWith('invitation-') ? 20 : 5,
      });
    try {
      const results = await Promise.all(
        buckets.map(({ subject, max }) => {
          const key = createHmac(
            'sha256',
            Buffer.from(this.config.AUTH_SECRET, 'hex'),
          )
            .update(subject)
            .digest('hex');
          return this.redis.consume(
            `${this.config.AUTH_RATE_NAMESPACE}:${action}:${key}`,
            max,
            900,
          );
        }),
      );
      const denied = results.find((result) => !result.allowed);
      if (denied)
        throw new AuthError('RATE_LIMITED', undefined, denied.retryAfter);
    } catch (error) {
      if (error instanceof AuthError) throw error;
      throw new AuthError('SERVICE_UNAVAILABLE');
    }
  }
}
