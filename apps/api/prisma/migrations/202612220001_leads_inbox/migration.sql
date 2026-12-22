BEGIN;

-- CreateEnum
CREATE TYPE "LeadStatusCause" AS ENUM ('CREATED', 'MEMBER', 'ACTIVITY', 'REOPEN', 'CONVERSION');

-- Working splits into Attempting and Connected. A Working lead becomes
-- Connected when someone reached it (a connected call or a held meeting),
-- otherwise Attempting. The enum is rebuilt through text because Postgres
-- cannot use a subquery while changing a column's type.
ALTER TABLE "Lead" DROP CONSTRAINT "Lead_conversion_check";
ALTER TABLE "Lead" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "Lead" ALTER COLUMN "status" TYPE TEXT USING ("status"::TEXT);
UPDATE "Lead" AS lead
SET "status" = CASE
  WHEN EXISTS (
    SELECT 1 FROM "RecordActivity" AS activity
    WHERE activity."organizationId" = lead."organizationId"
      AND activity."leadId" = lead."id"
      AND ((activity."kind" = 'CALL' AND activity."outcome" = 'CONNECTED')
        OR (activity."kind" = 'MEETING' AND activity."outcome" = 'HELD'))
  ) THEN 'CONNECTED'
  ELSE 'ATTEMPTING'
END
WHERE lead."status" = 'WORKING';
DROP TYPE "LeadStatus";
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'ATTEMPTING', 'CONNECTED', 'QUALIFIED', 'DISQUALIFIED', 'CONVERTED');
ALTER TABLE "Lead" ALTER COLUMN "status" TYPE "LeadStatus" USING ("status"::"LeadStatus");
ALTER TABLE "Lead" ALTER COLUMN "status" SET DEFAULT 'NEW';
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_conversion_check" CHECK (
  ("status" = 'CONVERTED' AND "convertedAt" IS NOT NULL) OR
  ("status" <> 'CONVERTED' AND "convertedAt" IS NULL AND "convertedContactId" IS NULL AND "convertedCompanyId" IS NULL)
);

-- Saved workflows that started on Working now start on Attempting.
UPDATE "Workflow"
SET "definition" = jsonb_set("definition", '{trigger,status}', '"ATTEMPTING"')
WHERE "definition"->'trigger'->>'status' = 'WORKING';

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN "disqualifyNote" VARCHAR(1000) NOT NULL DEFAULT '',
ADD COLUMN "disqualifyReasonId" UUID,
ADD COLUMN "firstTouchAt" TIMESTAMPTZ(3),
ADD COLUMN "reopenCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "reopenOn" DATE,
ADD COLUMN "statusChangedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Without a history, the last change is the best estimate of the status time.
UPDATE "Lead" SET "statusChangedAt" = "updatedAt";

-- First touch: the earliest call or meeting a member logged, never before the lead.
UPDATE "Lead" AS lead
SET "firstTouchAt" = GREATEST(lead."createdAt", touch."first")
FROM (
  SELECT "organizationId", "leadId", MIN("occurredAt") AS "first"
  FROM "RecordActivity"
  WHERE "leadId" IS NOT NULL AND "kind" IN ('CALL', 'MEETING') AND "source" = 'MEMBER'
  GROUP BY "organizationId", "leadId"
) AS touch
WHERE lead."organizationId" = touch."organizationId" AND lead."id" = touch."leadId";

-- AlterTable
ALTER TABLE "OrganizationSetting" ADD COLUMN "leadResponseMinutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN "leadSettingsRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "OrganizationSetting" ADD CONSTRAINT "OrganizationSetting_lead_check" CHECK (
  "leadResponseMinutes" IN (15, 30, 60, 120, 240, 1440, 2880) AND "leadSettingsRevision" >= 0
);

-- CreateTable
CREATE TABLE "LeadSource" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "position" INTEGER NOT NULL,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "LeadSource_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LeadSource_values_check" CHECK ("position" >= 0 AND btrim("name") <> '')
);

-- CreateTable
CREATE TABLE "LeadDisqualifyReason" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "suggestReopenDays" INTEGER,
    "position" INTEGER NOT NULL,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "LeadDisqualifyReason_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LeadDisqualifyReason_values_check" CHECK (
      "position" >= 0 AND btrim("name") <> ''
      AND ("suggestReopenDays" IS NULL OR "suggestReopenDays" BETWEEN 1 AND 365)
    )
);

-- CreateTable
CREATE TABLE "LeadStatusChange" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "fromStatus" "LeadStatus",
    "toStatus" "LeadStatus" NOT NULL,
    "cause" "LeadStatusCause" NOT NULL,
    "actorMembershipId" UUID,
    "actorName" VARCHAR(100),
    "reasonId" UUID,
    "activityId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadStatusChange_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LeadStatusChange_values_check" CHECK ("fromStatus" IS DISTINCT FROM "toStatus")
);

-- CreateIndex
CREATE INDEX "LeadSource_organizationId_position_idx" ON "LeadSource"("organizationId", "position");
CREATE UNIQUE INDEX "LeadSource_organizationId_id_key" ON "LeadSource"("organizationId", "id");
-- Names are unique per workspace regardless of letter case and outer spaces.
CREATE UNIQUE INDEX "LeadSource_org_name_key" ON "LeadSource"("organizationId", lower(btrim("name")));
CREATE INDEX "LeadDisqualifyReason_organizationId_position_idx" ON "LeadDisqualifyReason"("organizationId", "position");
CREATE UNIQUE INDEX "LeadDisqualifyReason_organizationId_id_key" ON "LeadDisqualifyReason"("organizationId", "id");
CREATE UNIQUE INDEX "LeadDisqualifyReason_org_name_key" ON "LeadDisqualifyReason"("organizationId", lower(btrim("name")));
CREATE INDEX "LeadStatusChange_organizationId_leadId_createdAt_id_idx" ON "LeadStatusChange"("organizationId", "leadId", "createdAt", "id");
CREATE INDEX "LeadStatusChange_organizationId_actorMembershipId_idx" ON "LeadStatusChange"("organizationId", "actorMembershipId");
CREATE INDEX "LeadStatusChange_organizationId_reasonId_idx" ON "LeadStatusChange"("organizationId", "reasonId");
CREATE INDEX "Lead_organizationId_status_statusChangedAt_id_idx" ON "Lead"("organizationId", "status", "statusChangedAt", "id");
CREATE INDEX "Lead_organizationId_ownerMembershipId_status_statusChangedA_idx" ON "Lead"("organizationId", "ownerMembershipId", "status", "statusChangedAt", "id");
CREATE INDEX "Lead_organizationId_status_reopenOn_idx" ON "Lead"("organizationId", "status", "reopenOn");
CREATE INDEX "Lead_organizationId_disqualifyReasonId_idx" ON "Lead"("organizationId", "disqualifyReasonId");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_organizationId_disqualifyReasonId_fkey" FOREIGN KEY ("organizationId", "disqualifyReasonId") REFERENCES "LeadDisqualifyReason"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "LeadSource" ADD CONSTRAINT "LeadSource_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeadDisqualifyReason" ADD CONSTRAINT "LeadDisqualifyReason_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeadStatusChange" ADD CONSTRAINT "LeadStatusChange_organizationId_leadId_fkey" FOREIGN KEY ("organizationId", "leadId") REFERENCES "Lead"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeadStatusChange" ADD CONSTRAINT "LeadStatusChange_organizationId_actorMembershipId_fkey" FOREIGN KEY ("organizationId", "actorMembershipId") REFERENCES "OrganizationMembership"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;
ALTER TABLE "LeadStatusChange" ADD CONSTRAINT "LeadStatusChange_organizationId_reasonId_fkey" FOREIGN KEY ("organizationId", "reasonId") REFERENCES "LeadDisqualifyReason"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Only a disqualified lead carries a reason, note or reopen date.
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_disqualification_check" CHECK (
  "status" = 'DISQUALIFIED' OR ("disqualifyReasonId" IS NULL AND "reopenOn" IS NULL AND "disqualifyNote" = '')
);
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_reopen_check" CHECK ("reopenCount" >= 0);

-- Every workspace starts with the default sources and reasons.
INSERT INTO "LeadSource" ("id", "organizationId", "name", "position", "updatedAt")
SELECT gen_random_uuid(), organization."id", source."name", source."position", CURRENT_TIMESTAMP
FROM "Organization" AS organization
CROSS JOIN (VALUES
  ('Website', 0), ('Referral', 1), ('Event', 2), ('Outbound', 3),
  ('Partner', 4), ('Paid ads', 5), ('Other', 6)
) AS source("name", "position");

INSERT INTO "LeadDisqualifyReason" ("id", "organizationId", "name", "suggestReopenDays", "position", "updatedAt")
SELECT gen_random_uuid(), organization."id", reason."name", reason."days", reason."position", CURRENT_TIMESTAMP
FROM "Organization" AS organization
CROSS JOIN (VALUES
  ('Not a fit', NULL::INTEGER, 0), ('No budget', NULL, 1), ('Bad timing', 90, 2),
  ('No response', 30, 3), ('Chose a competitor', NULL, 4), ('Duplicate', NULL, 5),
  ('Spam or invalid', NULL, 6)
) AS reason("name", "days", "position");

-- Sources already in use join the list, merged regardless of letter case and
-- outer spaces, spelled the way most leads spell them, most used first, up to
-- 50 sources in all.
WITH "used" AS (
  SELECT "organizationId", lower(btrim("source")) AS "key", btrim("source") AS "spelling", COUNT(*) AS "uses"
  FROM "Lead"
  WHERE btrim("source") <> ''
  GROUP BY "organizationId", lower(btrim("source")), btrim("source")
), "merged" AS (
  SELECT "organizationId", "key", SUM("uses") AS "total",
    (array_agg("spelling" ORDER BY "uses" DESC, "spelling"))[1] AS "name"
  FROM "used"
  GROUP BY "organizationId", "key"
), "missing" AS (
  SELECT merged.*, ROW_NUMBER() OVER (PARTITION BY merged."organizationId" ORDER BY merged."total" DESC, merged."name") AS "rank"
  FROM "merged" AS merged
  WHERE NOT EXISTS (
    SELECT 1 FROM "LeadSource" AS source
    WHERE source."organizationId" = merged."organizationId"
      AND lower(btrim(source."name")) = merged."key"
  )
)
INSERT INTO "LeadSource" ("id", "organizationId", "name", "position", "updatedAt")
SELECT gen_random_uuid(), "organizationId", "name", 6 + "rank", CURRENT_TIMESTAMP
FROM "missing"
WHERE "rank" <= 43;

-- Owners and Admins manage lead settings.
INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'leads.configure', 'Manage lead sources, disqualify reasons and the response target')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE p."key" = 'leads.configure' AND r."key" IN ('OWNER', 'ADMIN')
ON CONFLICT DO NOTHING;

COMMIT;
