import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { leadSettingsSchema, leadSettingsUpdateSchema } from '@crm/contracts';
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
  CollaborationMutation,
  CollaborationRead,
} from '../collaboration/collaboration-openapi.js';
import { LeadSettingsService } from './lead-settings.service.js';

@ApiTags('CRM leads')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/lead-settings')
export class LeadSettingsController {
  constructor(
    @Inject(LeadSettingsService) private readonly service: LeadSettingsService,
  ) {}
  @Get()
  @RequirePermission('leads.read')
  @CollaborationRead(
    'Read lead sources, disqualify reasons and the response target',
    leadSettingsSchema,
  )
  read(@Req() request: TenantRequest) {
    return this.service.read(tenantContext(request));
  }
  @Put()
  @HttpCode(200)
  @RequirePermission('leads.configure')
  @CollaborationMutation(
    'Replace lead sources, disqualify reasons and the response target',
    leadSettingsUpdateSchema,
    200,
    leadSettingsSchema,
  )
  replace(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.replace(
      collaborationScope(request),
      validateInput(leadSettingsUpdateSchema, body),
    );
  }
}
