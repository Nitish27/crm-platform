ALTER TABLE "AuditLog"
  ALTER COLUMN "organizationId" DROP NOT NULL,
  ADD COLUMN "accountUserId" UUID,
  ADD COLUMN "actorName" VARCHAR(100),
  ADD COLUMN "resourceLabel" VARCHAR(240);
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_accountUserId_fkey" FOREIGN KEY ("accountUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_scope_check" CHECK (
  ("organizationId" IS NOT NULL AND "accountUserId" IS NULL)
  OR ("organizationId" IS NULL AND "accountUserId" IS NOT NULL)
);
UPDATE "AuditLog" a SET "actorName" = u."name" FROM "User" u WHERE a."actorUserId" = u."id";
CREATE INDEX "AuditLog_accountUserId_createdAt_id_idx" ON "AuditLog"("accountUserId", "createdAt" DESC, "id");
CREATE INDEX "AuditLog_organizationId_action_createdAt_id_idx" ON "AuditLog"("organizationId", "action", "createdAt" DESC, "id");
