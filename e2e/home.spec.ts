import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('Home starts the day: create from search, finish a task and fix a deal', async ({
  page,
}) => {
  const { organizationId } = await ownerWorkspace(page);
  await page.goto('/');
  await expect(page).toHaveURL('/workspace');
  await expect(
    page.getByRole('heading', { name: 'Sales overview', exact: true }),
  ).toBeVisible();

  await page.keyboard.press('Control+k');
  await page
    .getByRole('combobox', { name: 'Search', exact: true })
    .fill('new contact Dana Wells');
  await page.getByRole('option', { name: /Create contact/ }).click();
  const form = page.getByRole('dialog', { name: 'Add contact', exact: true });
  await expect(form.getByLabel('First name')).toHaveValue('Dana');
  await expect(form.getByLabel('Last name')).toHaveValue('Wells');
  await form.getByRole('button', { name: 'Add contact', exact: true }).click();
  await expect(form).toBeHidden();

  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Task', exact: true }).click();
  const task = page.getByRole('dialog', { name: 'Add task', exact: true });
  await task.getByLabel('Title').fill('Call about renewal');
  await task.getByLabel('Due date').fill('2020-01-02');
  await task.getByLabel('Record', { exact: true }).click();
  await page.getByPlaceholder('Search records').fill('Dana');
  await page.getByRole('option', { name: /Dana Wells/ }).click();
  await task.getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(task).toBeHidden();

  const overdue = page.getByRole('list', { name: 'Overdue', exact: true });
  // On phones the label covers the checkbox to give it a larger tap area.
  await overdue.getByText('Call about renewal', { exact: true }).click();
  await expect(overdue).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(overdue.getByText('Call about renewal')).toBeVisible();

  const { pipelines } = await (
    await page.request.get(`/api/v1/organizations/${organizationId}/pipelines`)
  ).json();
  const created = await browserMutation(
    page,
    `organizations/${organizationId}/deals`,
    {
      name: 'Website retainer',
      pipelineId: pipelines[0].id,
      stageId: pipelines[0].stages[0].id,
      amount: '18000.00',
      expectedCloseDate: '2020-01-02',
    },
  );
  expect(created.status()).toBe(201);
  await page.reload();
  const row = page
    .getByRole('row')
    .filter({ hasText: 'Website retainer' })
    .filter({ hasText: 'Close date passed' });
  await row.getByRole('button', { name: /^Update date/ }).click();
  const edit = page.getByRole('dialog', { name: 'Edit deal', exact: true });
  await edit.getByLabel('Expected close date').fill('2099-01-02');
  await edit.getByRole('button', { name: 'Save deal', exact: true }).click();
  await expect(edit).toBeHidden();
  await expect(row).toHaveCount(0);
  // A message that is still fading in has no meaningful contrast.
  await expect(
    page.locator('.app-toast').filter({ hasText: 'Deal updated' }),
  ).toHaveCSS('opacity', '1');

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
});

test('a confirmation leaves the shortcuts usable on a phone and a tablet', async ({
  page,
}) => {
  await ownerWorkspace(page);
  for (const viewport of [
    { width: 390, height: 664 },
    { width: 820, height: 1180 },
  ]) {
    await page.goto('/workspace');
    await page.setViewportSize(viewport);
    await page.getByRole('button', { name: 'New', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Contact', exact: true }).click();
    const form = page.getByRole('dialog', { name: 'Add contact', exact: true });
    await form.getByLabel('First name').fill('Dana');
    await form
      .getByRole('button', { name: 'Add contact', exact: true })
      .click();
    const toast = page
      .locator('.app-toast')
      .filter({ hasText: 'Contact added' });
    // It slides into place while it fades in.
    await expect(toast).toHaveCSS('opacity', '1');
    const message = (await toast.boundingBox())!;
    const shortcuts = (await page
      .getByRole('navigation', { name: 'Shortcuts', exact: true })
      .boundingBox())!;
    expect(message.y + message.height).toBeLessThanOrEqual(shortcuts.y);
  }
});
