import { expect, test } from '@playwright/test';
import {
  currentWorkspace,
  accountEmail,
  emailLink,
  verifiedAccount,
} from './auth-helpers';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('an owner invites a verified viewer who joins the workspace with read-only controls', async ({
  page,
  request,
  browser,
}) => {
  // Two accounts, two emails and about fifteen page loads exceed the 30s default on slow CI.
  test.setTimeout(90000);
  const { organizationId } = await ownerWorkspace(page);
  const context = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const recipient = await context.newPage();
    const email = await verifiedAccount(recipient, request);
    await page.goto('/members');
    await expect(
      page.getByRole('heading', { name: 'Members', exact: true }),
    ).toBeVisible();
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
      .selectOption({ label: 'Viewer' });
    await dialog
      .getByRole('button', { name: 'Send invitation', exact: true })
      .click();
    await expect(dialog).not.toBeVisible();
    const link = await emailLink(
      request,
      email,
      'Your CRM Platform workspace invitation',
    );
    await recipient.goto(link);
    await recipient
      .getByRole('link', { name: 'Sign in to accept', exact: true })
      .click();
    await recipient.getByLabel('Email address', { exact: true }).fill(email);
    await recipient
      .getByLabel('Password', { exact: true })
      .fill('a long and memorable passphrase');
    await recipient
      .getByRole('button', { name: 'Sign in', exact: true })
      .click();
    await expect(recipient).toHaveURL('/accept-invitation');
    await recipient
      .getByRole('button', { name: 'Review invitation', exact: true })
      .click();
    await expect(
      recipient.getByRole('heading', {
        name: 'Join Evergreen workspace',
        exact: true,
      }),
    ).toBeVisible();
    await recipient
      .getByRole('button', { name: 'Accept invitation', exact: true })
      .click();
    await expect(
      currentWorkspace(recipient, 'Evergreen workspace'),
    ).toBeVisible();
    await recipient.goto('/members');
    await expect(
      recipient.getByRole('heading', { name: 'Members', exact: true }),
    ).toBeVisible();
    await expect(
      recipient.getByRole('button', { name: 'Invite member', exact: true }),
    ).toHaveCount(0);
    await expect(
      recipient.getByRole('button', { name: 'Change role', exact: true }),
    ).toHaveCount(0);
    await expect(
      recipient.getByRole('link', { name: 'Roles', exact: true }),
    ).toHaveCount(0);
    for (const [path, title, add] of [
      ['/deals', 'Deals', 'Add deal'],
      ['/pipelines', 'Pipelines', 'Add pipeline'],
      ['/leads', 'Leads', 'Add lead'],
      ['/contacts', 'Contacts', 'Add contact'],
      ['/companies', 'Companies', 'Add company'],
    ] as const) {
      await recipient.goto(path);
      await expect(
        recipient.getByRole('heading', { name: title, exact: true }),
      ).toBeVisible();
      await expect(
        recipient.getByRole('button', { name: add, exact: true }),
      ).toHaveCount(0);
    }
    const crmRoot = 'organizations/' + organizationId;
    const contact = await browserMutation(page, crmRoot + '/contacts', {
      firstName: 'Timeline contact',
    });
    expect(contact.status()).toBe(201);
    const id = (await contact.json()).contact.id as string;
    const note = await browserMutation(page, crmRoot + '/activities', {
      kind: 'NOTE',
      record: { kind: 'contact', id },
      title: 'Viewer note',
      body: 'Readable workspace context.',
    });
    expect(note.status()).toBe(201);
    await recipient.goto('/contacts/' + id);
    const activity = recipient.getByRole('region', {
      name: 'Activity',
      exact: true,
    });
    const viewerNote = activity
      .getByRole('region', { name: 'Activity timeline' })
      .getByRole('button', { name: 'Viewer note', exact: true });
    await expect(viewerNote).toBeVisible();
    await expect(
      activity.getByRole('button', { name: 'Add note' }),
    ).toHaveCount(0);
    await viewerNote.click();
    const panel = recipient.getByRole('dialog', { name: 'Viewer note' });
    await expect(panel.getByText('Readable workspace context.')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Edit note' })).toHaveCount(
      0,
    );
    await recipient.goto('/activities');
    await expect(
      recipient.getByRole('button', { name: 'Viewer note', exact: true }),
    ).toBeVisible();
    await expect(
      recipient.getByRole('button', { name: 'Log activity' }),
    ).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole('row').filter({ hasText: email }).first(),
    ).toBeVisible();
    const members = page.getByRole('table', {
      name: 'Workspace members, roles and available actions',
      exact: true,
    });
    await expect(
      members.getByText('Last owner', { exact: true }),
    ).toBeVisible();
    const row = members.getByRole('row').filter({ hasText: email });
    await row.getByRole('button', { name: 'Change role', exact: true }).click();
    const roleDialog = page.getByRole('dialog', {
      name: 'Change member role',
      exact: true,
    });
    await roleDialog
      .getByLabel('New role', { exact: true })
      .selectOption({ label: 'Manager' });
    await roleDialog
      .getByRole('button', { name: 'Save role', exact: true })
      .click();
    await expect(roleDialog).not.toBeVisible();
    await expect(row.getByText('Manager', { exact: true })).toBeVisible();
    await recipient.reload();
    const directory = (await (
      await recipient.request.get('/api/v1/organizations')
    ).json()) as { activeOrganization: { id: string } };
    const permissions = (await (
      await recipient.request.get(
        `/api/v1/organizations/${directory.activeOrganization.id}/access`,
      )
    ).json()) as { permissions: string[] };
    expect(permissions.permissions).toContain('teams.create');
    await row.getByRole('button', { name: 'Remove', exact: true }).click();
    const removal = page.getByRole('dialog', {
      name: 'Remove this member?',
      exact: true,
    });
    await removal.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Remove', exact: true }).click();
    await removal
      .getByRole('button', { name: 'Remove member', exact: true })
      .click();
    await expect(removal).not.toBeVisible();
    await expect(
      members.getByRole('row').filter({ hasText: email }),
    ).toHaveCount(0);
    await recipient.reload();
    await expect(
      recipient.getByRole('heading', {
        name: 'Create your workspace',
        exact: true,
      }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test('switching in another tab closes an old workspace dialog and an interrupted invitation can be retried', async ({
  page,
  context,
}) => {
  await ownerWorkspace(page);
  await page.goto('/workspaces/new');
  await page
    .getByLabel('Workspace name', { exact: true })
    .fill('Alternate workspace');
  await page
    .getByLabel('Workspace identifier', { exact: true })
    .fill(`alternate-${Date.now()}-${test.info().project.name}`);
  await page
    .getByRole('button', { name: 'Review workspace', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(currentWorkspace(page, 'Alternate workspace')).toBeVisible();
  await page.goto('/members');
  await page
    .getByRole('button', { name: 'Invite member', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Invite a member',
    exact: true,
  });
  await dialog
    .getByLabel('Email address', { exact: true })
    .fill(accountEmail());
  const other = await context.newPage();
  await other.goto('/workspace');
  await other.getByRole('button', { name: /^Switch workspace/ }).click();
  await other.getByRole('menuitem', { name: /^Evergreen workspace/ }).click();
  await expect(currentWorkspace(other, 'Evergreen workspace')).toBeVisible();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.getByText('The people building Evergreen workspace, together.', {
      exact: true,
    }),
  ).toBeVisible();
  await other.close();
  await page
    .getByRole('button', { name: 'Invite member', exact: true })
    .click();
  const email = accountEmail();
  await dialog.getByLabel('Email address', { exact: true }).fill(email);
  await page.route('**/api/v1/organizations/*/invitations', (route) =>
    route.request().method() === 'POST'
      ? route.abort('failed')
      : route.continue(),
  );
  await dialog
    .getByRole('button', { name: 'Send invitation', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText(
    'Unable to reach services',
  );
  await expect(dialog.getByLabel('Email address', { exact: true })).toHaveValue(
    email,
  );
  await page.unrouteAll();
  await dialog
    .getByRole('button', { name: 'Send invitation', exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: email })).toBeVisible();
});
