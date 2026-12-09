import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { MailModule } from '../mail/mail.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { IntegrationsController } from './integrations.controller.js';
import { IntegrationsService } from './integrations.service.js';
import { WebhookTargets } from './webhook-targets.js';
import { WebhookWorker } from './webhook-worker.js';

@Module({
  imports: [
    AuthModule,
    AuthorizationModule,
    InfrastructureModule,
    MailModule,
    OrganizationsModule,
  ],
  controllers: [IntegrationsController],
  providers: [
    CollaborationTransactions,
    IntegrationsService,
    WebhookTargets,
    WebhookWorker,
  ],
  exports: [WebhookTargets],
})
export class IntegrationsModule {}
