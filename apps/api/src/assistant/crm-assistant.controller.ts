import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  crmAssistantAccessSchema,
  crmAssistantInputSchema,
  crmAssistantResultsSchema,
} from '@crm/contracts';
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
import { CrmAssistantService } from './crm-assistant.service.js';

@ApiTags('CRM assistant')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/assistant')
export class CrmAssistantController {
  constructor(
    @Inject(CrmAssistantService) private readonly service: CrmAssistantService,
  ) {}

  @Get('access')
  @PassiveSession()
  @RequirePermission('directory.read')
  @CollaborationRead(
    'Check CRM assistant availability',
    crmAssistantAccessSchema,
  )
  access(@Req() request: TenantRequest) {
    return this.service.access(tenantContext(request));
  }

  @Post()
  @RequirePermission('directory.read')
  @CollaborationMutation(
    'Plan and run read-only CRM lookups',
    crmAssistantInputSchema,
    201,
    crmAssistantResultsSchema,
  )
  run(@Req() request: TenantRequest, @Body() body: unknown) {
    const { query } = validateInput(crmAssistantInputSchema, body);
    return this.service.run(collaborationScope(request), query);
  }
}
