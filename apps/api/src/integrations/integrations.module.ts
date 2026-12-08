import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { MailModule } from '../mail/mail.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { AiEmailService } from './ai-email.service.js';
import {
  EMAIL_DRAFT_PROVIDER,
  OpenAiEmailDraftProvider,
} from './email-draft-provider.js';
import { MeetingIntelligenceController } from './meeting-intelligence.controller.js';
import { MeetingIntelligenceService } from './meeting-intelligence.service.js';
import { IntegrationsController } from './integrations.controller.js';
import { IntegrationsService } from './integrations.service.js';
import { WebhookTargets } from './webhook-targets.js';
import { WebhookWorker } from './webhook-worker.js';

@Module({
  imports: [
    AiModule,
    AuthModule,
    AuthorizationModule,
    InfrastructureModule,
    MailModule,
    OrganizationsModule,
  ],
  controllers: [IntegrationsController, MeetingIntelligenceController],
  providers: [
    CollaborationTransactions,
    IntegrationsService,
    MeetingIntelligenceService,
    AiEmailService,
    { provide: EMAIL_DRAFT_PROVIDER, useClass: OpenAiEmailDraftProvider },
    WebhookTargets,
    WebhookWorker,
  ],
  exports: [WebhookTargets],
})
export class IntegrationsModule {}
