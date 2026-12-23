import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  browserMutation,
  freshWorkspace,
  inviteThroughUi,
  ownerWorkspace,
} from './collaboration-helpers';
import { currentWorkspace, emailLink } from './auth-helpers';

/** A day as the lead page shows it, in the member's default UTC zone. */
const shownDay = (offset: number) =>
  new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.now() + offset * 864e5));
const currentStep = (page: Page) =>
  page
    .getByRole('list', { name: 'Lead stage', exact: true })
    .locator('[aria-current="step"]');
const axe = (page: Page) =>
  new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']);

async function addLead(page: Page, root: string, fields: object) {
  const response = await browserMutation(page, root + 'leads', fields);
  expect(response.status()).toBe(201);
  return (await response.json()).lead as { id: string; revision: number };
}

/** Narrow screens show one board column, chosen above the board. */
async function showColumn(page: Page, name: string) {
  await expect(page.locator(`section[aria-label="${name}"]`)).toBeAttached();
  const tab = page
    .getByRole('group', { name: 'Column' })
    .getByRole('button', { name: new RegExp(`^${name}`) });
  if (await tab.isVisible()) await tab.click();
}

test('adds a lead, warns about a duplicate, and works it from a call to conversion', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await freshWorkspace(page);
  await page.goto('/leads');
  await page.getByRole('button', { name: 'Add lead', exact: true }).click();
  let drawer = page.getByRole('dialog', { name: 'Add lead' });
  await expect(drawer.getByLabel('First name', { exact: true })).toBeFocused();
  await drawer.getByLabel('First name', { exact: true }).fill('Morgan');
  await drawer.getByLabel(/^Last name/).fill('Lee');
  await drawer.getByLabel(/^Company/).fill('Northstar Design');
  await drawer.getByLabel(/^Email/).fill('morgan@example.test');
  await drawer.getByLabel(/^Source/).selectOption({ label: 'Referral' });
  await drawer.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(drawer).toBeHidden();

  // A second lead with the same email is flagged before it is saved.
  await page.getByRole('button', { name: 'Add lead', exact: true }).click();
  drawer = page.getByRole('dialog', { name: 'Add lead' });
  await drawer.getByLabel('First name', { exact: true }).fill('Morgan');
  await drawer.getByLabel(/^Email/).fill('morgan@example.test');
  await expect(drawer.getByText('Possible duplicate:')).toBeVisible();
  await expect(
    drawer.getByRole('link', { name: 'Morgan Lee · New · Alex Morgan' }),
  ).toBeVisible();
  await drawer.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(drawer).toBeHidden();

  // The preview opens beside the list and leads to the full page.
  await page.getByRole('button', { name: 'Morgan Lee', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Morgan Lee' });
  await sheet.getByRole('link', { name: 'Open full page' }).click();
  await expect(
    page.getByRole('heading', { name: 'Morgan Lee', level: 1 }),
  ).toBeVisible();
  await expect(currentStep(page)).toHaveText('New');
  await expect(
    page.getByRole('region', {
      name: 'At New: reach them while they are still interested',
    }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Convert lead', exact: true }),
  ).toHaveCount(0);

  // A call with no answer moves the lead to Attempting. (The activity
  // timeline has its own Log call button.)
  await page.locator('#lead-log-call').click();
  const log = page.getByRole('dialog', { name: 'Log activity' });
  await log
    .getByRole('radiogroup', { name: 'Outcome' })
    .getByRole('radio', { name: 'No answer' })
    .click();
  await log.getByLabel(/^Summary/).fill('No answer on the first try');
  await log.getByRole('button', { name: 'Log call', exact: true }).click();
  await expect(log).toBeHidden();
  await expect(currentStep(page)).toHaveText('Attempting');
  const history = page.getByRole('list', { name: 'Status history' });
  await expect(history.getByText(/^New → Attempting/)).toBeVisible();

  // Disqualify with a reason; Bad timing suggests reopening in 90 days.
  await page.getByRole('button', { name: 'Disqualify', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Disqualify Morgan Lee' });
  await dialog.getByRole('radio', { name: 'Bad timing' }).click();
  await dialog.getByLabel(/^Note/).fill('Budget opens in spring.');
  await dialog.getByRole('button', { name: 'Disqualify', exact: true }).click();
  await expect(dialog).toBeHidden();
  const banner = page.getByRole('region', { name: 'Disqualified: Bad timing' });
  await expect(banner.getByText('Budget opens in spring.')).toBeVisible();
  await expect(banner.getByText(`Reopens ${shownDay(90)}`)).toBeVisible();

  // Reopened by hand, it is New again and the history keeps the reason.
  await banner.getByRole('button', { name: 'Reopen now' }).click();
  await expect(currentStep(page)).toHaveText('New');
  await expect(
    history.getByText(
      /^Attempting → Disqualified · by Alex Morgan · Bad timing/,
    ),
  ).toBeVisible();

  // Clearing the owner puts it in the Unassigned view.
  await page.getByRole('button', { name: 'Change owner', exact: true }).click();
  const assignment = page.getByRole('dialog', { name: 'Change owner' });
  await assignment.getByRole('button', { name: 'Clear owner' }).click();
  await assignment.getByRole('button', { name: 'Save owner' }).click();
  await expect(assignment).toBeHidden();
  await expect(page.getByText(/^Unassigned · Added /)).toBeVisible();
  const leadPage = page.url();
  await page.goto('/leads?view=unassigned');
  await expect(
    page.getByRole('button', { name: 'Morgan Lee', exact: true }),
  ).toBeVisible();
  await page.goto('/leads?view=mine');
  await expect(page.getByText('No open leads are yours')).toBeVisible();

  await page.goto(leadPage);
  await page.getByRole('button', { name: 'Mark qualified' }).click();
  await expect(currentStep(page)).toHaveText('Qualified');
  await page.getByRole('button', { name: 'Convert lead', exact: true }).click();
  const conversion = page.getByRole('dialog', { name: 'Convert lead' });
  await conversion.getByLabel('Company for new contact').selectOption('new');
  await conversion
    .getByRole('button', { name: 'Convert lead', exact: true })
    .click();
  await expect(conversion).toBeHidden();
  await expect(currentStep(page)).toHaveText('Converted');
  await expect(
    page.getByRole('button', { name: 'Edit lead', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('region', { name: 'Record details' })
    .getByRole('link', { name: 'Morgan Lee', exact: true })
    .click();
  await expect(page).toHaveURL(/\/contacts\//);
  await expect(
    page.getByText('morgan@example.test', { exact: true }),
  ).toBeVisible();
});

test('moves a lead on the board with the Move menu and undoes it', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { organizationId } = await freshWorkspace(page);
  await addLead(page, `organizations/${organizationId}/`, {
    firstName: 'Sam',
    lastName: 'Ortiz',
  });
  await page.goto('/leads?layout=board');
  await showColumn(page, 'New');
  const fresh = page.getByRole('region', { name: 'New', exact: true });
  const move = fresh.getByRole('button', { name: 'Move Sam Ortiz' });
  await move.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Connected' }).click();
  await expect(page.getByText('Sam Ortiz moved to Connected')).toBeVisible();
  await showColumn(page, 'Connected');
  const connected = page.getByRole('region', {
    name: 'Connected',
    exact: true,
  });
  await expect(
    connected.getByRole('button', { name: 'Sam Ortiz', exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Undone')).toBeVisible();
  await showColumn(page, 'New');
  await expect(
    fresh.getByRole('button', { name: 'Sam Ortiz', exact: true }),
  ).toBeVisible();
});

test('an Admin changes the response target and a Member sees lead settings read-only', async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(90_000);
  await ownerWorkspace(page);
  const context = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const admin = await context.newPage();
    const account = await ownerWorkspace(admin);
    await inviteThroughUi(page, account.email, 'Admin');
    await admin.goto(
      await emailLink(
        request,
        account.email,
        'Your CRM Platform workspace invitation',
      ),
    );
    await admin
      .getByRole('button', { name: 'Review invitation', exact: true })
      .click();
    await admin
      .getByRole('button', { name: 'Accept invitation', exact: true })
      .click();
    await expect(currentWorkspace(admin, 'Evergreen workspace')).toBeVisible();

    await admin.goto('/settings/leads');
    await admin
      .getByRole('combobox', { name: 'Response target' })
      .selectOption({ label: '2 hours' });
    await admin.getByRole('button', { name: 'Save lead settings' }).click();
    await expect(admin.getByText('Lead settings saved')).toBeVisible();
    await admin.reload();
    await expect(
      admin.getByRole('combobox', { name: 'Response target' }),
    ).toHaveValue('120');

    // As a Member the same page is read-only.
    await page.goto('/members');
    const row = page
      .getByRole('table', {
        name: 'Workspace members, roles and available actions',
        exact: true,
      })
      .getByRole('row')
      .filter({ hasText: account.email });
    await row.getByRole('button', { name: 'Change role', exact: true }).click();
    const roleDialog = page.getByRole('dialog', {
      name: 'Change member role',
      exact: true,
    });
    await roleDialog
      .getByLabel('New role', { exact: true })
      .selectOption({ label: 'Member' });
    await roleDialog
      .getByRole('button', { name: 'Save role', exact: true })
      .click();
    await expect(roleDialog).toBeHidden();
    await admin.reload();
    await expect(admin.getByText('Read-only lead settings')).toBeVisible();
    await expect(
      admin.getByRole('combobox', { name: 'Response target' }),
    ).toBeDisabled();
    await expect(
      admin.getByRole('button', { name: 'Save lead settings' }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('the inbox, preview, drawer and dialog pass checks at 320 px in both themes', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  const { organizationId } = await freshWorkspace(page);
  await addLead(page, `organizations/${organizationId}/`, {
    firstName: 'Dana',
    lastName: 'Wells',
    companyName: 'Northwind',
  });
  await page.setViewportSize({ width: 320, height: 740 });
  const fits = async () =>
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.goto('/leads');
    const open = page.getByRole('button', { name: 'Dana Wells', exact: true });
    await expect(open).toBeVisible();
    expect((await axe(page).analyze()).violations).toEqual([]);
    await fits();
    // The list folds instead of scrolling sideways, and names stay readable.
    const list = page.getByRole('region', { name: 'Leads', exact: true });
    expect(
      await list.evaluate(
        (element) => element.scrollWidth - element.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    const name = (await open.boundingBox())!;
    expect(name.width).toBeGreaterThan(60);
    const check = (await page
      .getByRole('checkbox', { name: 'Select Dana Wells' })
      .boundingBox())!;
    expect(check.x + check.width + 8).toBeLessThanOrEqual(name.x);
    await page.screenshot({
      path: testInfo.outputPath(`leads-${colorScheme}-320.png`),
    });

    await open.click();
    const sheet = page.getByRole('dialog', { name: 'Dana Wells' });
    await expect(sheet.getByRole('list', { name: 'Lead stage' })).toBeVisible();
    expect((await axe(page).analyze()).violations).toEqual([]);
    await fits();
    await sheet
      .getByRole('button', { name: 'Disqualify', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Disqualify Dana Wells' });
    await expect(dialog.getByRole('radio').first()).toBeVisible();
    expect((await axe(page).analyze()).violations).toEqual([]);
    await fits();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(open).toBeFocused();

    const add = page.getByRole('button', { name: 'Add lead', exact: true });
    await add.focus();
    await page.keyboard.press('Enter');
    const drawer = page.getByRole('dialog', { name: 'Add lead' });
    await expect(
      drawer.getByLabel('First name', { exact: true }),
    ).toBeFocused();
    expect((await axe(page).analyze()).violations).toEqual([]);
    await fits();
    await page.screenshot({
      path: testInfo.outputPath(`lead-drawer-${colorScheme}-320.png`),
    });
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(add).toBeFocused();
  }
});
