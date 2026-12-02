import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { ReportingController } from './reporting.controller.js';
import { ReportingService } from './reporting.service.js';
import { ReportScheduler } from './report-scheduler.js';

@Module({
  imports: [
    AuthModule,
    AuthorizationModule,
    InfrastructureModule,
    OrganizationsModule,
  ],
  controllers: [ReportingController],
  providers: [CollaborationTransactions, ReportingService, ReportScheduler],
})
export class ReportingModule {}
