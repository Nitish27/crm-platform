BEGIN;

-- CreateEnum
CREATE TYPE "RecordActivityKind" AS ENUM ('NOTE', 'TASK', 'TAG', 'FILE');

-- CreateTable
CREATE TABLE "RecordActivity" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "leadId" UUID,
    "contactId" UUID,
    "companyId" UUID,
    "dealId" UUID,
    "assigneeMembershipId" UUID,
    "kind" "RecordActivityKind" NOT NULL,
    "title" VARCHAR(140) NOT NULL,
    "body" VARCHAR(8000) NOT NULL DEFAULT '',
    "dueDate" DATE,
    "completedAt" TIMESTAMPTZ(3),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RecordActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityAttachment" (
    "organizationId" UUID NOT NULL,
    "activityId" UUID NOT NULL,
    "size" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,

    CONSTRAINT "ActivityAttachment_pkey" PRIMARY KEY ("organizationId","activityId")
);

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_createdAt_id_idx" ON "RecordActivity"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_assigneeMembershipId_kind_due_idx" ON "RecordActivity"("organizationId", "assigneeMembershipId", "kind", "dueDate");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_leadId_createdAt_id_idx" ON "RecordActivity"("organizationId", "leadId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_contactId_createdAt_id_idx" ON "RecordActivity"("organizationId", "contactId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_companyId_createdAt_id_idx" ON "RecordActivity"("organizationId", "companyId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_dealId_createdAt_id_idx" ON "RecordActivity"("organizationId", "dealId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "RecordActivity_organizationId_id_key" ON "RecordActivity"("organizationId", "id");

-- AddForeignKey
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_organizationId_leadId_fkey" FOREIGN KEY ("organizationId", "leadId") REFERENCES "Lead"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_organizationId_contactId_fkey" FOREIGN KEY ("organizationId", "contactId") REFERENCES "Contact"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_organizationId_companyId_fkey" FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_organizationId_dealId_fkey" FOREIGN KEY ("organizationId", "dealId") REFERENCES "Deal"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_organizationId_assigneeMembershipId_fkey" FOREIGN KEY ("organizationId", "assigneeMembershipId") REFERENCES "OrganizationMembership"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityAttachment" ADD CONSTRAINT "ActivityAttachment_organizationId_activityId_fkey" FOREIGN KEY ("organizationId", "activityId") REFERENCES "RecordActivity"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_one_record_check"
  CHECK (num_nonnulls("leadId", "contactId", "companyId", "dealId") = 1);
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_revision_check"
  CHECK ("revision" >= 0);
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_task_fields_check"
  CHECK ("kind" = 'TASK' OR ("dueDate" IS NULL AND "completedAt" IS NULL AND "assigneeMembershipId" IS NULL));
ALTER TABLE "ActivityAttachment" ADD CONSTRAINT "ActivityAttachment_size_check"
  CHECK ("size" BETWEEN 1 AND 1048576 AND octet_length("content") = "size");

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'activities.read', 'View CRM activities and attachments'),
  (gen_random_uuid(), 'activities.write', 'Add and edit CRM activities'),
  (gen_random_uuid(), 'activities.delete', 'Delete CRM activities')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE p."key" IN ('activities.read', 'activities.write', 'activities.delete')
  AND (r."key" IN ('OWNER', 'ADMIN')
    OR p."key" = 'activities.read'
    OR (r."key" IN ('MANAGER', 'MEMBER') AND p."key" = 'activities.write'))
ON CONFLICT DO NOTHING;

COMMIT;
