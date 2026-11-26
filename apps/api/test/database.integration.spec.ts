import { randomUUID } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

// Reject application databases before hooks or the database client can be created.
let safeDatabase = false;
try {
  const url = new URL(process.env.DATABASE_URL ?? '');
  safeDatabase =
    ['postgres:', 'postgresql:'].includes(url.protocol) &&
    decodeURIComponent(url.pathname).endsWith('_test');
} catch {
  /* Fail closed without echoing connection strings. */
}
if (!safeDatabase) throw new Error('A dedicated test database is required');

describe('database organization boundaries', () => {
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  const ids = {
    orgA: randomUUID(),
    orgB: randomUUID(),
    userA: randomUUID(),
    userB: randomUUID(),
    roleA: randomUUID(),
    roleB: randomUUID(),
    memberA: randomUUID(),
    memberB: randomUUID(),
    teamA: randomUUID(),
    teamB: randomUUID(),
    permission: randomUUID(),
  };
  const orgIds = [ids.orgA, ids.orgB];

  beforeAll(async () => {
    await db.organization.createMany({
      data: orgIds.map((id) => ({
        id,
        name: 'Integration workspace',
        slug: `test-${id}`,
      })),
    });
    await db.user.createMany({
      data: [ids.userA, ids.userB].map((id) => ({
        id,
        email: `${id}@example.test`,
        name: 'Integration user',
        passwordHash: 'not-a-usable-password',
      })),
    });
    await db.role.createMany({
      data: [
        {
          id: ids.roleA,
          organizationId: ids.orgA,
          key: 'OWNER',
          name: 'Owner',
        },
        {
          id: ids.roleB,
          organizationId: ids.orgB,
          key: 'OWNER',
          name: 'Owner',
        },
      ],
    });
    await db.organizationMembership.createMany({
      data: [
        {
          id: ids.memberA,
          organizationId: ids.orgA,
          userId: ids.userA,
          roleId: ids.roleA,
        },
        {
          id: ids.memberB,
          organizationId: ids.orgB,
          userId: ids.userB,
          roleId: ids.roleB,
        },
      ],
    });
    await db.team.createMany({
      data: [
        { id: ids.teamA, organizationId: ids.orgA, name: 'Sales' },
        { id: ids.teamB, organizationId: ids.orgB, name: 'Sales' },
      ],
    });
    await db.permission.create({
      data: {
        id: ids.permission,
        key: `test.${ids.permission}`,
        description: 'Integration-only permission',
      },
    });
  });

  afterAll(async () => {
    // Delete only records created by this run; never truncate or reset a database.
    await db.invitation.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await db.organizationMembership.deleteMany({
      where: { organizationId: { in: orgIds } },
    });
    await db.organization.deleteMany({ where: { id: { in: orgIds } } });
    await db.user.deleteMany({ where: { id: { in: [ids.userA, ids.userB] } } });
    await db.permission.deleteMany({ where: { id: ids.permission } });
    await db.$disconnect();
  });

  it('accepts a team member from the same organization', async () => {
    const member = await db.teamMembership.create({
      data: {
        organizationId: ids.orgA,
        teamId: ids.teamA,
        organizationMembershipId: ids.memberA,
      },
    });
    expect(member.organizationId).toBe(ids.orgA);
  });

  it('rejects assigning another organization’s role to a membership', async () => {
    await expect(
      db.organizationMembership.create({
        data: {
          organizationId: ids.orgA,
          userId: ids.userB,
          roleId: ids.roleB,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects adding another organization’s membership to a team', async () => {
    await expect(
      db.teamMembership.create({
        data: {
          organizationId: ids.orgA,
          teamId: ids.teamA,
          organizationMembershipId: ids.memberB,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects a team ID from another organization', async () => {
    await expect(
      db.teamMembership.create({
        data: {
          organizationId: ids.orgA,
          teamId: ids.teamB,
          organizationMembershipId: ids.memberA,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects an invitation granting another organization’s role', async () => {
    await expect(
      db.invitation.create({
        data: {
          organizationId: ids.orgA,
          email: 'invite@example.test',
          roleId: ids.roleB,
          inviterMembershipId: ids.memberA,
          tokenHash: randomUUID(),
          expiresAt: new Date(Date.now() + 60000),
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects an invitation sent by another organization’s membership', async () => {
    await expect(
      db.invitation.create({
        data: {
          organizationId: ids.orgA,
          email: 'invite@example.test',
          roleId: ids.roleA,
          inviterMembershipId: ids.memberB,
          tokenHash: randomUUID(),
          expiresAt: new Date(Date.now() + 60000),
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects a permission grant to another organization’s role', async () => {
    await expect(
      db.rolePermission.create({
        data: {
          organizationId: ids.orgA,
          roleId: ids.roleB,
          permissionId: ids.permission,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });
});
