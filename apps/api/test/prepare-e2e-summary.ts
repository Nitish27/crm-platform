import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { z } from 'zod';
import { writeAudit } from '../src/audit/audit-writer.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

const run = z.uuid().parse(process.env.CRM_E2E_RUN_ID);
const connection = process.env.DATABASE_URL ?? '';
const url = new URL(connection);
if (
  !['postgres:', 'postgresql:'].includes(url.protocol) ||
  !decodeURIComponent(url.pathname).endsWith('_test')
)
  throw new Error('Conversation summary fixtures require a test database');
const input = z
  .strictObject({
    email: z.email(),
    organizationId: z.uuid(),
    contactId: z.uuid(),
  })
  .parse(JSON.parse(readFileSync(0, 'utf8')));
if (
  !input.email.startsWith('e2e-') ||
  !input.email.endsWith('-' + run + '@example.test')
)
  throw new Error(
    'Conversation summary fixtures must belong to the current browser run',
  );

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: connection }),
});
try {
  // Only generation is simulated. The browser approves this fixture through the normal API.
  const entry = await db.$transaction(async (tx) => {
    const { organizationId, contactId } = input;
    const actor = await tx.organizationMembership.findFirst({
      where: {
        organizationId,
        user: { email: input.email },
        role: { key: 'OWNER' },
      },
      select: { userId: true },
    });
    const contact = await tx.contact.findUnique({
      where: { organizationId_id: { organizationId, id: contactId } },
      select: { revision: true },
    });
    if (!actor || !contact)
      throw new Error('The fixture contact and owner must share a workspace');
    return writeAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action: 'activity.conversation_summary_prepared',
      resourceId: contactId,
      resourceLabel: 'Contact conversation summary',
      metadata: { summaryRecordRevision: contact.revision },
    });
  });
  process.stdout.write(entry.id);
} finally {
  await db.$disconnect();
}
