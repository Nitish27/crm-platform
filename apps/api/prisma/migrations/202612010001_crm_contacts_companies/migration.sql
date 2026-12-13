CREATE TABLE "Company" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "industry" VARCHAR(100) NOT NULL DEFAULT '',
  "website" VARCHAR(300) NOT NULL DEFAULT '',
  "revision" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Company_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Company_revision_check" CHECK ("revision" >= 0),
  CONSTRAINT "Company_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Company_organizationId_id_key" ON "Company"("organizationId", "id");
CREATE INDEX "Company_organizationId_createdAt_id_idx" ON "Company"("organizationId", "createdAt", "id");

CREATE TABLE "Contact" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "companyId" UUID,
  "firstName" VARCHAR(100) NOT NULL,
  "lastName" VARCHAR(100) NOT NULL DEFAULT '',
  "email" VARCHAR(254) NOT NULL DEFAULT '',
  "phone" VARCHAR(50) NOT NULL DEFAULT '',
  "title" VARCHAR(120) NOT NULL DEFAULT '',
  "revision" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Contact_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Contact_revision_check" CHECK ("revision" >= 0),
  CONSTRAINT "Contact_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Contact_organizationId_companyId_fkey" FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Contact_organizationId_id_key" ON "Contact"("organizationId", "id");
CREATE INDEX "Contact_organizationId_createdAt_id_idx" ON "Contact"("organizationId", "createdAt", "id");
CREATE INDEX "Contact_organizationId_companyId_createdAt_id_idx" ON "Contact"("organizationId", "companyId", "createdAt", "id");

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'companies.read', 'View CRM companies'),
  (gen_random_uuid(), 'companies.create', 'Create CRM companies'),
  (gen_random_uuid(), 'companies.update', 'Edit CRM companies'),
  (gen_random_uuid(), 'companies.delete', 'Delete CRM companies'),
  (gen_random_uuid(), 'contacts.read', 'View CRM contacts'),
  (gen_random_uuid(), 'contacts.create', 'Create CRM contacts'),
  (gen_random_uuid(), 'contacts.update', 'Edit CRM contacts'),
  (gen_random_uuid(), 'contacts.delete', 'Delete CRM contacts')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE p."key" IN ('companies.read', 'companies.create', 'companies.update', 'companies.delete', 'contacts.read', 'contacts.create', 'contacts.update', 'contacts.delete')
  AND (r."key" IN ('OWNER', 'ADMIN')
    OR p."key" IN ('companies.read', 'contacts.read')
    OR (r."key" IN ('MANAGER', 'MEMBER') AND p."key" IN ('companies.create', 'companies.update', 'contacts.create', 'contacts.update')))
ON CONFLICT DO NOTHING;
