import { expect, test } from '@playwright/test';

test('the command palette searches and navigates with the keyboard', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('button', { name: 'Open command menu' }),
  ).toBeVisible();
  await page.keyboard.press('Control+k');
  const dialog = page.getByRole('dialog', {
    name: 'Command menu',
    exact: true,
  });
  await expect(dialog).toBeVisible();
  const search = dialog.getByRole('combobox', { name: 'Search commands' });
  await expect(search).toBeFocused();
  await search.fill('no-such-command');
  await expect(dialog.getByText('No commands found')).toBeVisible();
  await search.fill('Go to appearance');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/settings\/appearance$/);
  await expect(
    page.getByRole('heading', { name: 'Appearance', exact: true }),
  ).toBeFocused();
  await expect(dialog).not.toBeVisible();
});

test('command actions trap focus, support both shortcuts, and restore their trigger', async ({
  page,
}) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Open command menu' });
  await trigger.click();
  const dialog = page.getByRole('dialog', {
    name: 'Command menu',
    exact: true,
  });
  const search = dialog.getByRole('combobox', { name: 'Search commands' });
  await expect(search).toBeFocused();
  for (let index = 0; index < 5; index++) {
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(
        () => document.activeElement?.closest('[role="dialog"]') !== null,
      ),
    ).toBe(true);
  }
  await search.fill('Use dark theme');
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Meta+k');
  await expect(search).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test('navigation adapts to the viewport and keeps its desktop preference', async ({
  page,
}) => {
  await page.goto('/');
  if ((page.viewportSize()?.width ?? 0) > 900) {
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await expect(page.locator('[data-shell-sidebar]')).toHaveAttribute(
      'data-collapsed',
      'true',
    );
    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Expand sidebar' }),
    ).toBeVisible();
    const appearance = page.getByRole('link', {
      name: 'Appearance',
      exact: true,
    });
    await appearance.focus();
    await expect(
      page.getByRole('tooltip', { name: 'Appearance' }),
    ).toBeVisible();
    await appearance.click();
  } else {
    const trigger = page.getByRole('button', { name: 'Open navigation' });
    await trigger.click();
    const navigation = page.getByRole('dialog', {
      name: 'Workspace navigation',
    });
    await expect(navigation).toBeVisible();
    for (let index = 0; index < 8; index++) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(
          () => document.activeElement?.closest('[role="dialog"]') !== null,
        ),
      ).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.click();
    await navigation
      .getByRole('link', { name: 'Appearance', exact: true })
      .click();
    await expect(navigation).not.toBeVisible();
  }
  await expect(page).toHaveURL(/\/settings\/appearance$/);
  await expect(
    page.getByRole('heading', { name: 'Appearance', exact: true }),
  ).toBeFocused();
  await expect(page).toHaveTitle('Appearance · CRM Platform');
});

test('mobile overlays close cleanly on breakpoint changes and command shortcuts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.keyboard.press('Control+k');
  await expect(
    page.getByRole('dialog', { name: 'Workspace navigation' }),
  ).not.toBeVisible();
  await expect(
    page.getByRole('dialog', { name: 'Command menu', exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(
    page.getByRole('dialog', { name: 'Workspace navigation' }),
  ).not.toBeVisible();
  await page.getByRole('link', { name: 'Appearance', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Appearance', exact: true }),
  ).toBeVisible();
});

test('the theme menu works with keyboard selection', async ({ page }) => {
  await page.goto('/');
  const trigger = page.getByRole('button', { name: 'Change color theme' });
  await trigger.click();
  await page.getByRole('menuitemradio', { name: 'Dark', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(trigger).toBeFocused();
});
