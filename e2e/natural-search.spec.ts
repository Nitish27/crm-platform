import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('shows interpreted filters and opens a real record after a natural-language search', async ({
  page,
}) => {
  test.setTimeout(65000);
  const { organizationId } = await ownerWorkspace(page);
  const root = `organizations/${organizationId}`;
  const created = await browserMutation(page, `${root}/contacts`, {
    firstName: 'Morgan',
    lastName: 'Lee',
    email: 'morgan@example.test',
  });
  expect(created.status()).toBe(201);
  const { contact } = (await created.json()) as { contact: { id: string } };
  const path = `**/api/v1/${root}/directory/natural-search`;
  await page.route(`${path}/access`, (route) =>
    route.fulfill({ json: { available: true } }),
  );
  await page.route(path, async (route) => {
    const { query } = route.request().postDataJSON() as { query: string };
    if (query === 'Send an email') {
      await route.fulfill({
        status: 422,
        contentType: 'application/problem+json',
        json: {
          type: 'about:blank',
          title: 'Unsupported search',
          status: 422,
          code: 'AI_SEARCH_UNSUPPORTED',
          detail: 'Try asking for a record search.',
        },
      });
      return;
    }
    const keywords = query === 'Find contacts named Morgan' ? 'Morgan' : 'Nora';
    await route.fulfill({
      status: 201,
      json: {
        filters: {
          kind: 'contact',
          keywords,
          owner: null,
          leadStatus: null,
          dealStatus: null,
          closeFrom: null,
          closeThrough: null,
          sort: 'name',
        },
        records:
          keywords === 'Morgan'
            ? [
                {
                  kind: 'contact',
                  id: contact.id,
                  name: 'Morgan Lee',
                  summary: 'morgan@example.test',
                },
              ]
            : [],
        hasMore: false,
      },
    });
  });

  await page.goto('/directory');
  const questionMode = page.getByRole('button', {
    name: 'Ask in plain language',
  });
  await questionMode.focus();
  await page.keyboard.press('Enter');
  await expect(questionMode).toHaveAttribute('aria-pressed', 'true');
  const question = page.getByLabel('What records are you looking for?');
  await question.fill('Send an email');
  await question.press('Enter');
  await expect(page.getByText('Try asking for a record search.')).toBeVisible();
  await question.fill('Find contacts named Nora');
  await question.press('Enter');
  await expect(
    page.getByText('No matching records', { exact: true }),
  ).toBeVisible();
  await question.fill('Find contacts named Morgan');
  await question.press('Enter');
  const search = page.getByRole('region', { name: 'Natural-language search' });
  await expect(
    search.getByRole('heading', { name: 'Interpreted filters' }),
  ).toBeVisible();
  await expect(search.getByText('Morgan', { exact: true })).toBeVisible();
  await expect(search.getByRole('status')).toHaveText('Showing 1 record.');

  await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('.directory-page')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.getByRole('button', { name: 'Search with keywords' }).click();
  const keywordSearch = page.getByLabel('Search all CRM records');
  await keywordSearch.fill('Morgan');
  await keywordSearch.press('Enter');
  const match = page.getByRole('link', { name: 'Morgan Lee', exact: true });
  await expect(match).toBeVisible();

  await questionMode.click();
  await question.fill('Find contacts named Morgan');
  await question.press('Enter');
  await expect(match).toHaveAttribute('href', `/contacts/${contact.id}`);
  await match.click();
  await expect(
    page.getByRole('heading', { name: 'Morgan Lee', exact: true }),
  ).toBeVisible();
  await page.unrouteAll({ behavior: 'wait' });
});
