ALTER TABLE "MailDelivery" ADD COLUMN "organizationId" UUID, ADD COLUMN "invitationId" UUID, ADD COLUMN "invitationTokenHash" VARCHAR(64);
CREATE UNIQUE INDEX "Invitation_organizationId_id_key" ON "Invitation"("organizationId", "id");
CREATE INDEX "Invitation_organizationId_createdAt_id_idx" ON "Invitation"("organizationId", "createdAt", "id");
CREATE INDEX "MailDelivery_organizationId_invitationId_idx" ON "MailDelivery"("organizationId", "invitationId");
ALTER TABLE "MailDelivery" ADD CONSTRAINT "MailDelivery_invitation_scope_check" CHECK (
  ("organizationId" IS NULL AND "invitationId" IS NULL AND "invitationTokenHash" IS NULL)
  OR ("organizationId" IS NOT NULL AND "invitationId" IS NOT NULL AND "invitationTokenHash" IS NOT NULL)
);
ALTER TABLE "MailDelivery" ADD CONSTRAINT "MailDelivery_organizationId_invitationId_fkey" FOREIGN KEY ("organizationId", "invitationId") REFERENCES "Invitation"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
