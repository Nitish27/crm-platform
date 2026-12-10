import {
  Body,
  Controller,
  Delete,
  Get,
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
  dealInputSchema,
  dealMoveSchema,
  dealListSchema,
  dealResultSchema,
  dealUpdateSchema,
  dealQuerySchema,
  crmRevisionInputSchema,
  dealRiskResponseSchema,
  prioritizedDealRiskSchema,
} from '@crm/contracts';
import { PassiveSession, SessionGuard } from '../auth/session.guard.js';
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
import { DealsRepository } from './deals.repository.js';
import { DealsService } from './deals.service.js';
import { DealRiskService } from './deal-risk.service.js';

@ApiTags('CRM deals')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/deals')
export class DealsController {
  constructor(
    @Inject(DealsRepository) private readonly repository: DealsRepository,
    @Inject(DealsService) private readonly service: DealsService,
    @Inject(DealRiskService) private readonly risk: DealRiskService,
  ) {}
  @Get()
  @ApiQuery({ name: 'owner', required: false, enum: ['mine', 'unassigned'] })
  @RequirePermission('deals.read')
  @CollaborationRead('Search and page workspace deals', dealListSchema, true)
  @ApiQuery({ name: 'pipelineId', required: false, type: String })
  @ApiQuery({ name: 'stageId', required: false, type: String })
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.list(
      tenantContext(request),
      validateInput(dealQuerySchema, query),
    );
  }
  @Get(':id')
  @RequirePermission('deals.read')
  @CollaborationRead('Read a workspace deal', dealResultSchema)
  detail(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.repository.detail(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }

  @Get(':id/risk')
  @PassiveSession()
  @RequirePermission('deals.read')
  @CollaborationRead('Assess current deal risk', dealRiskResponseSchema)
  assessment(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.risk.read(tenantContext(request), validateInput(z.uuid(), id));
  }

  @Post(':id/risk')
  @RequirePermission('deals.read')
  @CollaborationMutation(
    'Prioritize current deal risk factors',
    crmRevisionInputSchema,
    201,
    prioritizedDealRiskSchema,
  )
  prioritize(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const { revision } = validateInput(crmRevisionInputSchema, body);
    return this.risk.prioritize(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      revision,
    );
  }
  @Post()
  @RequirePermission('deals.create')
  @CollaborationMutation(
    'Create a workspace deal',
    dealInputSchema,
    201,
    dealResultSchema,
  )
  create(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.create(
      collaborationScope(request),
      validateInput(dealInputSchema, body),
    );
  }
  @Patch(':id')
  @RequirePermission('deals.update')
  @CollaborationMutation(
    'Update a workspace deal',
    dealUpdateSchema,
    200,
    dealResultSchema,
  )
  update(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(dealUpdateSchema, body),
    );
  }
  @Patch(':id/move')
  @RequirePermission('deals.update')
  @CollaborationMutation(
    'Move a workspace deal to another stage',
    dealMoveSchema,
    200,
    dealResultSchema,
  )
  move(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.move(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(dealMoveSchema, body),
    );
  }
  @Delete(':id')
  @RequirePermission('deals.delete')
  @CollaborationMutation('Delete a workspace deal', crmRevisionInputSchema)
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
