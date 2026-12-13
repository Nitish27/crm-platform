import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { ReportingController } from './reporting.controller.js';
import { ReportingService } from './reporting.service.js';
import { ReportScheduler } from './report-scheduler.js';
import { AiReportsService } from './ai-reports.service.js';

@Module({
  imports: [
    AiModule,
    AuthModule,
    AuthorizationModule,
    InfrastructureModule,
    OrganizationsModule,
  ],
  controllers: [ReportingController],
  providers: [
    CollaborationTransactions,
    ReportingService,
    ReportScheduler,
    AiReportsService,
  ],
})
export class ReportingModule {}
