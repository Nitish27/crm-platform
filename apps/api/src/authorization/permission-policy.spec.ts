import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_KEYS } from '@crm/contracts';
import { canAssignRole, canManageRole } from './permission-policy.js';

describe('central role assignment policy', () => {
  const owner = { key: 'OWNER' as const, permissions: [...PERMISSION_KEYS] };
  const admin = {
    key: 'ADMIN' as const,
    permissions: [...DEFAULT_ROLE_PERMISSIONS.ADMIN],
  };
  it('requires ownership authority for peers and ownership grants', () => {
    expect(canManageRole(admin, 'OWNER')).toBe(false);
    expect(canManageRole(admin, 'ADMIN')).toBe(false);
    expect(canManageRole(admin, 'MANAGER')).toBe(true);
    expect(canManageRole(owner, 'OWNER')).toBe(true);
    expect(
      canManageRole(
        {
          ...owner,
          permissions: owner.permissions.filter(
            (key) => key !== 'roles.manage',
          ),
        },
        'OWNER',
      ),
    ).toBe(false);
  });
  it('cannot grant permissions the actor does not possess', () => {
    expect(
      canAssignRole(owner, { key: 'MEMBER', permissions: ['members.read'] }),
    ).toBe(true);
    expect(
      canAssignRole(
        { ...owner, permissions: ['roles.manage'] },
        { key: 'ADMIN', permissions: ['members.invite'] },
      ),
    ).toBe(false);
    expect(canAssignRole(admin, { key: 'OWNER', permissions: [] })).toBe(false);
  });
});
