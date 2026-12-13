import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const connection = process.env.DATABASE_URL ?? '';
const run = process.env.CRM_E2E_RUN_ID ?? '';
let safe = false;
try {
  const url = new URL(connection);
  safe =
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
    decodeURIComponent(url.pathname).endsWith('_test') &&
    /^[a-f0-9-]{36}$/.test(run);
} catch {
  /* Reject before constructing a client. */
}
if (!safe)
  throw new Error(
    'Browser cleanup requires a dedicated test database and valid run ID',
  );
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: connection }),
});
try {
  const creations = await db.organizationCreation.findMany({
    where: {
      user: { email: { startsWith: 'e2e-', endsWith: `-${run}@example.test` } },
    },
    select: { organizationId: true },
  });
  const organizationIds = creations.map((creation) => creation.organizationId);
  await db.invitation.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.deal.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.lead.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.contact.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.company.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.organizationMembership.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.organization.deleteMany({ where: { id: { in: organizationIds } } });
  await db.user.deleteMany({
    where: { email: { startsWith: 'e2e-', endsWith: `-${run}@example.test` } },
  });
} finally {
  await db.$disconnect();
}
