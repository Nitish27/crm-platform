import { expect, test } from '@playwright/test';

test('theme choices persist across reloads and override the system theme', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/settings/appearance');
  await expect(
    page.getByRole('heading', { name: 'Appearance', exact: true }),
  ).toBeVisible();
  await page.getByRole('radio', { name: 'Dark', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(
    page.getByRole('radio', { name: 'Dark', exact: true }),
  ).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('radio', { name: 'System', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('theme choices and layout controls support keyboard operation', async ({
  page,
}) => {
  await page.goto('/settings/appearance');
  await page.getByRole('radio', { name: 'Light', exact: true }).focus();
  // Radix moves focus after keydown; keep the physical key held until selection follows focus.
  await page.keyboard.down('ArrowRight');
  await expect(
    page.getByRole('radio', { name: 'Dark', exact: true }),
  ).toBeChecked();
  await page.keyboard.up('ArrowRight');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const sidebar = page.getByRole('switch', { name: 'Compact sidebar' });
  await sidebar.focus();
  await page.keyboard.press('Space');
  await expect(sidebar).toBeChecked();
  await page.keyboard.press('Space');
  await expect(sidebar).not.toBeChecked();
});
