import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('answers a compound CRM question with a linked record and a workspace report', async ({
  page,
}) => {
  test.setTimeout(65000);
  const { organizationId } = await ownerWorkspace(page);
  const root = `organizations/${organizationId}`;
  const api = `/api/v1/${root}`;
  const contact = await browserMutation(page, `${root}/contacts`, {
    firstName: 'Morgan',
    lastName: 'Lee',
  });
  expect(contact.status()).toBe(201);
  const {
    contact: { id },
  } = (await contact.json()) as { contact: { id: string } };
  const lead = await browserMutation(page, `${root}/leads`, {
    firstName: 'Amara',
    source: 'Partner referrals',
  });
  expect(lead.status()).toBe(201);
  const report = await page.request.get(`${api}/reports/preview`, {
    params: { kind: 'LEAD_SOURCE', days: '7' },
  });
  expect(report.ok()).toBe(true);
  const reportData: unknown = await report.json();
  const question =
    'Find contacts named Morgan and show lead sources for the last 7 days.';
  await page.route(`**${api}/assistant/access`, (route) =>
    route.fulfill({ json: { available: true } }),
  );
  await page.route(`**${api}/assistant`, (route) => {
    const { query } = route.request().postDataJSON() as { query: string };
    return query === question
      ? route.fulfill({
          status: 201,
          json: {
            evidence: [
              {
                tool: 'find_records',
                filter: { kind: 'contact', keywords: 'Morgan', owner: null },
                records: [
                  { kind: 'contact', id, name: 'Morgan Lee', summary: '' },
                ],
                hasMore: false,
              },
              { tool: 'run_report', report: reportData },
            ],
          },
        })
      : route.fulfill({
          status: 422,
          contentType: 'application/problem+json',
          json: {
            type: 'about:blank',
            title: 'Unsupported question',
            status: 422,
            code: 'AI_ASSISTANT_UNSUPPORTED',
            detail: 'Try a question about CRM records.',
          },
        });
  });

  await page.goto('/directory');
  const launcher = page.getByRole('link', { name: 'Ask AI assistant' });
  await launcher.focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'CRM assistant', exact: true }),
  ).toBeVisible();
  const input = page.getByLabel('What would you like to look up?');
  await input.fill('Delete old leads.');
  await input.press('Enter');
  await expect(
    page.getByText('Try a question about CRM records.'),
  ).toBeVisible();
  await input.fill(question);
  await input.press('Enter');
  const sources = page.getByRole('region', { name: 'Sources', exact: true });
  await expect(sources.getByRole('status')).toHaveText('Completed 2 lookups.');
  await expect(
    sources.getByRole('heading', { name: 'Contacts · Directory lookup' }),
  ).toBeVisible();
  await expect(
    sources.getByRole('heading', { name: 'Lead sources · Last 7 days' }),
  ).toBeVisible();
  await expect(
    sources
      .getByRole('row')
      .filter({ hasText: 'Partner referrals' })
      .getByRole('cell', { name: '1', exact: true }),
  ).toBeVisible();

  await page.setViewportSize({ width: 320, height: 800 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('.assistant-page')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  const link = sources.getByRole('link', { name: 'Morgan Lee', exact: true });
  await expect(link).toHaveAttribute('href', `/contacts/${id}`);
  await link.click();
  await expect(
    page.getByRole('heading', { name: 'Morgan Lee', exact: true }),
  ).toBeVisible();
  await page.unrouteAll({ behavior: 'wait' });
});
