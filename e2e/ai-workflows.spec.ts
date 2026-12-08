import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('reviews an AI workflow draft and runs the edited task only after enabling and approval', async ({
  page,
}) => {
  test.setTimeout(75000);
  const { organizationId } = await ownerWorkspace(page);
  const root = `organizations/${organizationId}`;
  const api = `/api/v1/${root}`;
  const question = 'Create a follow-up task when a lead becomes qualified.';
  const original = 'Contact newly qualified lead';
  const taskTitle = 'Review qualification notes and call';
  await page.route(`**${api}/workflows/generate/access`, (route) =>
    route.fulfill({ json: { available: true } }),
  );
  await page.route(`**${api}/workflows/generate`, (route) => {
    const { query } = route.request().postDataJSON() as { query: string };
    return query === question
      ? route.fulfill({
          status: 201,
          json: {
            draft: {
              name: 'Lead qualification follow-up',
              definition: {
                trigger: { kind: 'LEAD_STATUS_CHANGED', status: 'QUALIFIED' },
                actions: [
                  { kind: 'CREATE_TASK', title: original, dueInDays: 1 },
                ],
                delayMinutes: 0,
                requireApproval: true,
              },
            },
          },
        })
      : route.fulfill({
          status: 422,
          contentType: 'application/problem+json',
          json: {
            type: 'about:blank',
            title: 'Unsupported workflow',
            status: 422,
            code: 'AI_WORKFLOW_UNSUPPORTED',
            detail: 'Try a lead event with a follow-up task.',
          },
        });
  });

  await page.goto('/workflows');
  const draftLink = page.getByRole('link', {
    name: 'Draft with AI',
    exact: true,
  });
  await draftLink.focus();
  await page.keyboard.press('Enter');
  const request = page.getByLabel('What should the workflow do?');
  await expect(request).toBeVisible();
  await request.fill('Send a scheduled webhook.');
  await request.press('Enter');
  await expect(
    page.getByText('Try a lead event with a follow-up task.'),
  ).toBeVisible();
  await request.fill(question);
  await request.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Review workflow draft' }),
  ).toBeFocused();
  await expect(page.getByLabel('When to run')).toHaveValue(
    'LEAD_STATUS_CHANGED',
  );
  await expect(page.getByLabel('Lead status', { exact: true })).toHaveValue(
    'QUALIFIED',
  );
  await expect(
    page.getByLabel('Require approval before actions run'),
  ).toBeChecked();
  await expect(page.getByLabel('Task title', { exact: true })).toHaveValue(
    original,
  );
  const beforeSave = await page.request.get(`${api}/workflows`);
  expect(beforeSave.ok()).toBe(true);
  expect(await beforeSave.json()).toEqual({ workflows: [] });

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
  await page.getByLabel('Task title', { exact: true }).fill(taskTitle);
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  const activate = page.getByRole('button', {
    name: 'Enable workflow',
    exact: true,
  });
  await expect(activate).toBeVisible();
  const history = page.getByRole('region', {
    name: 'Run history',
    exact: true,
  });

  async function qualify(name: string) {
    const saved = await browserMutation(page, `${root}/leads`, {
      firstName: name,
    });
    expect(saved.status()).toBe(201);
    const { lead } = (await saved.json()) as { lead: { id: string } };
    const qualified = await browserMutation(
      page,
      `${root}/leads/${lead.id}`,
      { revision: 0, status: 'QUALIFIED' },
      'PATCH',
    );
    expect(qualified.status()).toBe(200);
    return lead.id;
  }

  const pausedLead = await qualify('Paused workflow lead');
  const currentWorkflows = await page.request.get(`${api}/workflows`);
  const {
    workflows: [workflow],
  } = (await currentWorkflows.json()) as {
    workflows: { id: string; enabled: boolean }[];
  };
  expect(workflow!.enabled).toBe(false);
  const pausedRuns = await page.request.get(
    `${api}/workflows/${workflow!.id}/runs`,
  );
  expect(await pausedRuns.json()).toMatchObject({ runs: [] });
  await activate.click();
  await expect(
    page.getByRole('button', { name: 'Pause workflow', exact: true }),
  ).toBeVisible();
  const activeLead = await qualify('Enabled workflow lead');
  const approve = history.getByRole('button', {
    name: 'Approve run',
    exact: true,
  });
  await expect(approve).toBeVisible({ timeout: 15000 });
  const activeActivities = () =>
    page.request.get(`${api}/activities`, {
      params: { recordKind: 'lead', recordId: activeLead },
    });
  expect(await (await activeActivities()).json()).toMatchObject({ total: 0 });
  await approve.click();
  await expect(history.getByText('Succeeded', { exact: true })).toBeVisible({
    timeout: 15000,
  });
  expect(await (await activeActivities()).json()).toMatchObject({
    total: 1,
    activities: [{ kind: 'TASK', title: taskTitle }],
  });
  const pausedActivities = await page.request.get(`${api}/activities`, {
    params: { recordKind: 'lead', recordId: pausedLead },
  });
  expect(await pausedActivities.json()).toMatchObject({ total: 0 });
  await page.unrouteAll({ behavior: 'wait' });
});
