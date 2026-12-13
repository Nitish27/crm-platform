import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import {
  BillingController,
  StripeWebhookController,
} from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { StripeProvider } from './stripe-provider.js';

@Module({
  imports: [
    AuthModule,
    AuthorizationModule,
    InfrastructureModule,
    OrganizationsModule,
  ],
  controllers: [BillingController, StripeWebhookController],
  exports: [BillingService],
  providers: [BillingService, CollaborationTransactions, StripeProvider],
})
export class BillingModule {}
