import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { IntegrationsModule } from '../integrations/integrations.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { WorkflowController } from './workflow.controller.js';
import { WorkflowHistory } from './workflow-history.js';
import { WorkflowRunner } from './workflow-runner.js';
import { WorkflowService } from './workflow.service.js';
import { AiWorkflowsService } from './ai-workflows.service.js';

@Module({
  imports: [
    AiModule,
    AuthModule,
    InfrastructureModule,
    OrganizationsModule,
    AuthorizationModule,
    IntegrationsModule,
  ],
  controllers: [WorkflowController],
  providers: [
    CollaborationTransactions,
    WorkflowHistory,
    WorkflowRunner,
    WorkflowService,
    AiWorkflowsService,
  ],
})
export class WorkflowModule {}
