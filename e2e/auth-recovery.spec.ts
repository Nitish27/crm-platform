import { expect, test } from '@playwright/test';
import {
  accountEmail,
  emailLink,
  registerAccount,
  signIn,
  testPassword,
  verifiedAccount,
} from './auth-helpers';

test('ending other sessions requires the current password and preserves this browser', async ({
  page,
  request,
  browser,
}) => {
  const email = await verifiedAccount(page, request);
  await signIn(page, email);
  const otherContext = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const other = await otherContext.newPage();
    await signIn(other, email);
    await page
      .getByRole('button', { name: 'Refresh sessions', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'End other sessions', exact: true })
      .click();
    const dialog = page.getByRole('dialog', {
      name: 'Sign out other browsers',
    });
    await dialog
      .getByLabel('Current password', { exact: true })
      .fill('an incorrect password');
    await dialog
      .getByRole('button', { name: 'Confirm sign out', exact: true })
      .click();
    await expect(dialog.getByRole('alert')).toContainText(
      'Email or password is incorrect',
    );
    await other.reload();
    await expect(
      other.getByRole('heading', { name: 'Account security', exact: true }),
    ).toBeVisible();
    await dialog
      .getByLabel('Current password', { exact: true })
      .fill(testPassword);
    await dialog
      .getByRole('button', { name: 'Confirm sign out', exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    await other.reload();
    await expect(
      other.getByRole('heading', { name: 'Welcome back', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Account security', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'End other sessions', exact: true }),
    ).toBeDisabled();
  } finally {
    await otherContext.close();
  }
});

test('password recovery ends existing sessions and rejects a reused link', async ({
  page,
  request,
  browser,
}) => {
  const email = await verifiedAccount(page, request);
  await signIn(page, email);
  const otherContext = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const other = await otherContext.newPage();
    await signIn(other, email);
    await page.goto('/forgot-password');
    await page.getByRole('textbox', { name: 'Email address' }).fill(email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(
      page.getByRole('heading', { name: 'Check your inbox', exact: true }),
    ).toBeVisible();
    const link = await emailLink(
      request,
      email,
      'Reset your CRM Platform password',
    );
    await page.goto(link);
    await expect(
      page.getByRole('heading', { name: 'Choose a new password' }),
    ).toBeVisible();
    await expect(page).not.toHaveURL(/token=/);
    const password = 'a new memorable and secure passphrase';
    await page.getByLabel('New password', { exact: true }).fill(password);
    await page
      .getByLabel('Confirm new password', { exact: true })
      .fill('not the same password');
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(
      page.getByText('Passwords must match.', { exact: true }),
    ).toBeVisible();
    await page
      .getByLabel('Confirm new password', { exact: true })
      .fill(password);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(
      page.getByRole('heading', { name: 'Password updated', exact: true }),
    ).toBeVisible();
    await other.reload();
    await expect(
      other.getByRole('heading', { name: 'Welcome back', exact: true }),
    ).toBeVisible();
    await page.goto(link);
    await page.getByLabel('New password', { exact: true }).fill(password);
    await page
      .getByLabel('Confirm new password', { exact: true })
      .fill(password);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByRole('alert')).toContainText('already been used');
    await signIn(page, email, password);
  } finally {
    await otherContext.close();
  }
});

test('session controls revoke another browser and broadcast sign-out to an open tab', async ({
  page,
  request,
  browser,
  context,
}) => {
  const email = await verifiedAccount(page, request);
  await signIn(page, email);
  const otherContext = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const other = await otherContext.newPage();
    await signIn(other, email);
    await page.reload();
    await page.getByRole('button', { name: /^End session on / }).click();
    const dialog = page.getByRole('dialog', { name: 'End this session?' });
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole('button', { name: 'End session', exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    await other.reload();
    await expect(
      other.getByRole('heading', { name: 'Welcome back', exact: true }),
    ).toBeVisible();
    const tab = await context.newPage();
    await tab.goto('/settings/security');
    await expect(
      tab.getByRole('heading', { name: 'Account security', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Account menu', exact: true })
      .click();
    await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
    await expect(
      tab.getByRole('heading', { name: 'Welcome back', exact: true }),
    ).toBeVisible();
    expect(
      await context
        .cookies()
        .then((cookies) =>
          cookies.some((cookie) => cookie.name === 'crm_session'),
        ),
    ).toBe(false);
    expect(
      (await page.evaluate(() => Object.keys(localStorage))).filter((key) =>
        /auth|session|user|token/i.test(key),
      ),
    ).toEqual([]);
    await tab.close();
  } finally {
    await otherContext.close();
  }
});

test('forms validate, show real pending work, and recover from connection failures', async ({
  page,
}) => {
  await page.goto('/sign-up');
  await page
    .getByRole('button', { name: 'Create account', exact: true })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'Full name', exact: true }),
  ).toBeFocused();
  await expect(
    page.getByText('Use at least 15 characters.', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('short');
  await page
    .getByRole('button', { name: 'Show password', exact: true })
    .click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
    'type',
    'text',
  );
  await page
    .getByRole('button', { name: 'Hide password', exact: true })
    .click();
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/auth/register', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page
      .getByRole('textbox', { name: 'Full name', exact: true })
      .fill('Alex Morgan');
    await page
      .getByRole('textbox', { name: 'Email address', exact: true })
      .fill(accountEmail());
    await page.getByLabel('Password', { exact: true }).fill(testPassword);
    await page
      .getByRole('button', { name: 'Create account', exact: true })
      .click();
    await expect(
      page.getByRole('button', { name: 'Creating account…', exact: true }),
    ).toBeDisabled();
    release();
    await expect(
      page.getByRole('heading', { name: 'Check your inbox', exact: true }),
    ).toBeVisible();
  } finally {
    release();
    await page.unrouteAll();
  }
  await page.goto('/sign-in');
  await page
    .getByRole('textbox', { name: 'Email address', exact: true })
    .fill(accountEmail());
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
  await page.route('**/api/v1/auth/login', (route) => route.abort());
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Unable to reach account services',
  );
  await page.unrouteAll();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Email or password is incorrect',
  );
});

test('resending verification replaces the old link and the latest email works', async ({
  page,
  request,
}) => {
  const email = accountEmail();
  await registerAccount(page, email);
  const oldLink = await emailLink(
    request,
    email,
    'Verify your CRM Platform email',
  );
  await page.goto('/verify-email');
  await page
    .getByRole('textbox', { name: 'Email address', exact: true })
    .fill(email);
  await page
    .getByRole('button', { name: 'Send verification link', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Check your inbox', exact: true }),
  ).toBeVisible();
  let nextLink = '';
  await expect
    .poll(
      async () => {
        nextLink = await emailLink(
          request,
          email,
          'Verify your CRM Platform email',
        );
        return nextLink !== oldLink;
      },
      { timeout: 10000 },
    )
    .toBe(true);
  await page.goto(oldLink);
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'expired, or has already been used',
  );
  await page
    .getByRole('button', { name: 'Request a new link', exact: true })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'Email address', exact: true }),
  ).toBeVisible();
  await page.goto(nextLink);
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Email verified', exact: true }),
  ).toBeVisible();
});
