import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { OrganizationsController } from './organizations.controller.js';
import { OrganizationsService } from './organizations.service.js';
import { OrganizationsRepository } from './organizations.repository.js';
import { TenantGuard } from './tenant.guard.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
@Module({
  imports: [AuthModule, InfrastructureModule, AuthorizationModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService, OrganizationsRepository, TenantGuard],
  exports: [OrganizationsRepository, TenantGuard],
})
export class OrganizationsModule {}
