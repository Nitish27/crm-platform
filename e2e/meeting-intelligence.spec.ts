import { spawnSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import type { IntegrationsOverview } from '@crm/contracts';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('edits a clip transcript, reviews a recap, and reads the approved result on the calendar', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const inputWarnings: string[] = [];
  page.on('console', (message) => {
    if (
      /changing an? (?:uncontrolled input to be controlled|controlled input to be uncontrolled)/.test(
        message.text(),
      )
    )
      inputWarnings.push(message.text());
  });
  const { email, organizationId } = await ownerWorkspace(page);
  const integrationPath = `organizations/${organizationId}/integrations`;
  const created = await browserMutation(page, integrationPath + '/meetings', {
    title: 'Proposal meeting',
    description: '',
    contactId: null,
    startsAt: '2020-01-01T10:00:00.000Z',
    endsAt: '2020-01-01T10:30:00.000Z',
  });
  expect(created.status()).toBe(201);
  const {
    meeting: { id: meetingId },
  } = await created.json();
  const fixture = spawnSync(
    'pnpm',
    ['--filter', '@crm/api', 'exec', 'tsx', 'test/prepare-e2e-summary.ts'],
    {
      env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
      input: JSON.stringify({ organizationId, email, meetingId }),
      encoding: 'utf8',
      timeout: 15_000,
    },
  );
  expect(fixture.status).toBe(0);
  const base = '/api/v1/' + integrationPath;
  const recap = base + '/meetings/' + meetingId + '/recap';
  const transcript = 'The proposal will be ready for next Tuesday.';
  const revised = 'The proposal will be ready for next Friday.';
  // AI responses are fixture-backed. Approval and subsequent reads use the live API.
  await page.route('**' + base, async (route) => {
    const response = await route.fetch();
    const data = (await response.json()) as IntegrationsOverview;
    await route.fulfill({
      response,
      json: {
        ...data,
        meetings: data.meetings.map((meeting) =>
          meeting.id === meetingId
            ? { ...meeting, canDraftRecap: true }
            : meeting,
        ),
      },
    });
  });
  await page.route('**' + recap, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), available: true },
    });
  });
  const clip = Buffer.alloc(48);
  clip.write('RIFF', 0);
  clip.write('WAVE', 8);
  await page.route('**' + recap + '/transcribe', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      revision: 0,
      audio: clip.toString('base64'),
    });
    await route.fulfill({ status: 201, json: { transcript } });
  });
  await page.route('**' + recap + '/draft', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      revision: 0,
      transcript: revised,
    });
    await route.fulfill({
      status: 201,
      json: {
        draftId: fixture.stdout.trim(),
        summary: {
          title: 'Proposal recap',
          overview: 'The proposal was discussed.',
          keyPoints: [],
          decisions: ['Updated terms.'],
          actionItems: ['Send the proposal on Friday.'],
        },
      },
    });
  });

  await page.goto('/integrations');
  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  await page
    .getByRole('button', { name: 'Meeting recap', exact: true })
    .click();
  const source = page.getByRole('dialog', {
    name: 'Meeting recap',
    exact: true,
  });
  await source
    .getByLabel('Audio clip (optional)')
    .setInputFiles({ name: 'clip.wav', mimeType: 'audio/wav', buffer: clip });
  await source
    .getByRole('button', { name: 'Transcribe audio', exact: true })
    .click();
  await expect(source.getByLabel('Transcript', { exact: true })).toHaveValue(
    transcript,
  );
  await source.getByLabel('Transcript', { exact: true }).fill(revised);
  await source
    .getByRole('button', { name: 'Generate recap', exact: true })
    .click();
  const review = page.getByRole('dialog', {
    name: 'Review meeting recap',
    exact: true,
  });
  await expect(review.getByLabel('Recap text')).toHaveValue(
    /Decisions[\s\S]+Action items/,
  );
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

  await review.getByLabel('Recap title').fill('Approved proposal recap');
  await review
    .getByLabel('Recap text')
    .fill('Send the approved proposal on Friday.');
  await review
    .getByRole('button', { name: 'Back to transcript', exact: true })
    .click();
  await expect(source.getByLabel('Transcript', { exact: true })).toHaveValue(
    revised,
  );
  await expect(source.getByLabel('Audio clip (optional)')).toHaveValue('');
  await source
    .getByRole('button', { name: 'Return to draft', exact: true })
    .click();
  await expect(review.getByLabel('Recap title')).toHaveValue(
    'Approved proposal recap',
  );
  await review.getByRole('button', { name: 'Save recap', exact: true }).click();
  await expect(review).toBeHidden();
  await page.unrouteAll({ behavior: 'wait' });
  await page
    .getByRole('button', { name: 'Meeting recap', exact: true })
    .click();
  await expect(
    source.getByRole('heading', { name: 'Approved proposal recap' }),
  ).toBeVisible();
  await expect(
    source.getByText('Send the approved proposal on Friday.', { exact: true }),
  ).toBeVisible();
  await expect(source.getByText(transcript, { exact: true })).toHaveCount(0);
  expect(inputWarnings).toEqual([]);
});
