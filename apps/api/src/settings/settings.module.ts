import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AccountSettingsService } from './account-settings.service.js';
import { AccountSettingsController } from './account-settings.controller.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { WorkspaceSettingsController } from './workspace-settings.controller.js';
import { WorkspaceSettingsService } from './workspace-settings.service.js';
import { NotificationsService } from './notifications.service.js';
import { NotificationsController } from './notifications.controller.js';
import { HomeService } from './home.service.js';
import { HomeController } from './home.controller.js';
import { AuditModule } from '../audit/audit.module.js';

@Module({
  imports: [
    InfrastructureModule,
    AuthModule,
    OrganizationsModule,
    AuthorizationModule,
    AuditModule,
  ],
  controllers: [
    AccountSettingsController,
    WorkspaceSettingsController,
    NotificationsController,
    HomeController,
  ],
  providers: [
    AccountSettingsService,
    WorkspaceSettingsService,
    CollaborationTransactions,
    NotificationsService,
    HomeService,
  ],
})
export class SettingsModule {}
