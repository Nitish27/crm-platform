import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { CollaborationRepository } from './collaboration.repository.js';
import { MembersService } from './members.service.js';
import { MembersController } from './members.controller.js';
import { MailModule } from '../mail/mail.module.js';
import { InvitationsController } from './invitations.controller.js';
import { InvitationsService } from './invitations.service.js';
import { InvitationsRepository } from './invitations.repository.js';
import { InvitationAcceptanceController } from './invitation-acceptance.controller.js';
import { InvitationAcceptanceService } from './invitation-acceptance.service.js';
import { TeamsController } from './teams.controller.js';
import { TeamsService } from './teams.service.js';
import { TeamsRepository } from './teams.repository.js';
@Module({
  imports: [
    InfrastructureModule,
    AuthModule,
    OrganizationsModule,
    AuthorizationModule,
    MailModule,
  ],
  controllers: [
    MembersController,
    InvitationsController,
    InvitationAcceptanceController,
    TeamsController,
  ],
  providers: [
    CollaborationTransactions,
    CollaborationRepository,
    MembersService,
    InvitationsService,
    InvitationsRepository,
    InvitationAcceptanceService,
    TeamsService,
    TeamsRepository,
  ],
})
export class CollaborationModule {}
