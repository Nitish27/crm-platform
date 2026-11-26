import { defineConfig, devices } from '@playwright/test';

export function createBrowserConfig(webCommand: string) {
  return defineConfig({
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
