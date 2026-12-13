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
const owner = z.strictObject({ email: z.email(), organizationId: z.uuid() });
const input = z
  .union([
    owner.extend({ contactId: z.uuid() }),
    owner.extend({ meetingId: z.uuid() }),
  ])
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
    const { organizationId } = input;
    const actor = await tx.organizationMembership.findFirst({
      where: {
        organizationId,
        user: { email: input.email },
        role: { key: 'OWNER' },
      },
      select: { userId: true },
    });
    if (!actor) throw new Error('The fixture needs the workspace owner');
    if ('meetingId' in input) {
      const meeting = await tx.calendarMeeting.findUniqueOrThrow({
        where: { organizationId_id: { organizationId, id: input.meetingId } },
        select: { revision: true },
      });
      return writeAudit(tx, {
        organizationId,
        actorUserId: actor.userId,
        action: 'integration.meeting_recap_prepared',
        resourceId: input.meetingId,
        resourceLabel: 'Calendar meeting',
        metadata: { summaryRecordRevision: meeting.revision },
      });
    }
    const contact = await tx.contact.findUniqueOrThrow({
      where: { organizationId_id: { organizationId, id: input.contactId } },
      select: { revision: true },
    });
    return writeAudit(tx, {
      organizationId,
      actorUserId: actor.userId,
      action: 'activity.conversation_summary_prepared',
      resourceId: input.contactId,
      resourceLabel: 'Contact conversation summary',
      metadata: { summaryRecordRevision: contact.revision },
    });
  });
  process.stdout.write(entry.id);
} finally {
  await db.$disconnect();
}
