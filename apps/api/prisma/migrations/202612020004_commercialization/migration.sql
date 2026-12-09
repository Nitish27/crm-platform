BEGIN;

CREATE TABLE "WorkspaceBilling" (
  "organizationId" UUID PRIMARY KEY REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "trialEndsAt" TIMESTAMPTZ(3) NOT NULL,
  "stripeCustomerId" VARCHAR(120),
  "stripeSubscriptionId" VARCHAR(120),
  "status" VARCHAR(24) NOT NULL DEFAULT 'NONE',
  "cycle" VARCHAR(8),
  "currentPeriodEnd" TIMESTAMPTZ(3),
  "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
  "checkoutKey" UUID,
  "checkoutCycle" VARCHAR(8),
  "checkoutExpiresAt" TIMESTAMPTZ(3),
  CONSTRAINT "WorkspaceBilling_status_check" CHECK (
    "status" IN ('NONE', 'ACTIVE', 'TRIALING', 'PAST_DUE', 'UNPAID', 'CANCELED', 'INCOMPLETE', 'INCOMPLETE_EXPIRED', 'PAUSED', 'UNRECOGNIZED')
    AND ("cycle" IS NULL OR "cycle" IN ('MONTHLY', 'ANNUAL'))
    AND ("stripeSubscriptionId" IS NULL OR "stripeCustomerId" IS NOT NULL)
    AND (("checkoutKey" IS NULL AND "checkoutCycle" IS NULL AND "checkoutExpiresAt" IS NULL)
      OR ("checkoutKey" IS NOT NULL AND "checkoutCycle" IS NOT NULL AND "checkoutCycle" IN ('MONTHLY', 'ANNUAL') AND "checkoutExpiresAt" IS NOT NULL))
  )
);
CREATE UNIQUE INDEX "WorkspaceBilling_stripeCustomerId_key" ON "WorkspaceBilling"("stripeCustomerId");
CREATE UNIQUE INDEX "WorkspaceBilling_stripeSubscriptionId_key" ON "WorkspaceBilling"("stripeSubscriptionId");

CREATE TABLE "PaymentEvent" (
  "id" VARCHAR(120) PRIMARY KEY,
  "organizationId" UUID NOT NULL REFERENCES "WorkspaceBilling"("organizationId") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "PaymentEvent_organizationId_createdAt_idx" ON "PaymentEvent"("organizationId", "createdAt");

INSERT INTO "WorkspaceBilling" ("organizationId", "trialEndsAt")
SELECT "id", CURRENT_TIMESTAMP + INTERVAL '336 hours' FROM "Organization"
ON CONFLICT DO NOTHING;

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'billing.read', 'Read the workspace plan, usage and invoices'),
  (gen_random_uuid(), 'billing.manage', 'Manage the workspace subscription and payment settings')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE (p."key" = 'billing.read' AND r."key" IN ('OWNER', 'ADMIN'))
   OR (p."key" = 'billing.manage' AND r."key" = 'OWNER')
ON CONFLICT DO NOTHING;

ALTER TABLE "WorkflowRun" DROP CONSTRAINT "WorkflowRun_values_check";
ALTER TABLE "WorkflowRun" ADD CONSTRAINT "WorkflowRun_values_check" CHECK (
  "workflowRevision" >= 0 AND "attempts" >= 0 AND "recordKind" IN ('lead', 'deal')
  AND ("error" IS NULL OR "error" IN ('ACCESS_CHANGED', 'RECORD_UNAVAILABLE', 'ASSIGNEE_UNAVAILABLE', 'RETRY_LIMIT', 'CONDITION_UNMET', 'WEBHOOK_UNAVAILABLE', 'PLAN_REQUIRED'))
);

COMMIT;
