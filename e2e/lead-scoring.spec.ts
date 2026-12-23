import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('shows scoring readiness and explains a saved score in the lead details and directory', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { organizationId } = await ownerWorkspace(page);
  const base = 'organizations/' + organizationId + '/leads';
  const profile = {
    email: 'scoring@example.test',
    title: 'Operations lead',
    companyName: 'Sample company',
    source: 'Referral',
  };
  const createLead = async (data: object) => {
    const response = await browserMutation(page, base, data);
    expect(response.status()).toBe(201);
    return (await response.json()).lead.id as string;
  };
  const settings = (await (
    await page.request.get(
      '/api/v1/organizations/' + organizationId + '/lead-settings',
    )
  ).json()) as { reasons: { id: string }[] };
  const reasonId = settings.reasons[0]?.id;
  expect(reasonId).toBeTruthy();
  const id = await createLead({ ...profile, firstName: 'Scoring candidate' });
  await page.goto('/leads/' + id);
  const scoring = page.getByRole('region', { name: 'AI lead score' });
  await expect(
    scoring.getByText('This workspace has 0 converted and 0 disqualified.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    scoring.getByRole('button', { name: 'Generate score' }),
  ).toHaveCount(0);

  for (let index = 0; index < 5; index++) {
    const qualified = await createLead({
      ...profile,
      firstName: 'Example converted ' + index,
      status: 'QUALIFIED',
    });
    const converted = await browserMutation(
      page,
      base + '/' + qualified + '/convert',
      {
        revision: 0,
        company: { mode: 'none' },
      },
    );
    expect(converted.status()).toBe(200);
    // Leads are disqualified with a reason, after they are added.
    const disqualified = await createLead({
      firstName: 'Example disqualified ' + index,
    });
    const moved = await browserMutation(
      page,
      base + '/' + disqualified,
      { revision: 0, status: 'DISQUALIFIED', disqualification: { reasonId } },
      'PATCH',
    );
    expect(moved.status()).toBe(200);
  }

  await page.reload();
  await scoring
    .getByRole('button', { name: 'Generate score', exact: true })
    .click();
  await expect(scoring.getByText('99 / 100', { exact: true })).toBeVisible();
  await expect(
    scoring.getByText('Based on 5 converted and 5 disqualified leads.', {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    scoring.getByText('Recorded · Raised score', { exact: true }),
  ).toHaveCount(4);
  await page.setViewportSize({ width: 320, height: 740 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
  expect(
    (
      await new AxeBuilder({ page })
        .include('.lead-scoring')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()
    ).violations,
  ).toEqual([]);

  const changed = await browserMutation(
    page,
    base + '/' + id,
    {
      revision: 0,
      email: '',
      title: '',
      companyName: '',
      source: '',
    },
    'PATCH',
  );
  expect(changed.status()).toBe(200);
  await page.reload();
  await expect(
    scoring.getByText('This lead changed since scoring.', { exact: false }),
  ).toBeVisible();
  await scoring
    .getByRole('button', { name: 'Refresh score', exact: true })
    .click();
  await expect(scoring.getByText('1 / 100', { exact: true })).toBeVisible();
  // The inbox shows the score in a column for wide screens.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('link', { name: 'All leads', exact: true }).click();
  await expect(
    page.getByRole('row', { name: /Scoring candidate/ }).locator('.lead-score'),
  ).toHaveText('1');
});
