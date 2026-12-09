ALTER TABLE "Session" ADD COLUMN "activeOrganizationId" UUID;
CREATE INDEX "Session_activeOrganizationId_idx" ON "Session"("activeOrganizationId");
ALTER TABLE "Session" ADD CONSTRAINT "Session_activeOrganizationId_fkey" FOREIGN KEY ("activeOrganizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "OrganizationCreation" (
  "userId" UUID NOT NULL,
  "requestKey" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "requestHash" VARCHAR(64) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizationCreation_pkey" PRIMARY KEY ("userId", "requestKey")
);
CREATE UNIQUE INDEX "OrganizationCreation_organizationId_key" ON "OrganizationCreation"("organizationId");
ALTER TABLE "OrganizationCreation" ADD CONSTRAINT "OrganizationCreation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrganizationCreation" ADD CONSTRAINT "OrganizationCreation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
