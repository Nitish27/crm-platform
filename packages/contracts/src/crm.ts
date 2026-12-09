import { z } from 'zod';
import { organizationDirectoryQuerySchema } from './organizations';
import { revisionSchema } from './settings';

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\p{Cc}]*$/u, 'Remove control characters.');
const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.union([z.literal(''), z.email('Enter a valid email address.')]));
const website = text(300).refine((value) => {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return /^https?:\/\//i.test(value) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}, 'Enter a full HTTP or HTTPS website address.');

const companyFields = z.strictObject({
  name: text(120).min(1, 'Enter a company name.'),
  industry: text(100),
  website,
});
const contactFields = z.strictObject({
  firstName: text(100).min(1, 'Enter a first name.'),
  lastName: text(100),
  email,
  phone: text(50),
  title: text(120),
  companyId: z.uuid().nullable(),
});
export const companyInputSchema = companyFields.extend({
  industry: companyFields.shape.industry.default(''),
  website: website.default(''),
});
export const contactInputSchema = contactFields.extend({
  lastName: contactFields.shape.lastName.default(''),
  email: email.default(''),
  phone: contactFields.shape.phone.default(''),
  title: contactFields.shape.title.default(''),
  companyId: contactFields.shape.companyId.default(null),
});
export const crmRevisionInputSchema = z.strictObject({
  revision: revisionSchema,
});
export const companyUpdateSchema = companyFields
  .partial()
  .extend(crmRevisionInputSchema.shape);
export const contactUpdateSchema = contactFields
  .partial()
  .extend(crmRevisionInputSchema.shape);

const recordView = {
  id: z.uuid(),
  revision: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
};
const companySummarySchema = z.strictObject({ id: z.uuid(), name: z.string() });
export const companyViewSchema = companySummarySchema.extend({
  ...recordView,
  website: z.string(),
  industry: z.string(),
  contactCount: z.number().int().nonnegative().nullable(),
});
export const contactViewSchema = z.strictObject({
  ...recordView,
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string(),
  title: z.string(),
  company: companySummarySchema.nullable(),
});
const page = {
  total: z.number().int().nonnegative(),
  nextCursor: z.uuid().nullable(),
};
export const companyListSchema = z.strictObject({
  ...page,
  companies: z.array(companyViewSchema),
});
export const contactListSchema = z.strictObject({
  ...page,
  contacts: z.array(contactViewSchema),
});
export const companyResultSchema = z.strictObject({
  company: companyViewSchema,
});
export const contactResultSchema = z.strictObject({
  contact: contactViewSchema,
});
export const companyQuerySchema = organizationDirectoryQuerySchema;
export const contactQuerySchema = organizationDirectoryQuerySchema.extend({
  companyId: z.uuid().optional(),
});
export type CompanyInput = z.infer<typeof companyInputSchema>;
export type ContactInput = z.infer<typeof contactInputSchema>;
export type CompanyUpdate = z.infer<typeof companyUpdateSchema>;
export type ContactUpdate = z.infer<typeof contactUpdateSchema>;
export type CompanyView = z.infer<typeof companyViewSchema>;
export type ContactView = z.infer<typeof contactViewSchema>;
export type ContactQuery = z.infer<typeof contactQuerySchema>;
