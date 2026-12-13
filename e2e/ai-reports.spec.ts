import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('reviews a generated report, changes the range, saves it, and exports real counts', async ({
  page,
}) => {
  test.setTimeout(65000);
  const { organizationId } = await ownerWorkspace(page);
  const organization = `organizations/${organizationId}`;
  const api = `/api/v1/${organization}/reports`;
  const source = 'Partner referrals';
  const created = await browserMutation(page, `${organization}/leads`, {
    firstName: 'Morgan',
    source,
  });
  expect(created.status()).toBe(201);
  const preview = await page.request.get(`${api}/preview`, {
    params: { kind: 'LEAD_SOURCE', days: '7' },
  });
  expect(preview.ok()).toBe(true);
  const result: unknown = await preview.json();
  const generatedName = 'Lead sources · Last 7 days';
  const question = 'Show lead sources for the last 7 days';
  await page.route(`**${api}/generate/access`, (route) =>
    route.fulfill({ json: { available: true } }),
  );
  await page.route(`**${api}/generate`, (route) => {
    const { query } = route.request().postDataJSON() as { query: string };
    return query === question
      ? route.fulfill({ status: 201, json: { name: generatedName, result } })
      : route.fulfill({
          status: 422,
          contentType: 'application/problem+json',
          json: {
            type: 'about:blank',
            title: 'Unsupported report',
            status: 422,
            code: 'AI_REPORT_UNSUPPORTED',
            detail: 'Choose a 7, 30, or 90 day period.',
          },
        });
  });

  await page.goto('/reports');
  const generate = page.getByRole('button', {
    name: 'Generate with AI',
    exact: true,
  });
  await generate.focus();
  await page.keyboard.press('Enter');
  const input = page.getByLabel('What would you like to report on?');
  await expect(input).toBeFocused();
  await input.fill('Show yearly revenue');
  await input.press('Enter');
  await expect(
    page.getByText('Choose a 7, 30, or 90 day period.'),
  ).toBeVisible();
  await input.fill(question);
  await input.press('Enter');

  const builder = page.getByRole('region', { name: 'Review generated report' });
  await expect(
    builder.getByRole('heading', { name: 'Review generated report' }),
  ).toBeFocused();
  await expect(builder.getByLabel('Report name')).toHaveValue(generatedName);
  await expect(builder.getByLabel('Dataset')).toHaveValue('LEAD_SOURCE');
  await expect(builder.getByLabel('Date range')).toHaveValue('7');
  const row = builder.getByRole('row').filter({ hasText: source });
  await expect(row.getByRole('cell', { name: '1', exact: true })).toBeVisible();
  const pending = await page.request.get(api);
  expect(pending.ok()).toBe(true);
  expect(await pending.json()).toEqual({ reports: [] });

  await page.setViewportSize({ width: 320, height: 780 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('.report-page')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);

  await builder.getByLabel('Date range').selectOption('30');
  await expect(row).toHaveCount(0);
  await builder
    .getByRole('button', { name: 'Preview report', exact: true })
    .click();
  await expect(row.getByRole('cell', { name: '1', exact: true })).toBeVisible();
  const name = 'Lead acquisition review';
  await builder.getByLabel('Report name').fill(name);
  await builder.getByLabel('Pin to workspace dashboard').check();
  await builder
    .getByRole('button', { name: 'Save report', exact: true })
    .click();

  const dashboard = page.getByRole('region', { name: 'Workspace dashboard' });
  await expect(dashboard.getByRole('heading', { name })).toBeVisible();
  const saved = page.getByRole('region', {
    name: `${name} result`,
    exact: true,
  });
  const download = page.waitForEvent('download');
  await saved
    .getByRole('button', { name: 'Download CSV', exact: true })
    .click();
  const csv = await download;
  expect(await readFile((await csv.path())!, 'utf8')).toContain(
    `"${source}","1"`,
  );
  const reports = await page.request.get(api);
  expect(await reports.json()).toMatchObject({
    reports: [{ name, kind: 'LEAD_SOURCE', days: 30, pinned: true }],
  });
  await page.unrouteAll({ behavior: 'wait' });
});
