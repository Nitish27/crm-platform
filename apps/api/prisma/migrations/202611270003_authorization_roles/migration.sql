INSERT INTO "Permission" ("id", "key", "description") VALUES
(gen_random_uuid(), 'organization.read', 'organization read'),
(gen_random_uuid(), 'members.read', 'members read'),
(gen_random_uuid(), 'members.invite', 'members invite'),
(gen_random_uuid(), 'members.update', 'members update'),
(gen_random_uuid(), 'members.remove', 'members remove'),
(gen_random_uuid(), 'teams.read', 'teams read'),
(gen_random_uuid(), 'teams.create', 'teams create'),
(gen_random_uuid(), 'teams.update', 'teams update'),
(gen_random_uuid(), 'teams.delete', 'teams delete'),
(gen_random_uuid(), 'roles.read', 'roles read'),
(gen_random_uuid(), 'roles.manage', 'roles manage')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "Role" ("id", "organizationId", "key", "name", "createdAt", "updatedAt")
SELECT gen_random_uuid(), o."id", r."key"::"RoleKey", r."name", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Organization" o CROSS JOIN (VALUES ('OWNER', 'Owner'), ('ADMIN', 'Admin'), ('MANAGER', 'Manager'), ('MEMBER', 'Member'), ('VIEWER', 'Viewer')) AS r("key", "name")
ON CONFLICT ("organizationId", "key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r JOIN (VALUES
('OWNER', ARRAY['organization.read', 'members.read', 'members.invite', 'members.update', 'members.remove', 'teams.read', 'teams.create', 'teams.update', 'teams.delete', 'roles.read', 'roles.manage']::text[]),
('ADMIN', ARRAY['organization.read', 'members.read', 'members.invite', 'members.update', 'members.remove', 'teams.read', 'teams.create', 'teams.update', 'teams.delete', 'roles.read']::text[]),
('MANAGER', ARRAY['organization.read', 'members.read', 'teams.read', 'teams.create', 'teams.update', 'teams.delete', 'roles.read']::text[]),
('MEMBER', ARRAY['organization.read', 'members.read', 'teams.read']::text[]),
('VIEWER', ARRAY['organization.read', 'members.read', 'teams.read']::text[])
) AS grants("key", permissions) ON r."key"::text = grants."key"
JOIN "Permission" p ON p."key" = ANY(grants.permissions)
ON CONFLICT DO NOTHING;
