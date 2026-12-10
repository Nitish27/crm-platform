import { platformRoleSchema } from '@crm/contracts';
import { z } from 'zod';
import { mcpEnvironment } from './mcp-environment.js';

const operatorDirectory = z
  .array(
    z.strictObject({
      userId: z.uuid().transform((id) => id.toLowerCase()),
      role: platformRoleSchema,
    }),
  )
  .max(50)
  .refine(
    (operators) =>
      new Set(operators.map(({ userId }) => userId)).size === operators.length,
  );

const platformOperators = z
  .string()
  .max(6000)
  .prefault('[]')
  .transform((value, context) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = null;
    }
    const result = operatorDirectory.safeParse(parsed);
    if (result.success) return result.data;
    context.addIssue({
      code: 'custom',
      message: 'Expected a JSON array of unique account IDs and platform roles',
    });
    return z.NEVER;
  });

const optionalModelId = z
  .string()
  .max(120)
  .regex(/^[A-Za-z0-9_.-]+$/)
  .optional();
const enabledAiWorkspaces = z
  .string()
  .max(2000)
  .prefault('')
  .transform((value) =>
    value.trim() ? value.split(',').map((id) => id.trim().toLowerCase()) : [],
  )
  .pipe(
    z
      .array(z.uuid())
      .max(50)
      .refine((ids) => new Set(ids).size === ids.length),
  );

const environmentSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    API_HOST: z.string().min(1).default('127.0.0.1'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4100),
    WEB_ORIGIN: z.url().refine((value) => {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) && value === url.origin;
    }, 'Must be an exact HTTP(S) origin without a trailing slash'),
    DATABASE_URL: z
      .url()
      .refine((value) =>
        ['postgres:', 'postgresql:'].includes(new URL(value).protocol),
      ),
    REDIS_URL: z
      .url()
      .refine((value) =>
        ['redis:', 'rediss:'].includes(new URL(value).protocol),
      ),
    AUTH_SECRET: z
      .string()
      .regex(
        /^[a-f0-9]{64}$/,
        'Must be 32 random bytes encoded as lowercase hex',
      ),
    AUTH_RATE_NAMESPACE: z
      .string()
      .regex(/^[a-zA-Z0-9:_-]{1,100}$/)
      .default('crm:auth'),
    SMTP_HOST: z.string().min(1).default('127.0.0.1'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(51025),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_FROM: z.email().default('accounts@crm.local'),
    PLATFORM_OPERATORS: platformOperators,
    ...mcpEnvironment,
    WEBHOOK_TARGETS: z.string().max(65_536).default('[]'),
    OPENAI_API_KEY: z
      .string()
      .min(12)
      .max(512)
      .regex(/^sk-[A-Za-z0-9_-]+$/)
      .optional(),
    AI_EMAIL_MODEL: optionalModelId,
    AI_EMAIL_WORKSPACES: enabledAiWorkspaces,
    AI_SUMMARY_MODEL: optionalModelId,
    AI_SUMMARY_WORKSPACES: enabledAiWorkspaces,
    AI_MEETING_MODEL: optionalModelId,
    AI_MEETING_WORKSPACES: enabledAiWorkspaces,
    AI_SALES_MODEL: optionalModelId,
    AI_SALES_WORKSPACES: enabledAiWorkspaces,
    AI_SEARCH_MODEL: optionalModelId,
    AI_SEARCH_WORKSPACES: enabledAiWorkspaces,
    AI_REPORT_MODEL: optionalModelId,
    AI_REPORT_WORKSPACES: enabledAiWorkspaces,
    AI_DEAL_RISK_MODEL: optionalModelId,
    AI_DEAL_RISK_WORKSPACES: enabledAiWorkspaces,
    AI_WORKFLOW_MODEL: optionalModelId,
    AI_WORKFLOW_WORKSPACES: enabledAiWorkspaces,
    AI_ASSISTANT_MODEL: optionalModelId,
    AI_ASSISTANT_WORKSPACES: enabledAiWorkspaces,
    STRIPE_SECRET_KEY: z
      .string()
      .regex(/^(?:sk|rk)_(?:test|live)_[A-Za-z0-9_]+$/)
      .optional(),
    STRIPE_WEBHOOK_SECRET: z
      .string()
      .regex(/^whsec_[A-Za-z0-9_]+$/)
      .optional(),
    STRIPE_PRO_MONTHLY_PRICE: z
      .string()
      .regex(/^price_[A-Za-z0-9_]+$/)
      .optional(),
    STRIPE_PRO_ANNUAL_PRICE: z
      .string()
      .regex(/^price_[A-Za-z0-9_]+$/)
      .optional(),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
  })
  .superRefine((config, context) => {
    const features = [
      ['AI_EMAIL_MODEL', config.AI_EMAIL_WORKSPACES],
      ['AI_SUMMARY_MODEL', config.AI_SUMMARY_WORKSPACES],
      ['AI_MEETING_MODEL', config.AI_MEETING_WORKSPACES],
      ['AI_SALES_MODEL', config.AI_SALES_WORKSPACES],
      ['AI_SEARCH_MODEL', config.AI_SEARCH_WORKSPACES],
      ['AI_REPORT_MODEL', config.AI_REPORT_WORKSPACES],
      ['AI_DEAL_RISK_MODEL', config.AI_DEAL_RISK_WORKSPACES],
      ['AI_WORKFLOW_MODEL', config.AI_WORKFLOW_WORKSPACES],
      ['AI_ASSISTANT_MODEL', config.AI_ASSISTANT_WORKSPACES],
    ] as const;
    if (
      config.OPENAI_API_KEY &&
      !config.AI_EMAIL_MODEL &&
      !config.AI_SUMMARY_MODEL &&
      !config.AI_MEETING_MODEL &&
      !config.AI_SALES_MODEL &&
      !config.AI_SEARCH_MODEL &&
      !config.AI_REPORT_MODEL &&
      !config.AI_DEAL_RISK_MODEL &&
      !config.AI_WORKFLOW_MODEL &&
      !config.AI_ASSISTANT_MODEL
    )
      context.addIssue({
        code: 'custom',
        path: ['OPENAI_API_KEY'],
        message: 'Configure at least one AI model',
      });
    for (const [modelField, workspaces] of features) {
      const model = config[modelField];
      if (
        (!config.OPENAI_API_KEY && model) ||
        (workspaces.length > 0 && !model)
      )
        context.addIssue({
          code: 'custom',
          path: [modelField],
          message:
            'Configure a server key and model together before enabling workspaces',
        });
    }

    const stripe = [
      config.STRIPE_SECRET_KEY,
      config.STRIPE_WEBHOOK_SECRET,
      config.STRIPE_PRO_MONTHLY_PRICE,
      config.STRIPE_PRO_ANNUAL_PRICE,
    ];
    if (
      stripe.some(Boolean) &&
      (!stripe.every(Boolean) ||
        config.STRIPE_PRO_MONTHLY_PRICE === config.STRIPE_PRO_ANNUAL_PRICE)
    )
      context.addIssue({
        code: 'custom',
        path: ['STRIPE_SECRET_KEY'],
        message:
          'Configure the key, webhook secret and two distinct prices together',
      });
    if (
      /^(?:sk|rk)_live_/.test(config.STRIPE_SECRET_KEY ?? '') &&
      config.NODE_ENV !== 'production'
    )
      context.addIssue({
        code: 'custom',
        path: ['STRIPE_SECRET_KEY'],
        message: 'Live payment keys require production mode',
      });
    if (Boolean(config.SMTP_USER) !== Boolean(config.SMTP_PASSWORD))
      context.addIssue({
        code: 'custom',
        path: ['SMTP_USER'],
        message: 'SMTP credentials must be supplied together',
      });
    if (config.NODE_ENV === 'production') {
      if (!config.WEB_ORIGIN.startsWith('https://'))
        context.addIssue({
          code: 'custom',
          path: ['WEB_ORIGIN'],
          message: 'HTTPS is required',
        });
      if (
        !config.SMTP_USER ||
        config.SMTP_HOST === '127.0.0.1' ||
        config.SMTP_PORT === 51025
      )
        context.addIssue({
          code: 'custom',
          path: ['SMTP_HOST'],
          message: 'Production SMTP configuration is required',
        });
    }
  });

export type AppConfig = z.infer<typeof environmentSchema>;
export const APP_CONFIG = Symbol('APP_CONFIG');

export function parseEnvironment(environment: NodeJS.ProcessEnv): AppConfig {
  const result = environmentSchema.safeParse(environment);
  if (!result.success) {
    const fields = [
      ...new Set(result.error.issues.map((issue) => issue.path.join('.'))),
    ];
    // Do not interpolate input values: URLs can contain credentials.
    throw new Error(`Invalid environment fields: ${fields.join(', ')}`);
  }
  return result.data;
}
