import type { Prisma } from '../generated/prisma/client.js';
import { writeAudit } from './audit-writer.js';

const id = '12345678-1234-1234-1234-123456789abc';
function fixture() {
  let writes = 0;
  return {
    writes: () => writes,
    tx: {
      user: { findUnique: async () => ({ name: 'Verified actor' }) },
      auditLog: {
        create: async () => {
          writes++;
          return {};
        },
      },
    } as unknown as Prisma.TransactionClient,
  };
}
it('rejects ambiguous scope instead of silently choosing a workspace or account', async () => {
  const f = fixture();
  await expect(
    writeAudit(f.tx, {
      organizationId: id,
      accountUserId: id,
      actorUserId: id,
      action: 'workspace.created',
      resourceId: id,
      resourceLabel: 'Workspace',
    } as unknown as Parameters<typeof writeAudit>[1]),
  ).rejects.toThrow('scope');
  expect(f.writes()).toBe(0);
});
it('rejects secret or arbitrary metadata before writing an audit row', async () => {
  const f = fixture();
  await expect(
    writeAudit(f.tx, {
      organizationId: id,
      actorUserId: id,
      action: 'workspace.created',
      resourceId: id,
      resourceLabel: 'Workspace',
      metadata: { token: 'private-test-credential' },
    } as unknown as Parameters<typeof writeAudit>[1]),
  ).rejects.toThrow();
  expect(f.writes()).toBe(0);
});
