import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ownerWorkspace } from './collaboration-helpers';

test('qualifies, assigns, filters and converts a lead into owned CRM records', async ({
  page,
}) => {
  test.setTimeout(65000);
  await ownerWorkspace(page);
  await page.goto('/leads');
  await page.getByRole('button', { name: 'Add lead', exact: true }).click();
  const add = page.getByRole('dialog', { name: 'Add lead' });
  await add.getByLabel('First name').fill('Morgan');
  await add.getByLabel('Last name').fill('Lee');
  await add.getByLabel('Company name').fill('Northstar Design');
  await add.getByLabel('Email address').fill('morgan@example.test');
  await add.getByLabel('Source').fill('Referral');
  await add.getByRole('button', { name: 'Add lead', exact: true }).click();
  await expect(add).toBeHidden();
  await page.getByRole('link', { name: 'Morgan Lee', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Morgan Lee' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Convert lead', exact: true }),
  ).toHaveCount(0);

  const changeOwner = page.getByRole('button', {
    name: 'Change owner',
    exact: true,
  });
  await changeOwner.click();
  let assignment = page.getByRole('dialog', { name: 'Change owner' });
  await assignment.getByRole('button', { name: 'Clear owner' }).click();
  await assignment.getByRole('button', { name: 'Save owner' }).click();
  await expect(assignment).toBeHidden();
  await expect(page.getByText('Unassigned', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'All leads', exact: true }).click();
  await page.getByLabel('Owner', { exact: true }).selectOption('mine');
  await expect(
    page.getByText('No matching leads', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Owner', { exact: true }).selectOption('unassigned');
  await page.getByRole('link', { name: 'Morgan Lee', exact: true }).click();
  await changeOwner.click();
  assignment = page.getByRole('dialog', { name: 'Change owner' });
  await assignment.getByLabel('Search workspace members').fill('Alex Morgan');
  await assignment.getByRole('button', { name: 'Search', exact: true }).click();
  await assignment
    .getByRole('button', { name: /Alex Morgan.*example.test/ })
    .click();
  await assignment.getByRole('button', { name: 'Save owner' }).click();
  await expect(assignment).toBeHidden();
  await expect(
    page.getByText('Alex Morgan', { exact: true }).last(),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Edit lead', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit lead' });
  await edit.getByLabel('Lead status').selectOption('QUALIFIED');
  await edit.getByRole('button', { name: 'Save lead' }).click();
  await expect(edit).toBeHidden();
  await page.getByRole('link', { name: 'All leads', exact: true }).click();
  await page.getByLabel('Lead status').selectOption('NEW');
  await expect(
    page.getByText('No matching leads', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Lead status').selectOption('QUALIFIED');
  await page.getByRole('link', { name: 'Morgan Lee', exact: true }).click();
  await page.getByRole('button', { name: 'Convert lead', exact: true }).click();
  const conversion = page.getByRole('dialog', { name: 'Convert lead' });
  await conversion.getByLabel('Company for new contact').selectOption('new');
  await conversion
    .getByRole('button', { name: 'Convert lead', exact: true })
    .click();
  await expect(conversion).toBeHidden();
  await expect(page.getByText('Converted', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Edit lead', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('link', { name: 'Morgan Lee', exact: true }).click();
  await expect(page).toHaveURL(/\/contacts\//);
  await expect(
    page.getByText('morgan@example.test', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Northstar Design', exact: true })
    .click();
  await expect(page).toHaveURL(/\/companies\//);
  await expect(
    page
      .getByRole('region', { name: 'Record details' })
      .getByText('Alex Morgan', { exact: true }),
  ).toBeVisible();
});

test('lead form supports keyboard focus, contained reflow, and both themes', async ({
  page,
}, testInfo) => {
  test.setTimeout(55000);
  await ownerWorkspace(page);
  await page.setViewportSize({ width: 320, height: 740 });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/leads');
    const button = page.getByRole('button', { name: 'Add lead', exact: true });
    await button.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Add lead' });
    await expect(
      dialog.getByRole('combobox', { name: 'Lead status' }),
    ).toBeFocused();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
          .analyze()
      ).violations,
    ).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    await page.screenshot({
      path: testInfo.outputPath(`lead-form-${colorScheme}-320.png`),
    });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button).toBeFocused();
  }
});
