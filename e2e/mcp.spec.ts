import { expect, test } from '@playwright/test';
import { ownerWorkspace } from './collaboration-helpers';

test('owners can approve, review, and revoke a read-only MCP connection', async ({
  page,
}) => {
  const { organizationId } = await ownerWorkspace(page);
  await page.goto('/settings/workspace');
  await page.getByRole('link', { name: 'MCP integrations' }).click();
  await expect(
    page.getByRole('heading', { name: 'MCP integrations', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(`https://crm.example.test/api/v1/mcp/${organizationId}`),
  ).toBeVisible();
  await page.getByLabel('Connection name').fill('Workspace AI app');
  await page.getByLabel('OAuth client ID').fill('workspace-external-client');
  await page.getByLabel('OAuth subject').fill('workspace-external-subject');
  await page.getByRole('button', { name: 'Approve connection' }).click();
  const revoke = page.getByRole('button', { name: 'Revoke Workspace AI app' });
  await expect(revoke).toBeVisible();
  await page.reload();
  await expect(revoke).toBeVisible();
  await revoke.click();
  await expect(revoke).toHaveCount(0);
  await expect(
    page.getByRole('status').filter({ hasText: 'MCP settings updated' }),
  ).toBeVisible();
});

test('the assistant sends only the typed query to the approved support lookup', async ({
  page,
}) => {
  const { organizationId } = await ownerWorkspace(page);
  const base = `**/api/v1/organizations/${organizationId}/mcp/support`;
  await page.route(base + '/access', (route) =>
    route.fulfill({ json: { available: true } }),
  );
  await page.route(base + '/search', (route) => {
    expect(route.request().postDataJSON()).toEqual({ query: 'Morgan' });
    return route.fulfill({
      json: {
        tickets: [{ id: 'T-17', title: 'Account question', status: 'Open' }],
      },
    });
  });
  await page.goto('/assistant');
  const region = page.getByRole('region', { name: 'Support tickets' });
  await region.getByLabel('Search support tickets').fill('Morgan');
  await region.getByRole('button', { name: 'Search support' }).click();
  await expect(region.getByText('Account question')).toBeVisible();
  await expect(region.getByText(/T-17.*Open/)).toBeVisible();
});
