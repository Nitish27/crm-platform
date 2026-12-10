import { z } from 'zod';

const boundedText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}]+$/u);

export const mcpGrantInputSchema = z.strictObject({
  label: boundedText(80),
  clientId: boundedText(200),
  subject: boundedText(200),
});
export const mcpGrantSchema = mcpGrantInputSchema.extend({
  id: z.uuid(),
  memberName: z.string(),
  createdAt: z.iso.datetime(),
  active: z.boolean(),
});
export const mcpSettingsSchema = z.strictObject({
  resource: z.url().nullable(),
  grants: z.array(mcpGrantSchema).max(20),
  supportConfigured: z.boolean(),
  supportApproved: z.boolean(),
  supportEnabled: z.boolean(),
});
export const mcpSupportSettingSchema = z.strictObject({ enabled: z.boolean() });
export const mcpSupportAccessSchema = z.strictObject({
  available: z.boolean(),
});
export const mcpSupportInputSchema = z.strictObject({
  query: boundedText(120),
});
export const mcpSupportResultsSchema = z.strictObject({
  tickets: z
    .array(
      z.strictObject({
        id: boundedText(80),
        title: boundedText(200),
        status: boundedText(60),
      }),
    )
    .max(5),
});
export type McpGrantInput = z.infer<typeof mcpGrantInputSchema>;
