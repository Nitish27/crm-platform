import { spawnSync } from 'node:child_process';

export default function cleanup() {
  const result = spawnSync(
    'pnpm',
    ['--filter', '@crm/api', 'exec', 'tsx', 'test/cleanup-e2e.ts'],
    {
      env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
      stdio: 'inherit',
    },
  );
  if (result.status !== 0)
    throw new Error(
      'Browser account cleanup failed. Only this run should be removed.',
    );
}
