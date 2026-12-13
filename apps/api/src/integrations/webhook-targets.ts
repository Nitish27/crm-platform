import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { webhookTargetKeySchema } from '@crm/contracts';
import { z } from 'zod';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';

const targetSchema = z.strictObject({
  organizationId: z.uuid(),
  key: webhookTargetKeySchema,
  label: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[^\p{Cc}]+$/u),
  url: z.url(),
  secret: z.string().regex(/^[a-f0-9]{64}$/),
});
export type WebhookTarget = z.infer<typeof targetSchema> & {
  hash: string;
  local: boolean;
};
@Injectable()
export class WebhookTargets {
  private readonly targets = new Map<string, WebhookTarget>();
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    try {
      for (const entry of z
        .array(targetSchema)
        .max(100)
        .parse(JSON.parse(config.WEBHOOK_TARGETS))) {
        const url = new URL(entry.url);
        const local =
          config.NODE_ENV !== 'production' &&
          url.protocol === 'http:' &&
          url.hostname === '127.0.0.1';
        const key = entry.organizationId + '/' + entry.key;
        if (
          (!local && url.protocol !== 'https:') ||
          url.username ||
          url.password ||
          url.hash ||
          this.targets.has(key)
        )
          throw new Error('Invalid webhook endpoint');
        this.targets.set(key, {
          ...entry,
          url: url.href,
          local,
          hash: createHash('sha256').update(url.href).digest('hex'),
        });
      }
    } catch {
      throw new Error('Invalid environment field: WEBHOOK_TARGETS');
    }
  }
  get(organizationId: string, key: string) {
    return this.targets.get(organizationId + '/' + key);
  }
  list(organizationId: string) {
    return [...this.targets.values()]
      .filter((entry) => entry.organizationId === organizationId)
      .map(({ key, label }) => ({ key, label }));
  }
}
