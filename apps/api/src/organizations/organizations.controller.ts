import {
  Body,
  Controller,
  Get,
  Inject,
  Put,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiHeader,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  organizationCreationSchema,
  organizationCreatedSchema,
  organizationDirectoryQuerySchema,
  organizationDirectorySchema,
  organizationSelectedSchema,
  organizationSelectionSchema,
  organizationViewSchema,
} from '@crm/contracts';
import {
  accountContext,
  PassiveSession,
  SessionGuard,
  type AccountRequest,
} from '../auth/session.guard.js';
import { validateInput } from '../auth/auth-validation.js';
import { apiSchema } from '../auth/auth-openapi.js';
import { OrganizationsService } from './organizations.service.js';
import { OrganizationsRepository } from './organizations.repository.js';
import {
  PermissionGuard,
  RequirePermission,
} from '../authorization/permission.guard.js';
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from './tenant.guard.js';

@ApiTags('Organizations')
@ApiCookieAuth()
@UseGuards(SessionGuard)
@Controller('organizations')
export class OrganizationsController {
  constructor(
    @Inject(OrganizationsService)
    private readonly organizations: OrganizationsService,
    @Inject(OrganizationsRepository)
    private readonly repository: OrganizationsRepository,
  ) {}
  @Get()
  @PassiveSession()
  @ApiOperation({
    summary:
      'List only the signed-in account’s workspace memberships; does not extend idle time',
  })
  @ApiQuery({ name: 'q', required: false, type: String })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, schema: apiSchema(organizationDirectorySchema) })
  directory(@Req() request: AccountRequest, @Query() query: unknown) {
    return this.organizations.directory(
      accountContext(request),
      validateInput(organizationDirectoryQuerySchema, query),
    );
  }
  @Post()
  @ApiOperation({
    summary:
      'Create an owned workspace atomically; requestKey is account-scoped and safely retryable',
  })
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({ schema: apiSchema(organizationCreationSchema, 'input') })
  @ApiResponse({ status: 201, schema: apiSchema(organizationCreatedSchema) })
  create(@Req() request: AccountRequest, @Body() body: unknown) {
    return this.organizations.create(
      accountContext(request),
      validateInput(organizationCreationSchema, body),
    );
  }
  @Put('active')
  @ApiOperation({
    summary: 'Select a verified membership for this server session',
  })
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({ schema: apiSchema(organizationSelectionSchema, 'input') })
  @ApiResponse({ status: 200, schema: apiSchema(organizationSelectedSchema) })
  switch(@Req() request: AccountRequest, @Body() body: unknown) {
    return this.organizations.switch(
      accountContext(request),
      validateInput(organizationSelectionSchema, body).organizationId,
    );
  }
  @Get('current')
  @UseGuards(TenantGuard, PermissionGuard)
  @RequirePermission('organization.read')
  @ApiOperation({
    summary: 'Read the selected workspace after rechecking membership',
  })
  @ApiResponse({ status: 200, schema: apiSchema(organizationViewSchema) })
  current(@Req() request: TenantRequest) {
    return this.repository.view(tenantContext(request));
  }
  @Get(':organizationId')
  @UseGuards(TenantGuard, PermissionGuard)
  @RequirePermission('organization.read')
  @ApiOperation({
    summary: 'Read one explicitly scoped workspace after rechecking membership',
  })
  @ApiResponse({ status: 200, schema: apiSchema(organizationViewSchema) })
  view(@Req() request: TenantRequest) {
    return this.repository.view(tenantContext(request));
  }
}
