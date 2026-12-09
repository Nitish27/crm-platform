import {
  Body,
  Controller,
  Get,
  Inject,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  workspaceSettingsInputSchema,
  workspaceSettingsSchema,
} from '@crm/contracts';
import { SessionGuard } from '../auth/session.guard.js';
import { validateInput } from '../auth/auth-validation.js';
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import {
  PermissionGuard,
  RequirePermission,
} from '../authorization/permission.guard.js';
import { collaborationScope } from '../collaboration/members.controller.js';
import {
  CollaborationRead,
  CollaborationMutation,
} from '../collaboration/collaboration-openapi.js';
import { WorkspaceSettingsService } from './workspace-settings.service.js';

@ApiTags('Workspace settings')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/settings')
export class WorkspaceSettingsController {
  constructor(
    @Inject(WorkspaceSettingsService)
    private readonly settings: WorkspaceSettingsService,
  ) {}
  @Get()
  @RequirePermission('organization.read')
  @CollaborationRead('Read workspace General settings', workspaceSettingsSchema)
  read(@Req() request: TenantRequest) {
    return this.settings.read(tenantContext(request));
  }
  @Patch()
  @RequirePermission('organization.update')
  @CollaborationMutation(
    'Save workspace General with revision protection',
    workspaceSettingsInputSchema,
    200,
    workspaceSettingsSchema,
  )
  update(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.settings.update(
      collaborationScope(request),
      validateInput(workspaceSettingsInputSchema, body),
    );
  }
}
