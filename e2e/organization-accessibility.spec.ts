import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import { signIn, verifiedAccount } from './auth-helpers';

test('onboarding and workspace screens support both themes, keyboard interaction and narrow reflow', async ({
  page,
  request,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const email = await verifiedAccount(page, request);
  await signIn(page, email, undefined, false);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page
      .getByRole('heading', { name: 'Create your workspace', exact: true })
      .waitFor();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`onboarding-${colorScheme}.png`),
      fullPage: true,
    });
  }
  await page
    .getByLabel('Workspace name', { exact: true })
    .fill('Accessible studio');
  await page.keyboard.press('Tab');
  await expect(
    page.getByLabel('Workspace identifier', { exact: true }),
  ).toBeFocused();
  await page.keyboard.type(`accessible-${randomUUID()}`);
  await page.keyboard.press('Tab');
  await expect(
    page.getByLabel('Time zone (optional)', { exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Review your workspace', exact: true }),
  ).toBeFocused();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath('workspace-review-dark.png'),
    fullPage: true,
  });
  await page
    .getByRole('button', { name: 'Create workspace', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Accessible studio', exact: true }),
  ).toBeVisible();
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const path of ['/workspace', '/workspaces']) {
      await page.goto(path);
      await expect(page.locator('#main h1')).toBeVisible();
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
        path: testInfo.outputPath(`${path.slice(1)}-${colorScheme}.png`),
        fullPage: true,
      });
    }
    const switcher = page.getByRole('button', {
      name: 'Switch workspace',
      exact: true,
    });
    await switcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await expect(
      page.getByRole('menuitem', { name: /^Accessible studio/ }),
    ).toBeFocused();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`workspace-menu-${colorScheme}.png`),
      fullPage: true,
    });
    await page.keyboard.press('Escape');
    await expect(switcher).toBeFocused();
  }
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(page.locator('#main h1')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
