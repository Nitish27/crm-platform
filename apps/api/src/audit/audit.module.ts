import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { AuditRepository } from './audit.repository.js';
import {
  WorkspaceAuditController,
  AccountActivityController,
} from './audit.controller.js';

@Module({
  imports: [
    InfrastructureModule,
    AuthModule,
    OrganizationsModule,
    AuthorizationModule,
  ],
  controllers: [WorkspaceAuditController, AccountActivityController],
  providers: [AuditRepository],
  exports: [AuditRepository],
})
export class AuditModule {}
