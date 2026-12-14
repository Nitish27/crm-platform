import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { browserMutation, freshWorkspace } from './collaboration-helpers';
import { chooseOption } from './field-helpers';

test('configures a pipeline, creates a valued deal, and moves it through the board', async ({
  page,
}, testInfo) => {
  test.setTimeout(70000);
  const { organizationId } = await freshWorkspace(page);
  const root = 'organizations/' + organizationId;
  const company = await browserMutation(page, root + '/companies', {
    name: 'Northstar Studio',
  });
  const contact = await browserMutation(page, root + '/contacts', {
    firstName: 'Morgan',
    lastName: 'Lee',
  });
  expect(company.status()).toBe(201);
  expect(contact.status()).toBe(201);
  await page.goto('/pipelines');
  await page.getByRole('button', { name: 'Add pipeline' }).click();
  const pipeline = page.getByRole('dialog', { name: 'Add pipeline' });
  await pipeline.getByLabel('Pipeline name').fill('Renewals');
  await pipeline.getByLabel('Stage 1 name').fill('Intake');
  await pipeline.getByRole('button', { name: 'Add stage' }).click();
  await pipeline.getByLabel('Stage 6 name').fill('Review requested');
  await pipeline.getByRole('button', { name: 'Move stage 6 up' }).click();
  await pipeline.getByRole('button', { name: 'Save pipeline' }).click();
  await expect(pipeline).toBeHidden();
  const renewals = page.getByRole('region', { name: 'Renewals', exact: true });
  await expect(
    renewals.getByText('Review requested', { exact: true }),
  ).toBeVisible();
  await renewals.getByRole('link', { name: 'View board' }).click();
  const board = page.getByRole('region', { name: 'Renewals deal board' });
  await expect(board).toBeVisible();
  await page.getByRole('button', { name: 'Add deal' }).click();
  const add = page.getByRole('dialog', { name: 'Add deal' });
  await add.getByLabel('Deal name').fill('Northstar renewal');
  await add.getByLabel('Deal value').fill('1485.70');
  await add.getByLabel('Currency').selectOption('INR');
  await add.getByLabel('Expected close date').fill('2027-01-12');
  await add.getByText('Contact and company links', { exact: true }).click();
  await chooseOption(page, add, 'Company (optional)', 'Northstar Studio');
  await chooseOption(page, add, 'Contact (optional)', 'Morgan Lee');
  await add.getByRole('button', { name: 'Add deal' }).click();
  await expect(add).toBeHidden();

  const intake = board.getByRole('region', { name: 'Intake', exact: true });
  const proposal = board.getByRole('region', { name: 'Proposal', exact: true });
  await expect(
    intake.getByRole('link', { name: 'Northstar renewal' }),
  ).toBeVisible();
  if (testInfo.project.name === 'desktop') {
    const card = intake
      .getByRole('listitem')
      .filter({ hasText: 'Northstar renewal' });
    await card.dragTo(proposal.getByRole('heading', { name: 'Proposal' }));
  } else {
    await intake
      .getByRole('button', { name: 'Move Northstar renewal' })
      .click();
    const move = page.getByRole('dialog', { name: 'Move deal' });
    await move
      .getByLabel('Destination stage')
      .selectOption({ label: 'Proposal' });
    await move.getByRole('button', { name: 'Move deal', exact: true }).click();
    await expect(move).toBeHidden();
  }
  await expect(
    proposal.getByRole('link', { name: 'Northstar renewal' }),
  ).toBeVisible();
  await expect(intake.getByText('0 deals', { exact: true })).toBeVisible();
  await proposal.getByRole('link', { name: 'Northstar renewal' }).click();
  const detail = page.getByRole('region', { name: 'Record details' });
  await expect(detail.getByText(/INR.*1,485.70/)).toBeVisible();
  await expect(
    detail.getByRole('link', { name: 'Northstar Studio' }),
  ).toBeVisible();
  await expect(detail.getByRole('link', { name: 'Morgan Lee' })).toBeVisible();
  await page.getByRole('button', { name: 'Move deal', exact: true }).focus();
  await page.keyboard.press('Enter');
  const move = page.getByRole('dialog', { name: 'Move deal' });
  await move.getByLabel('Destination stage').selectOption({ label: 'Won' });
  await move.getByRole('button', { name: 'Move deal', exact: true }).click();
  await expect(move).toBeHidden();
  await expect(detail.getByText('100%', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'All deals' }).click();
  await expect(
    board
      .getByRole('region', { name: 'Won', exact: true })
      .getByRole('link', { name: 'Northstar renewal' }),
  ).toBeVisible();
  await page.getByLabel('Owner', { exact: true }).selectOption('unassigned');
  await expect(
    board
      .getByRole('region', { name: 'Won', exact: true })
      .getByText('0 deals', { exact: true }),
  ).toBeVisible();
});

test('deal board contains horizontal scroll and exposes keyboard controls at 320px', async ({
  page,
}, testInfo) => {
  test.setTimeout(50000);
  await freshWorkspace(page);
  await page.setViewportSize({ width: 320, height: 740 });
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto('/deals');
    const board = page.getByRole('region', { name: 'Sales deal board' });
    await board.focus();
    await expect(board).toBeFocused();
    expect(
      await board.evaluate((node) => node.scrollWidth > node.clientWidth),
    ).toBe(true);
    const trigger = page.getByRole('button', { name: 'Add deal' });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Add deal' });
    await expect(dialog.getByLabel('Deal name')).toBeFocused();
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
      path: testInfo.outputPath(`deal-form-${scheme}-320.png`),
    });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  }
});
