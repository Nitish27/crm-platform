import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  accountEmail,
  emailLink,
  signIn,
  verifiedAccount,
} from './auth-helpers';
import { browserMutation, ownerWorkspace } from './collaboration-helpers';

test('collaboration pages and dialogs support keyboard access, both themes and narrow reflow', async ({
  page,
  request,
  browser,
}, testInfo) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const owner = await ownerWorkspace(page);
  const context = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  try {
    const recipient = await context.newPage();
    const email = await verifiedAccount(recipient, request);
    const roles = (await (
      await page.request.get(
        `/api/v1/organizations/${owner.organizationId}/roles`,
      )
    ).json()) as { roles: { id: string; key: string }[] };
    const viewerId = roles.roles.find((role) => role.key === 'VIEWER')!.id;
    expect(
      (
        await browserMutation(
          page,
          `organizations/${owner.organizationId}/invitations`,
          { email, roleId: viewerId },
        )
      ).status(),
    ).toBe(201);
    await signIn(recipient, email, undefined, false);
    await recipient.goto(
      await emailLink(request, email, 'Your CRM Platform workspace invitation'),
    );
    await recipient
      .getByRole('button', { name: 'Review invitation', exact: true })
      .click();
    await recipient
      .getByRole('button', { name: 'Accept invitation', exact: true })
      .click();
    await expect(
      recipient.getByRole('heading', {
        name: 'Evergreen workspace',
        exact: true,
      }),
    ).toBeVisible();
    const pending = accountEmail();
    expect(
      (
        await browserMutation(
          page,
          `organizations/${owner.organizationId}/invitations`,
          { email: pending, roleId: viewerId },
        )
      ).status(),
    ).toBe(201);
    const response = await browserMutation(
      page,
      `organizations/${owner.organizationId}/teams`,
      {
        name: 'Design team',
        description: 'A shared team for thoughtful customer experiences.',
      },
    );
    expect(response.status()).toBe(201);
    const team = ((await response.json()) as { team: { id: string } }).team;
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      const capture = async (name: string) => {
        await page.evaluate(() => document.fonts.ready);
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
        await page.screenshot({
          path: testInfo.outputPath(`${name}-${colorScheme}.png`),
          fullPage: true,
        });
      };
      for (const path of [
        '/members',
        '/teams',
        `/teams/${team.id}`,
        '/roles',
      ]) {
        await page.goto(path);
        await expect(page.locator('#main h1')).toBeVisible();
        await capture(
          path.startsWith('/teams/') ? 'team-details' : path.slice(1),
        );
      }
      await page.goto('/members');
      const invite = page.getByRole('button', {
        name: 'Invite member',
        exact: true,
      });
      await invite.focus();
      await page.keyboard.press('Enter');
      const invitation = page.getByRole('dialog', {
        name: 'Invite a member',
        exact: true,
      });
      await expect(
        invitation.getByLabel('Email address', { exact: true }),
      ).toBeFocused();
      await invitation
        .getByRole('button', { name: 'Send invitation', exact: true })
        .click();
      await capture('invite-validation');
      await page.keyboard.press('Escape');
      await expect(
        page.getByRole('heading', { name: 'Members', exact: true }),
      ).toBeFocused();
      const member = page
        .getByRole('table', {
          name: 'Workspace members, roles and available actions',
          exact: true,
        })
        .getByRole('row')
        .filter({ hasText: email });
      await member
        .getByRole('button', { name: 'Change role', exact: true })
        .click();
      await capture('change-role');
      await page.keyboard.press('Escape');
      await member.getByRole('button', { name: 'Remove', exact: true }).click();
      await capture('remove-member');
      await page.keyboard.press('Escape');
      const row = page.getByRole('row').filter({ hasText: pending });
      await row
        .getByRole('button', { name: 'Resend invitation', exact: true })
        .click();
      await capture('resend-invitation');
      await page.keyboard.press('Escape');
      await row
        .getByRole('button', { name: 'Revoke invitation', exact: true })
        .click();
      await capture('revoke-invitation');
      await page.keyboard.press('Escape');
      await page.goto('/teams');
      await page
        .getByRole('button', { name: 'Create team', exact: true })
        .click();
      await capture('create-team');
      await page.keyboard.press('Escape');
      await page.goto(`/teams/${team.id}`);
      await page
        .getByRole('button', { name: 'Edit team', exact: true })
        .click();
      await capture('edit-team');
      await page.keyboard.press('Escape');
      await page
        .getByRole('button', { name: 'Add members', exact: true })
        .click();
      await capture('team-member-picker');
      await page.keyboard.press('Escape');
      await page
        .getByRole('button', { name: 'Delete team', exact: true })
        .click();
      await capture('delete-team');
      await page.keyboard.press('Escape');
    }
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/members');
    await expect(
      page.getByRole('heading', { name: 'Members', exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page
      .getByRole('region', { name: 'Workspace members table', exact: true })
      .focus();
    await page.keyboard.press('ArrowRight');
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
