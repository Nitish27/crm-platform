BEGIN;

ALTER TABLE "Deal" ADD COLUMN "closedAt" TIMESTAMPTZ(3);
CREATE INDEX "Deal_organizationId_currency_expectedCloseDate_idx"
  ON "Deal"("organizationId", "currency", "expectedCloseDate");
CREATE INDEX "Deal_organizationId_currency_closedAt_idx"
  ON "Deal"("organizationId", "currency", "closedAt");

CREATE TABLE "SalesTarget" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "month" DATE NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "amount" DECIMAL(14, 2) NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "SalesTarget_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SalesTarget_organizationId_fkey" FOREIGN KEY ("organizationId")
    REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SalesTarget_values_check" CHECK (
    EXTRACT(DAY FROM "month") = 1 AND "amount" > 0 AND "revision" >= 0
    AND "currency" IN ('USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'CHF', 'SGD', 'AED')
  )
);
CREATE UNIQUE INDEX "SalesTarget_organizationId_month_currency_key"
  ON "SalesTarget"("organizationId", "month", "currency");

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'sales.read', 'Read workspace sales reports'),
  (gen_random_uuid(), 'sales.targets.manage', 'Manage monthly sales targets')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE p."key" = 'sales.read'
   OR (p."key" = 'sales.targets.manage' AND r."key" IN ('OWNER', 'ADMIN', 'MANAGER'))
ON CONFLICT DO NOTHING;

COMMIT;
