import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('reports real deal outcomes and forecasts and saves one target per currency', async ({
  page,
}) => {
  test.setTimeout(70000);
  const { organizationId } = await ownerWorkspace(page);
  const organization = 'organizations/' + organizationId;
  const pipelines = await page.request.get(
    '/api/v1/' + organization + '/pipelines',
  );
  expect(pipelines.ok()).toBe(true);
  const {
    pipelines: [pipeline],
  } = (await pipelines.json()) as {
    pipelines: {
      id: string;
      stages: { id: string; kind: string; probability: number }[];
    }[];
  };
  const open = pipeline!.stages.find(
    (stage) => stage.kind === 'OPEN' && stage.probability === 10,
  )!;
  const won = pipeline!.stages.find((stage) => stage.kind === 'WON')!;
  const month = new Date().toISOString().slice(0, 7);
  for (const [stage, name, amount] of [
    [open, 'Forecast deal', '1200.00'],
    [won, 'Won deal', '450.00'],
  ] as const) {
    const created = await browserMutation(page, organization + '/deals', {
      pipelineId: pipeline!.id,
      stageId: stage.id,
      currency: 'USD',
      name,
      amount,
      expectedCloseDate: month + '-10',
    });
    expect(created.status()).toBe(201);
  }

  await page.goto('/sales');
  await expect(
    page.getByRole('heading', { name: 'Sales', exact: true }),
  ).toBeVisible();
  const stageReport = page.getByRole('region', {
    name: 'Pipeline report',
    exact: true,
  });
  await expect(
    stageReport.getByRole('row').filter({ hasText: 'New opportunity' }),
  ).toContainText('120.00');
  await expect(
    stageReport.getByRole('row').filter({ hasText: 'Won' }),
  ).toContainText('450.00');
  const trigger = page.getByRole('button', { name: 'Set target', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const editor = page.getByRole('dialog', {
    name: 'Set sales target',
    exact: true,
  });
  const amount = editor.getByLabel('Target amount', { exact: true });
  await expect(amount).toBeFocused();
  await amount.fill('0');
  await editor
    .getByRole('button', { name: 'Save target', exact: true })
    .click();
  await expect(
    editor.getByText('Enter an amount greater than zero.'),
  ).toBeVisible();
  await amount.fill('900');
  await editor
    .getByRole('button', { name: 'Save target', exact: true })
    .click();
  await expect(editor).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Edit target', exact: true }),
  ).toBeFocused();
  await expect(page.getByText('50% achieved', { exact: true })).toBeVisible();

  await page.getByLabel('Currency', { exact: true }).selectOption('EUR');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(
    page.getByText('No target set for this month and currency.'),
  ).toBeVisible();
  await expect(
    page.getByText('No deals match this period and currency.'),
  ).toBeVisible();
  await page.getByLabel('Currency', { exact: true }).selectOption('USD');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('50% achieved', { exact: true })).toBeVisible();
  await page.getByLabel('Report month').fill('2000-01');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(
    page.getByText('No deals match this period and currency.'),
  ).toBeVisible();
  await page.getByLabel('Report month').fill(month);
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page.getByText('50% achieved', { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 320, height: 740 });
  const scrollRegion = page.getByRole('region', {
    name: 'Sales by pipeline stage',
  });
  await scrollRegion.focus();
  await expect(scrollRegion).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('.sales-page')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
});
