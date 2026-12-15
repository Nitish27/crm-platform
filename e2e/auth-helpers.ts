import { expect, type Page, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export const testPassword = 'a long and memorable passphrase';
export function accountEmail(): string {
  return `e2e-${randomUUID()}-${process.env.CRM_E2E_RUN_ID}@example.test`;
}
export async function emailLink(
  request: APIRequestContext,
  email: string,
  subject: string,
): Promise<string> {
  let id = '';
  await expect
    .poll(
      async () => {
        const response = await request.get(
          `http://127.0.0.1:58025/api/v1/search?query=${encodeURIComponent(`to:${email} subject:"${subject}"`)}`,
        );
        if (!response.ok()) return false;
        const body = (await response.json()) as { messages: { ID: string }[] };
        id = body.messages[0]?.ID ?? '';
        return Boolean(id);
      },
      {
        timeout: 15000,
        message: 'Expected an email captured by local Mailpit',
      },
    )
    .toBe(true);
  const response = await request.get(
    `http://127.0.0.1:58025/api/v1/message/${id}`,
  );
  const message = (await response.json()) as { Text: string };
  const link = message.Text.match(
    /http:\/\/localhost:5174\/(?:verify-email|reset-password|accept-invitation)#token=[a-f0-9]{64}/,
  )?.[0];
  if (!link)
    throw new Error('Expected a local account link in the captured email');
  return link;
}
export async function registerAccount(page: Page, email: string) {
  await page.goto('/sign-up');
  await page
    .getByRole('textbox', { name: 'Full name', exact: true })
    .fill('Alex Morgan');
  await page
    .getByRole('textbox', { name: 'Email address', exact: true })
    .fill(email);
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Check your inbox', exact: true }),
  ).toBeVisible();
}
export async function signIn(
  page: Page,
  email: string,
  password = testPassword,
  visitSecurity = true,
) {
  await page.goto('/sign-in');
  await page
    .getByRole('textbox', { name: 'Email address', exact: true })
    .fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/(?:onboarding|workspace)$/);
  if (!visitSecurity) return;
  await page.goto('/settings/security');
  await expect(
    page.getByRole('heading', { name: 'Account security', exact: true }),
  ).toBeVisible();
}

export async function verifiedAccount(page: Page, request: APIRequestContext) {
  const email = accountEmail();
  await registerAccount(page, email);
  await page.goto(
    await emailLink(request, email, 'Verify your CRM Platform email'),
  );
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Email verified', exact: true }),
  ).toBeVisible();
  return email;
}

/** The workspace switcher names the workspace that Home is showing. */
export const currentWorkspace = (page: Page, name: string) =>
  page.getByRole('button', { name: `Switch workspace, ${name}`, exact: true });
