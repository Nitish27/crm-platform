import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

const accessible = async (page: Page) =>
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
const contained = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);

const headings = {
  Overview: 'Sales overview',
  Team: 'Team performance',
  'My work': 'My work',
  Workspace: 'Workspace',
};
/** Opens a view and waits until it shows its own numbers. */
async function openView(page: Page, view: keyof typeof headings) {
  await page
    .getByRole('navigation', { name: 'Home views' })
    .getByRole('link', { name: view, exact: true })
    .click();
  // The tab is marked a moment before the page below it changes.
  await expect(
    page.getByRole('heading', { level: 1, name: headings[view], exact: true }),
  ).toBeVisible();
  await expect(page.locator('[aria-label^="Loading"]')).toHaveCount(0);
  // Numbers from the last view are dimmed until their own arrive.
  await expect(page.locator('.dash-data[aria-busy="true"]')).toHaveCount(0);
}

/** Two leads, two open deals and a won deal in each of two currencies. */
async function salesWorkspace(page: Page) {
  const { organizationId } = await ownerWorkspace(page);
  const organization = `organizations/${organizationId}`;
  const {
    pipelines: [pipeline],
  } = (await (
    await page.request.get(`/api/v1/${organization}/pipelines`)
  ).json()) as {
    pipelines: {
      id: string;
      stages: { id: string; kind: string; probability: number }[];
    }[];
  };
  const stage = (kind: string) =>
    pipeline!.stages.find((item) => item.kind === kind)!.id;
  for (const [name, kind, amount, currency] of [
    ['Signed contract', 'WON', '4500.00', 'USD'],
    ['Open proposal', 'OPEN', '2000.00', 'USD'],
    ['Second proposal', 'OPEN', '1000.00', 'USD'],
    ['Berlin contract', 'WON', '800.00', 'EUR'],
  ] as const) {
    const created = await browserMutation(page, `${organization}/deals`, {
      name,
      pipelineId: pipeline!.id,
      stageId: stage(kind),
      amount,
      currency,
      expectedCloseDate: '2099-01-02',
    });
    expect(created.status()).toBe(201);
  }
  for (const lastName of ['Moss', 'Reed']) {
    const created = await browserMutation(page, `${organization}/leads`, {
      firstName: 'Ana',
      lastName,
      source: 'Referral',
    });
    expect(created.status()).toBe(201);
  }
}

// The API limits sign-ins from one address, and the whole suite shares one. So
// these tests run in order in one workspace, which each leaves as it found it.
let session: Awaited<ReturnType<BrowserContext['cookies']>>;
test.describe.configure({ mode: 'default' });
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await salesWorkspace(page);
  session = await page.context().cookies();
  await page.close();
});
test.beforeEach(async ({ page }) => {
  await page.context().addCookies(session);
  await page.goto('/workspace');
  await expect(
    page.getByRole('heading', { name: 'Sales overview', exact: true }),
  ).toBeVisible();
});

test('numbers come from real records, open them, and follow the filters in the address', async ({
  page,
}) => {
  test.setTimeout(60000);
  const numbers = page.getByRole('region', { name: 'Key numbers' });
  const won = numbers.getByRole('button', { name: /^\$4,500/ });
  await won.click();
  const records = page.getByRole('dialog', { name: 'Won deals', exact: true });
  await expect(
    records.getByRole('link', { name: 'Signed contract' }),
  ).toBeVisible();
  // Other currencies are never added in.
  await expect(records.getByText('Berlin contract')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(won).toBeFocused();

  const funnel = page.getByRole('region', { name: 'Lead to won deal' });
  await funnel.getByRole('button', { name: /^Added/ }).click();
  const leads = page.getByRole('dialog', { name: 'Leads added', exact: true });
  await expect(leads.getByRole('listitem')).toHaveCount(2);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: /^Filters/ }).click();
  await page
    .getByRole('dialog', { name: 'Filters' })
    .getByLabel('Currency')
    .selectOption('EUR');
  await page.keyboard.press('Escape');
  await expect(numbers.getByRole('button', { name: /^€800/ })).toBeVisible();
  await page.getByRole('button', { name: /^Period:/ }).click();
  await page.getByRole('button', { name: 'Yesterday', exact: true }).click();
  await expect(page).toHaveURL(/range=yesterday/);
  await expect(numbers.getByRole('button', { name: /^€800/ })).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('button', { name: /^Period:\s*Yesterday/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Remove currency filter' }).click();
  await expect(page).not.toHaveURL(/currency=/);

  // An address with nonsense still opens the page.
  await page.goto('/workspace?range=forever&owner=nobody&view=secret');
  await expect(won).toBeVisible();
});

test('a personal layout is arranged by keyboard, survives a reload and can be undone', async ({
  page,
}) => {
  test.setTimeout(60000);
  const forecast = page.getByRole('region', { name: 'Forecast', exact: true });
  await expect(forecast).toBeVisible();
  const customize = page.getByRole('button', { name: 'Customize' });
  await customize.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'Customize sales overview' });
  await sheet.getByRole('switch', { name: 'Show Forecast' }).focus();
  await page.keyboard.press('Space');
  const up = sheet.getByRole('button', { name: 'Move Lead sources up' });
  await up.focus();
  // Focus stays on the button while its row moves to the top.
  while (await up.isEnabled()) {
    await expect(up).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await accessible(page);
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet).toBeHidden();
  await expect(customize).toBeFocused();
  for (const reload of [false, true]) {
    if (reload) await page.reload();
    await expect(
      page.locator('.dash-grid section[aria-labelledby]').first(),
    ).toHaveAttribute('data-widget', 'sources');
    await expect(forecast).toHaveCount(0);
  }
  await customize.click();
  await sheet.getByRole('button', { name: 'Restore defaults' }).click();
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(forecast).toBeVisible();
});

test('the chart reads by keyboard, shows its numbers as a table and opens a day', async ({
  page,
}) => {
  const widget = page.getByRole('region', { name: 'Won deals', exact: true });
  const chart = widget.getByRole('group', { name: /^Won value/ });
  await chart.focus();
  await page.keyboard.press('End');
  await expect(chart.locator('[aria-live]')).toContainText(
    'This period $4,500',
  );
  await page.keyboard.press('Enter');
  const records = page.getByRole('dialog', { name: 'Won deals', exact: true });
  await expect(
    records.getByRole('link', { name: 'Signed contract' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(chart).toBeFocused();
  await widget.getByRole('button', { name: /^Table/ }).click();
  await expect(widget.getByRole('row').last()).toContainText('$4,500');
});

test('every view is accessible and contained in both themes and at narrow widths', async ({
  page,
}, testInfo) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const view of Object.keys(headings) as (keyof typeof headings)[]) {
      await openView(page, view);
      await page.evaluate(() => document.fonts.ready);
      await accessible(page);
      await contained(page);
      await page.screenshot({
        path: testInfo.outputPath(`${view}-${colorScheme}.png`),
        fullPage: true,
      });
    }
    await openView(page, 'Overview');
    for (const trigger of [/^Period:/, /^Filters/]) {
      await page.getByRole('button', { name: trigger }).click();
      await accessible(page);
      await page.keyboard.press('Escape');
    }
  }
  for (const width of [768, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await contained(page);
  }
  // A chart measures itself a frame after the page changes size. Until then
  // its old width must not make the page scroll sideways.
  await page
    .locator('.ui-chart-plot > svg')
    .evaluate((chart) => chart.setAttribute('width', '1200'));
  await contained(page);
  expect(errors).toEqual([]);
});
