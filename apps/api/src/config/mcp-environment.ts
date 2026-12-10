import { z } from 'zod';

const httpsUrl = z
  .url()
  .max(512)
  .refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.hash &&
      !url.search &&
      /^[\x21-\x7e]+$/.test(value) &&
      !value.includes('"')
    );
  });
const oauth = z.strictObject({
  publicOrigin: httpsUrl.refine((value) => value === new URL(value).origin),
  issuer: httpsUrl,
  introspectionUrl: httpsUrl,
  clientId: z.string().min(1).max(250),
  clientSecret: z.string().min(1).max(1000),
});
const support = z.strictObject({
  organizationId: z.uuid().transform((value) => value.toLowerCase()),
  url: httpsUrl,
  bearerToken: z
    .string()
    .regex(/^[A-Za-z0-9._~+/-]+=*$/)
    .max(4096),
});

function optionalJson<T>(schema: z.ZodType<T>) {
  return z
    .string()
    .max(8192)
    .optional()
    .transform((value, context) => {
      if (!value) return undefined;
      try {
        const parsed = schema.safeParse(JSON.parse(value));
        if (parsed.success) return parsed.data;
      } catch {
        // Parse failures use the same redacted error as validation failures.
      }
      context.addIssue({
        code: 'custom',
        message: 'Invalid MCP configuration',
      });
      return z.NEVER;
    });
}

export const mcpEnvironment = {
  MCP_OAUTH: optionalJson(oauth),
  MCP_SUPPORT: optionalJson(support),
};
