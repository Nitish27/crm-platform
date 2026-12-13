import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { CrmAssistantController } from './crm-assistant.controller.js';
import { CrmAssistantService } from './crm-assistant.service.js';

@Module({
  imports: [
    AiModule,
    AuthModule,
    AuthorizationModule,
    DirectoryModule,
    InfrastructureModule,
    OrganizationsModule,
  ],
  controllers: [CrmAssistantController],
  providers: [CollaborationTransactions, CrmAssistantService],
})
export class CrmAssistantModule {}
