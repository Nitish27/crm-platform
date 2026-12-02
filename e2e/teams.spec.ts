import { expect, test } from '@playwright/test';
import {
  browserMutation,
  inviteThroughUi,
  ownerWorkspace,
} from './collaboration-helpers';
import { emailLink, signIn, verifiedAccount } from './auth-helpers';

test('workspace teams support real creation, editing, membership and confirmed deletion', async ({
  page,
}) => {
  const owner = await ownerWorkspace(page);
  await page.goto('/teams');
  await expect(
    page.getByRole('heading', { name: 'Teams', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Create team', exact: true }).click();
  const create = page.getByRole('dialog', {
    name: 'Create a team',
    exact: true,
  });
  await create
    .getByLabel('Team name', { exact: true })
    .fill('Customer success');
  await create
    .getByLabel('Description', { exact: true })
    .fill('People helping customers succeed.');
  await create
    .getByRole('button', { name: 'Create team', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Customer success', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Add members', exact: true }).click();
  const picker = page.getByRole('dialog', {
    name: 'Add team members',
    exact: true,
  });
  await picker
    .getByRole('button', { name: `Add ${owner.email}`, exact: true })
    .click();
  await expect(picker).not.toBeVisible();
  await expect(
    page.getByRole('row').filter({ hasText: owner.email }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Edit team', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit team', exact: true });
  await edit
    .getByLabel('Team name', { exact: true })
    .fill('Customer experience');
  await edit.getByRole('button', { name: 'Save team', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Customer experience', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('row')
    .filter({ hasText: owner.email })
    .getByRole('button', { name: 'Remove from team', exact: true })
    .click();
  const remove = page.getByRole('dialog', {
    name: 'Remove from this team?',
    exact: true,
  });
  await remove
    .getByRole('button', { name: 'Remove from team', exact: true })
    .click();
  await expect(
    page.getByText('This team has no matching members.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Delete team', exact: true }).click();
  const deletion = page.getByRole('dialog', {
    name: 'Delete this team?',
    exact: true,
  });
  await deletion.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Customer experience', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Delete team', exact: true }).click();
  await deletion
    .getByRole('button', { name: 'Delete team', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Teams', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Customer experience', exact: true }),
  ).toHaveCount(0);
});

test('team validation preserves the draft and duplicate names focus the conflicting field', async ({
  page,
}) => {
  await ownerWorkspace(page);
  await page.goto('/teams');
  await page.getByRole('button', { name: 'Create team', exact: true }).click();
  const dialog = page.getByRole('dialog', {
    name: 'Create a team',
    exact: true,
  });
  await dialog
    .getByRole('button', { name: 'Create team', exact: true })
    .click();
  await expect(dialog.getByLabel('Team name', { exact: true })).toBeFocused();
  await dialog.getByLabel('Team name', { exact: true }).fill('Sales');
  await dialog
    .getByRole('button', { name: 'Create team', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Sales', exact: true }),
  ).toBeVisible();
  await page.goto('/teams');
  await page.getByRole('button', { name: 'Create team', exact: true }).click();
  await dialog.getByLabel('Team name', { exact: true }).fill('Sales');
  await dialog
    .getByLabel('Description', { exact: true })
    .fill('Keep this draft description.');
  await dialog
    .getByRole('button', { name: 'Create team', exact: true })
    .click();
  await expect(dialog.getByLabel('Team name', { exact: true })).toBeFocused();
  await expect(dialog.getByLabel('Description', { exact: true })).toHaveValue(
    'Keep this draft description.',
  );
  await dialog.getByLabel('Team name', { exact: true }).fill('Partners');
  await dialog
    .getByRole('button', { name: 'Create team', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Partners', exact: true }),
  ).toBeVisible();
  await page.goto('/teams');
  await page.getByLabel('Search teams', { exact: true }).fill('Partners');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const results = page.getByRole('main');
  await expect(
    results.getByRole('link', { name: 'Partners', exact: true }),
  ).toBeVisible();
  await expect(
    results.getByRole('link', { name: 'Sales', exact: true }),
  ).toHaveCount(0);
});

test('managers can manage teams and live permission refresh removes revoked actions and role navigation', async ({
  page,
  request,
  browser,
}) => {
  const owner = await ownerWorkspace(page);
  const context = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const recipient = await context.newPage();
    const email = await verifiedAccount(recipient, request);
    await inviteThroughUi(page, email, 'Manager');
    await signIn(recipient, email, undefined, false);
    await recipient.goto(
      await emailLink(request, email, 'Your CRM Platform workspace invitation'),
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
    await recipient.goto('/teams');
    await recipient
      .getByRole('button', { name: 'Create team', exact: true })
      .click();
    const creation = recipient.getByRole('dialog', {
      name: 'Create a team',
      exact: true,
    });
    await creation
      .getByLabel('Team name', { exact: true })
      .fill('Manager team');
    await creation
      .getByRole('button', { name: 'Create team', exact: true })
      .click();
    await expect(
      recipient.getByRole('heading', { name: 'Manager team', exact: true }),
    ).toBeVisible();
    await recipient.goto('/teams');
    await expect(
      recipient.getByRole('button', { name: 'Create team', exact: true }),
    ).toBeVisible();
    await page.bringToFront();
    await page.goto('/members');
    await page
      .getByRole('table', {
        name: 'Workspace members, roles and available actions',
        exact: true,
      })
      .getByRole('row')
      .filter({ hasText: email })
      .getByRole('button', { name: 'Change role', exact: true })
      .click();
    const role = page.getByRole('dialog', {
      name: 'Change member role',
      exact: true,
    });
    await role
      .getByLabel('New role', { exact: true })
      .selectOption({ label: 'Viewer' });
    await role.getByRole('button', { name: 'Save role', exact: true }).click();
    await expect(role).not.toBeVisible();
    await recipient.bringToFront();
    await recipient.evaluate(() =>
      window.dispatchEvent(new Event('visibilitychange')),
    );
    await expect(
      recipient.getByRole('button', { name: 'Create team', exact: true }),
    ).toHaveCount(0);
    expect(
      (
        await browserMutation(
          recipient,
          `organizations/${owner.organizationId}/teams`,
          { name: 'Forbidden' },
        )
      ).status(),
    ).toBe(403);
    await recipient.goto('/roles');
    await expect(
      recipient.getByRole('heading', {
        name: 'Access restricted',
        exact: true,
      }),
    ).toBeVisible();
    await page.bringToFront();
    await page.keyboard.press('Control+k');
    await page
      .getByRole('combobox', { name: 'Search commands', exact: true })
      .fill('roles');
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('heading', { name: 'Roles', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Owner/ })).toBeVisible();
  } finally {
    await context.close();
  }
});
