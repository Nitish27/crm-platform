import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { signIn, verifiedAccount } from './auth-helpers';

export async function ownerWorkspace(page: Page, request: APIRequestContext) {
  const email = await verifiedAccount(page, request);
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
  await expect(
    page.getByRole('heading', { name: 'Evergreen workspace', exact: true }),
  ).toBeVisible();
  const directory = (await (
    await page.request.get('/api/v1/organizations')
  ).json()) as { activeOrganization: { id: string } };
  return { email, organizationId: directory.activeOrganization.id };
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
