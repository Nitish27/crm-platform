import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  aiReportAccessSchema,
  aiReportDraftSchema,
  aiReportInputSchema,
  crmRevisionInputSchema,
  REPORT_KINDS,
  reportFilterSchema,
  reportInputSchema,
  reportResultSchema,
  reportSnapshotSchema,
  reportUpdateSchema,
  savedReportListSchema,
  savedReportResultSchema,
} from '@crm/contracts';
import { z } from 'zod';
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
import { formatCsv } from '../directory/csv-format.js';
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import { ReportingService } from './reporting.service.js';
import { AiReportsService } from './ai-reports.service.js';

const previewQuery = reportFilterSchema.extend({
  days: z
    .enum(['7', '30', '90'])
    .transform((days) => Number(days) as 7 | 30 | 90),
});
const asId = (id: string) => validateInput(z.uuid(), id);
@ApiTags('Workspace reports')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/reports')
export class ReportingController {
  constructor(
    @Inject(ReportingService) private readonly reports: ReportingService,
    @Inject(AiReportsService) private readonly aiReports: AiReportsService,
  ) {}

  @Get()
  @RequirePermission('reports.read')
  @CollaborationRead('List saved reports', savedReportListSchema)
  list(@Req() request: TenantRequest) {
    return this.reports.list(tenantContext(request));
  }

  @Get('generate/access')
  @PassiveSession()
  @RequirePermission('reports.read')
  @CollaborationRead(
    'Check AI report generation availability',
    aiReportAccessSchema,
  )
  generationAccess(@Req() request: TenantRequest) {
    return this.aiReports.access(tenantContext(request).organizationId);
  }

  @Post('generate')
  @RequirePermission('reports.read')
  @CollaborationMutation(
    'Generate a report draft',
    aiReportInputSchema,
    201,
    aiReportDraftSchema,
  )
  generate(@Req() request: TenantRequest, @Body() body: unknown) {
    const { query } = validateInput(aiReportInputSchema, body);
    return this.aiReports.generate(collaborationScope(request), query);
  }

  @Get('preview')
  @RequirePermission('reports.read')
  @ApiQuery({ name: 'kind', enum: REPORT_KINDS })
  @ApiQuery({ name: 'days', enum: [7, 30, 90] })
  @CollaborationRead(
    'Preview a report from workspace records',
    reportResultSchema,
  )
  preview(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.reports.preview(
      tenantContext(request),
      validateInput(previewQuery, query),
    );
  }

  @Get(':id/result')
  @RequirePermission('reports.read')
  @CollaborationRead('Run a saved report', reportResultSchema)
  result(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.reports.read(tenantContext(request), asId(id));
  }

  @Get(':id/snapshot')
  @RequirePermission('reports.read')
  @CollaborationRead('Read the latest scheduled snapshot', reportSnapshotSchema)
  snapshot(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.reports.read(tenantContext(request), asId(id), true);
  }

  @Get(':id/csv')
  @RequirePermission('reports.read')
  @ApiResponse({
    status: 200,
    description: 'Spreadsheet-safe workspace report CSV.',
  })
  @ApiQuery({ name: 'view', enum: ['live', 'snapshot'], required: false })
  async csv(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Query('view') view: unknown,
    @Res() response: Response,
  ) {
    const mode = validateInput(
      z.enum(['live', 'snapshot']).default('live'),
      view,
    );
    const scope = tenantContext(request);
    const report =
      mode === 'snapshot'
        ? (await this.reports.read(scope, asId(id), true)).snapshot
        : await this.reports.read(scope, asId(id));
    if (!report) throw new NotFoundException();
    response
      .attachment('crm-report.csv')
      .type('text/csv')
      .send(
        formatCsv([
          [report.dimension, ...report.metrics],
          ...report.rows.map((row) => [row.label, ...row.values.map(String)]),
        ]),
      );
  }

  @Post()
  @RequirePermission('reports.manage')
  @CollaborationMutation(
    'Save a workspace report',
    reportInputSchema,
    201,
    savedReportResultSchema,
  )
  create(@Req() request: TenantRequest, @Body() input: unknown) {
    return this.reports.save(
      collaborationScope(request),
      validateInput(reportInputSchema, input),
    );
  }

  @Patch(':id')
  @RequirePermission('reports.manage')
  @CollaborationMutation(
    'Update report and schedule',
    reportUpdateSchema,
    200,
    savedReportResultSchema,
  )
  update(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.reports.save(
      collaborationScope(request),
      validateInput(reportUpdateSchema, input),
      asId(id),
    );
  }

  @Delete(':id')
  @RequirePermission('reports.manage')
  @CollaborationMutation('Delete a saved report', crmRevisionInputSchema)
  remove(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.reports.remove(
      collaborationScope(request),
      asId(id),
      validateInput(crmRevisionInputSchema, input).revision,
    );
  }
}
