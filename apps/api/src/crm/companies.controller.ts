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
  companyInputSchema,
  companyListSchema,
  companyResultSchema,
  companyUpdateSchema,
  companyQuerySchema,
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
import { CompaniesRepository } from './companies.repository.js';
import { CompaniesService } from './companies.service.js';

@ApiTags('CRM companies')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/companies')
export class CompaniesController {
  constructor(
    @Inject(CompaniesRepository)
    private readonly repository: CompaniesRepository,
    @Inject(CompaniesService) private readonly service: CompaniesService,
  ) {}
  @Get()
  @ApiQuery({ name: 'owner', required: false, enum: ['mine', 'unassigned'] })
  @RequirePermission('companies.read')
  @CollaborationRead(
    'Search and page workspace companies',
    companyListSchema,
    true,
  )
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.list(
      tenantContext(request),
      validateInput(companyQuerySchema, query),
    );
  }
  @Get(':id')
  @RequirePermission('companies.read')
  @CollaborationRead('Read a workspace company', companyResultSchema)
  detail(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.repository.detail(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }
  @Post()
  @RequirePermission('companies.create')
  @CollaborationMutation(
    'Create a workspace company',
    companyInputSchema,
    201,
    companyResultSchema,
  )
  create(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.create(
      collaborationScope(request),
      validateInput(companyInputSchema, body),
    );
  }
  @Patch(':id')
  @RequirePermission('companies.update')
  @CollaborationMutation(
    'Update a workspace company',
    companyUpdateSchema,
    200,
    companyResultSchema,
  )
  update(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(companyUpdateSchema, body),
    );
  }
  @Delete(':id')
  @RequirePermission('companies.delete')
  @CollaborationMutation('Delete a workspace company', crmRevisionInputSchema)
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
