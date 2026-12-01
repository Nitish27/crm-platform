import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

async function record(page: Page) {
  const { organizationId } = await ownerWorkspace(page);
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

test('adds a note, tag, task and file to a record and manages the task in My Tasks', async ({
  page,
}) => {
  test.setTimeout(65000);
  const id = await record(page);
  const timeline = page.getByRole('region', { name: 'Activity timeline' });

  await timeline.getByRole('button', { name: 'Add note', exact: true }).click();
  const note = page.getByRole('dialog', { name: 'Add note' });
  await note.getByLabel('Title').fill('Discovery notes');
  await note
    .getByLabel('Note', { exact: true })
    .fill('Budget approved.\nCall next week.');
  await note.getByRole('button', { name: 'Add note', exact: true }).click();
  await expect(note).toBeHidden();
  await expect(
    timeline.getByRole('heading', { name: 'Discovery notes' }),
  ).toBeVisible();
  await timeline.getByRole('button', { name: 'Edit note' }).click();
  const editing = page.getByRole('dialog', { name: 'Edit note' });
  await editing.getByLabel('Title').fill('Discovery recap');
  await editing.getByRole('button', { name: 'Save changes' }).click();
  await expect(editing).toBeHidden();
  await expect(
    timeline.getByRole('heading', { name: 'Discovery recap' }),
  ).toBeVisible();

  await timeline.getByRole('button', { name: 'Add tag', exact: true }).click();
  const tag = page.getByRole('dialog', { name: 'Add tag' });
  await tag.getByLabel('Tag').fill('Priority');
  await tag.getByRole('button', { name: 'Add tag' }).click();
  await expect(tag).toBeHidden();

  await timeline.getByRole('button', { name: 'Add task', exact: true }).click();
  const task = page.getByRole('dialog', { name: 'Add task' });
  await task.getByLabel('Title').fill('Send proposal');
  await task.getByLabel('Due date').fill('2000-01-01');
  await task.getByRole('button', { name: 'Add task' }).click();
  await expect(task).toBeHidden();

  await timeline
    .getByRole('button', { name: 'Upload file', exact: true })
    .click();
  const upload = page.getByRole('dialog', { name: 'Upload file' });
  const bytes = Buffer.from('Proposal discussion\n');
  await upload.getByLabel('File', { exact: true }).setInputFiles({
    name: 'proposal.txt',
    mimeType: 'text/plain',
    buffer: bytes,
  });
  await upload.getByRole('button', { name: 'Upload file' }).click();
  await expect(upload).toBeHidden();
  const downloadPromise = page.waitForEvent('download');
  await timeline.getByRole('button', { name: 'Download file' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('proposal.txt');
  expect(await readFile(await download.path())).toEqual(bytes);

  await timeline.getByLabel('Activity type').selectOption('TAG');
  await expect(
    timeline.getByRole('heading', { name: 'Priority' }),
  ).toBeVisible();
  await expect(
    timeline.getByRole('heading', { name: 'Discovery recap' }),
  ).toHaveCount(0);
  await timeline.getByRole('button', { name: 'Remove tag' }).click();
  const remove = page.getByRole('dialog', { name: 'Remove tag?' });
  await remove.getByRole('button', { name: 'Remove tag' }).click();
  await expect(remove).toBeHidden();
  await expect(timeline.getByRole('heading', { name: 'Priority' })).toHaveCount(
    0,
  );

  await timeline.getByLabel('Activity type').selectOption('TASK');
  await timeline.getByRole('button', { name: 'Assign task' }).click();
  const assign = page.getByRole('dialog', { name: 'Assign task' });
  await assign.getByRole('button', { name: 'Clear assignee' }).click();
  await assign.getByRole('button', { name: 'Save assignee' }).click();
  await expect(assign).toBeHidden();
  await expect(timeline.getByText(/Unassigned/)).toBeVisible();
  await timeline.getByRole('button', { name: 'Assign task' }).click();
  await assign
    .getByRole('button', { name: /Alex Morgan.*example.test/ })
    .click();
  await assign.getByRole('button', { name: 'Save assignee' }).click();
  await expect(assign).toBeHidden();

  await page.goto('/tasks');
  await page.getByLabel('Task status').selectOption('overdue');
  await expect(page.getByRole('link', { name: 'Morgan Lee' })).toHaveAttribute(
    'href',
    '/contacts/' + id,
  );
  await page.getByRole('button', { name: 'Complete task' }).click();
  await expect(page.getByText('No matching tasks')).toBeVisible();
  await page.getByLabel('Task status').selectOption('completed');
  await expect(
    page.getByRole('heading', { name: 'Send proposal' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Reopen task' }).click();
  await expect(page.getByText('No matching tasks')).toBeVisible();
  await page.getByLabel('Task status').selectOption('open');
  await expect(
    page.getByRole('heading', { name: 'Send proposal' }),
  ).toBeVisible();

  await page.goto('/activities');
  await page.getByLabel('Activity type').selectOption('NOTE');
  await page.getByLabel('Search activities').fill('recap');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Discovery recap' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Send proposal' }),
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
    const note = page.getByRole('dialog', { name: 'Add note' });
    await expect(note.getByLabel('Title')).toBeFocused();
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
      path: testInfo.outputPath(`note-${colorScheme}-320.png`),
    });
    await page.keyboard.press('Escape');
    await expect(note).toBeHidden();
    await expect(button).toBeFocused();
  }
});
