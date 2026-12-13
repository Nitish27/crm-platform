import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { CollaborationTransactions } from '../authorization/collaboration-transactions.js';
import { DirectoryModule } from '../directory/directory.module.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { McpCrmService } from './mcp-crm.service.js';
import { McpOAuth } from './mcp-oauth.js';
import { McpProtocolController } from './mcp-protocol.controller.js';

import { McpSettingsController } from './mcp-settings.controller.js';
import { McpSettingsService } from './mcp-settings.service.js';
import { McpSupportService } from './mcp-support.service.js';

@Module({
  imports: [
    AuthModule,
    AuthorizationModule,
    DirectoryModule,
    InfrastructureModule,
    OrganizationsModule,
  ],
  controllers: [McpProtocolController, McpSettingsController],
  providers: [
    CollaborationTransactions,
    McpCrmService,
    McpOAuth,
    McpSettingsService,
    McpSupportService,
  ],
})
export class McpModule {}
