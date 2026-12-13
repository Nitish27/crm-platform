import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('builds an approved lead follow-up and executes it in the background', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { organizationId } = await ownerWorkspace(page);
  const root = 'organizations/' + organizationId;
  await page.goto('/workflows');
  await page
    .getByRole('link', { name: 'Create workflow', exact: true })
    .click();
  await page.getByLabel('Workflow name').fill('Qualified lead follow-up');
  await page.getByLabel('When to run').selectOption('LEAD_STATUS_CHANGED');
  await page
    .getByLabel('Lead status', { exact: true })
    .selectOption('QUALIFIED');
  await page
    .getByLabel('Task title', { exact: true })
    .fill('Call the new qualified lead');
  await page.getByLabel('Require approval before actions run').check();
  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('.workflow-page')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  await expect(
    page.getByRole('heading', {
      name: 'Qualified lead follow-up',
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Enable workflow', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Pause workflow', exact: true }),
  ).toBeVisible();

  const lead = await browserMutation(page, root + '/leads', {
    firstName: 'Maren',
    lastName: 'Taylor',
  });
  expect(lead.status()).toBe(201);
  const { lead: record } = (await lead.json()) as { lead: { id: string } };
  const qualified = await browserMutation(
    page,
    root + '/leads/' + record.id,
    { revision: 0, status: 'QUALIFIED' },
    'PATCH',
  );
  expect(qualified.status()).toBe(200);
  const history = page.getByRole('region', {
    name: 'Run history',
    exact: true,
  });
  const approve = history.getByRole('button', {
    name: 'Approve run',
    exact: true,
  });
  await expect(approve).toBeVisible({ timeout: 15_000 });
  await approve.click();
  await expect(history.getByText('Succeeded', { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await page.goto('/tasks');
  await expect(
    page.getByText('Call the new qualified lead', { exact: true }),
  ).toBeVisible();
});
