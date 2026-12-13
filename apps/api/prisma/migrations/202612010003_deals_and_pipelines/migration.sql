BEGIN;

-- CreateEnum
CREATE TYPE "DealStageKind" AS ENUM ('OPEN', 'WON', 'LOST');

-- CreateTable
CREATE TABLE "SalesPipeline" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SalesPipeline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesStage" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "pipelineId" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "kind" "DealStageKind" NOT NULL,
    "probability" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "SalesStage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Deal" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "pipelineId" UUID NOT NULL,
    "stageId" UUID NOT NULL,
    "ownerMembershipId" UUID,
    "contactId" UUID,
    "companyId" UUID,
    "name" VARCHAR(140) NOT NULL,
    "amount" DECIMAL(14,2),
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "expectedCloseDate" DATE,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Deal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SalesPipeline_organizationId_createdAt_id_idx" ON "SalesPipeline"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SalesPipeline_organizationId_id_key" ON "SalesPipeline"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "SalesPipeline_organizationId_name_key" ON "SalesPipeline"("organizationId", "name");

-- CreateIndex
CREATE INDEX "SalesStage_organizationId_pipelineId_position_idx" ON "SalesStage"("organizationId", "pipelineId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "SalesStage_organizationId_pipelineId_id_key" ON "SalesStage"("organizationId", "pipelineId", "id");

-- CreateIndex
CREATE INDEX "Deal_organizationId_createdAt_id_idx" ON "Deal"("organizationId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Deal_organizationId_pipelineId_stageId_createdAt_id_idx" ON "Deal"("organizationId", "pipelineId", "stageId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Deal_organizationId_ownerMembershipId_createdAt_id_idx" ON "Deal"("organizationId", "ownerMembershipId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Deal_organizationId_contactId_idx" ON "Deal"("organizationId", "contactId");

-- CreateIndex
CREATE INDEX "Deal_organizationId_companyId_idx" ON "Deal"("organizationId", "companyId");

-- CreateIndex
CREATE UNIQUE INDEX "Deal_organizationId_id_key" ON "Deal"("organizationId", "id");

-- AddForeignKey
ALTER TABLE "SalesPipeline" ADD CONSTRAINT "SalesPipeline_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesStage" ADD CONSTRAINT "SalesStage_organizationId_pipelineId_fkey" FOREIGN KEY ("organizationId", "pipelineId") REFERENCES "SalesPipeline"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_organizationId_pipelineId_stageId_fkey" FOREIGN KEY ("organizationId", "pipelineId", "stageId") REFERENCES "SalesStage"("organizationId", "pipelineId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_organizationId_ownerMembershipId_fkey" FOREIGN KEY ("organizationId", "ownerMembershipId") REFERENCES "OrganizationMembership"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_organizationId_contactId_fkey" FOREIGN KEY ("organizationId", "contactId") REFERENCES "Contact"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_organizationId_companyId_fkey" FOREIGN KEY ("organizationId", "companyId") REFERENCES "Company"("organizationId", "id") ON DELETE NO ACTION ON UPDATE CASCADE;


ALTER TABLE "SalesPipeline" ADD CONSTRAINT "SalesPipeline_revision_check" CHECK ("revision" >= 0);
ALTER TABLE "SalesStage" ADD CONSTRAINT "SalesStage_position_check" CHECK ("position" BETWEEN 0 AND 11);
ALTER TABLE "SalesStage" ADD CONSTRAINT "SalesStage_probability_check" CHECK (
  ("kind" = 'OPEN' AND "probability" BETWEEN 0 AND 100) OR
  ("kind" = 'WON' AND "probability" = 100) OR
  ("kind" = 'LOST' AND "probability" = 0)
);
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_revision_check" CHECK ("revision" >= 0);
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_amount_check" CHECK ("amount" >= 0);
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_currency_check" CHECK ("currency" IN ('USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'CHF', 'SGD', 'AED'));

WITH starter AS (
  INSERT INTO "SalesPipeline" ("id", "organizationId", "name", "updatedAt")
  SELECT gen_random_uuid(), "id", 'Sales', CURRENT_TIMESTAMP FROM "Organization"
  RETURNING "id", "organizationId"
)
INSERT INTO "SalesStage" ("id", "organizationId", "pipelineId", "name", "kind", "probability", "position")
SELECT gen_random_uuid(), starter."organizationId", starter."id", stage.name, stage.kind::"DealStageKind", stage.probability, stage.position
FROM starter CROSS JOIN (VALUES
  ('New opportunity', 'OPEN', 10, 0),
  ('Qualified', 'OPEN', 30, 1),
  ('Proposal', 'OPEN', 60, 2),
  ('Won', 'WON', 100, 3),
  ('Lost', 'LOST', 0, 4)
) stage(name, kind, probability, position);

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'deals.read', 'View deals'),
  (gen_random_uuid(), 'deals.create', 'Create deals'),
  (gen_random_uuid(), 'deals.update', 'Edit and move deals'),
  (gen_random_uuid(), 'deals.delete', 'Delete deals'),
  (gen_random_uuid(), 'pipelines.read', 'View sales pipelines'),
  (gen_random_uuid(), 'pipelines.manage', 'Configure sales pipelines and stages')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "RolePermission" ("organizationId", "roleId", "permissionId")
SELECT r."organizationId", r."id", p."id"
FROM "Role" r CROSS JOIN "Permission" p
WHERE p."key" IN ('deals.read', 'deals.create', 'deals.update', 'deals.delete', 'pipelines.read', 'pipelines.manage')
  AND (r."key" IN ('OWNER', 'ADMIN')
    OR p."key" IN ('deals.read', 'pipelines.read')
    OR (r."key" IN ('MANAGER', 'MEMBER') AND p."key" IN ('deals.create', 'deals.update'))
    OR (r."key" = 'MANAGER' AND p."key" = 'pipelines.manage'))
ON CONFLICT DO NOTHING;

COMMIT;
