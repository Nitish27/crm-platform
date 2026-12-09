import { Module } from '@nestjs/common';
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

@Module({
  imports: [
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
  ],
})
export class WorkflowModule {}
