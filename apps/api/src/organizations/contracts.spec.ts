import { randomUUID } from 'node:crypto';
import {
  organizationCreationSchema,
  organizationDirectoryQuerySchema,
} from '@crm/contracts';

describe('organization input boundaries', () => {
  it('normalizes creation input and rejects privilege fields, invalid identifiers, and unbounded queries', () => {
    const input = {
      name: '  My team  ',
      slug: ' My-Team ',
      requestKey: randomUUID(),
    };
    expect(organizationCreationSchema.parse(input)).toEqual({
      ...input,
      name: 'My team',
      slug: 'my-team',
      timeZone: 'UTC',
    });
    expect(
      organizationCreationSchema.safeParse({ ...input, role: 'OWNER' }).success,
    ).toBe(false);
    expect(
      organizationCreationSchema.safeParse({ ...input, userId: randomUUID() })
        .success,
    ).toBe(false);
    expect(
      organizationCreationSchema.safeParse({ ...input, slug: '../another' })
        .success,
    ).toBe(false);
    expect(
      organizationCreationSchema.safeParse({
        ...input,
        timeZone: 'invalid/time-zone',
      }).success,
    ).toBe(false);
    expect(
      organizationDirectoryQuerySchema.safeParse({ limit: '10000' }).success,
    ).toBe(false);
    expect(
      organizationDirectoryQuerySchema.safeParse({
        organizationId: randomUUID(),
      }).success,
    ).toBe(false);
  });
});
