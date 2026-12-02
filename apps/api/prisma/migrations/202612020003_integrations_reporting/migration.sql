BEGIN;

CREATE INDEX "Deal_organizationId_closedAt_idx" ON "Deal"("organizationId", "closedAt");

CREATE TABLE "SavedReport" (
  "id" UUID PRIMARY KEY,
  "organizationId" UUID NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdByUserId" UUID NOT NULL,
  "createdByMemberId" UUID NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "kind" VARCHAR(20) NOT NULL CHECK ("kind" IN ('LEAD_SOURCE', 'LEAD_CONVERSION', 'TEAM_DEALS', 'ACTIVITY')),
  "days" INTEGER NOT NULL CHECK ("days" IN (7, 30, 90)),
  "pinned" BOOLEAN NOT NULL DEFAULT false,
  "schedule" VARCHAR(8) NOT NULL CHECK ("schedule" IN ('NONE', 'DAILY', 'WEEKLY')),
  "nextRunAt" TIMESTAMPTZ(3),
  "lastRunAt" TIMESTAMPTZ(3),
  "snapshot" JSONB,
  "revision" INTEGER NOT NULL DEFAULT 0 CHECK ("revision" >= 0)
);
CREATE UNIQUE INDEX "SavedReport_organizationId_id_key" ON "SavedReport"("organizationId", "id");
CREATE INDEX "SavedReport_nextRunAt_idx" ON "SavedReport"("nextRunAt");

CREATE TABLE "EmailTemplate" (
  "id" UUID PRIMARY KEY,
  "organizationId" UUID NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" VARCHAR(120) NOT NULL,
  "subject" VARCHAR(200) NOT NULL,
  "body" VARCHAR(8000) NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0 CHECK ("revision" >= 0)
);
CREATE UNIQUE INDEX "EmailTemplate_organizationId_id_key" ON "EmailTemplate"("organizationId", "id");

CREATE TABLE "CalendarMeeting" (
  "id" UUID PRIMARY KEY,
  "organizationId" UUID NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "contactId" UUID,
  "title" VARCHAR(140) NOT NULL,
  "description" VARCHAR(4000) NOT NULL,
  "startsAt" TIMESTAMPTZ(3) NOT NULL,
  "endsAt" TIMESTAMPTZ(3) NOT NULL CHECK ("endsAt" > "startsAt"),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "cancelledAt" TIMESTAMPTZ(3),
  "revision" INTEGER NOT NULL DEFAULT 0 CHECK ("revision" >= 0),
  CONSTRAINT "CalendarMeeting_organizationId_contactId_fkey"
    FOREIGN KEY ("organizationId", "contactId") REFERENCES "Contact"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CalendarMeeting_organizationId_id_key" ON "CalendarMeeting"("organizationId", "id");
CREATE INDEX "CalendarMeeting_organizationId_startsAt_id_idx" ON "CalendarMeeting"("organizationId", "startsAt", "id");
CREATE INDEX "CalendarMeeting_organizationId_contactId_idx" ON "CalendarMeeting"("organizationId", "contactId");

ALTER TABLE "MailDelivery" ADD COLUMN "crmContactId" UUID, ADD COLUMN "crmTemplateId" UUID,
  ADD COLUMN "crmMembershipId" UUID, ADD COLUMN "crmRequestKey" UUID;
ALTER TABLE "MailDelivery" DROP CONSTRAINT "MailDelivery_invitation_scope_check";
ALTER TABLE "MailDelivery" ADD CONSTRAINT "MailDelivery_scope_check" CHECK (
  ("kind" = 'crm-contact' AND "organizationId" IS NOT NULL AND "invitationId" IS NULL AND "invitationTokenHash" IS NULL
    AND "crmContactId" IS NOT NULL AND "crmTemplateId" IS NOT NULL AND "crmMembershipId" IS NOT NULL AND "crmRequestKey" IS NOT NULL)
  OR ("kind" <> 'crm-contact' AND "crmContactId" IS NULL AND "crmTemplateId" IS NULL AND "crmMembershipId" IS NULL AND "crmRequestKey" IS NULL
    AND (("organizationId" IS NULL AND "invitationId" IS NULL AND "invitationTokenHash" IS NULL)
      OR ("organizationId" IS NOT NULL AND "invitationId" IS NOT NULL AND "invitationTokenHash" IS NOT NULL)))
);
ALTER TABLE "MailDelivery" ADD CONSTRAINT "MailDelivery_organizationId_crmContactId_fkey"
  FOREIGN KEY ("organizationId", "crmContactId") REFERENCES "Contact"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MailDelivery" ADD CONSTRAINT "MailDelivery_organizationId_crmTemplateId_fkey"
  FOREIGN KEY ("organizationId", "crmTemplateId") REFERENCES "EmailTemplate"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "MailDelivery_crm_request_key" ON "MailDelivery"("organizationId", "userId", "crmRequestKey");
CREATE INDEX "MailDelivery_organizationId_kind_createdAt_idx" ON "MailDelivery"("organizationId", "kind", "createdAt");

CREATE UNIQUE INDEX "WorkflowRun_organizationId_id_key" ON "WorkflowRun"("organizationId", "id");
CREATE TABLE "WebhookDelivery" (
  "id" UUID PRIMARY KEY,
  "organizationId" UUID NOT NULL,
  "runId" UUID NOT NULL,
  "targetKey" VARCHAR(40) NOT NULL,
  "targetHash" VARCHAR(64) NOT NULL,
  "status" VARCHAR(12) NOT NULL DEFAULT 'QUEUED' CHECK ("status" IN ('QUEUED', 'DELIVERED', 'FAILED', 'CANCELLED')),
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts" >= 0),
  "availableAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WebhookDelivery_organizationId_runId_fkey"
    FOREIGN KEY ("organizationId", "runId") REFERENCES "WorkflowRun"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "WebhookDelivery_status_availableAt_id_idx" ON "WebhookDelivery"("status", "availableAt", "id");
CREATE INDEX "WebhookDelivery_organizationId_createdAt_id_idx" ON "WebhookDelivery"("organizationId", "createdAt", "id");
CREATE INDEX "WebhookDelivery_organizationId_runId_idx" ON "WebhookDelivery"("organizationId", "runId");

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'reports.read', 'Read workspace reports and dashboards'),
  (gen_random_uuid(), 'reports.manage', 'Save, schedule and delete reports'),
  (gen_random_uuid(), 'integrations.read', 'Read workspace communication and integration history'),
  (gen_random_uuid(), 'integrations.manage', 'Manage templates and meetings and send contact email'),
  (gen_random_uuid(), 'webhooks.use', 'Use configured workflow webhook destinations')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE p."key" IN ('reports.read', 'integrations.read') OR
  (p."key" IN ('reports.manage', 'integrations.manage', 'webhooks.use') AND r."key" IN ('OWNER', 'ADMIN', 'MANAGER'))
ON CONFLICT DO NOTHING;

COMMIT;
