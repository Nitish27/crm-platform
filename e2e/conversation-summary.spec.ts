import { spawnSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('reviews an editable summary and saves the approved text on the record timeline', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { email, organizationId } = await ownerWorkspace(page);
  const added = await browserMutation(
    page,
    `organizations/${organizationId}/contacts`,
    { firstName: 'Avery' },
  );
  expect(added.status()).toBe(201);
  const {
    contact: { id: contactId },
  } = await added.json();
  const fixture = spawnSync(
    'pnpm',
    ['--filter', '@crm/api', 'exec', 'tsx', 'test/prepare-e2e-summary.ts'],
    {
      env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
      input: JSON.stringify({ email, organizationId, contactId }),
      encoding: 'utf8',
      timeout: 15_000,
    },
  );
  expect(fixture.status).toBe(0);
  const draftId = fixture.stdout.trim();
  const root = `/api/v1/organizations/${organizationId}/activities/conversation-summary`;
  const source =
    'Avery asked for a proposal. Casey agreed to send a revised estimate on Friday.';
  await page.route('**' + root + '/access', async (route) => {
    await route.fulfill({ status: 200, json: { available: true } });
  });
  await page.route('**' + root + '/draft', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      record: { kind: 'contact', id: contactId },
      revision: 0,
      conversation: source,
    });
    await route.fulfill({
      status: 201,
      json: {
        draftId,
        summary: {
          title: 'Proposal discussion',
          overview: 'Avery asked for a proposal.',
          keyPoints: ['A revised estimate is needed.'],
          actionItems: ['Casey will send the estimate on Friday.'],
        },
      },
    });
  });

  await page.goto('/contacts/' + contactId);
  const timeline = page.getByRole('region', {
    name: 'Activity timeline',
    exact: true,
  });
  await page
    .getByRole('region', { name: 'Activity', exact: true })
    .getByRole('button', { name: 'More ways to add', exact: true })
    .click();
  await page
    .getByRole('menuitem', { name: 'Summarize conversation', exact: true })
    .click();
  const composer = page.getByRole('dialog', {
    name: 'Summarize conversation',
    exact: true,
  });
  await composer.getByLabel('Conversation text', { exact: true }).fill(source);
  await composer
    .getByRole('button', { name: 'Generate summary', exact: true })
    .click();
  const review = page.getByRole('dialog', {
    name: 'Review conversation summary',
    exact: true,
  });
  await expect(review.getByLabel('Summary note')).toHaveValue(
    /Key points[\s\S]+Action items/,
  );
  await expect(
    timeline.getByText('Proposal discussion', { exact: true }),
  ).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('[role=dialog]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);

  await review.getByLabel('Note title').fill('Reviewed proposal notes');
  await review
    .getByLabel('Summary note')
    .fill('Casey will send the approved estimate on Friday.');
  await review.getByRole('button', { name: 'Back to conversation' }).click();
  await composer.getByRole('button', { name: 'Return to draft' }).click();
  await expect(review.getByLabel('Note title')).toHaveValue(
    'Reviewed proposal notes',
  );
  await review.getByRole('button', { name: 'Save summary note' }).click();
  await expect(review).toBeHidden();
  await expect(
    timeline.getByText('Reviewed proposal notes', { exact: true }),
  ).toBeVisible();
  await expect(
    timeline.getByText('Casey will send the approved estimate on Friday.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(timeline.getByRole('status')).toHaveText('1 entry');
});
