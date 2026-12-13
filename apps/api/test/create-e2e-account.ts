import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { registrationSchema } from '@crm/contracts';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/auth/password.js';

// CLI fixture only: no application route, reusable account or production bypass.
const connection = process.env.DATABASE_URL ?? '';
const run = process.env.CRM_E2E_RUN_ID ?? '';
let safe = false;
try {
  const url = new URL(connection);
  safe =
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
    decodeURIComponent(url.pathname).endsWith('_test') &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(run);
} catch {
  /* Reject before reading credentials or constructing a database client. */
}
if (!safe)
  throw new Error('Account fixtures require a test database and valid run ID');

const input = registrationSchema.safeParse(JSON.parse(readFileSync(0, 'utf8')));
if (
  !input.success ||
  !new RegExp(
    `^e2e-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}-${run}@example\\.test$`,
  ).test(input.data.email)
)
  throw new Error('Account fixtures must belong to the current browser run');

const id = process.argv[2];
if (
  id &&
  ![
    process.env.CRM_E2E_PLATFORM_DESKTOP_ID,
    process.env.CRM_E2E_PLATFORM_MOBILE_ID,
  ].includes(id)
)
  throw new Error('That account ID is reserved outside this browser run');

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: connection }),
});
try {
  await db.user.create({
    data: {
      ...(id && { id }),
      name: input.data.name,
      email: input.data.email,
      passwordHash: await hashPassword(input.data.password),
      emailVerifiedAt: new Date(),
    },
  });
} finally {
  await db.$disconnect();
}
