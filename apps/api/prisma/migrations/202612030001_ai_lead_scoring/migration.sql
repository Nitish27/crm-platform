BEGIN;

CREATE TABLE "LeadScore" (
  "organizationId" UUID NOT NULL,
  "leadId" UUID NOT NULL,
  "snapshot" JSONB NOT NULL CHECK (jsonb_typeof("snapshot") = 'object'),
  CONSTRAINT "LeadScore_pkey" PRIMARY KEY ("organizationId", "leadId"),
  CONSTRAINT "LeadScore_organizationId_leadId_fkey" FOREIGN KEY ("organizationId", "leadId")
    REFERENCES "Lead"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "Lead_organizationId_status_updatedAt_id_idx"
  ON "Lead"("organizationId", "status", "updatedAt" DESC, "id");

COMMIT;
