import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  crmRevisionInputSchema,
  pipelineInputSchema,
  pipelineListSchema,
  pipelineResultSchema,
  pipelineUpdateSchema,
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
  CollaborationMutation,
  CollaborationRead,
} from '../collaboration/collaboration-openapi.js';
import { PipelinesService } from './pipelines.service.js';

@ApiTags('CRM pipelines')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/pipelines')
export class PipelinesController {
  constructor(
    @Inject(PipelinesService) private readonly service: PipelinesService,
  ) {}

  @Get()
  @RequirePermission('pipelines.read')
  @CollaborationRead(
    'List workspace pipelines and their ordered stages',
    pipelineListSchema,
  )
  list(@Req() request: TenantRequest) {
    return this.service.list(tenantContext(request));
  }

  @Post()
  @RequirePermission('pipelines.manage')
  @CollaborationMutation(
    'Create a pipeline and its stages',
    pipelineInputSchema,
    201,
    pipelineResultSchema,
  )
  create(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.create(
      collaborationScope(request),
      validateInput(pipelineInputSchema, body),
    );
  }

  @Patch(':id')
  @RequirePermission('pipelines.manage')
  @CollaborationMutation(
    'Replace the pipeline stage configuration',
    pipelineUpdateSchema,
    200,
    pipelineResultSchema,
  )
  update(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(pipelineUpdateSchema, body),
    );
  }

  @Delete(':id')
  @RequirePermission('pipelines.manage')
  @CollaborationMutation(
    'Delete an empty workspace pipeline',
    crmRevisionInputSchema,
  )
  remove(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.remove(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(crmRevisionInputSchema, body).revision,
    );
  }
}
