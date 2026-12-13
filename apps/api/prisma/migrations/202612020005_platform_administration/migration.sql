BEGIN;

ALTER TABLE "Organization"
  ADD COLUMN "suspendedAt" TIMESTAMPTZ(3),
  ADD COLUMN "operationsRevision" INTEGER NOT NULL DEFAULT 0 CHECK ("operationsRevision" >= 0),
  ADD COLUMN "reportsPaused" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "webhooksPaused" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "WorkspaceBilling" ADD COLUMN "trialExtendedAt" TIMESTAMPTZ(3);

CREATE INDEX "Organization_createdAt_id_idx" ON "Organization"("createdAt", "id");
CREATE INDEX "AuditLog_action_createdAt_id_idx" ON "AuditLog"("action", "createdAt" DESC, "id");

COMMIT;
