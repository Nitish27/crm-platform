import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const surfaces = [
  { path: '/', name: 'overview' },
  { path: '/settings/appearance', name: 'appearance' },
  { path: '/design-system', name: 'interface-kit' },
];

test('all implemented surfaces are accessible in both themes', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const theme of ['Light', 'Dark'] as const) {
    await page.goto('/settings/appearance');
    await page.getByRole('radio', { name: theme, exact: true }).click();
    await expect(
      page.getByText('Appearance updated', { exact: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Close toast', exact: true })
      .click();
    await expect(
      page.getByText('Appearance updated', { exact: true }),
    ).not.toBeVisible();
    for (const surface of surfaces) {
      await page.goto(surface.path);
      await expect(page.locator('main h1')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
      await page.screenshot({
        path: testInfo.outputPath(`${surface.name}-${theme.toLowerCase()}.png`),
        fullPage: surface.name !== 'interface-kit',
      });
      if (surface.name === 'interface-kit')
        await page.locator('.auth-preview').screenshot({
          path: testInfo.outputPath(`auth-layout-${theme.toLowerCase()}.png`),
        });
    }
  }
  await page
    .getByRole('button', { name: 'Open command menu', exact: true })
    .first()
    .click();
  const dialog = page.getByRole('dialog', {
    name: 'Command menu',
    exact: true,
  });
  await expect(
    dialog.getByRole('combobox', { name: 'Search commands' }),
  ).toBeFocused();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('command-menu-dark.png') });
  await testInfo.attach('command-accessibility-tree', {
    body: await dialog.ariaSnapshot(),
    contentType: 'text/yaml',
  });
  await page.keyboard.press('Escape');
  expect(errors).toEqual([]);
});

test('layouts reflow at narrow, zoom-equivalent, and tablet widths', async ({
  page,
}, testInfo) => {
  for (const width of [320, 640, 768]) {
    await page.setViewportSize({ width, height: 900 });
    for (const surface of surfaces) {
      await page.goto(surface.path);
      await expect(page.locator('main h1')).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/settings/appearance');
  await page.screenshot({
    path: testInfo.outputPath('appearance-320px.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const navigation = page.getByRole('dialog', { name: 'Workspace navigation' });
  await expect(navigation).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('navigation-320px.png') });
});
