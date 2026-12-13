import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('workspace and personal audit histories show real scoped actions with filters, paging and recovery', async ({
  page,
}) => {
  const { organizationId } = await ownerWorkspace(page);
  for (let n = 0; n < 21; n++) {
    const response = await browserMutation(
      page,
      `organizations/${organizationId}/teams`,
      { name: `Audit team ${n}` },
    );
    expect(response.ok()).toBe(true);
  }
  await page.goto('/settings/audit');
  await expect(
    page.getByRole('heading', { name: 'Audit history', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Action', { exact: true }).selectOption('team.created');
  await page
    .getByRole('button', { name: 'Apply filters', exact: true })
    .click();
  await expect(
    page.getByText('21 matching events', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(21);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByText('Page 2', { exact: true })).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(2);
  await page
    .getByLabel('Search activity', { exact: true })
    .fill('Audit team 20');
  await page
    .getByRole('button', { name: 'Apply filters', exact: true })
    .click();
  await expect(
    page.getByText('1 matching event', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'Audit team 20', exact: true }),
  ).toBeVisible();
  await page.getByLabel('From date (UTC)', { exact: true }).fill('2099-01-01');
  await page
    .getByRole('button', { name: 'Apply filters', exact: true })
    .click();
  await expect(
    page.getByText('No activity matches these filters.', { exact: true }),
  ).toBeVisible();
  await page.goto('/settings/activity');
  await expect(
    page.getByRole('heading', { name: 'My activity', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('cell', { name: 'Signed in', exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText('Audit team 20', { exact: true })).toHaveCount(0);
  await page.route('**/api/v1/settings/activity*', (route) => route.abort());
  await page.reload();
  await expect(
    page.getByText('Unable to load this list', { exact: true }),
  ).toBeVisible();
  await page.unroute('**/api/v1/settings/activity*');
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(
    page.getByRole('cell', { name: 'Signed in', exact: true }).first(),
  ).toBeVisible();
});

test('workspace home derives people, activity and optional setup progress from real state', async ({
  page,
}) => {
  const { organizationId } = await ownerWorkspace(page);
  const openSteps = () =>
    page.getByRole('button', { name: 'All steps', exact: true }).click();
  await openSteps();
  const step = page.getByRole('listitem').filter({ hasText: 'Make it yours' });
  await step.getByRole('button', { name: 'Skip step', exact: true }).click();
  await expect(step.getByText('Skipped', { exact: true })).toBeVisible();
  await page.reload();
  await openSteps();
  await expect(step.getByText('Skipped', { exact: true })).toBeVisible();
  await step.getByRole('button', { name: 'Restore step', exact: true }).click();
  await expect(
    step.getByRole('button', { name: 'Skip step', exact: true }),
  ).toBeVisible();
  await browserMutation(page, `organizations/${organizationId}/teams`, {
    name: 'Home signals',
  });
  await page.goto('/workspace?view=workspace');
  await expect(
    page.getByRole('heading', { name: 'Recent activity', exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/^Home signals/)).toBeVisible();
  await expect(
    page.getByText('Alex Morgan', { exact: true }).first(),
  ).toBeVisible();
  await page.goto('/settings/preferences');
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Preferences saved' }),
  ).toBeVisible();
  await page.goto('/workspace');
  await openSteps();
  await expect(step.getByText('Complete', { exact: true })).toBeVisible();
});
