-- New enum values must be committed before a constraint below can name them.
ALTER TYPE "RecordActivityKind" ADD VALUE IF NOT EXISTS 'CALL';
ALTER TYPE "RecordActivityKind" ADD VALUE IF NOT EXISTS 'MEETING';

BEGIN;

-- CreateEnum
CREATE TYPE "ActivitySource" AS ENUM ('MEMBER', 'AUTOMATION');

-- CreateEnum
CREATE TYPE "ActivityOutcome" AS ENUM ('CONNECTED', 'LEFT_VOICEMAIL', 'NO_ANSWER', 'BUSY', 'WRONG_NUMBER', 'HELD', 'NO_SHOW', 'RESCHEDULED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CallDirection" AS ENUM ('OUTBOUND', 'INBOUND');

-- DropIndex
DROP INDEX "RecordActivity_organizationId_leadId_createdAt_id_idx";

-- DropIndex
DROP INDEX "RecordActivity_organizationId_contactId_createdAt_id_idx";

-- DropIndex
DROP INDEX "RecordActivity_organizationId_companyId_createdAt_id_idx";

-- DropIndex
DROP INDEX "RecordActivity_organizationId_dealId_createdAt_id_idx";

-- AlterTable
ALTER TABLE "RecordActivity" ADD COLUMN     "authorMembershipId" UUID,
ADD COLUMN     "authorName" VARCHAR(100),
ADD COLUMN     "direction" "CallDirection",
ADD COLUMN     "durationMinutes" INTEGER,
ADD COLUMN     "occurredAt" TIMESTAMPTZ(3),
ADD COLUMN     "outcome" "ActivityOutcome",
ADD COLUMN     "pinnedAt" TIMESTAMPTZ(3),
ADD COLUMN     "source" "ActivitySource" NOT NULL DEFAULT 'MEMBER';

-- Existing activities happened when they were added.
UPDATE "RecordActivity" SET "occurredAt" = "createdAt";
ALTER TABLE "RecordActivity" ALTER COLUMN "occurredAt" SET NOT NULL,
ALTER COLUMN "occurredAt" SET DEFAULT CURRENT_TIMESTAMP;

-- Existing activities take their author from the audit history: the member
-- who created the activity or saved the conversation summary. A former member
-- keeps their name; an activity without an audit entry keeps no author.
WITH "firstEvent" AS (
  SELECT DISTINCT ON ("resourceId") "resourceId", "organizationId", "actorUserId", "actorName"
  FROM "AuditLog"
  WHERE "action" IN ('activity.created', 'activity.conversation_summary_saved')
    AND "resourceId" IS NOT NULL
    AND "organizationId" IS NOT NULL
  ORDER BY "resourceId", "createdAt", "id"
)
UPDATE "RecordActivity" AS activity
SET "authorMembershipId" = membership."id",
    "authorName" = LEFT(COALESCE(person."name", event."actorName"), 100)
FROM "firstEvent" AS event
LEFT JOIN "User" AS person ON person."id" = event."actorUserId"
LEFT JOIN "OrganizationMembership" AS membership
  ON membership."organizationId" = event."organizationId"
 AND membership."userId" = event."actorUserId"
WHERE activity."id" = event."resourceId"
  AND activity."organizationId" = event."organizationId";

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_occurredAt_id_idx" ON "RecordActivity"("organizationId", "occurredAt", "id");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_authorMembershipId_occurredAt_idx" ON "RecordActivity"("organizationId", "authorMembershipId", "occurredAt");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_leadId_occurredAt_id_idx" ON "RecordActivity"("organizationId", "leadId", "occurredAt", "id");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_contactId_occurredAt_id_idx" ON "RecordActivity"("organizationId", "contactId", "occurredAt", "id");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_companyId_occurredAt_id_idx" ON "RecordActivity"("organizationId", "companyId", "occurredAt", "id");

-- CreateIndex
CREATE INDEX "RecordActivity_organizationId_dealId_occurredAt_id_idx" ON "RecordActivity"("organizationId", "dealId", "occurredAt", "id");

-- AddForeignKey
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_organizationId_authorMembershipId_fkey" FOREIGN KEY ("organizationId", "authorMembershipId") REFERENCES "OrganizationMembership"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Calls and meetings have an outcome of their own type; only calls have a
-- direction; only they have a length; only notes can be pinned.
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_activity_log_check" CHECK (
  ("kind" = 'CALL' AND "outcome" IN ('CONNECTED', 'LEFT_VOICEMAIL', 'NO_ANSWER', 'BUSY', 'WRONG_NUMBER') AND "direction" IS NOT NULL)
  OR ("kind" = 'MEETING' AND "outcome" IN ('HELD', 'NO_SHOW', 'RESCHEDULED', 'CANCELLED') AND "direction" IS NULL)
  OR ("kind" NOT IN ('CALL', 'MEETING') AND "outcome" IS NULL AND "direction" IS NULL AND "durationMinutes" IS NULL)
);
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_duration_check" CHECK (
  "durationMinutes" IS NULL OR "durationMinutes" BETWEEN 0 AND 1440
);
ALTER TABLE "RecordActivity" ADD CONSTRAINT "RecordActivity_pinned_check" CHECK (
  "pinnedAt" IS NULL OR "kind" = 'NOTE'
);

COMMIT;
