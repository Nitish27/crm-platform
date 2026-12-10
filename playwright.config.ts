import { defineConfig, devices } from '@playwright/test';
import { randomUUID } from 'node:crypto';

process.env.CRM_E2E_RUN_ID ??= randomUUID();
process.env.CRM_E2E_PLATFORM_DESKTOP_ID ??= randomUUID();
process.env.CRM_E2E_PLATFORM_MOBILE_ID ??= randomUUID();

export function createBrowserConfig(webCommand: string) {
  const testDatabase = process.env.TEST_DATABASE_URL;
  let safe = false;
  try {
    const url = new URL(testDatabase ?? '');
    safe =
      ['postgres:', 'postgresql:'].includes(url.protocol) &&
      decodeURIComponent(url.pathname).endsWith('_test');
  } catch {
    /* Refuse application databases before starting servers. */
  }
  if (!safe || !testDatabase)
    throw new Error(
      'Browser checks require TEST_DATABASE_URL ending in _test.',
    );
  return defineConfig({
    globalTeardown: './e2e/global-teardown.ts',
    testDir: './e2e',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    workers: 2,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
      baseURL: 'http://localhost:5174',
      trace: 'retain-on-failure',
      screenshot: 'only-on-failure',
    },
    projects: [
      {
        name: 'desktop',
        use: {
          ...devices['Desktop Chrome'],
          viewport: { width: 1440, height: 1080 },
        },
      },
      {
        name: 'mobile',
        use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' },
      },
    ],
    webServer: [
      {
        command: 'pnpm --filter @crm/api start',
        env: {
          NODE_ENV: 'test',
          PLATFORM_OPERATORS: JSON.stringify([
            { userId: process.env.CRM_E2E_PLATFORM_DESKTOP_ID, role: 'ADMIN' },
            { userId: process.env.CRM_E2E_PLATFORM_MOBILE_ID, role: 'ADMIN' },
          ]),
          DATABASE_URL: testDatabase,
          AUTH_RATE_NAMESPACE: `crm:e2e:${process.env.CRM_E2E_RUN_ID}`,
          SMTP_HOST: '127.0.0.1',
          SMTP_PORT: '51025',
          SMTP_USER: '',
          SMTP_PASSWORD: '',
          MCP_OAUTH: JSON.stringify({
            publicOrigin: 'https://crm.example.test',
            issuer: 'https://identity.example.test',
            introspectionUrl: 'https://identity.example.test/introspect',
            clientId: 'crm-browser-fixture',
            clientSecret: 'browser-fixture',
          }),
          MCP_SUPPORT: '',
        },
        url: 'http://127.0.0.1:4100/api/v1/health/live',
        reuseExistingServer: false,
        timeout: 30_000,
      },
      {
        command: webCommand,
        url: 'http://localhost:5174',
        reuseExistingServer: false,
        timeout: 30_000,
      },
    ],
  });
}

export default createBrowserConfig('pnpm --filter @crm/web dev');
