import { expect, type BrowserContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  currentWorkspace,
  accountEmail,
  signIn,
  testPassword,
} from './auth-helpers';

export function createCollaborationAccount(id?: string) {
  const email = accountEmail();
  // Auth journeys cover registration/verification. Collaboration fixtures avoid
  // exhausting their real per-IP quotas while retaining actual UI sign-in.
  const fixture = spawnSync(
    'pnpm',
    [
      '--filter',
      '@crm/api',
      'exec',
      'tsx',
      'test/create-e2e-account.ts',
      ...(id ? [id] : []),
    ],
    {
      env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
      input: JSON.stringify({
        name: 'Alex Morgan',
        email,
        password: testPassword,
      }),
      encoding: 'utf8',
      timeout: 15000,
    },
  );
  if (fixture.status !== 0)
    throw new Error(
      'Could not create the isolated collaboration account fixture',
    );
  return email;
}

export async function ownerWorkspace(page: Page) {
  const email = createCollaborationAccount();
  await signIn(page, email, undefined, false);
  await page
    .getByLabel('Workspace name', { exact: true })
    .fill('Evergreen workspace');
  await page
    .getByLabel('Workspace identifier', { exact: true })
    .fill(`team-${randomUUID()}`);
  await page
    .getByRole('button', { name: 'Review workspace', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(currentWorkspace(page, 'Evergreen workspace')).toBeVisible();
  const directory = (await (
    await page.request.get('/api/v1/organizations')
  ).json()) as { activeOrganization: { id: string } };
  return { email, organizationId: directory.activeOrganization.id };
}
let shared: Awaited<ReturnType<BrowserContext['cookies']>> | undefined;
/**
 * A new workspace for an owner who signed in once for the whole worker. The API
 * limits sign-ins from one address and every test shares one, so prefer this to
 * ownerWorkspace unless the test needs an account of its own.
 */
export async function freshWorkspace(page: Page) {
  if (shared) await page.context().addCookies(shared);
  else {
    await signIn(page, createCollaborationAccount(), undefined, false);
    shared = await page.context().cookies();
  }
  const created = await browserMutation(page, 'organizations', {
    name: 'Evergreen workspace',
    slug: `team-${randomUUID()}`,
    // Tests work out due dates in UTC, so the workspace's day has to match.
    timeZone: 'UTC',
    requestKey: randomUUID(),
  });
  expect(created.status()).toBe(201);
  const { organization } = (await created.json()) as {
    organization: { id: string };
  };
  await page.goto('/workspace');
  await expect(currentWorkspace(page, 'Evergreen workspace')).toBeVisible();
  return { organizationId: organization.id };
}
export async function browserMutation(
  page: Page,
  path: string,
  body: object,
  method = 'POST',
) {
  const seed = (await (
    await page.request.get('/api/v1/auth/session')
  ).json()) as { csrfToken: string };
  return page.request.fetch(`/api/v1/${path}`, {
    method,
    headers: {
      Origin: 'http://localhost:5174',
      'X-CSRF-Token': seed.csrfToken,
      'Content-Type': 'application/json',
    },
    data: body,
  });
}
export async function inviteThroughUi(
  page: Page,
  email: string,
  role = 'Member',
) {
  await page.goto('/members');
  await page
    .getByRole('button', { name: 'Invite member', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Invite a member',
    exact: true,
  });
  await dialog.getByLabel('Email address', { exact: true }).fill(email);
  await dialog
    .getByLabel('Role', { exact: true })
    .selectOption({ label: role });
  await dialog
    .getByRole('button', { name: 'Send invitation', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
}
