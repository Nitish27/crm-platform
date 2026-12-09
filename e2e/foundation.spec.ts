import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('pending diagnostics show loading feedback until the actual response arrives', async ({
  page,
}) => {
  let release = () => {};
  const responseGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/health/ready', async (route) => {
    await responseGate;
    await route.continue();
  });
  try {
    await page.goto('/');
    await expect(
      page.getByText('Checking connections', { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Everything is connected', { exact: true }),
    ).not.toBeVisible();
    release();
    await expect(
      page.getByText('Everything is connected', { exact: true }),
    ).toBeVisible();
  } finally {
    release();
  }
});

test('returns safe structured errors and fresh request IDs', async ({
  request,
}) => {
  const response = await request.get(
    '/api/v1/missing?token=sensitive-test-value',
    { headers: { 'x-request-id': 'untrusted-client-value' } },
  );
  expect(response.status()).toBe(404);
  expect(response.headers()['content-type']).toContain(
    'application/problem+json',
  );
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  const body = await response.json();
  expect(body).toMatchObject({
    type: 'about:blank',
    title: 'Not found',
    status: 404,
    instance: '/api/v1/missing',
  });
  expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  expect(body.requestId).toBe(response.headers()['x-request-id']);
  expect(JSON.stringify(body)).not.toContain('sensitive-test-value');
  expect(JSON.stringify(body)).not.toContain('untrusted-client-value');
});

test('connects the actual browser, API, PostgreSQL, and Redis', async ({
  page,
  request,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Room for better',
  );
  await expect(page.getByText('Everything is connected')).toBeVisible();
  const response = await request.get('/api/v1/health/ready');
  expect(response.status()).toBe(200);
  expect((await response.json()).dependencies).toEqual({
    database: 'up',
    redis: 'up',
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  const accessibility = () =>
    new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
  expect((await accessibility()).violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('overview-light.png'),
    fullPage: true,
  });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  expect((await accessibility()).violations).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('overview-dark.png'),
    fullPage: true,
  });
});

test('shows dependency degradation and recovers on retry', async ({ page }) => {
  await page.route('**/api/v1/health/ready', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'degraded',
        timestamp: new Date().toISOString(),
        dependencies: { database: 'down', redis: 'up' },
      }),
    }),
  );
  await page.goto('/');
  await expect(page.getByText('Some services need attention')).toBeVisible();
  await expect(page.getByText('Unavailable', { exact: true })).toBeVisible();
  await page.unroute('**/api/v1/health/ready');
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByText('Everything is connected')).toBeVisible();
});

test('offers recovery when the API cannot be reached', async ({ page }) => {
  await page.route('**/api/v1/health/ready', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByText('Unable to check services')).toBeVisible();
  await page.unroute('**/api/v1/health/ready');
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByText('Everything is connected')).toBeVisible();
});

test('provides keyboard access to the main content and a real API reference', async ({
  page,
}) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
  const [reference] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: /Open API reference/ }).click(),
  ]);
  await expect(
    reference.getByRole('heading', { name: 'CRM Platform API', exact: false }),
  ).toBeVisible();
});

test('handles unknown application routes without exposing future modules', async ({
  page,
}) => {
  await page.goto('/missing');
  await expect(
    page.getByRole('heading', { name: 'Page not found' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Return to overview' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Room for better',
  );
});
