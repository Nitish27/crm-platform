import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { ownerWorkspace } from './collaboration-helpers';

test('shows the workspace trial, plan limits and billing return state', async ({
  page,
}) => {
  await ownerWorkspace(page);
  await page.goto('/settings/billing');
  await expect(
    page.getByRole('heading', { name: 'Billing', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Pro trial', exact: true }),
  ).toBeVisible();
  const usage = page.getByRole('region', { name: 'Workspace usage' });
  await expect(usage.getByText('1 of 25', { exact: true })).toBeVisible();
  await expect(
    usage.getByText('1 member and 0 pending invitations', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Compare plans', exact: true }),
  ).toBeVisible();
  await page.goto('/settings/billing?checkout=returned');
  await expect(
    page.getByText('Returned from checkout', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Refresh billing', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Pro trial', exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 780 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('.billing-page')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
});
