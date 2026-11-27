CREATE TABLE "OnboardingDismissal" (
  "organizationId" UUID NOT NULL,
  "membershipId" UUID NOT NULL,
  "step" VARCHAR(32) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OnboardingDismissal_pkey" PRIMARY KEY ("organizationId", "membershipId", "step"),
  CONSTRAINT "OnboardingDismissal_membership_fkey" FOREIGN KEY ("organizationId", "membershipId") REFERENCES "OrganizationMembership"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OnboardingDismissal_step_check" CHECK ("step" IN ('preferences', 'collaborators', 'team', 'workspace-settings'))
);
