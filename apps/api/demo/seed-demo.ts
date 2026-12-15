import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { DEMO_NAME, seedDemoWorkspace } from './demo-workspace.js';

// Local development only. Refuse anything else before opening a connection.
const connectionString = process.env.DATABASE_URL ?? '';
let local = false;
try {
  const { protocol, hostname } = new URL(connectionString);
  local =
    process.env.NODE_ENV === 'development' &&
    ['postgres:', 'postgresql:'].includes(protocol) &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(hostname);
} catch {
  /* An invalid URL is not a local database. */
}

async function main() {
  if (!local)
    throw new Error(
      'Demo data needs NODE_ENV=development and a database on this machine.',
    );
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((argument) => argument !== '--'),
    options: {
      owner: { type: 'string', default: 'admin@crm.local' },
      reset: { type: 'boolean', default: false },
    },
  });
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const { counts } = await seedDemoWorkspace(db, {
      ownerEmail: values.owner.trim().toLowerCase(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      reset: values.reset,
    });
    const summary = Object.entries(counts)
      .map(([name, count]) => `${count} ${name}`)
      .join(', ');
    process.stdout.write(
      `${DEMO_NAME} is ready: ${summary}.\nSign in as ${values.owner} and choose it from the workspace menu.\n`,
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Demo data could not be created.'}\n`,
  );
  process.exitCode = 1;
});
