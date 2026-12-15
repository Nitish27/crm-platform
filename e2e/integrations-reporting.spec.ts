import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';
import { chooseOption } from './field-helpers';

test('builds a saved dashboard report from real leads and downloads CSV', async ({
  page,
}) => {
  const { organizationId } = await ownerWorkspace(page);
  const lead = await browserMutation(
    page,
    'organizations/' + organizationId + '/leads',
    {
      firstName: 'Jordan',
      source: 'Referral network',
    },
  );
  expect(lead.status()).toBe(201);
  await page.goto('/reports');
  await page.getByRole('button', { name: 'Build report', exact: true }).click();
  const builder = page.getByRole('region', {
    name: 'Build report',
    exact: true,
  });
  await builder.getByLabel('Report name').fill('Weekly sources');
  await builder.getByLabel('Dataset').selectOption('LEAD_SOURCE');
  await builder.getByLabel('Date range').selectOption('7');
  await builder.getByLabel('Scheduled snapshot').selectOption('WEEKLY');
  await builder.getByLabel('Pin to workspace dashboard').check();
  await builder
    .getByRole('button', { name: 'Preview report', exact: true })
    .click();
  await expect(
    builder.getByRole('rowheader', { name: 'Referral network', exact: true }),
  ).toBeVisible();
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
  await builder
    .getByRole('button', { name: 'Save report', exact: true })
    .click();
  const dashboard = page.getByRole('region', {
    name: 'Workspace dashboard',
    exact: true,
  });
  await expect(
    dashboard.getByRole('heading', { name: 'Weekly sources', exact: true }),
  ).toBeVisible();
  const result = page.getByRole('region', {
    name: 'Weekly sources result',
    exact: true,
  });
  await expect(result.getByText(/Next scheduled snapshot/)).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    result.getByRole('button', { name: 'Download CSV', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('crm-report.csv');
  expect(await readFile((await download.path())!, 'utf8')).toContain(
    '"Referral network","1"',
  );
  await result
    .getByRole('button', { name: 'Latest snapshot', exact: true })
    .click();
  await expect(result.getByText('No scheduled snapshot yet.')).toBeVisible();
});

test('previews and delivers a template to local SMTP and downloads a meeting calendar file', async ({
  page,
}) => {
  test.setTimeout(70_000);
  const { organizationId } = await ownerWorkspace(page);
  const contact = await browserMutation(
    page,
    'organizations/' + organizationId + '/contacts',
    {
      firstName: 'Taylor',
      lastName: 'Moss',
      email: 'integration-' + organizationId + '@example.test',
    },
  );
  expect(contact.status()).toBe(201);
  await page.goto('/integrations');
  await page.getByRole('button', { name: 'New template', exact: true }).click();
  const template = page.getByRole('dialog', {
    name: 'New email template',
    exact: true,
  });
  await template.getByLabel('Template name').fill('Personal follow-up');
  await template.getByLabel('Subject').fill('Hello {{firstName}}');
  await template
    .getByLabel('Message body')
    .fill('Thank you for meeting with {{workspace}}.');
  await template
    .getByRole('button', { name: 'Save template', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Compose email', exact: true })
    .click();
  const composer = page.getByRole('dialog', {
    name: 'Send contact email',
    exact: true,
  });
  await chooseOption(page, composer, 'Recipient', 'Taylor Moss');
  const preview = composer.getByRole('region', {
    name: 'Message preview',
    exact: true,
  });
  await expect(
    preview.getByText('Hello Taylor', { exact: true }),
  ).toBeVisible();
  await expect(
    preview.getByText('Thank you for meeting with Evergreen workspace.', {
      exact: true,
    }),
  ).toBeVisible();
  await composer
    .getByRole('button', { name: 'Send email', exact: true })
    .click();
  await expect(
    page
      .getByRole('region', { name: 'Recent email', exact: true })
      .getByText('Sent', { exact: true }),
  ).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: 'Calendar', exact: true }).click();
  const meetings = page.getByRole('region', { name: 'Meetings', exact: true });
  await meetings
    .getByRole('button', { name: 'Schedule meeting', exact: true })
    .click();
  const editor = page.getByRole('dialog', {
    name: 'Schedule meeting',
    exact: true,
  });
  await editor.getByLabel('Meeting title').fill('Discovery, agenda');
  await editor.getByLabel('Starts at (UTC)').fill('2027-06-01T09:00');
  await editor.getByLabel('Ends at (UTC)').fill('2027-06-01T09:30');
  await editor
    .getByRole('button', { name: 'Save meeting', exact: true })
    .click();
  await expect(
    meetings.getByRole('heading', { name: 'Discovery, agenda', exact: true }),
  ).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    meetings
      .getByRole('button', { name: 'Download .ics', exact: true })
      .click(),
  ]);
  const calendar = await readFile((await download.path())!, 'utf8');
  expect(calendar).toContain('DTSTART:20270601T090000Z');
  expect(calendar).toContain('SUMMARY:Discovery\\, agenda');
});
