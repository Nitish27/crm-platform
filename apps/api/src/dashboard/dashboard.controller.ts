import {
  Body,
  Controller,
  Get,
  Inject,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  dashboardAttentionQuerySchema,
  dashboardAttentionSchema,
  dashboardFilterSchema,
  dashboardForecastQuerySchema,
  dashboardForecastSchema,
  dashboardLeadsSchema,
  dashboardOptionsSchema,
  dashboardPipelineSchema,
  dashboardPreferenceInputSchema,
  dashboardPreferenceSchema,
  dashboardQuerySchema,
  dashboardRecordsQuerySchema,
  dashboardRecordsSchema,
  dashboardSummarySchema,
  dashboardTeamSchema,
} from '@crm/contracts';
import { validateInput } from '../auth/auth-validation.js';
import { SessionGuard } from '../auth/session.guard.js';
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
import { DashboardPreferencesService } from './dashboard-preferences.service.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('Dashboard')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/dashboard')
export class DashboardController {
  constructor(
    @Inject(DashboardService) private readonly dashboard: DashboardService,
    @Inject(DashboardPreferencesService)
    private readonly preferences: DashboardPreferencesService,
  ) {}

  @Get('options')
  @RequirePermission('organization.read')
  @CollaborationRead('List dashboard filter choices', dashboardOptionsSchema)
  options(@Req() request: TenantRequest) {
    return this.dashboard.options(tenantContext(request));
  }

  @Get('summary')
  @RequirePermission('organization.read')
  @CollaborationRead(
    'Read deal, lead and task totals for a period, with daily values',
    dashboardSummarySchema,
  )
  summary(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.dashboard.summary(
      tenantContext(request),
      validateInput(dashboardQuerySchema, query),
    );
  }

  @Get('pipeline')
  @RequirePermission('sales.read')
  @CollaborationRead('Read open deals by stage', dashboardPipelineSchema)
  pipeline(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.dashboard.pipeline(
      tenantContext(request),
      validateInput(dashboardFilterSchema, query),
    );
  }

  @Get('forecast')
  @RequirePermission('sales.read')
  @CollaborationRead(
    'Read won and expected deals for the current month or quarter',
    dashboardForecastSchema,
  )
  forecast(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.dashboard.forecast(
      tenantContext(request),
      validateInput(dashboardForecastQuerySchema, query),
    );
  }

  @Get('leads')
  @RequirePermission('leads.read')
  @CollaborationRead(
    'Read the lead funnel and lead sources for a period',
    dashboardLeadsSchema,
  )
  leads(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.dashboard.leads(
      tenantContext(request),
      validateInput(dashboardQuerySchema, query),
    );
  }

  @Get('team')
  @RequirePermission('members.read')
  @CollaborationRead('Read results for each member', dashboardTeamSchema)
  team(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.dashboard.team(
      tenantContext(request),
      validateInput(dashboardQuerySchema, query),
    );
  }

  @Get('attention')
  @RequirePermission('deals.read')
  @CollaborationRead(
    'List open deals that need attention, with the reasons',
    dashboardAttentionSchema,
  )
  attention(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.dashboard.attention(
      tenantContext(request),
      validateInput(dashboardAttentionQuerySchema, query),
    );
  }

  @Get('records')
  @RequirePermission('organization.read')
  @CollaborationRead(
    'List the deals or leads behind a dashboard number',
    dashboardRecordsSchema,
  )
  records(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.dashboard.records(
      tenantContext(request),
      validateInput(dashboardRecordsQuerySchema, query),
    );
  }

  @Get('preferences')
  @RequirePermission('organization.read')
  @CollaborationRead(
    'Read this member’s dashboard layout',
    dashboardPreferenceSchema,
  )
  readPreferences(@Req() request: TenantRequest) {
    return this.preferences.read(tenantContext(request));
  }

  @Put('preferences')
  @RequirePermission('organization.read')
  @CollaborationMutation(
    'Save this member’s dashboard layout',
    dashboardPreferenceInputSchema,
    200,
    dashboardPreferenceSchema,
  )
  savePreferences(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.preferences.save(
      collaborationScope(request),
      validateInput(dashboardPreferenceInputSchema, body),
    );
  }
}
