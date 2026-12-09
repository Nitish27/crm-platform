BEGIN;

CREATE TYPE "WorkflowRunStatus" AS ENUM ('QUEUED', 'AWAITING_APPROVAL', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'SKIPPED');

CREATE TABLE "Workflow" (
  "id" UUID PRIMARY KEY,
  "organizationId" UUID NOT NULL REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" VARCHAR(120) NOT NULL,
  "trigger" VARCHAR(30) NOT NULL,
  "definition" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "activatedByUser" UUID,
  "activatedByMembership" UUID,
  CONSTRAINT "Workflow_definition_check" CHECK (
    "revision" >= 0 AND jsonb_typeof("definition") = 'object'
    AND "trigger" IN ('LEAD_CREATED', 'LEAD_STATUS_CHANGED', 'DEAL_MOVED', 'SCHEDULED')
    AND "enabled" = ("activatedByUser" IS NOT NULL AND "activatedByMembership" IS NOT NULL)
    AND ("activatedByUser" IS NULL) = ("activatedByMembership" IS NULL)
  )
);
CREATE UNIQUE INDEX "Workflow_organizationId_id_key" ON "Workflow"("organizationId", "id");
CREATE INDEX "Workflow_organizationId_trigger_enabled_idx" ON "Workflow"("organizationId", "trigger", "enabled");

CREATE TABLE "WorkflowRun" (
  "id" UUID PRIMARY KEY,
  "organizationId" UUID NOT NULL,
  "workflowId" UUID NOT NULL,
  "workflowRevision" INTEGER NOT NULL,
  "sourceKey" VARCHAR(100) NOT NULL,
  "recordKind" VARCHAR(4) NOT NULL,
  "recordId" UUID NOT NULL,
  "status" "WorkflowRunStatus" NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "error" VARCHAR(24),
  "availableAt" TIMESTAMPTZ(3) NOT NULL,
  "approvedAt" TIMESTAMPTZ(3),
  "finishedAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkflowRun_organizationId_workflowId_fkey" FOREIGN KEY ("organizationId", "workflowId")
    REFERENCES "Workflow"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkflowRun_values_check" CHECK (
    "workflowRevision" >= 0 AND "attempts" >= 0 AND "recordKind" IN ('lead', 'deal')
    AND ("error" IS NULL OR "error" IN ('ACCESS_CHANGED', 'RECORD_UNAVAILABLE', 'ASSIGNEE_UNAVAILABLE', 'RETRY_LIMIT', 'CONDITION_UNMET'))
  )
);
CREATE UNIQUE INDEX "WorkflowRun_organizationId_workflowId_sourceKey_key" ON "WorkflowRun"("organizationId", "workflowId", "sourceKey");
CREATE INDEX "WorkflowRun_status_availableAt_id_idx" ON "WorkflowRun"("status", "availableAt", "id");
CREATE INDEX "WorkflowRun_organizationId_workflowId_createdAt_id_idx" ON "WorkflowRun"("organizationId", "workflowId", "createdAt", "id");

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'workflows.read', 'Read workspace workflows and runs'),
  (gen_random_uuid(), 'workflows.manage', 'Configure, activate, approve and retry workspace workflows')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE p."key" IN ('workflows.read', 'workflows.manage') AND r."key" IN ('OWNER', 'ADMIN', 'MANAGER')
ON CONFLICT DO NOTHING;

COMMIT;
