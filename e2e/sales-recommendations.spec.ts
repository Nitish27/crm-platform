import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('reviews a sales recommendation and saves an edited follow-up on its deal', async ({
  page,
}) => {
  test.setTimeout(70000);
  const { organizationId } = await ownerWorkspace(page);
  const organization = `organizations/${organizationId}`;
  const api = `/api/v1/${organization}`;
  const pipelines = await page.request.get(`${api}/pipelines`);
  expect(pipelines.ok()).toBe(true);
  const {
    pipelines: [pipeline],
  } = (await pipelines.json()) as {
    pipelines: { id: string; stages: { id: string; kind: string }[] }[];
  };
  const dealName = 'Follow-up opportunity';
  const created = await browserMutation(page, `${organization}/deals`, {
    pipelineId: pipeline!.id,
    stageId: pipeline!.stages.find((stage) => stage.kind === 'OPEN')!.id,
    currency: 'USD',
    name: dealName,
    amount: '100.00',
    expectedCloseDate: '2020-01-01',
  });
  expect(created.status()).toBe(201);
  const { deal } = (await created.json()) as { deal: { id: string } };

  await page.route(`**${api}/sales/recommendations/access`, (route) =>
    route.fulfill({ json: { available: true } }),
  );
  await page.route(`**${api}/sales/recommendations`, async (route) => {
    const { month, currency } = route.request().postDataJSON() as {
      month: string;
      currency: string;
    };
    await route.fulfill({
      status: 201,
      json: {
        month,
        currency,
        analyzedDeals: 1,
        recommendations: [
          { dealId: deal.id, dealName, signal: 'PAST_CLOSE_DATE' },
        ],
      },
    });
  });

  await page.goto('/sales');
  const recommendations = page.getByRole('region', {
    name: 'AI sales recommendations',
  });
  const generate = recommendations.getByRole('button', {
    name: 'Generate recommendations',
  });
  await generate.click();
  await expect(recommendations.getByRole('status')).toHaveText(
    'Reviewed 1 deal with follow-up signals.',
  );
  await expect(
    recommendations.getByText(
      'This open deal is past its expected close date.',
    ),
  ).toBeVisible();

  await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('.sales-recommendations')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);

  await page.getByLabel('Currency', { exact: true }).selectOption('EUR');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(generate).toBeVisible();
  await expect(recommendations.getByRole('list')).toHaveCount(0);
  await page.getByLabel('Currency', { exact: true }).selectOption('USD');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await generate.click();

  const open = recommendations.getByRole('link', { name: dealName });
  await expect(open).toHaveAttribute('href', `/deals/${deal.id}`);
  await recommendations.getByRole('button', { name: 'Draft task' }).click();
  const editor = page.getByRole('dialog', { name: 'Add task', exact: true });
  const title = editor.getByLabel('Title', { exact: true });
  await expect(title).toHaveValue('Confirm the close date');
  const pending = await page.request.get(`${api}/activities`, {
    params: { recordKind: 'deal', recordId: deal.id },
  });
  expect(pending.ok()).toBe(true);
  expect(await pending.json()).toMatchObject({ total: 0 });
  const taskName = 'Confirm the revised close date';
  await title.fill(taskName);
  await editor.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(editor).toBeHidden();
  await open.click();
  const timeline = page.getByRole('region', { name: 'Activity timeline' });
  await expect(timeline.getByRole('heading', { name: taskName })).toBeVisible();
  await page.unrouteAll({ behavior: 'wait' });
});
