import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { DirectoryActionsService } from './directory-actions.service.js';
import { DirectoryController } from './directory.controller.js';
import { DirectoryCsvService } from './directory-csv.service.js';
import { DirectoryRepository } from './directory.repository.js';
import { DirectorySettingsService } from './directory-settings.service.js';

@Module({
  imports: [
    AuthModule,
    AuthorizationModule,
    InfrastructureModule,
    OrganizationsModule,
  ],
  controllers: [DirectoryController],
  providers: [
    CollaborationTransactions,
    DirectoryRepository,
    DirectorySettingsService,
    DirectoryActionsService,
    DirectoryCsvService,
  ],
})
export class DirectoryModule {}
