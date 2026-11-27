import { expect, test } from '@playwright/test';
import {
  browserMutation,
  inviteThroughUi,
  ownerWorkspace,
} from './collaboration-helpers';
import { emailLink } from './auth-helpers';

test('real team alerts are recipient-owned, acknowledgeable and stop after opting out', async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(60000);
  const owner = await ownerWorkspace(page);
  const context = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const recipient = await context.newPage();
    const account = await ownerWorkspace(recipient);
    await inviteThroughUi(page, account.email);
    await recipient.goto(
      await emailLink(
        request,
        account.email,
        'Your CRM Platform workspace invitation',
      ),
    );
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
    const members = await (
      await page.request.get(
        `/api/v1/organizations/${owner.organizationId}/members?q=${encodeURIComponent(account.email)}`,
      )
    ).json();
    const member = members.members.find(
      (row: { user: { email: string } }) => row.user.email === account.email,
    );
    expect(member).toBeTruthy();
    const create = async (name: string) => {
      const response = await browserMutation(
        page,
        `organizations/${owner.organizationId}/teams`,
        { name },
      );
      expect(response.ok()).toBe(true);
      const { team } = await response.json();
      expect(
        (
          await browserMutation(
            page,
            `organizations/${owner.organizationId}/teams/${team.id}/members/${member.id}`,
            {},
            'PUT',
          )
        ).ok(),
      ).toBe(true);
      return team.id as string;
    };
    const teamId = await create('Notifications team');
    await recipient.reload();
    await recipient.getByRole('button', { name: /^Notifications/ }).click();
    const dialog = recipient.getByRole('dialog', {
      name: 'Notifications',
      exact: true,
    });
    await expect(
      dialog.getByText('Notifications team', { exact: true }),
    ).toBeVisible();
    await dialog
      .getByRole('button', { name: 'Mark read', exact: true })
      .click();
    await expect(dialog.getByText('Read', { exact: true })).toBeVisible();
    await dialog
      .getByRole('button', { name: 'Open team', exact: true })
      .click();
    await expect(recipient).toHaveURL(new RegExp(`/teams/${teamId}$`));
    await expect(
      recipient.getByRole('heading', {
        name: 'Notifications team',
        exact: true,
      }),
    ).toBeVisible();
    await recipient.goto('/settings/preferences');
    await recipient
      .getByRole('switch', {
        name: 'Team assignment notifications',
        exact: true,
      })
      .click();
    await recipient
      .getByRole('button', { name: 'Save preferences', exact: true })
      .click();
    await expect(
      recipient.getByRole('status').filter({ hasText: 'Preferences saved' }),
    ).toBeVisible();
    await create('Silent future team');
    await recipient.reload();
    await recipient.getByRole('button', { name: /^Notifications/ }).click();
    await expect(
      dialog.getByText('Notifications team', { exact: true }),
    ).toBeVisible();
    await expect(
      dialog.getByText('Silent future team', { exact: true }),
    ).toHaveCount(0);
    await expect(
      recipient.getByRole('link', { name: 'Audit history', exact: true }),
    ).toHaveCount(0);
    await dialog
      .getByRole('button', { name: 'Close dialog', exact: true })
      .click();
    await recipient.goto('/settings/audit');
    await expect(
      recipient.getByRole('heading', {
        name: 'Access restricted',
        exact: true,
      }),
    ).toBeVisible();
    await recipient.goto('/settings/workspace');
    await expect(
      recipient.getByText('Read-only workspace settings', { exact: true }),
    ).toBeVisible();
    await expect(
      recipient.getByRole('button', {
        name: 'Save workspace settings',
        exact: true,
      }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});
