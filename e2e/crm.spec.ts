import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';
import { chooseOption } from './field-helpers';

test('creates, links, finds, edits and removes CRM records through real workspace screens', async ({
  page,
}, testInfo) => {
  test.setTimeout(65000);
  const { organizationId } = await ownerWorkspace(page);
  await page.goto('/companies');
  await page.getByRole('button', { name: 'Add company', exact: true }).click();
  const companyForm = page.getByRole('dialog', { name: 'Add company' });
  await companyForm.getByLabel('Company name').fill('Northstar Studio');
  await companyForm.getByLabel('Industry').fill('Design');
  await companyForm.getByLabel('Website').fill('https://northstar.example');
  await companyForm
    .getByRole('button', { name: 'Add company', exact: true })
    .click();
  await expect(companyForm).toBeHidden();
  await expect(
    page.getByRole('link', { name: 'Northstar Studio', exact: true }),
  ).toBeVisible();

  await page.goto('/contacts');
  await page.getByRole('button', { name: 'Add contact', exact: true }).click();
  const contactForm = page.getByRole('dialog', { name: 'Add contact' });
  await contactForm.getByLabel('First name').fill('Morgan');
  await contactForm.getByLabel('Last name').fill('Lee');
  await contactForm.getByLabel('Email address').fill('morgan@example.test');
  await chooseOption(
    page,
    contactForm,
    'Company (optional)',
    'Northstar Studio',
  );
  await contactForm
    .getByRole('button', { name: 'Add contact', exact: true })
    .click();
  await expect(contactForm).toBeHidden();
  await page.getByLabel('Search contacts').fill('Morgan Lee');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'Morgan Lee', exact: true }),
  ).toBeVisible();
  const table = page.getByRole('region', {
    name: 'Contacts results',
    exact: true,
  });
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 740 });
  await table.focus();
  await expect(table).toBeFocused();
  expect(
    await table.evaluate(
      (element) => element.scrollWidth > element.clientWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await page.setViewportSize(viewport);
  await page.evaluate(
    () =>
      document.activeElement instanceof HTMLElement &&
      document.activeElement.blur(),
  );
  await page.screenshot({
    path: testInfo.outputPath('contacts-directory.png'),
  });
  await page.getByRole('link', { name: 'Morgan Lee', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Morgan Lee', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('link', { name: 'Northstar Studio', exact: true })
    .click();
  await page.getByRole('link', { name: 'View contacts', exact: true }).click();
  await page.getByRole('button', { name: 'Add contact', exact: true }).click();
  const company = contactForm.getByRole('combobox', {
    name: 'Company (optional)',
  });
  await expect(company).toHaveText('Northstar Studio');
  await company.click();
  await expect(page.getByRole('option', { name: 'No company' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(contactForm).toBeVisible();
  await contactForm
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Morgan Lee', exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Morgan Lee', exact: true }).click();

  await page.getByRole('button', { name: 'Edit contact', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit contact' });
  await edit.getByLabel('Job title').fill('Design Director');
  const contactId = new URL(page.url()).pathname.split('/').at(-1)!;
  const concurrent = await browserMutation(
    page,
    `organizations/${organizationId}/contacts/${contactId}`,
    {
      title: 'Saved elsewhere',
      revision: 0,
    },
    'PATCH',
  );
  expect(concurrent.status()).toBe(200);
  await edit.getByRole('button', { name: 'Save contact', exact: true }).click();
  await expect(
    edit.getByText(/This record changed after you opened it/),
  ).toBeVisible();
  await expect(edit.getByLabel('Job title')).toHaveValue('Design Director');
  await edit.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('button', { name: 'Edit contact', exact: true }).click();
  await expect(edit.getByLabel('Job title')).toHaveValue('Saved elsewhere');
  await edit.getByLabel('Job title').fill('Design Director');
  await edit.getByRole('button', { name: 'Save contact', exact: true }).click();
  await expect(edit).toBeHidden();
  await page.reload();
  await expect(
    page.getByText('Design Director', { exact: true }),
  ).toBeVisible();

  await page
    .getByRole('button', { name: 'Delete contact', exact: true })
    .click();
  await page
    .getByRole('dialog', { name: 'Delete contact?' })
    .getByRole('button', { name: 'Delete contact', exact: true })
    .click();
  await expect(page).toHaveURL(/\/contacts$/);
  await expect(
    page.getByText('No contacts yet', { exact: true }),
  ).toBeVisible();
  await page.goto('/companies');
  await page
    .getByRole('link', { name: 'Northstar Studio', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Delete company', exact: true })
    .click();
  await page
    .getByRole('dialog', { name: 'Delete company?' })
    .getByRole('button', { name: 'Delete company', exact: true })
    .click();
  await expect(page).toHaveURL(/\/companies$/);
  await expect(
    page.getByText('No companies yet', { exact: true }),
  ).toBeVisible();
});

test('CRM directories and create dialogs work at 320px in both themes', async ({
  page,
}, testInfo) => {
  test.setTimeout(60000);
  await ownerWorkspace(page);
  await page.setViewportSize({ width: 320, height: 740 });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const kind of ['company', 'contact'] as const) {
      await page.goto(kind === 'company' ? '/companies' : '/contacts');
      const create = page.getByRole('button', {
        name: 'Add ' + kind,
        exact: true,
      });
      await create.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: 'Add ' + kind });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('textbox').first()).toBeFocused();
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
        path: testInfo.outputPath(`${kind}-form-${colorScheme}-320.png`),
      });
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(create).toBeFocused();
    }
  }
});
