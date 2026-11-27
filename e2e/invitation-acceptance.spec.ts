import { expect, test } from '@playwright/test';
import {
  accountEmail,
  emailLink,
  signIn,
  testPassword,
  verifiedAccount,
} from './auth-helpers';
import { inviteThroughUi, ownerWorkspace } from './collaboration-helpers';

test('a new invitee signs up, verifies in another tab and returns to accept without persistent credentials', async ({
  page,
  request,
  browser,
}) => {
  await ownerWorkspace(page, request);
  const email = accountEmail();
  await inviteThroughUi(page, email);
  const link = await emailLink(
    request,
    email,
    'Your CRM Platform workspace invitation',
  );
  const context = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const recipient = await context.newPage();
    await recipient.goto(link);
    await expect(recipient).not.toHaveURL(/token=/);
    await recipient
      .getByRole('link', { name: 'Create an account', exact: true })
      .click();
    await recipient.getByLabel('Full name', { exact: true }).fill('Sam Rivera');
    await recipient.getByLabel('Email address', { exact: true }).fill(email);
    await recipient.getByLabel('Password', { exact: true }).fill(testPassword);
    await recipient
      .getByRole('button', { name: 'Create account', exact: true })
      .click();
    await expect(
      recipient.getByRole('heading', { name: 'Check your inbox', exact: true }),
    ).toBeVisible();
    const verification = await context.newPage();
    await verification.goto(
      await emailLink(request, email, 'Verify your CRM Platform email'),
    );
    await verification
      .getByRole('button', { name: 'Verify email', exact: true })
      .click();
    await expect(
      verification.getByRole('heading', {
        name: 'Email verified',
        exact: true,
      }),
    ).toBeVisible();
    await verification.close();
    await recipient
      .getByRole('link', { name: 'Back to sign in', exact: true })
      .click();
    await recipient.getByLabel('Email address', { exact: true }).fill(email);
    await recipient.getByLabel('Password', { exact: true }).fill(testPassword);
    await recipient
      .getByRole('button', { name: 'Sign in', exact: true })
      .click();
    await expect(recipient).toHaveURL('/accept-invitation');
    await recipient
      .getByRole('button', { name: 'Review invitation', exact: true })
      .click();
    await recipient
      .getByRole('button', { name: 'Accept invitation', exact: true })
      .click();
    await expect(
      recipient.getByRole('heading', {
        name: 'Evergreen workspace',
        exact: true,
      }),
    ).toBeVisible();
    const token = new URL(link).hash.split('=')[1]!;
    expect(
      await recipient.evaluate(
        (secret) =>
          JSON.stringify({ ...localStorage, ...sessionStorage }).includes(
            secret,
          ),
        token,
      ),
    ).toBe(false);
  } finally {
    await context.close();
  }
});
test('wrong accounts cannot inspect invitations and resend/revoke invalidate the emailed links', async ({
  page,
  request,
  browser,
}) => {
  await ownerWorkspace(page, request);
  const context = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const recipient = await context.newPage();
    const email = await verifiedAccount(recipient, request);
    await inviteThroughUi(page, email, 'Viewer');
    const original = await emailLink(
      request,
      email,
      'Your CRM Platform workspace invitation',
    );
    const wrongAccount = await page.context().newPage();
    await wrongAccount.goto(original);
    await wrongAccount
      .getByRole('button', { name: 'Review invitation', exact: true })
      .click();
    await expect(wrongAccount.getByRole('alert')).toContainText(
      'Sign in with the verified email address',
    );
    await expect(
      wrongAccount.getByRole('button', {
        name: 'Accept invitation',
        exact: true,
      }),
    ).toHaveCount(0);
    await wrongAccount.close();
    const row = page.getByRole('row').filter({ hasText: email });
    await row
      .getByRole('button', { name: 'Resend invitation', exact: true })
      .click();
    await page
      .getByRole('dialog', { name: 'Resend this invitation?', exact: true })
      .getByRole('button', { name: 'Resend invitation', exact: true })
      .click();
    let replacement = original;
    await expect
      .poll(
        async () => {
          replacement = await emailLink(
            request,
            email,
            'Your CRM Platform workspace invitation',
          );
          return replacement !== original;
        },
        { timeout: 15000 },
      )
      .toBe(true);
    await signIn(recipient, email, undefined, false);
    await recipient.goto(original);
    await recipient
      .getByRole('button', { name: 'Review invitation', exact: true })
      .click();
    await expect(recipient.getByRole('alert')).toContainText(
      'invalid, expired, revoked, or already accepted',
    );
    await row
      .getByRole('button', { name: 'Revoke invitation', exact: true })
      .click();
    await page
      .getByRole('dialog', { name: 'Revoke this invitation?', exact: true })
      .getByRole('button', { name: 'Revoke invitation', exact: true })
      .click();
    await expect(row.getByText('Revoked', { exact: true })).toBeVisible();
    await recipient.goto(replacement);
    await recipient
      .getByRole('button', { name: 'Review invitation', exact: true })
      .click();
    await expect(recipient.getByRole('alert')).toContainText(
      'invalid, expired, revoked, or already accepted',
    );
  } finally {
    await context.close();
  }
});
