import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('searches across records and saves typed filters, columns, and a bulk tag', async ({
  page,
}) => {
  test.setTimeout(65000);
  const { organizationId } = await ownerWorkspace(page);
  const root = 'organizations/' + organizationId;
  expect(
    (
      await browserMutation(page, root + '/contacts', {
        firstName: 'Morgan',
        lastName: 'Lee',
      })
    ).status(),
  ).toBe(201);
  expect(
    (
      await browserMutation(page, root + '/companies', {
        name: 'Morgan Studio',
      })
    ).status(),
  ).toBe(201);
  await page.goto('/directory');
  await page.getByLabel('Search all CRM records').fill('Morgan');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Morgan Lee' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Morgan Studio' })).toBeVisible();

  await page.getByLabel('Record type').selectOption('contact');
  await page.getByText('Manage custom fields', { exact: true }).click();
  await page.getByRole('button', { name: 'Add field' }).click();
  const field = page.getByRole('dialog', { name: 'Add field' });
  await field.getByLabel('Field name').fill('Score');
  await field.getByLabel('Field type').selectOption('number');
  await field.getByRole('button', { name: 'Save field' }).click();
  await expect(field).toBeHidden();
  const table = page.getByRole('region', { name: 'Directory results' });
  const row = table.getByRole('row').filter({ hasText: 'Morgan Lee' });
  await row.getByRole('button', { name: 'Edit custom fields' }).click();
  const values = page.getByRole('dialog', { name: 'Edit custom fields' });
  await values.getByLabel('Score').fill('42');
  await values.getByRole('button', { name: 'Save custom fields' }).click();
  await expect(values).toBeHidden();
  await page.getByText('Columns', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Score' }).check();
  await expect(
    row.getByRole('cell', { name: '42', exact: true }),
  ).toBeVisible();

  await row.getByRole('checkbox', { name: 'Select Morgan Lee' }).check();
  await page.getByRole('button', { name: 'Tag selected' }).click();
  const tag = page.getByRole('dialog', { name: 'Tag selected records' });
  await tag.getByLabel('Tag name').fill('Priority');
  await tag.getByRole('button', { name: 'Apply to selected' }).click();
  await expect(tag).toBeHidden();
  await page.getByText('More filters', { exact: true }).click();
  await page.getByLabel('Tag', { exact: true }).fill('Priority');
  await page
    .getByLabel('Custom field', { exact: true })
    .selectOption({ label: 'Score' });
  await page.getByLabel('Field value').fill('42');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(
    row.getByRole('cell', { name: '42', exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Save view', exact: true }).click();
  const view = page.getByRole('dialog', { name: 'Save view' });
  await view.getByLabel('View name').fill('Priority scores');
  await view.getByRole('button', { name: 'Save view' }).click();
  await expect(view).toBeHidden();
  await page.reload();
  await page.getByLabel('Record type').selectOption('contact');
  await page
    .getByLabel('Saved view')
    .selectOption({ label: 'Priority scores' });
  await expect(
    row.getByRole('cell', { name: '42', exact: true }),
  ).toBeVisible();
  await row.getByRole('link', { name: 'Morgan Lee' }).click();
  const details = page.getByRole('region', { name: 'Custom fields' });
  await expect(details.getByText('42', { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Activity timeline' })
      .getByRole('button', { name: 'Priority', exact: true }),
  ).toBeVisible();
});

test('previews CSV, merges an exact duplicate, and exports the filtered records', async ({
  page,
}) => {
  test.setTimeout(65000);
  await ownerWorkspace(page);
  await page.goto('/directory');
  await page.getByLabel('Record type').selectOption('contact');
  await page.getByRole('button', { name: 'Import CSV' }).click();
  const modal = page.getByRole('dialog', { name: 'Import CSV' });
  await modal
    .getByLabel('CSV content')
    .fill(
      'firstName,lastName,email\nMorgan,Lee,morgan@example.test\nMorgan,Source,morgan@example.test\n',
    );
  await modal.getByRole('button', { name: 'Preview CSV' }).click();
  await expect(modal.getByText('2 rows checked. 0 errors.')).toBeVisible();
  await modal.getByRole('button', { name: 'Import records' }).click();
  await expect(modal.getByText('Imported 2 records.')).toBeVisible();
  await modal.getByRole('button', { name: 'Done' }).click();
  const table = page.getByRole('region', { name: 'Directory results' });
  const first = table.getByRole('row').filter({ hasText: 'Morgan Lee' });
  await first.getByRole('button', { name: 'Duplicate matches' }).click();
  const duplicates = page.getByRole('dialog', { name: 'Duplicate matches' });
  await expect(
    duplicates.getByRole('link', { name: 'Morgan Source' }),
  ).toBeVisible();
  await duplicates.getByRole('button', { name: 'Select match' }).click();
  await duplicates.getByLabel('Record to keep').selectOption('original');
  await duplicates.getByRole('button', { name: 'Merge records' }).click();
  await expect(duplicates).toBeHidden();
  await expect(table.getByRole('link', { name: 'Morgan Source' })).toHaveCount(
    0,
  );
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV' }).click();
  const exported = await download;
  const csv = await readFile(await exported.path(), 'utf8');
  expect(exported.suggestedFilename()).toBe('contact-records.csv');
  expect(csv).toContain('"Morgan","Lee","morgan@example.test"');
  expect(csv).not.toContain('Source');

  await page.setViewportSize({ width: 320, height: 740 });
  await table.focus();
  await expect(table).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
  }
});
