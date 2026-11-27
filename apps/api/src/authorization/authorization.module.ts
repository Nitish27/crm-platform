import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { AuthorizationService } from './authorization.service.js';
import { PermissionGuard } from './permission.guard.js';
@Module({
  imports: [InfrastructureModule],
  providers: [AuthorizationService, PermissionGuard],
  exports: [AuthorizationService, PermissionGuard],
})
export class AuthorizationModule {}
