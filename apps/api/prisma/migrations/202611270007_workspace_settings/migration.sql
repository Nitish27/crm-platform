ALTER TABLE "OrganizationSetting"
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "reviewedAt" TIMESTAMPTZ(3);
ALTER TABLE "OrganizationSetting" ADD CONSTRAINT "OrganizationSetting_revision_check" CHECK ("revision" >= 0);

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'organization.update', 'Update workspace general settings'),
  (gen_random_uuid(), 'audit.read', 'Read workspace audit history')
ON CONFLICT ("key") DO NOTHING;
INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE r."key" IN ('OWNER', 'ADMIN') AND p."key" IN ('organization.update', 'audit.read')
ON CONFLICT DO NOTHING;
