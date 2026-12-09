CREATE UNIQUE INDEX "OrganizationMembership_organizationId_id_userId_key" ON "OrganizationMembership"("organizationId", "id", "userId");
CREATE TABLE "Notification" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "recipientMembershipId" UUID NOT NULL,
  "teamId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMPTZ(3),
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Notification_recipient_fkey" FOREIGN KEY ("organizationId", "recipientMembershipId", "userId") REFERENCES "OrganizationMembership"("organizationId", "id", "userId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Notification_team_fkey" FOREIGN KEY ("organizationId", "teamId") REFERENCES "Team"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Notification_userId_createdAt_id_idx" ON "Notification"("userId", "createdAt" DESC, "id" DESC);
CREATE INDEX "Notification_organizationId_recipientMembershipId_idx" ON "Notification"("organizationId", "recipientMembershipId");
CREATE INDEX "Notification_organizationId_teamId_idx" ON "Notification"("organizationId", "teamId");
