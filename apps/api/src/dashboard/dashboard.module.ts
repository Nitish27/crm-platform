import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { DashboardPreferencesService } from './dashboard-preferences.service.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';

@Module({
  imports: [
    InfrastructureModule,
    AuthModule,
    OrganizationsModule,
    AuthorizationModule,
  ],
  controllers: [DashboardController],
  providers: [
    CollaborationTransactions,
    DashboardPreferencesService,
    DashboardService,
  ],
})
export class DashboardModule {}
