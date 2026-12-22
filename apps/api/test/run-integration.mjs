import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const connection = process.env.TEST_DATABASE_URL;
let safe = false;
try {
  const url = new URL(connection);
  safe =
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
    decodeURIComponent(url.pathname).endsWith('_test');
} catch {
  /* Invalid or missing test configuration must stop before connecting. */
}
if (!safe) {
  process.stderr.write(
    'Integration checks require TEST_DATABASE_URL with a database name ending in _test.\n',
  );
  process.exit(1);
}

const env = { ...process.env, DATABASE_URL: connection, NODE_ENV: 'test' };
const prisma = fileURLToPath(
  new URL('../node_modules/prisma/build/index.js', import.meta.url),
);
const jest = fileURLToPath(
  new URL('../node_modules/jest/bin/jest.js', import.meta.url),
);
for (const args of [
  [prisma, 'migrate', 'deploy'],
  [
    '--experimental-vm-modules',
    jest,
    '--config',
    'test/jest-integration.config.mjs',
    // One worker keeps suites sequential against the shared test database.
    // Each suite's module graph stays on the heap under VM modules, so the
    // worker is replaced once it grows past the limit.
    '--maxWorkers=1',
    '--workerIdleMemoryLimit=1GB',
  ],
]) {
  const result = spawnSync(process.execPath, args, { env, stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
