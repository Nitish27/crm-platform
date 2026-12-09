import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('the interface kit filters real tokens and restores an empty search', async ({
  page,
}) => {
  await page.goto('/design-system');
  await expect(
    page.getByRole('heading', { name: 'Interface kit', exact: true }),
  ).toBeVisible();
  const filter = page.getByRole('textbox', { name: 'Filter tokens' });
  await filter.fill('no-such-token');
  await expect(
    page.getByRole('heading', { name: 'No matching tokens' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Clear filter' }).click();
  await expect(filter).toBeFocused();
  await expect(page.getByText('--background', { exact: true })).toBeVisible();
});

test('feedback examples recover and announce real toast interactions', async ({
  page,
}) => {
  await page.goto('/design-system');
  await page.getByRole('button', { name: 'Retry example' }).click();
  await expect(
    page.getByText('Example recovered', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Show error state' }).click();
  await expect(
    page.getByText('Example request failed', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Show success toast' }).click();
  await expect(
    page.getByText('Success notification', { exact: true }),
  ).toBeVisible();
});

test('the dialog is portalled, keeps keyboard focus, and restores its trigger', async ({
  page,
}) => {
  await page.goto('/design-system');
  const trigger = page.getByRole('button', { name: 'Preview dialog' });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'A little more focus' });
  await expect(dialog).toBeVisible();
  expect(
    await dialog.evaluate(
      (element) => !document.getElementById('root')?.contains(element),
    ),
  ).toBe(true);
  for (let index = 0; index < 6; index++) {
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(
        () => document.activeElement?.closest('[role="dialog"]') !== null,
      ),
    ).toBe(true);
  }
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});
