import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ownerWorkspace } from './collaboration-helpers';

test('settings, home and history retain keyboard focus, contrast and contained reflow in both themes', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await ownerWorkspace(page);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const path of [
      '/settings/profile',
      '/settings/preferences',
      '/settings/workspace',
      '/settings/activity',
      '/settings/audit',
      '/workspace',
    ]) {
      await page.goto(path);
      await expect(page.locator('#main h1')).toBeVisible();
      if (path.includes('/settings/'))
        await expect(
          page.getByRole('navigation', { name: 'Settings', exact: true }),
        ).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(
          `${path.replaceAll('/', '-')}-${colorScheme}.png`,
        ),
        fullPage: true,
      });
    }
    await page.getByRole('button', { name: /^Notifications/ }).focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', {
      name: 'Notifications',
      exact: true,
    });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByLabel('Search notifications', { exact: true }),
    ).toBeFocused();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: /^Notifications/ }),
    ).toBeFocused();
  }
  await page.setViewportSize({ width: 320, height: 740 });
  for (const path of [
    '/settings/profile',
    '/settings/preferences',
    '/settings/workspace',
    '/settings/audit',
    '/workspace',
  ]) {
    await page.goto(path);
    await expect(page.locator('#main h1')).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    // "New" arrives with the member's grants, and the switcher makes room for it.
    const create = await page
      .getByRole('button', { name: 'New', exact: true })
      .boundingBox();
    const switcher = await page
      .getByRole('button', { name: /^Switch workspace/ })
      .boundingBox();
    expect(switcher!.x + switcher!.width).toBeLessThanOrEqual(create!.x);
    if (path.endsWith('/audit')) {
      const region = page.getByRole('region', {
        name: 'Activity events',
        exact: true,
      });
      await region.focus();
      await expect(region).toBeFocused();
      expect(
        await region.evaluate(
          (element) => element.scrollWidth > element.clientWidth,
        ),
      ).toBe(true);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`${path.replaceAll('/', '-')}-320.png`),
      fullPage: true,
    });
  }
  await page.goto('/settings/profile');
  await page.getByLabel('Display name', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(page.getByLabel('Display name', { exact: true })).toBeFocused();
  expect(errors).toEqual([]);
});
