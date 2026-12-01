import {
  Body,
  Controller,
  Inject,
  Param,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { crmAssignmentSchema } from '@crm/contracts';
import { SessionGuard } from '../auth/session.guard.js';
import { validateInput } from '../auth/auth-validation.js';
import {
  TenantGuard,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import {
  PermissionGuard,
  RequirePermission,
} from '../authorization/permission.guard.js';
import { collaborationScope } from '../collaboration/members.controller.js';
import { CollaborationMutation } from '../collaboration/collaboration-openapi.js';
import { RecordAssignmentService } from './record-assignment.service.js';

@ApiTags('CRM ownership')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId')
export class RecordAssignmentController {
  constructor(
    @Inject(RecordAssignmentService)
    private readonly service: RecordAssignmentService,
  ) {}

  @Patch('leads/:id/owner')
  @RequirePermission('crm.assign')
  @CollaborationMutation('Assign a lead owner', crmAssignmentSchema)
  lead(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.assign(request, 'lead', id, body);
  }

  @Patch('contacts/:id/owner')
  @RequirePermission('crm.assign')
  @CollaborationMutation('Assign a contact owner', crmAssignmentSchema)
  contact(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.assign(request, 'contact', id, body);
  }

  @Patch('companies/:id/owner')
  @RequirePermission('crm.assign')
  @CollaborationMutation('Assign a company owner', crmAssignmentSchema)
  company(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.assign(request, 'company', id, body);
  }

  @Patch('deals/:id/owner')
  @RequirePermission('crm.assign')
  @CollaborationMutation('Assign a deal owner', crmAssignmentSchema)
  deal(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.assign(request, 'deal', id, body);
  }

  private assign(
    request: TenantRequest,
    kind: 'lead' | 'contact' | 'company' | 'deal',
    id: string,
    body: unknown,
  ) {
    return this.service.assign(
      collaborationScope(request),
      kind,
      validateInput(z.uuid(), id),
      validateInput(crmAssignmentSchema, body),
    );
  }
}
