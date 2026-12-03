import { Module } from '@nestjs/common';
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
import { RecordAssignmentController } from './record-assignment.controller.js';
import { RecordAssignmentService } from './record-assignment.service.js';

import { DealsController } from './deals.controller.js';
import { DealsService } from './deals.service.js';
import { DealsRepository } from './deals.repository.js';
import { PipelinesController } from './pipelines.controller.js';
import { PipelinesService } from './pipelines.service.js';
import { SalesController } from './sales.controller.js';
import { SalesService } from './sales.service.js';

import { ActivitiesController } from '../activities/activities.controller.js';
import { ActivitiesRepository } from '../activities/activities.repository.js';
import { ActivitiesService } from '../activities/activities.service.js';

@Module({
  imports: [
    InfrastructureModule,
    AuthModule,
    OrganizationsModule,
    AuthorizationModule,
  ],
  controllers: [
    CompaniesController,
    ContactsController,
    LeadsController,
    RecordAssignmentController,
    DealsController,
    PipelinesController,
    SalesController,
    ActivitiesController,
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
    RecordAssignmentService,
    DealsRepository,
    DealsService,
    PipelinesService,
    SalesService,
    ActivitiesRepository,
    ActivitiesService,
  ],
})
export class CrmModule {}
