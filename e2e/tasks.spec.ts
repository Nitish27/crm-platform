import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { browserMutation, freshWorkspace } from './collaboration-helpers';

const day = (offset: number) =>
  new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
const column = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });

/** Narrow screens show one column, chosen above the board. */
async function showColumn(page: Page, name: string) {
  await expect(page.locator(`section[aria-label="${name}"]`)).toBeAttached();
  const tab = page
    .getByRole('group', { name: 'Column' })
    .getByRole('button', { name });
  if (await tab.isVisible()) await tab.click();
}

let root: string;
let record: { kind: 'contact'; id: string };
test.beforeEach(async ({ page }) => {
  const { organizationId } = await freshWorkspace(page);
  root = `organizations/${organizationId}/`;
  const contact = await browserMutation(page, root + 'contacts', {
    firstName: 'Priya',
    lastName: 'Novak',
  });
  expect(contact.status()).toBe(201);
  record = { kind: 'contact', id: (await contact.json()).contact.id };
});

async function add(page: Page, title: string, fields: object = {}) {
  const response = await browserMutation(page, root + 'activities', {
    kind: 'TASK',
    record,
    title,
    ...fields,
  });
  expect(response.status()).toBe(201);
  return (await response.json()).activity as { id: string; revision: number };
}

test('moves, completes and undoes tasks on the board, and keeps them after a reload', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await add(page, 'Send proposal', { dueDate: day(-2), priority: 'HIGH' });
  await add(page, 'Book a demo', { dueDate: day(0) });
  await page.goto('/tasks');
  await expect(
    page.getByText('1 overdue and 1 due today. 2 open tasks.'),
  ).toBeVisible();
  const todo = column(page, 'To do');
  await expect(todo.getByText(/2 days late/)).toBeVisible();

  // The menu does everything dragging does.
  const move = todo.getByRole('button', { name: 'Move Send proposal' });
  await move.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('menuitem', { name: 'Waiting' }).click();
  await expect(page.getByText('Moved to Waiting')).toBeVisible();
  await showColumn(page, 'Waiting');
  await expect(
    column(page, 'Waiting')
      .getByRole('button', { name: 'Send proposal' })
      .first(),
  ).toBeVisible();
  await page.reload();
  await showColumn(page, 'Waiting');
  const waiting = column(page, 'Waiting');
  await waiting
    .getByRole('checkbox', { name: 'Complete Send proposal' })
    .click();
  await expect(
    waiting.getByText('Nothing is waiting on anyone.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).last().click();
  await expect(
    waiting.getByRole('checkbox', { name: 'Complete Send proposal' }),
  ).toBeVisible();
});

test('drags a card to another column and to another due date', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Touch screens use the Move menu.');
  await add(page, 'Send proposal', { dueDate: day(-2) });
  await page.goto('/tasks');
  const card = (name: string) =>
    column(page, name)
      .getByRole('listitem')
      .filter({ hasText: 'Send proposal' });
  await card('To do').dragTo(column(page, 'In progress'));
  await expect(card('In progress')).toBeVisible();
  await expect(card('To do')).toHaveCount(0);

  await page
    .getByRole('radiogroup', { name: 'Group by' })
    .getByRole('radio', { name: 'Due date' })
    .click();
  await card('Overdue').dragTo(column(page, 'Today'));
  await expect(card('Today')).toBeVisible();
  await expect(page.getByText(/^1 due today/)).toBeVisible();
  // A task can become overdue only by waiting, so this is not a place to drop.
  await card('Today').dragTo(column(page, 'Overdue'));
  await expect(card('Today')).toBeVisible();
  await page.reload();
  await expect(card('Today')).toBeVisible();
});

test('says so when someone else changed the task, and shows their version', async ({
  page,
}) => {
  const { id } = await add(page, 'Send proposal', { dueDate: day(0) });
  await page.goto('/tasks');
  await expect(
    column(page, 'To do').getByRole('button', { name: 'Move Send proposal' }),
  ).toBeVisible();
  const elsewhere = await browserMutation(
    page,
    `${root}activities/${id}`,
    { kind: 'TASK', revision: 0, status: 'WAITING' },
    'PATCH',
  );
  expect(elsewhere.status()).toBe(200);
  await column(page, 'To do')
    .getByRole('checkbox', { name: 'Complete Send proposal' })
    .click();
  await expect(page.getByText('The task was not changed')).toBeVisible();
  await showColumn(page, 'Waiting');
  await expect(
    column(page, 'Waiting').getByRole('checkbox', {
      name: 'Complete Send proposal',
    }),
  ).toBeVisible();
});

test('adds a task in a column and edits it beside the board', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto('/tasks');
  await showColumn(page, 'In progress');
  const progress = column(page, 'In progress');
  const opener = progress.getByRole('button', { name: /^Add task/ });
  await opener.click();
  const drawer = page.getByRole('dialog', { name: 'Add task', exact: true });
  const save = drawer.getByRole('button', { name: 'Add task', exact: true });
  // The column it was opened from fills in what it means.
  await expect(drawer.getByLabel('Title')).toBeFocused();
  await expect(drawer.getByLabel('Status')).toHaveValue('IN_PROGRESS');
  await expect(drawer.getByLabel('Due date')).toHaveValue(day(0));
  await expect(drawer.getByRole('combobox', { name: 'Assignee' })).toHaveText(
    'Alex Morgan (you)',
  );
  await save.click();
  await expect(drawer.getByText('Enter a title.')).toBeVisible();
  await expect(
    drawer.getByText('Choose the record this task is about.'),
  ).toBeVisible();
  await expect(drawer.getByLabel('Title')).toBeFocused();
  await drawer.getByLabel('Title').fill('Agree next steps');
  await expect(drawer.getByText('Enter a title.')).toHaveCount(0);

  // A click beside the drawer must not throw away what was typed.
  const beside = page.viewportSize()!.width > 600;
  if (beside) await page.mouse.click(20, 400);
  await expect(drawer.getByLabel('Title')).toHaveValue('Agree next steps');

  await drawer.getByRole('combobox', { name: 'Record' }).click();
  await page.getByPlaceholder('Search records').fill('Priya');
  await page.getByRole('option', { name: /Priya Novak/ }).click();
  await save.click();
  await expect(drawer).toBeHidden();
  await expect(opener).toBeFocused();

  const title = progress.getByRole('button', {
    name: 'Agree next steps',
    exact: true,
  });
  await title.click();
  const sheet = page.getByRole('dialog', { name: 'Agree next steps' });
  await expect(page).toHaveURL(/task=/);
  await sheet.getByLabel('Priority').selectOption('HIGH');
  await expect(page.getByText('Priority changed')).toBeVisible();
  await expect(sheet.getByLabel('Priority')).toBeEnabled();
  await sheet.getByLabel('Due date').fill(day(3));
  await sheet.getByRole('button', { name: 'Save date' }).click();
  await expect(page.getByText('Due date changed')).toBeVisible();

  // The open task is part of the address.
  await page.reload();
  await expect(sheet.getByLabel('Priority')).toHaveValue('HIGH');
  await expect(sheet.getByLabel('Due date')).toHaveValue(day(3));
  await sheet.getByRole('button', { name: 'Edit task' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit task' });
  await edit.getByLabel('Title').fill('Agree the next steps');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Agree the next steps' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).not.toHaveURL(/task=/);
});

test('the drawer keeps its title and buttons in view while its fields scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 480 });
  await page.goto('/tasks');
  const opener = page.locator('#task-add');
  await opener.click();
  const drawer = page.getByRole('dialog', { name: 'Add task', exact: true });
  await expect(drawer.getByLabel('Status')).toHaveValue('TODO');
  await drawer.getByLabel('Details (optional)').scrollIntoViewIfNeeded();
  await expect(drawer.getByLabel('Details (optional)')).toBeInViewport();
  await expect(drawer.getByLabel('Title')).not.toBeInViewport();
  for (const fixed of [
    drawer.getByRole('heading', { name: 'Add task' }),
    drawer.getByRole('button', { name: 'Add task', exact: true }),
    drawer.getByRole('button', { name: 'Cancel' }),
  ])
    await expect(fixed).toBeInViewport({ ratio: 1 });
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([]);
  await drawer.getByRole('button', { name: 'Cancel' }).click();
  await expect(drawer).toBeHidden();
  await expect(opener).toBeFocused();
});

test('filters, groups by person and lists the same tasks', async ({ page }) => {
  await add(page, 'Late task', { dueDate: day(-1) });
  await add(page, 'Nobody’s task', { assigneeMembershipId: null });
  await page.goto('/tasks');
  await expect(column(page, 'To do').getByText('Late task')).toBeVisible();
  await expect(page.getByText('Nobody’s task')).toHaveCount(0);
  await page.getByRole('link', { name: 'Everyone' }).click();
  await expect(column(page, 'To do').getByText('Nobody’s task')).toBeVisible();
  await page.getByRole('button', { name: /^Overdue 1/ }).click();
  await expect(page.getByText('Nobody’s task')).toHaveCount(0);
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await page.getByRole('radio', { name: 'Assignee' }).click();
  await showColumn(page, 'Unassigned');
  await expect(
    column(page, 'Unassigned').getByText('Nobody’s task'),
  ).toBeVisible();
  await page.getByRole('radio', { name: 'List' }).click();
  await page.getByRole('searchbox', { name: 'Search tasks' }).fill('late');
  await expect(
    page.getByRole('button', { name: 'Late task', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Nobody’s task')).toHaveCount(0);
});

test('keeps the first of two quick choices', async ({ page }) => {
  await page.goto('/tasks?show=overdue&scope=all');
  await expect(column(page, 'To do')).toBeAttached();
  // Both clicks land before the page can draw the first one.
  await page.evaluate(() => {
    const press = (role: string, text: string) =>
      [...document.querySelectorAll<HTMLElement>(role)]
        .find((element) => element.textContent?.trim() === text)!
        .click();
    press('.task-chips button', 'All');
    press('[role="radio"]', 'Due date');
  });
  await expect(page).toHaveURL(/group=due/);
  await expect(page).not.toHaveURL(/show=/);
});

test('is accessible and never scrolls the page sideways, in both themes', async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await add(page, 'Send proposal', { dueDate: day(-2), priority: 'HIGH' });
  await add(page, 'Book a demo', { dueDate: day(0), status: 'WAITING' });
  const { id } = await add(page, 'Plan the review', { dueDate: day(20) });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    for (const path of [
      '/tasks',
      '/tasks?layout=list&scope=all&group=due',
      '/tasks?task=' + id,
    ]) {
      await page.goto(path);
      await expect(
        path.includes('task=')
          ? page.getByRole('dialog').getByLabel('Priority')
          : page.getByRole('button', { name: 'Send proposal', exact: true }),
      ).toBeVisible();
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([]);
      for (const width of [320, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
      }
      await page.screenshot({
        path: testInfo.outputPath(
          `tasks-${colorScheme}-${path.replace(/\W+/g, '-')}.png`,
        ),
      });
    }
  }
});
