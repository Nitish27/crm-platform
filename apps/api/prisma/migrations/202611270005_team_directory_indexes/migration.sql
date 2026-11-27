CREATE INDEX "Team_organizationId_createdAt_id_idx" ON "Team"("organizationId", "createdAt", "id");
CREATE INDEX "TeamMembership_organizationId_teamId_createdAt_id_idx" ON "TeamMembership"("organizationId", "teamId", "createdAt", "id");
