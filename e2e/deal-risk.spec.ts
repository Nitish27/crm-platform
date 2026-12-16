import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('explains deal risk, prioritizes current factors, and refreshes after task completion', async ({
  page,
}) => {
  test.setTimeout(65000);
  const { organizationId } = await ownerWorkspace(page);
  const organization = `organizations/${organizationId}`;
  const api = `/api/v1/${organization}`;
  const listing = await page.request.get(`${api}/pipelines`);
  expect(listing.ok()).toBe(true);
  const {
    pipelines: [pipeline],
  } = (await listing.json()) as {
    pipelines: { id: string; stages: { id: string; kind: string }[] }[];
  };
  const open = pipeline!.stages.find((stage) => stage.kind === 'OPEN')!;
  const won = pipeline!.stages.find((stage) => stage.kind === 'WON')!;
  const created = await browserMutation(page, `${organization}/deals`, {
    pipelineId: pipeline!.id,
    stageId: open.id,
    currency: 'USD',
    name: 'Pending renewal',
    amount: '900.00',
    expectedCloseDate: '2000-01-01',
  });
  expect(created.status()).toBe(201);
  const { deal } = (await created.json()) as {
    deal: { id: string; revision: number };
  };
  const task = await browserMutation(page, `${organization}/activities`, {
    kind: 'TASK',
    record: { kind: 'deal', id: deal.id },
    title: 'Confirm the timeline',
    body: '',
    dueDate: '2000-01-01',
  });
  expect(task.status()).toBe(201);

  const riskPath = `${api}/deals/${deal.id}/risk`;
  const initial = await page.request.get(riskPath);
  expect(initial.ok()).toBe(true);
  const { assessment } = (await initial.json()) as {
    assessment: { signals: string[] };
  };
  expect(assessment.signals).toEqual(['PAST_CLOSE_DATE', 'OVERDUE_TASK']);
  let denyRiskRead = false;
  await page.route(`**${riskPath}`, async (route) => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({
        revision: deal.revision,
      });
      await route.fulfill({
        status: 201,
        json: {
          assessment: {
            ...assessment,
            signals: [...assessment.signals].reverse(),
          },
        },
      });
      return;
    }
    if (denyRiskRead) {
      await route.fulfill({
        status: 403,
        contentType: 'application/problem+json',
        json: {
          type: 'about:blank',
          title: 'Access denied',
          status: 403,
          code: 'FORBIDDEN',
          detail: 'Deal risk access is unavailable.',
        },
      });
      return;
    }
    const response = await route.fetch();
    const current = await response.json();
    await route.fulfill({
      response,
      json: {
        ...current,
        canPrioritize: (current.assessment?.signals.length ?? 0) > 1,
      },
    });
  });

  await page.goto(`/deals/${deal.id}`);
  const risk = page.getByRole('region', { name: 'Deal risk', exact: true });
  await expect(risk.getByText('High risk', { exact: true })).toBeVisible();
  await expect(risk.getByRole('listitem').first()).toContainText(
    'Confirm the close date',
  );
  const prioritize = risk.getByRole('button', {
    name: 'Prioritize with AI',
    exact: true,
  });
  await prioritize.focus();
  await page.keyboard.press('Enter');
  await expect(
    risk.getByRole('heading', { name: 'AI-prioritized factors' }),
  ).toBeVisible();
  await expect(risk.getByRole('listitem').first()).toContainText(
    'Review overdue follow-ups',
  );
  await expect(risk.getByText('High risk', { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 320, height: 780 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('.deal-risk')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);

  await page
    .getByRole('region', { name: 'Activity', exact: true })
    .getByRole('button', { name: 'Complete task Confirm the timeline' })
    .click();
  // Hovering the toast pauses it, so Undo is still there to reopen the task.
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await undo.hover();
  await expect(risk.getByText('Medium risk', { exact: true })).toBeVisible();
  await expect(risk.getByText('Review overdue follow-ups')).toHaveCount(0);
  await expect(
    risk.getByRole('heading', { name: 'AI-prioritized factors' }),
  ).toHaveCount(0);

  denyRiskRead = true;
  await undo.click();
  await expect(risk.getByText('Unable to assess this deal')).toBeVisible();
  await expect(risk.getByText('Medium risk', { exact: true })).toHaveCount(0);
  denyRiskRead = false;
  await risk.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(risk.getByText('High risk', { exact: true })).toBeVisible();

  const moved = await browserMutation(
    page,
    `${organization}/deals/${deal.id}/move`,
    {
      pipelineId: pipeline!.id,
      stageId: won.id,
      revision: deal.revision,
    },
    'PATCH',
  );
  expect(moved.status()).toBe(200);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Pending renewal' }),
  ).toBeVisible();
  await expect(risk).toHaveCount(0);
  await page.unrouteAll({ behavior: 'wait' });
});
