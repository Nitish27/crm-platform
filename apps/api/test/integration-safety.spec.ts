import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

describe('integration runner safety', () => {
  it.each(['', 'invalid-url', 'postgresql://private:secret@localhost/crm'])(
    'refuses unsafe test database configuration before migrations run (%#)',
    (connection) => {
      const result = spawnSync(
        process.execPath,
        [fileURLToPath(new URL('./run-integration.mjs', import.meta.url))],
        {
          env: { ...process.env, TEST_DATABASE_URL: connection },
          encoding: 'utf8',
        },
      );
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('database name ending in _test');
      expect(result.stdout).toBe('');
      expect(result.stderr).not.toContain('secret');
    },
  );
});
