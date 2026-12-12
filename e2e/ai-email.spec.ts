import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';
import { chooseOption } from './field-helpers';

test('reviews and sends edited AI draft text to the selected contact', async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  const { organizationId } = await ownerWorkspace(page);
  const email = 'reviewed-' + organizationId + '@example.test';
  const contact = await browserMutation(
    page,
    `organizations/${organizationId}/contacts`,
    {
      firstName: 'Jamie',
      lastName: 'Hayes',
      email,
    },
  );
  expect(contact.status()).toBe(201);
  const {
    contact: { id },
  } = await contact.json();
  const root = `/api/v1/organizations/${organizationId}/integrations`;
  // The API suite covers the provider boundary. Here only generation is simulated.
  await page.route('**' + root, async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), aiEmailAvailable: true },
    });
  });
  await page.route('**' + root + '/email/draft', async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      contactId: id,
      contactRevision: 0,
      purpose: 'MEETING',
      tone: 'FRIENDLY',
      brief: 'Ask about a short product walkthrough.',
    });
    await route.fulfill({
      status: 201,
      json: {
        draft: {
          subject: 'Quick walkthrough',
          body: 'Hi Jamie,\n\nWould you like a walkthrough?',
        },
      },
    });
  });

  await page.goto('/integrations');
  await page
    .getByRole('button', { name: 'Draft with AI', exact: true })
    .click();
  const composer = page.getByRole('dialog', {
    name: 'Draft contact email with AI',
  });
  await chooseOption(page, composer, 'Recipient', 'Jamie Hayes');
  await composer.getByLabel('Purpose', { exact: true }).selectOption('MEETING');
  await composer.getByLabel('Tone', { exact: true }).selectOption('FRIENDLY');
  await composer
    .getByLabel('Drafting brief')
    .fill('Ask about a short product walkthrough.');
  await composer
    .getByRole('button', { name: 'Generate draft', exact: true })
    .click();

  const review = page.getByRole('dialog', { name: 'Review email draft' });
  await expect(review.getByText(email, { exact: false })).toBeVisible();
  await expect(review.getByLabel('Subject', { exact: true })).toHaveValue(
    'Quick walkthrough',
  );
  await expect(
    page.getByText('No contact email deliveries yet.', { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('[role=dialog]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);

  await review
    .getByLabel('Subject', { exact: true })
    .fill('Walkthrough next week');
  await review
    .getByLabel('Message body')
    .fill('Hi Jamie, can we meet next Tuesday?');
  await review.getByRole('button', { name: 'Back to brief' }).click();
  await composer.getByRole('button', { name: 'Return to draft' }).click();
  await expect(review.getByLabel('Subject', { exact: true })).toHaveValue(
    'Walkthrough next week',
  );
  await review.getByRole('button', { name: 'Send reviewed email' }).click();
  await expect(review).toBeHidden();
  const emailHistory = page.getByRole('region', { name: 'Recent email' });
  await expect(
    emailHistory.getByText('Reviewed email', { exact: true }),
  ).toBeVisible();
  await expect(emailHistory.getByText('Sent', { exact: true })).toBeVisible({
    timeout: 15_000,
  });

  const search = encodeURIComponent(
    `to:${email} subject:"Walkthrough next week"`,
  );
  const inbox = await request.get(
    'http://127.0.0.1:58025/api/v1/search?query=' + search,
  );
  expect(inbox.ok()).toBe(true);
  const { messages } = await inbox.json();
  expect(messages).toHaveLength(1);
  const captured = await request.get(
    'http://127.0.0.1:58025/api/v1/message/' + messages[0].ID,
  );
  expect((await captured.json()).Text).toContain(
    'Hi Jamie, can we meet next Tuesday?',
  );
});
