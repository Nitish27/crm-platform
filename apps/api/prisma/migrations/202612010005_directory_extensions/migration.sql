BEGIN;

-- CreateEnum
CREATE TYPE "DirectoryKind" AS ENUM ('lead', 'contact', 'company', 'deal');

-- CreateEnum
CREATE TYPE "DirectoryFieldType" AS ENUM ('text', 'number', 'date', 'boolean', 'select');

-- AlterTable
ALTER TABLE "Company" ADD COLUMN     "directoryValues" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Contact" ADD COLUMN     "directoryValues" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "directoryValues" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "directoryValues" JSONB NOT NULL DEFAULT '{}';

-- CreateTable
CREATE TABLE "DirectoryField" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "kind" "DirectoryKind" NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "type" "DirectoryFieldType" NOT NULL,
    "options" TEXT[],
    "revision" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DirectoryField_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DirectorySavedView" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "kind" "DirectoryKind" NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "filters" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DirectorySavedView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DirectoryField_organizationId_kind_archivedAt_createdAt_idx" ON "DirectoryField"("organizationId", "kind", "archivedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DirectoryField_organizationId_id_key" ON "DirectoryField"("organizationId", "id");

-- CreateIndex
CREATE INDEX "DirectorySavedView_organizationId_membershipId_kind_created_idx" ON "DirectorySavedView"("organizationId", "membershipId", "kind", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DirectorySavedView_organizationId_membershipId_id_key" ON "DirectorySavedView"("organizationId", "membershipId", "id");

-- AddForeignKey
ALTER TABLE "DirectoryField" ADD CONSTRAINT "DirectoryField_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectorySavedView" ADD CONSTRAINT "DirectorySavedView_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DirectorySavedView" ADD CONSTRAINT "DirectorySavedView_organizationId_membershipId_fkey" FOREIGN KEY ("organizationId", "membershipId") REFERENCES "OrganizationMembership"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "DirectoryField" ADD CONSTRAINT "DirectoryField_fields_check" CHECK (
  "revision" >= 0 AND cardinality("options") <= 20 AND
  (("type" = 'select' AND cardinality("options") >= 1) OR ("type" <> 'select' AND cardinality("options") = 0))
);
ALTER TABLE "DirectorySavedView" ADD CONSTRAINT "DirectorySavedView_filters_check"
  CHECK ("revision" >= 0 AND jsonb_typeof("filters") = 'object');
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_directoryValues_check" CHECK (jsonb_typeof("directoryValues") = 'object');
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_directoryValues_check" CHECK (jsonb_typeof("directoryValues") = 'object');
ALTER TABLE "Company" ADD CONSTRAINT "Company_directoryValues_check" CHECK (jsonb_typeof("directoryValues") = 'object');
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_directoryValues_check" CHECK (jsonb_typeof("directoryValues") = 'object');

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'directory.read', 'Search CRM directories and use personal views'),
  (gen_random_uuid(), 'directory.configure', 'Manage workspace custom fields'),
  (gen_random_uuid(), 'directory.import', 'Import records from CSV'),
  (gen_random_uuid(), 'directory.export', 'Export records to CSV'),
  (gen_random_uuid(), 'directory.merge', 'Merge duplicate CRM records')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE p."key" IN ('directory.read', 'directory.configure', 'directory.import', 'directory.export', 'directory.merge')
  AND (r."key" IN ('OWNER', 'ADMIN') OR p."key" = 'directory.read'
    OR (r."key" = 'MANAGER' AND p."key" IN ('directory.configure', 'directory.import', 'directory.export')))
ON CONFLICT DO NOTHING;

COMMIT;
