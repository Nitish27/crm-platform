import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  leadInputSchema,
  leadConvertSchema,
  LEAD_STATUSES,
  leadListSchema,
  leadResultSchema,
  leadScoreReadinessSchema,
  leadScoreResultSchema,
  leadUpdateSchema,
  leadQuerySchema,
  leadStatusBatchSchema,
  leadStatusBatchResultSchema,
  leadCountsQuerySchema,
  leadCountsSchema,
  leadMatchQuerySchema,
  leadMatchesSchema,
  leadHistorySchema,
  LEAD_QUEUES,
  LEAD_SORTS,
  LEAD_VIEWS,
  crmRevisionInputSchema,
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
import { LeadsRepository } from './leads.repository.js';
import { LeadScoringService } from './lead-scoring.service.js';
import { LeadsService } from './leads.service.js';

@ApiTags('CRM leads')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/leads')
export class LeadsController {
  constructor(
    @Inject(LeadsRepository) private readonly repository: LeadsRepository,
    @Inject(LeadsService) private readonly service: LeadsService,
    @Inject(LeadScoringService) private readonly scoring: LeadScoringService,
  ) {}
  @Get()
  @ApiQuery({ name: 'owner', required: false, enum: ['mine', 'unassigned'] })
  @RequirePermission('leads.read')
  @CollaborationRead('Search and page workspace leads', leadListSchema, true)
  @ApiQuery({ name: 'status', required: false, enum: [...LEAD_STATUSES] })
  @ApiQuery({ name: 'view', required: false, enum: [...LEAD_VIEWS] })
  @ApiQuery({ name: 'queue', required: false, enum: [...LEAD_QUEUES] })
  @ApiQuery({ name: 'sort', required: false, enum: [...LEAD_SORTS] })
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.list(
      tenantContext(request),
      validateInput(leadQuerySchema, query),
    );
  }
  @Get('counts')
  @RequirePermission('leads.read')
  @CollaborationRead('Count leads by view, chip and status', leadCountsSchema)
  counts(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.counts(
      tenantContext(request),
      validateInput(leadCountsQuerySchema, query),
    );
  }
  @Get('matches')
  @RequirePermission('leads.read')
  @CollaborationRead(
    'Find open leads and contacts that may be the same person',
    leadMatchesSchema,
  )
  matches(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.matches(
      tenantContext(request),
      validateInput(leadMatchQuerySchema, query),
    );
  }
  @Get(':id/history')
  @RequirePermission('leads.read')
  @CollaborationRead("List a lead's status moves", leadHistorySchema)
  history(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.repository.history(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }
  @Get(':id')
  @RequirePermission('leads.read')
  @CollaborationRead('Read a workspace lead', leadResultSchema)
  detail(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.repository.detail(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }
  @Get(':id/score')
  @RequirePermission('leads.read')
  @CollaborationRead(
    'Check the workspace outcome history for lead scoring',
    leadScoreReadinessSchema,
  )
  scoringReadiness(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.scoring.readiness(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }
  @Post(':id/score')
  @HttpCode(200)
  @RequirePermission('leads.update')
  @CollaborationMutation(
    'Generate an AI lead score',
    crmRevisionInputSchema,
    200,
    leadScoreResultSchema,
  )
  score(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.scoring.score(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(crmRevisionInputSchema, body).revision,
    );
  }
  @Post()
  @RequirePermission('leads.create')
  @CollaborationMutation(
    'Create a workspace lead',
    leadInputSchema,
    201,
    leadResultSchema,
  )
  create(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.create(
      collaborationScope(request),
      validateInput(leadInputSchema, body),
    );
  }
  @Post('status')
  @HttpCode(200)
  @RequirePermission('leads.update')
  @CollaborationMutation(
    'Change the status of up to 50 leads, all or none',
    leadStatusBatchSchema,
    200,
    leadStatusBatchResultSchema,
  )
  changeStatuses(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.changeStatuses(
      collaborationScope(request),
      validateInput(leadStatusBatchSchema, body),
    );
  }
  @Patch(':id')
  @RequirePermission('leads.update')
  @CollaborationMutation(
    'Update a workspace lead',
    leadUpdateSchema,
    200,
    leadResultSchema,
  )
  update(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(leadUpdateSchema, body),
    );
  }
  @Post(':id/convert')
  @HttpCode(200)
  @RequirePermission('leads.convert')
  @CollaborationMutation(
    'Convert a qualified workspace lead',
    leadConvertSchema,
    200,
    leadResultSchema,
  )
  convert(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.convert(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(leadConvertSchema, body),
    );
  }
  @Delete(':id')
  @RequirePermission('leads.delete')
  @CollaborationMutation('Delete a workspace lead', crmRevisionInputSchema)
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
