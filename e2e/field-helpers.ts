import type { Locator, Page } from '@playwright/test';

/** Searches a shared combobox and chooses a result. Its list opens outside the form. */
export async function chooseOption(
  page: Page,
  scope: Page | Locator,
  label: string,
  option: string,
) {
  await scope.getByRole('combobox', { name: label, exact: true }).click();
  await page.keyboard.type(option);
  await page.getByRole('option', { name: option }).first().click();
}
