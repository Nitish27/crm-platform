ALTER TABLE "User" ADD COLUMN "profileRevision" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "UserPreference"
  ADD COLUMN "teamNotifications" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "reviewedAt" TIMESTAMPTZ(3),
  ADD COLUMN "appearanceSavedAt" TIMESTAMPTZ(3);
ALTER TABLE "User" ADD CONSTRAINT "User_profileRevision_check" CHECK ("profileRevision" >= 0);
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_revision_check" CHECK ("revision" >= 0);
