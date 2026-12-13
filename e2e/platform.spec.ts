import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { currentWorkspace, signIn } from './auth-helpers';
import {
  createCollaborationAccount,
  ownerWorkspace,
} from './collaboration-helpers';

test('allows a platform operator to suspend and restore a different account’s workspace', async ({
  browser,
  page,
}, info) => {
  const { organizationId } = await ownerWorkspace(page);
  await page.goto('/platform');
  await expect(
    page.getByText('Platform access required', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: /^Switch workspace/ }).click();
  await expect(
    page.getByRole('menuitem', { name: 'Create workspace', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('menuitem', {
      name: 'Platform administration',
      exact: true,
    }),
  ).toHaveCount(0);
  await page.keyboard.press('Escape');
  const directory = await (
    await page.request.get('/api/v1/organizations')
  ).json();
  const slug = directory.activeOrganization.slug as string;

  const operatorContext = await browser.newContext({
    baseURL: info.project.use.baseURL,
    viewport: page.viewportSize(),
    isMobile: info.project.name === 'mobile',
    hasTouch: info.project.name === 'mobile',
  });
  const operator = await operatorContext.newPage();
  try {
    const id =
      info.project.name === 'mobile'
        ? process.env.CRM_E2E_PLATFORM_MOBILE_ID
        : process.env.CRM_E2E_PLATFORM_DESKTOP_ID;
    if (!id)
      throw new Error(
        'The browser operator fixture must be configured for this run',
      );
    await signIn(operator, createCollaborationAccount(id), undefined, false);
    await operator.goto('/platform');
    await expect(
      operator.getByRole('heading', {
        name: 'Platform administration',
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await operator.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(await operator.evaluate(() => window.innerWidth));
    expect(
      (
        await new AxeBuilder({ page: operator })
          .include('.platform-page')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await operator.getByLabel('Search by workspace name or slug').fill(slug);
    await operator.getByRole('button', { name: 'Search', exact: true }).click();
    await operator
      .getByRole('region', { name: 'Workspace inventory' })
      .getByRole('link', { name: 'Evergreen workspace', exact: true })
      .click();
    await expect(operator).toHaveURL(
      new RegExp('/platform/workspaces/' + organizationId + '$'),
    );
    await expect(
      operator.getByText('Pro trial', { exact: true }),
    ).toBeVisible();

    const confirm = async (title: string) => {
      await operator.getByRole('button', { name: title, exact: true }).click();
      const dialog = operator.getByRole('dialog', { name: title });
      await expect(
        dialog.getByRole('button', { name: title, exact: true }),
      ).toBeDisabled();
      await dialog
        .getByLabel('Reason')
        .selectOption({ label: 'Workspace request' });
      await dialog.getByRole('button', { name: title, exact: true }).click();
      await expect(dialog).toBeHidden();
    };
    await confirm('Suspend workspace');
    await expect(
      operator.getByText('Workspace suspended', { exact: true }),
    ).toBeVisible();
    await page.goto('/workspaces');
    await expect(page.getByText('Suspended', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', {
        name: 'Open Evergreen workspace',
        exact: true,
      }),
    ).toHaveCount(0);

    await confirm('Restore workspace');
    await expect(
      operator.getByText('Workspace restored', { exact: true }),
    ).toBeVisible();
    await page.reload();
    await page
      .getByRole('button', { name: 'Open Evergreen workspace', exact: true })
      .click();
    await expect(currentWorkspace(page, 'Evergreen workspace')).toBeVisible();
  } finally {
    await operatorContext.close();
  }
});
