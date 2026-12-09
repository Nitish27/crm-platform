import { RateLimiter } from './rate-limit.js';
import type { AppConfig } from '../config/environment.js';
import type { RedisService } from '../infrastructure/redis.service.js';

describe('shared authentication throttling', () => {
  it('hashes bucket subjects and fails closed on exhausted or unavailable Redis', async () => {
    const keys: string[] = [];
    let allowed = true;
    let available = true;
    const redis = {
      consume: async (key: string) => {
        keys.push(key);
        if (!available) throw new Error('redis://private:secret@host');
        return { allowed, retryAfter: 42 };
      },
    } as unknown as RedisService;
    const config = {
      AUTH_SECRET: 'a'.repeat(64),
      AUTH_RATE_NAMESPACE: 'crm:test',
    } as AppConfig;
    const limiter = new RateLimiter(config, redis);
    await expect(
      limiter.enforce('login', '127.0.0.1', 'person@example.test'),
    ).resolves.toBeUndefined();
    expect(keys).toHaveLength(2);
    expect(keys.join('')).not.toMatch(/person|example|127\.0\.0\.1/);
    allowed = false;
    await expect(
      limiter.enforce('login', '127.0.0.1', 'person@example.test'),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfter: 42 });
    available = false;
    await expect(
      limiter.enforce('login', '127.0.0.1', 'person@example.test'),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  });
});
