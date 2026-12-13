import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  mcpGrantInputSchema,
  mcpSettingsSchema,
  mcpSupportAccessSchema,
  mcpSupportInputSchema,
  mcpSupportResultsSchema,
  mcpSupportSettingSchema,
} from '@crm/contracts';
import { z } from 'zod';
import { validateInput } from '../auth/auth-validation.js';
import { PassiveSession, SessionGuard } from '../auth/session.guard.js';
import {
  PermissionGuard,
  RequirePermission,
} from '../authorization/permission.guard.js';
import {
  CollaborationMutation,
  CollaborationRead,
} from '../collaboration/collaboration-openapi.js';
import { collaborationScope } from '../collaboration/members.controller.js';
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import { McpSettingsService } from './mcp-settings.service.js';
import { McpSupportService } from './mcp-support.service.js';

@ApiTags('MCP integrations')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/mcp')
export class McpSettingsController {
  constructor(
    @Inject(McpSettingsService) private readonly settings: McpSettingsService,
    @Inject(McpSupportService) private readonly support: McpSupportService,
  ) {}

  @Get('settings')
  @PassiveSession()
  @RequirePermission('roles.manage')
  @CollaborationRead('Read workspace MCP settings', mcpSettingsSchema)
  read(@Req() request: TenantRequest) {
    return this.settings.read(tenantContext(request));
  }

  @Post('grants')
  @RequirePermission('roles.manage')
  @CollaborationMutation(
    'Approve an OAuth identity for MCP CRM reads',
    mcpGrantInputSchema,
    201,
  )
  approve(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.settings.approve(
      collaborationScope(request),
      validateInput(mcpGrantInputSchema, body),
    );
  }

  @Delete('grants/:id')
  @RequirePermission('roles.manage')
  @ApiOperation({ summary: 'Revoke a workspace MCP connection' })
  revoke(@Req() request: TenantRequest, @Param('id') id: string) {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException();
    return this.settings.revoke(collaborationScope(request), id);
  }

  @Put('support')
  @RequirePermission('roles.manage')
  @CollaborationMutation(
    'Change approval for the workspace support connector',
    mcpSupportSettingSchema,
  )
  setSupport(@Req() request: TenantRequest, @Body() body: unknown) {
    const { enabled } = validateInput(mcpSupportSettingSchema, body);
    return this.settings.setSupport(collaborationScope(request), enabled);
  }

  @Get('support/access')
  @PassiveSession()
  @RequirePermission('directory.read')
  @CollaborationRead(
    'Check support connector availability',
    mcpSupportAccessSchema,
  )
  supportAccess(@Req() request: TenantRequest) {
    return this.support.access(tenantContext(request));
  }

  @Post('support/search')
  @HttpCode(200)
  @RequirePermission('directory.read')
  @CollaborationMutation(
    'Search the approved support connector',
    mcpSupportInputSchema,
    200,
    mcpSupportResultsSchema,
  )
  lookup(@Req() request: TenantRequest, @Body() body: unknown) {
    const { query } = validateInput(mcpSupportInputSchema, body);
    return this.support.lookup(collaborationScope(request), query);
  }
}
