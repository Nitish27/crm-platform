import { expect, test } from '@playwright/test';
import {
  accountEmail,
  emailLink,
  registerAccount,
  signIn,
} from './auth-helpers';

test('a person registers, verifies real mail, signs in, and signs out', async ({
  page,
  request,
}) => {
  const email = accountEmail();
  await registerAccount(page, email);
  const link = await emailLink(
    request,
    email,
    'Verify your CRM Platform email',
  );
  await page.goto(link);
  await expect(
    page.getByRole('heading', { name: 'Verify your email', exact: true }),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/token=/);
  await page.getByRole('button', { name: 'Verify email', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Email verified', exact: true }),
  ).toBeVisible();
  await signIn(page, email);
  await expect(page.getByText(email, { exact: true }).first()).toBeVisible();
  await expect(
    page.getByText('Current session', { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Account security', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Account menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Welcome back', exact: true }),
  ).toBeVisible();
  await page.goto('/settings/security');
  await expect(
    page.getByRole('heading', { name: 'Welcome back', exact: true }),
  ).toBeVisible();
});
