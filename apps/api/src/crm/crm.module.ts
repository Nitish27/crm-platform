import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { ContactsController } from './contacts.controller.js';
import { ContactsRepository } from './contacts.repository.js';
import { ContactsService } from './contacts.service.js';
import { CompaniesController } from './companies.controller.js';
import { CompaniesRepository } from './companies.repository.js';
import { CompaniesService } from './companies.service.js';

import { LeadsController } from './leads.controller.js';
import { LeadsRepository } from './leads.repository.js';
import { LeadScoringService } from './lead-scoring.service.js';
import { LeadsService } from './leads.service.js';
import { LeadSettingsController } from './lead-settings.controller.js';
import { LeadSettingsService } from './lead-settings.service.js';
import { LeadReopenRunner } from './lead-reopen.runner.js';
import { RecordAssignmentController } from './record-assignment.controller.js';
import { RecordAssignmentService } from './record-assignment.service.js';

import { DealsController } from './deals.controller.js';
import { DealRiskService } from './deal-risk.service.js';
import { DealsService } from './deals.service.js';
import { DealsRepository } from './deals.repository.js';
import { PipelinesController } from './pipelines.controller.js';
import { PipelinesService } from './pipelines.service.js';
import { SalesController } from './sales.controller.js';
import { SalesRecommendationsService } from './sales-recommendations.service.js';
import { SalesService } from './sales.service.js';

import { TodayController } from './today.controller.js';
import { TodayService } from './today.service.js';

import { ActivitiesController } from '../activities/activities.controller.js';
import { ActivitiesRepository } from '../activities/activities.repository.js';
import { ActivitiesService } from '../activities/activities.service.js';
import { ConversationSummariesController } from '../activities/conversation-summaries.controller.js';
import { ConversationSummariesService } from '../activities/conversation-summaries.service.js';

@Module({
  imports: [
    AiModule,
    InfrastructureModule,
    AuthModule,
    OrganizationsModule,
    AuthorizationModule,
  ],
  controllers: [
    CompaniesController,
    ContactsController,
    LeadsController,
    LeadSettingsController,
    RecordAssignmentController,
    DealsController,
    PipelinesController,
    SalesController,
    TodayController,
    ActivitiesController,
    ConversationSummariesController,
  ],
  providers: [
    CollaborationTransactions,
    CompaniesRepository,
    CompaniesService,
    ContactsRepository,
    ContactsService,
    LeadsRepository,
    LeadsService,
    LeadScoringService,
    LeadSettingsService,
    LeadReopenRunner,
    RecordAssignmentService,
    DealsRepository,
    DealsService,
    DealRiskService,
    PipelinesService,
    SalesService,
    SalesRecommendationsService,
    TodayService,
    ActivitiesRepository,
    ActivitiesService,
    ConversationSummariesService,
  ],
})
export class CrmModule {}
