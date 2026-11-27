import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { CollaborationRepository } from './collaboration.repository.js';
import { MembersService } from './members.service.js';
import { MembersController } from './members.controller.js';
@Module({
  imports: [
    InfrastructureModule,
    AuthModule,
    OrganizationsModule,
    AuthorizationModule,
  ],
  controllers: [MembersController],
  providers: [
    CollaborationTransactions,
    CollaborationRepository,
    MembersService,
  ],
})
export class CollaborationModule {}
