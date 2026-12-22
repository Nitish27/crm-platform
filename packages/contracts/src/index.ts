import { z } from 'zod';

export * from './auth';
export * from './organizations';
export * from './authorization';
export * from './collaboration';
export * from './settings';
export * from './settings-errors';
export * from './notifications';
export * from './home';
export * from './audit';
export * from './crm';
export * from './leads';
export * from './activity-outcomes';
export * from './lead-scoring';
export * from './crm-errors';

export const livenessSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.iso.datetime(),
});

export const readinessSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  timestamp: z.iso.datetime(),
  dependencies: z.object({
    database: z.enum(['up', 'down']),
    redis: z.enum(['up', 'down']),
  }),
});

export type Liveness = z.infer<typeof livenessSchema>;
export type Readiness = z.infer<typeof readinessSchema>;

export * from './deals';
export * from './activities';
export * from './conversation-summary';
export * from './meeting-intelligence';
export * from './directory';
export * from './sales';
export * from './sales-recommendations';
export * from './deal-risk';
export * from './today';
export * from './dashboard';
export * from './natural-search';
export * from './workflows';
export * from './reporting';
export * from './crm-assistant';
export * from './integrations';
export * from './billing';
export * from './platform';
export * from './platform-errors';

export * from './mcp';
