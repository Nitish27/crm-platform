import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { browserMutation, freshWorkspace } from './collaboration-helpers';

async function record(page: Page) {
  const { organizationId } = await freshWorkspace(page);
  const created = await browserMutation(
    page,
    'organizations/' + organizationId + '/contacts',
    { firstName: 'Morgan', lastName: 'Lee' },
  );
  expect(created.status()).toBe(201);
  const id = (await created.json()).contact.id as string;
  await page.goto('/contacts/' + id);
  return id;
}

const accessibility = async (page: Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
  ).violations;

test('adds a note, tag, task and file to a record and completes the task on the board', async ({
  page,
}) => {
  test.setTimeout(65000);
  const id = await record(page);
  const activity = page.getByRole('region', { name: 'Activity', exact: true });
  const timeline = page.getByRole('region', { name: 'Activity timeline' });
  const types = activity.getByRole('group', { name: 'Filter by type' });

  await activity.getByRole('button', { name: 'Add note', exact: true }).click();
  const note = page.getByRole('dialog', { name: 'Log activity' });
  await expect(note.getByText('Contact: Morgan Lee')).toBeVisible();
  await note.getByLabel('Title').fill('Discovery notes');
  await note
    .getByLabel('Note', { exact: true })
    .fill('Budget approved.\nCall next week.');
  await note.getByRole('button', { name: 'Add note', exact: true }).click();
  await expect(note).toBeHidden();
  await timeline
    .getByRole('button', { name: 'Discovery notes', exact: true })
    .click();
  const panel = page.getByRole('dialog', { name: 'Discovery notes' });
  await expect(panel.getByText('Budget approved.')).toBeVisible();
  await panel.getByRole('button', { name: 'Edit note' }).click();
  const editing = page.getByRole('dialog', { name: 'Edit note' });
  await editing.getByLabel('Title').fill('Discovery recap');
  await editing.getByRole('button', { name: 'Save changes' }).click();
  await expect(editing).toBeHidden();
  await expect(
    timeline.getByRole('button', { name: 'Discovery recap', exact: true }),
  ).toBeVisible();

  await activity.getByRole('button', { name: 'More ways to add' }).click();
  await page.getByRole('menuitem', { name: 'Add tag' }).click();
  const tag = page.getByRole('dialog', { name: 'Add tag' });
  await tag.getByLabel('Tag').fill('Priority');
  await tag.getByRole('button', { name: 'Add tag' }).click();
  await expect(tag).toBeHidden();

  await activity.getByRole('button', { name: 'Add task', exact: true }).click();
  const task = page.getByRole('dialog', { name: 'Add task' });
  await task.getByLabel('Title').fill('Send proposal');
  await task.getByLabel('Due date').fill('2000-01-01');
  await task.getByRole('button', { name: 'Add task' }).click();
  await expect(task).toBeHidden();
  await expect(
    activity.getByRole('button', { name: 'Complete task Send proposal' }),
  ).toBeVisible();

  await activity
    .getByRole('button', { name: 'Upload file', exact: true })
    .click();
  const upload = page.getByRole('dialog', { name: 'Log activity' });
  const bytes = Buffer.from('Proposal discussion\n');
  await upload.getByLabel('File', { exact: true }).setInputFiles({
    name: 'proposal.txt',
    mimeType: 'text/plain',
    buffer: bytes,
  });
  await upload.getByRole('button', { name: 'Upload file' }).click();
  await expect(upload).toBeHidden();
  await timeline
    .getByRole('button', { name: 'proposal.txt', exact: true })
    .click();
  const file = page.getByRole('dialog', { name: 'proposal.txt' });
  const downloadPromise = page.waitForEvent('download');
  await file.getByRole('button', { name: 'Download' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('proposal.txt');
  expect(await readFile(await download.path())).toEqual(bytes);
  await file.getByRole('button', { name: 'Close' }).click();
  await expect(file).toBeHidden();

  await types.getByRole('button', { name: /^Tags/ }).click();
  await expect(
    timeline.getByRole('button', { name: 'Discovery recap', exact: true }),
  ).toHaveCount(0);
  await timeline.getByRole('button', { name: 'Priority', exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Priority' })
    .getByRole('button', { name: 'Remove' })
    .click();
  const remove = page.getByRole('dialog', { name: 'Remove tag?' });
  await remove.getByRole('button', { name: 'Remove tag' }).click();
  await expect(remove).toBeHidden();
  await expect(
    timeline.getByRole('button', { name: 'Priority', exact: true }),
  ).toHaveCount(0);

  await types.getByRole('button', { name: /^Tasks/ }).click();
  await expect(
    timeline.getByRole('link', { name: 'Send proposal' }),
  ).toHaveAttribute('href', /^\/tasks\?scope=all&task=/);

  await page.goto('/tasks');
  const todo = page.getByRole('region', { name: 'To do', exact: true });
  await expect(todo.getByRole('link', { name: 'Morgan Lee' })).toHaveAttribute(
    'href',
    '/contacts/' + id,
  );
  await todo.getByRole('checkbox', { name: 'Complete Send proposal' }).click();
  await expect(todo.getByText('Nothing to start.')).toBeVisible();

  await page.goto('/activities');
  await page
    .getByRole('group', { name: 'Filter by type' })
    .getByRole('button', { name: /^Notes/ })
    .click();
  await page.getByLabel('Search activity').fill('recap');
  await expect(
    page.getByRole('button', { name: 'Discovery recap', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Send proposal' })).toHaveCount(
    0,
  );
});

test('logs a call with a follow-up from the Activity page', async ({
  page,
}) => {
  test.setTimeout(50000);
  // Toasts fade in; without motion axe reads their final colours.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const id = await record(page);
  await page.goto('/activities');
  await page.getByRole('button', { name: 'Log activity' }).click();
  await page.getByRole('menuitem', { name: 'Log a call' }).click();
  const drawer = page.getByRole('dialog', { name: 'Log activity' });
  const picker = drawer.getByRole('combobox', { name: 'Record' });
  await expect(picker).toBeFocused();
  await picker.click();
  await page.getByPlaceholder('Search records').fill('Morgan');
  await page.getByRole('option', { name: /Morgan Lee/ }).click();
  await drawer.getByRole('radio', { name: 'Left voicemail' }).click();
  await drawer.getByLabel('Summary').fill('Pricing walkthrough');
  await drawer.getByRole('checkbox', { name: 'Add a follow-up task' }).click();
  await drawer.getByLabel('Task', { exact: true }).fill('Send revised pricing');
  await drawer.getByRole('button', { name: 'Log call' }).click();
  await expect(drawer).toBeHidden();

  const today = page.getByRole('region', { name: 'Today', exact: true });
  const call = today.getByRole('button', {
    name: 'Pricing walkthrough',
    exact: true,
  });
  await expect(call).toBeVisible();
  await expect(
    today.getByRole('link', { name: 'Send revised pricing' }),
  ).toBeVisible();
  expect(await accessibility(page)).toEqual([]);

  await call.click();
  await expect(page).toHaveURL(/activity=/);
  const panel = page.getByRole('dialog', { name: 'Pricing walkthrough' });
  await expect(
    panel.getByText('Left voicemail', { exact: true }),
  ).toBeVisible();
  await expect(panel.getByText('Outbound', { exact: true })).toBeVisible();
  await expect(
    panel.getByRole('link', { name: 'Open contact' }),
  ).toHaveAttribute('href', '/contacts/' + id);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(call).toBeFocused();

  await page.getByRole('radio', { name: 'Detailed' }).click();
  await expect(page).toHaveURL(/view=detailed/);
  await expect(today.getByText('logged a call')).toBeVisible();
  await page
    .getByRole('group', { name: 'Filter by type' })
    .getByRole('button', { name: /^Calls/ })
    .click();
  await expect(page).toHaveURL(/type=CALL/);
  await expect(call).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Send revised pricing' }),
  ).toHaveCount(0);
});

test('record activity controls support keyboard focus and reflow in both themes', async ({
  page,
}, testInfo) => {
  test.setTimeout(50000);
  await record(page);
  await page.setViewportSize({ width: 320, height: 740 });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const button = page.getByRole('button', { name: 'Add note', exact: true });
    await button.focus();
    await page.keyboard.press('Enter');
    const note = page.getByRole('dialog', { name: 'Log activity' });
    await expect(note.getByLabel('Title')).toBeFocused();
    expect(await accessibility(page)).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
    await page.screenshot({
      path: testInfo.outputPath(`note-${colorScheme}-320.png`),
    });
    await page.keyboard.press('Escape');
    await expect(note).toBeHidden();
    await expect(button).toBeFocused();
  }
  await page.goto('/activities');
  await expect(
    page.getByRole('group', { name: 'Filter by type' }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
