import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { signIn, verifiedAccount } from './auth-helpers';

async function details(page: Page, name: string, slug: string) {
  await page.getByLabel('Workspace name', { exact: true }).fill(name);
  await page.getByLabel('Workspace identifier', { exact: true }).fill(slug);
  await page
    .getByRole('button', { name: 'Review workspace', exact: true })
    .click();
}
test('first workspace is reviewed, created, and restored on reload', async ({
  page,
  request,
}) => {
  const email = await verifiedAccount(page, request);
  await signIn(page, email, undefined, false);
  await page.goto('/workspace');
  await expect(
    page.getByRole('heading', { name: 'Create your workspace', exact: true }),
  ).toBeVisible();
  const slug = `studio-${randomUUID()}`;
  await details(page, 'Northstar Studio', slug);
  await expect(
    page.getByRole('heading', { name: 'Review your workspace', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Back to details', exact: true })
    .click();
  await expect(page.getByLabel('Workspace name', { exact: true })).toHaveValue(
    'Northstar Studio',
  );
  await page
    .getByRole('button', { name: 'Review workspace', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Northstar Studio', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Your setup', exact: true })
      .getByText('Workspace created', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Northstar Studio', exact: true }),
  ).toBeVisible();
});

async function createWorkspace(
  page: Page,
  name: string,
  slug = `space-${randomUUID()}`,
) {
  await page.goto('/workspaces/new');
  await expect(
    page.getByLabel('Workspace name', { exact: true }),
  ).toBeVisible();
  await details(page, name, slug);
  await page
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  return slug;
}
test('slug conflicts focus the field and preserve the draft; the directory searches actual memberships', async ({
  page,
  request,
}) => {
  const email = await verifiedAccount(page, request);
  await signIn(page, email, undefined, false);
  const slug = await createWorkspace(page, 'Original workspace');
  await page.goto('/workspaces/new');
  await page
    .getByRole('button', { name: 'Review workspace', exact: true })
    .click();
  await expect(
    page.getByLabel('Workspace name', { exact: true }),
  ).toBeFocused();
  await details(page, 'Second workspace', slug);
  await page
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(
    page.getByLabel('Workspace identifier', { exact: true }),
  ).toBeFocused();
  await expect(page.getByLabel('Workspace name', { exact: true })).toHaveValue(
    'Second workspace',
  );
  await page
    .getByLabel('Workspace identifier', { exact: true })
    .fill(`other-${randomUUID()}`);
  await page
    .getByRole('button', { name: 'Review workspace', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Second workspace', exact: true }),
  ).toBeVisible();
  await page.goto('/workspaces');
  await page.getByLabel('Search workspaces', { exact: true }).fill('Original');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Original workspace', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Second workspace', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Open Original workspace', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Original workspace', exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL('/workspace');
});
test('a lost creation acknowledgement retries the same request without duplicating the workspace', async ({
  page,
  request,
}) => {
  const email = await verifiedAccount(page, request);
  await signIn(page, email, undefined, false);
  const keys: string[] = [];
  await page.route('**/api/v1/organizations', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    keys.push(
      (route.request().postDataJSON() as { requestKey: string }).requestKey,
    );
    if (keys.length === 1) {
      await route.fetch();
      return route.abort('failed');
    }
    return route.continue();
  });
  await details(page, 'Retry workspace', `retry-${randomUUID()}`);
  await page
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(
    page.getByText(
      'Unable to reach services. Check your connection and try again.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Review your workspace', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Retry workspace', exact: true }),
  ).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  const directory = await page.request.get('/api/v1/organizations');
  expect(((await directory.json()) as { total: number }).total).toBe(1);
});
test('switching updates another tab and a delayed old-scope response cannot replace the new workspace', async ({
  page,
  context,
  request,
}) => {
  const email = await verifiedAccount(page, request);
  await signIn(page, email, undefined, false);
  await createWorkspace(page, 'Alpha workspace');
  await createWorkspace(page, 'Beta workspace');
  const directory = (await (
    await page.request.get('/api/v1/organizations')
  ).json()) as { organizations: { id: string; name: string }[] };
  const betaId = directory.organizations.find(
    (organization) => organization.name === 'Beta workspace',
  )!.id;
  const other = await context.newPage();
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const waiting = new Promise<void>((resolve) => {
    started = resolve;
  });
  await other.route(`**/api/v1/organizations/${betaId}`, async (route) => {
    const response = await route.fetch();
    started();
    await gate;
    await route.fulfill({ response }).catch(() => undefined);
  });
  await other.goto('/workspace');
  await waiting;
  await page
    .getByRole('button', { name: 'Switch workspace', exact: true })
    .click();
  await page.getByRole('menuitem', { name: /^Alpha workspace/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Alpha workspace', exact: true }),
  ).toBeVisible();
  await expect(
    other.getByRole('heading', { name: 'Alpha workspace', exact: true }),
  ).toBeVisible();
  release();
  await other.unrouteAll({ behavior: 'wait' });
  await expect(
    other.getByRole('heading', { name: 'Beta workspace', exact: true }),
  ).toHaveCount(0);
  await other.reload();
  await expect(
    other.getByRole('heading', { name: 'Alpha workspace', exact: true }),
  ).toBeVisible();
  await other.close();
});
test('tenant read errors hide the workspace data and logout clears entry access', async ({
  page,
  request,
}) => {
  const email = await verifiedAccount(page, request);
  await signIn(page, email, undefined, false);
  await createWorkspace(page, 'Protected workspace');
  await page.route(/\/api\/v1\/organizations\/[a-f0-9-]{36}$/, (route) =>
    route.fulfill({
      status: 404,
      contentType: 'application/problem+json',
      body: JSON.stringify({
        status: 404,
        detail: 'The requested resource was not found.',
      }),
    }),
  );
  await page.reload();
  await expect(
    page.getByText('Workspace unavailable', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Protected workspace', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Account menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Welcome back', exact: true }),
  ).toBeVisible();
  await page.goto('/workspace');
  await expect(page).toHaveURL('/sign-in');
});

test('another tab switching workspace preserves an unfinished workspace draft', async ({
  page,
  context,
  request,
}) => {
  const email = await verifiedAccount(page, request);
  await signIn(page, email, undefined, false);
  await createWorkspace(page, 'Draft alpha');
  await createWorkspace(page, 'Draft beta');
  const other = await context.newPage();
  await other.goto('/workspace');
  await expect(
    other.getByRole('heading', { name: 'Draft beta', exact: true }),
  ).toBeVisible();
  await page.goto('/workspaces/new');
  await page
    .getByLabel('Workspace name', { exact: true })
    .fill('Unfinished draft');
  await other
    .getByRole('button', { name: 'Switch workspace', exact: true })
    .click();
  await other.getByRole('menuitem', { name: /^Draft alpha/ }).click();
  await expect(
    other.getByRole('heading', { name: 'Draft alpha', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Workspace name', { exact: true })).toHaveValue(
    'Unfinished draft',
  );
  await other.close();
});
