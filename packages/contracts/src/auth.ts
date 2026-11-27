import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address.').max(254, 'Email is too long.'));
export const PASSWORD_INPUT_LIMIT = 512;
export const newPasswordSchema = z
  .string()
  .max(PASSWORD_INPUT_LIMIT, 'Use no more than 128 characters.')
  .transform((value) => value.normalize('NFC'))
  .refine((value) => [...value].length >= 15, 'Use at least 15 characters.')
  .refine(
    (value) => [...value].length <= 128,
    'Use no more than 128 characters.',
  );
const passwordSchema = z
  .string()
  .min(1, 'Enter your password.')
  .max(PASSWORD_INPUT_LIMIT, 'Password is too long.')
  .transform((value) => value.normalize('NFC'));
export const registrationSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, 'Enter your name.')
    .max(100, 'Use no more than 100 characters.')
    .refine(
      (name) =>
        [...name].every((character) => {
          const code = character.charCodeAt(0);
          return code >= 32 && code !== 127;
        }),
      'Enter a valid name.',
    ),
  email: emailSchema,
  password: newPasswordSchema,
});
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema,
});
export const emailRequestSchema = z.strictObject({ email: emailSchema });
export const accountTokenSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/, 'This link is invalid.');
export const verificationSchema = z.strictObject({ token: accountTokenSchema });
export const passwordResetSchema = z.strictObject({
  token: accountTokenSchema,
  password: newPasswordSchema,
});
export const reauthenticationSchema = z.strictObject({
  password: passwordSchema,
});
export const successSchema = z.strictObject({ ok: z.literal(true) });
export const emptyRequestSchema = z.strictObject({});
export const accountUserSchema = z.strictObject({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  emailVerified: z.literal(true),
  createdAt: z.iso.datetime(),
});
export const authSessionSchema = z.strictObject({
  user: accountUserSchema.nullable(),
  session: z
    .strictObject({ id: z.uuid(), expiresAt: z.iso.datetime() })
    .nullable(),
  csrfToken: z.string().regex(/^[a-f0-9]{64}\.[a-f0-9]{64}$/),
});
export const activeSessionSchema = z.strictObject({
  id: z.uuid(),
  userAgent: z.string(),
  current: z.boolean(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});
export const sessionListSchema = z.strictObject({
  sessions: z.array(activeSessionSchema),
});
export const authErrorCodeSchema = z.enum([
  'INVALID_INPUT',
  'INVALID_CREDENTIALS',
  'AUTH_REQUIRED',
  'INVALID_LINK',
  'CSRF_FAILED',
  'RATE_LIMITED',
  'SERVICE_UNAVAILABLE',
]);
export const authProblemSchema = z.object({
  status: z.number(),
  code: authErrorCodeSchema,
  detail: z.string(),
  fields: z.record(z.string(), z.string()).optional(),
});

export type Registration = z.infer<typeof registrationSchema>;
export type Login = z.infer<typeof loginSchema>;
export type AuthSession = z.infer<typeof authSessionSchema>;
export type AccountUser = z.infer<typeof accountUserSchema>;
export type ActiveSession = z.infer<typeof activeSessionSchema>;
export type AuthErrorCode = z.infer<typeof authErrorCodeSchema>;
