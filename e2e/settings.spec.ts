import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { testPassword } from './auth-helpers';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';
import { chooseOption } from './field-helpers';

test('profile saves persist and stale or failed saves retain the draft until explicit reload', async ({
  page,
}) => {
  await ownerWorkspace(page);
  await page.goto('/settings/profile');
  const name = page.getByLabel('Display name', { exact: true });
  await name.fill('Jordan Parker');
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Profile saved' }),
  ).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue('Jordan Parker');
  await name.fill('My unsaved draft');
  await browserMutation(
    page,
    'settings/profile',
    { name: 'Saved elsewhere', revision: 1 },
    'PATCH',
  );
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(
    page.getByText('These settings changed in another session', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(name).toHaveValue('My unsaved draft');
  await page.route('**/api/v1/settings/account', (route) => route.abort());
  await page
    .getByRole('button', { name: 'Discard draft and reload', exact: true })
    .click();
  await expect(
    page.getByText('Settings unavailable', { exact: true }),
  ).toBeVisible();
  await expect(name).toHaveValue('My unsaved draft');
  await page.unroute('**/api/v1/settings/account');
  await page
    .getByRole('button', { name: 'Discard draft and reload', exact: true })
    .click();
  await expect(name).toHaveValue('Saved elsewhere');
  await page.route('**/api/v1/settings/profile', (route) => route.abort());
  await name.fill('Offline draft');
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(page.getByText(/Unable to reach services/)).toBeVisible();
  await expect(name).toHaveValue('Offline draft');
  await page.unroute('**/api/v1/settings/profile');
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Profile saved' }),
  ).toBeVisible();
});

test('regional and notification preferences persist with explicit account appearance defaults', async ({
  page,
}) => {
  await ownerWorkspace(page);
  await page.goto('/settings/preferences');
  await page
    .getByLabel('Date and number format', { exact: true })
    .selectOption('en-GB');
  await chooseOption(page, page, 'Your time zone', 'Asia/Kolkata');
  await page
    .getByRole('switch', { name: 'Team assignment notifications', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Preferences saved' }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByLabel('Date and number format', { exact: true }),
  ).toHaveValue('en-GB');
  await expect(
    page.getByRole('switch', {
      name: 'Team assignment notifications',
      exact: true,
    }),
  ).not.toBeChecked();
  await page.goto('/settings/appearance');
  await page.getByRole('radio', { name: /Dark/ }).click();
  await page
    .getByRole('button', {
      name: 'Save current choices as account defaults',
      exact: true,
    })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Appearance defaults saved' }),
  ).toBeVisible();
  await page.evaluate(() => localStorage.removeItem('crm:appearance'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const preferences = await (
    await page.request.get('/api/v1/settings/account')
  ).json();
  expect(preferences.preferences).toMatchObject({
    locale: 'en-GB',
    timeZone: 'Asia/Kolkata',
    teamNotifications: false,
    theme: 'dark',
  });
  await page.goto('/settings/activity');
  const timestamp = page.locator('time').first();
  await expect(timestamp).toBeVisible();
  const dateTime = await timestamp.getAttribute('datetime');
  await expect(timestamp).toHaveText(
    new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(new Date(dateTime!)),
  );
});

test('General drafts are discarded across actual workspace changes', async ({
  page,
}) => {
  const first = await ownerWorkspace(page);
  const response = await browserMutation(page, 'organizations', {
    name: 'Second settings workspace',
    slug: `settings-${randomUUID()}`,
    timeZone: 'UTC',
    requestKey: randomUUID(),
  });
  expect(response.ok()).toBe(true);
  const created = await response.json();
  const secondId = created.organization.id as string;
  await browserMutation(
    page,
    'organizations/active',
    { organizationId: first.organizationId },
    'PUT',
  );
  await page.goto('/settings/workspace');
  const name = page.getByLabel('Workspace name', { exact: true });
  await name.fill('Private first workspace draft');
  const switchTo = async (organizationId: string) => {
    expect(
      (
        await browserMutation(
          page,
          'organizations/active',
          { organizationId },
          'PUT',
        )
      ).ok(),
    ).toBe(true);
    await page.evaluate(() => {
      const channel = new BroadcastChannel('crm:workspace');
      channel.postMessage('changed');
      channel.close();
    });
  };
  await switchTo(secondId);
  await expect(name).toHaveValue('Second settings workspace');
  await switchTo(first.organizationId);
  await expect(name).toHaveValue('Evergreen workspace');
});

test('an appearance save acknowledged after an account switch cannot populate the new account', async ({
  page,
  browser,
}) => {
  const first = await ownerWorkspace(page);
  const context = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  try {
    const other = await context.newPage();
    const second = await ownerWorkspace(other);
    await page.goto('/settings/appearance');
    await page.getByRole('radio', { name: /Dark/ }).click();
    let received = false;
    await page.route('**/api/v1/settings/appearance', async (route) => {
      const response = await route.fetch();
      received = true;
      await gate;
      await route.fulfill({ response });
    });
    await page
      .getByRole('button', {
        name: 'Save current choices as account defaults',
        exact: true,
      })
      .click();
    await expect.poll(() => received).toBe(true);
    expect(
      (
        await browserMutation(page, 'auth/login', {
          email: second.email,
          password: testPassword,
        })
      ).ok(),
    ).toBe(true);
    await page.evaluate(() => {
      const channel = new BroadcastChannel('crm:auth');
      channel.postMessage('changed');
      channel.close();
    });
    await page
      .getByRole('button', { name: 'Account menu', exact: true })
      .click();
    await expect(page.getByText(second.email, { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    release();
    await expect(
      page.getByText('Appearance defaults saved', { exact: true }),
    ).toHaveCount(0);
    await page.goto('/settings/profile');
    await expect(
      page.getByLabel('Verified email address', { exact: true }),
    ).toHaveValue(second.email);
    await expect(
      page.getByLabel('Verified email address', { exact: true }),
    ).not.toHaveValue(first.email);
    const settings = await (
      await page.request.get('/api/v1/settings/account')
    ).json();
    expect(settings.preferences.appearanceSavedAt).toBeNull();
  } finally {
    release();
    await context.close();
  }
});

test('General retains a same-workspace draft across another tab update and resolves revision conflicts deliberately', async ({
  page,
  context,
}) => {
  const { organizationId } = await ownerWorkspace(page);
  await page.goto('/settings/workspace');
  const name = page.getByLabel('Workspace name', { exact: true });
  await name.fill('Local General draft');
  const other = await context.newPage();
  try {
    await other.goto('/settings/workspace');
    await other
      .getByLabel('Workspace name', { exact: true })
      .fill('Saved in another tab');
    await other
      .getByRole('button', { name: 'Save workspace settings', exact: true })
      .click();
    await expect(
      other.getByLabel('Workspace name', { exact: true }),
    ).toHaveValue('Saved in another tab');
    await expect
      .poll(
        async () =>
          (
            await (
              await page.request.get(
                `/api/v1/organizations/${organizationId}/settings`,
              )
            ).json()
          ).revision,
      )
      .toBe(1);
    await page.bringToFront();
    await expect(name).toHaveValue('Local General draft');
    await page
      .getByRole('button', { name: 'Save workspace settings', exact: true })
      .click();
    await expect(
      page.getByText('These settings changed in another session', {
        exact: true,
      }),
    ).toBeVisible();
    await expect(name).toHaveValue('Local General draft');
    await page
      .getByRole('button', { name: 'Discard draft and reload', exact: true })
      .click();
    await expect(name).toHaveValue('Saved in another tab');
    await name.fill('Reviewed workspace');
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === 'PATCH' &&
        response.url().endsWith(`/organizations/${organizationId}/settings`) &&
        response.status() === 200,
    );
    await page
      .getByRole('button', { name: 'Save workspace settings', exact: true })
      .click();
    await saved;
    await page.reload();
    await expect(name).toHaveValue('Reviewed workspace');
  } finally {
    await other.close();
  }
});
