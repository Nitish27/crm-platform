CREATE TABLE "McpGrant" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "issuer" VARCHAR(512) NOT NULL,
    "clientId" VARCHAR(200) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "McpGrant_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "McpGrant_organizationId_membershipId_userId_fkey"
      FOREIGN KEY ("organizationId", "membershipId", "userId")
      REFERENCES "OrganizationMembership"("organizationId", "id", "userId")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "McpGrant_organizationId_issuer_clientId_subject_key"
  ON "McpGrant"("organizationId", "issuer", "clientId", "subject");
CREATE INDEX "McpGrant_organizationId_membershipId_userId_idx"
  ON "McpGrant"("organizationId", "membershipId", "userId");

CREATE TABLE "McpSupportApproval" (
    "organizationId" UUID NOT NULL,
    "binding" VARCHAR(64) NOT NULL,

    CONSTRAINT "McpSupportApproval_pkey" PRIMARY KEY ("organizationId"),
    CONSTRAINT "McpSupportApproval_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);
