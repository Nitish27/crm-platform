import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // Generation is offline. Migration scripts load the real URL from root .env.
    url:
      process.env.DATABASE_URL ??
      'postgresql://crm:crm_local_only@127.0.0.1:55433/crm',
  },
});
