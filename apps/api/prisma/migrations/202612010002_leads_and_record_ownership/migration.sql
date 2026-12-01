BEGIN;

-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'WORKING', 'QUALIFIED', 'DISQUALIFIED', 'CONVERTED');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "ownerMembershipId" UUID;

-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "ownerMembershipId" UUID;

-- CreateTable
CREATE TABLE "Lead" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "ownerMembershipId" UUID,
    "convertedContactId" UUID,
    "convertedCompanyId" UUID,
    "firstName" VARCHAR(100) NOT NULL,
    "lastName" VARCHAR(100) NOT NULL DEFAULT '',
    "email" VARCHAR(254) NOT NULL DEFAULT '',
    "phone" VARCHAR(50) NOT NULL DEFAULT '',
    "title" VARCHAR(120) NOT NULL DEFAULT '',
    "companyName" VARCHAR(120) NOT NULL DEFAULT '',
    "source" VARCHAR(100) NOT NULL DEFAULT '',
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "convertedAt" TIMESTAMPTZ(3),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Lead_organizationId_createdAt_id_idx" ON "Lead"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Lead_organizationId_status_createdAt_id_idx" ON "Lead"("organizationId", "status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Lead_organizationId_ownerMembershipId_createdAt_id_idx" ON "Lead"("organizationId", "ownerMembershipId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Lead_organizationId_convertedContactId_idx" ON "Lead"("organizationId", "convertedContactId");

-- CreateIndex
CREATE INDEX "Lead_organizationId_convertedCompanyId_idx" ON "Lead"("organizationId", "convertedCompanyId");

-- CreateIndex
CREATE UNIQUE INDEX "Lead_organizationId_id_key" ON "Lead"("organizationId", "id");

-- CreateIndex
CREATE INDEX "Company_organizationId_ownerMembershipId_createdAt_id_idx" ON "Company"("organizationId", "ownerMembershipId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Contact_organizationId_ownerMembershipId_createdAt_id_idx" ON "Contact"("organizationId", "ownerMembershipId", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "Company" ADD CONSTRAINT "Company_organizationId_ownerMembershipId_fkey" FOREIGN KEY ("organizationId", "ownerMembershipId") REFERENCES "OrganizationMembership"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_organizationId_ownerMembershipId_fkey" FOREIGN KEY ("organizationId", "ownerMembershipId") REFERENCES "OrganizationMembership"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_organizationId_ownerMembershipId_fkey" FOREIGN KEY ("organizationId", "ownerMembershipId") REFERENCES "OrganizationMembership"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_organizationId_convertedContactId_fkey" FOREIGN KEY ("organizationId", "convertedContactId") REFERENCES "Contact"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_organizationId_convertedCompanyId_fkey" FOREIGN KEY ("organizationId", "convertedCompanyId") REFERENCES "Company"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;


ALTER TABLE "Lead" ADD CONSTRAINT "Lead_revision_check" CHECK ("revision" >= 0);
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_conversion_check" CHECK (
  ("status" = 'CONVERTED' AND "convertedAt" IS NOT NULL) OR
  ("status" <> 'CONVERTED' AND "convertedAt" IS NULL AND "convertedContactId" IS NULL AND "convertedCompanyId" IS NULL)
);

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'leads.read', 'View CRM leads'),
  (gen_random_uuid(), 'leads.create', 'Create CRM leads'),
  (gen_random_uuid(), 'leads.update', 'Edit CRM leads'),
  (gen_random_uuid(), 'leads.delete', 'Delete CRM leads'),
  (gen_random_uuid(), 'leads.convert', 'Convert qualified CRM leads'),
  (gen_random_uuid(), 'crm.assign', 'Assign CRM record ownership')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE p."key" IN ('leads.read', 'leads.create', 'leads.update', 'leads.delete', 'leads.convert', 'crm.assign')
  AND (r."key" IN ('OWNER', 'ADMIN')
    OR p."key" = 'leads.read'
    OR (r."key" IN ('MANAGER', 'MEMBER') AND p."key" IN ('leads.create', 'leads.update', 'leads.convert'))
    OR (r."key" = 'MANAGER' AND p."key" = 'crm.assign'))
ON CONFLICT DO NOTHING;

COMMIT;
