import { expect, test } from '@playwright/test';

test('the stored theme applies before application modules execute', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() =>
    localStorage.setItem(
      'crm:appearance',
      JSON.stringify({ version: 1, theme: 'dark', sidebarCollapsed: false }),
    ),
  );
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'script' &&
    !new URL(route.request().url()).pathname.endsWith('/theme-init.js')
      ? route.abort()
      : route.continue(),
  );
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#root')).toBeEmpty();
  expect(
    await page
      .locator('html')
      .evaluate((element) => getComputedStyle(element).backgroundColor),
  ).toBe('rgb(24, 25, 31)');
});

test('corrupt storage falls back to the system choice without breaking rendering', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() =>
    localStorage.setItem('crm:appearance', 'invalid-json'),
  );
  await page.goto('/settings/appearance');
  await expect(
    page.getByRole('radio', { name: 'System', exact: true }),
  ).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('blocked storage keeps theme changes usable for the current session', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => {
    const read = Storage.prototype.getItem;
    const write = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'crm:appearance') throw new Error('Storage blocked');
      return read.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key === 'crm:appearance') throw new Error('Storage blocked');
      return write.call(this, key, value);
    };
  });
  await page.goto('/settings/appearance');
  await expect(
    page.getByText('Browser storage is unavailable', { exact: true }),
  ).toBeVisible();
  await page.getByRole('radio', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('other tabs receive preference changes and storage-clear events', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/settings/appearance');
  const other = await context.newPage();
  await other.goto('/settings/appearance');
  await other.getByRole('radio', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await other.getByRole('switch', { name: 'Compact sidebar' }).check();
  await expect(page.locator('[data-shell-sidebar]')).toHaveAttribute(
    'data-collapsed',
    'true',
  );
  await other.evaluate(() => localStorage.clear());
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('[data-shell-sidebar]')).toHaveAttribute(
    'data-collapsed',
    'false',
  );
  await other.close();
});

test('a failed page bundle offers recovery without exposing the internal error', async ({
  page,
}) => {
  await page.route(
    (url) => url.pathname.includes('appearance-page'),
    (route) => route.abort(),
  );
  await page.goto('/settings/appearance');
  await expect(
    page.getByRole('heading', { name: 'Something went wrong' }),
  ).toBeVisible();
  await page.unrouteAll();
  await page.getByRole('button', { name: 'Reload application' }).click();
  await expect(
    page.getByRole('heading', { name: 'Appearance', exact: true }),
  ).toBeVisible();
});
