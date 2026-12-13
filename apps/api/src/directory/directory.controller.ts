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
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import {
  crmRevisionInputSchema,
  directoryQuerySchema,
  directoryPageSchema,
  directorySearchSchema,
  directoryResultsSchema,
  directoryKindQuerySchema,
  directoryFieldsSchema,
  directoryFieldInputSchema,
  directoryFieldResultSchema,
  directoryFieldUpdateSchema,
  directoryValuesInputSchema,
  directoryResultSchema,
  directoryViewsSchema,
  directoryViewInputSchema,
  directoryViewResultSchema,
  directoryViewUpdateSchema,
  directoryBulkSchema,
  directoryBulkResultSchema,
  directoryDuplicateQuerySchema,
  directoryMergeSchema,
  directoryImportSchema,
  directoryImportResultSchema,
} from '@crm/contracts';
import { SessionGuard } from '../auth/session.guard.js';
import { validateInput } from '../auth/auth-validation.js';
import {
  PermissionGuard,
  RequirePermission,
} from '../authorization/permission.guard.js';
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import {
  CollaborationMutation,
  CollaborationRead,
} from '../collaboration/collaboration-openapi.js';
import { collaborationScope } from '../collaboration/members.controller.js';
import { DirectoryActionsService } from './directory-actions.service.js';
import { DirectoryCsvService } from './directory-csv.service.js';
import { DirectoryRepository } from './directory.repository.js';
import { DirectorySettingsService } from './directory-settings.service.js';

@ApiTags('CRM directory')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/directory')
export class DirectoryController {
  constructor(
    @Inject(DirectoryRepository)
    private readonly repository: DirectoryRepository,
    @Inject(DirectorySettingsService)
    private readonly settings: DirectorySettingsService,
    @Inject(DirectoryActionsService)
    private readonly actions: DirectoryActionsService,
    @Inject(DirectoryCsvService) private readonly csv: DirectoryCsvService,
  ) {}

  @Get('records')
  @RequirePermission('directory.read')
  @CollaborationRead(
    'Search, sort, and filter records',
    directoryPageSchema,
    true,
  )
  @ApiQuery({ name: 'kind', required: true, type: String })
  @ApiQuery({ name: 'sort', required: false, type: String })
  @ApiQuery({ name: 'owner', required: false, type: String })
  @ApiQuery({ name: 'tag', required: false, type: String })
  @ApiQuery({ name: 'fieldId', required: false, type: String })
  @ApiQuery({ name: 'fieldValue', required: false, type: String })
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.list(
      tenantContext(request),
      validateInput(directoryQuerySchema, query),
    );
  }
  @Get('record')
  @RequirePermission('directory.read')
  @CollaborationRead(
    'Read custom field values and their record revision',
    directoryResultSchema,
  )
  @ApiQuery({ name: 'kind', required: true, type: String })
  @ApiQuery({ name: 'id', required: true, type: String })
  record(@Req() request: TenantRequest, @Query() query: unknown) {
    const input = validateInput(directoryDuplicateQuerySchema, query);
    return this.repository.record(tenantContext(request), input.kind, input.id);
  }
  @Get('search')
  @RequirePermission('directory.read')
  @CollaborationRead('Search across CRM record types', directoryResultsSchema)
  @ApiQuery({ name: 'q', required: true, type: String })
  search(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.search(
      tenantContext(request),
      validateInput(directorySearchSchema, query).q,
    );
  }
  @Get('fields')
  @RequirePermission('directory.read')
  @CollaborationRead('List workspace field definitions', directoryFieldsSchema)
  @ApiQuery({ name: 'kind', required: true, type: String })
  fields(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.settings.fields(
      tenantContext(request),
      validateInput(directoryKindQuerySchema, query).kind,
    );
  }
  @Post('fields')
  @RequirePermission('directory.configure')
  @CollaborationMutation(
    'Create a custom field',
    directoryFieldInputSchema,
    201,
    directoryFieldResultSchema,
  )
  addField(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.settings.createField(
      collaborationScope(request),
      validateInput(directoryFieldInputSchema, body),
    );
  }
  @Patch('fields/:id')
  @RequirePermission('directory.configure')
  @CollaborationMutation(
    'Rename, archive, or restore a custom field',
    directoryFieldUpdateSchema,
    200,
    directoryFieldResultSchema,
  )
  updateField(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.settings.updateField(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(directoryFieldUpdateSchema, body),
    );
  }
  @Patch('values')
  @RequirePermission('directory.read')
  @CollaborationMutation(
    'Edit typed custom values on a record',
    directoryValuesInputSchema,
    200,
    directoryResultSchema,
  )
  values(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.settings.values(
      collaborationScope(request),
      validateInput(directoryValuesInputSchema, body),
    );
  }
  @Get('views')
  @RequirePermission('directory.read')
  @CollaborationRead('List personal saved views', directoryViewsSchema)
  @ApiQuery({ name: 'kind', required: true, type: String })
  views(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.settings.views(
      tenantContext(request),
      validateInput(directoryKindQuerySchema, query).kind,
    );
  }
  @Post('views')
  @RequirePermission('directory.read')
  @CollaborationMutation(
    'Save a personal directory view',
    directoryViewInputSchema,
    201,
    directoryViewResultSchema,
  )
  saveView(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.settings.createView(
      collaborationScope(request),
      validateInput(directoryViewInputSchema, body),
    );
  }
  @Patch('views/:id')
  @RequirePermission('directory.read')
  @CollaborationMutation(
    'Replace personal view filters',
    directoryViewUpdateSchema,
    200,
    directoryViewResultSchema,
  )
  updateView(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.settings.updateView(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(directoryViewUpdateSchema, body),
    );
  }
  @Delete('views/:id')
  @RequirePermission('directory.read')
  @CollaborationMutation('Remove a personal view', crmRevisionInputSchema)
  deleteView(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.settings.removeView(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(crmRevisionInputSchema, body).revision,
    );
  }
  @Post('bulk')
  @HttpCode(200)
  @RequirePermission('directory.read')
  @CollaborationMutation(
    'Assign or tag selected records atomically',
    directoryBulkSchema,
    200,
    directoryBulkResultSchema,
  )
  bulk(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.actions.bulk(
      collaborationScope(request),
      validateInput(directoryBulkSchema, body),
    );
  }
  @Get('duplicates')
  @RequirePermission('directory.read')
  @CollaborationRead(
    'List exact duplicate candidates for a record',
    directoryResultsSchema,
  )
  @ApiQuery({ name: 'kind', required: true, type: String })
  @ApiQuery({ name: 'id', required: true, type: String })
  duplicates(@Req() request: TenantRequest, @Query() query: unknown) {
    const input = validateInput(directoryDuplicateQuerySchema, query);
    return this.actions.duplicates(
      tenantContext(request),
      input.kind,
      input.id,
    );
  }
  @Post('merge')
  @HttpCode(200)
  @RequirePermission('directory.merge')
  @CollaborationMutation(
    'Merge two matching records into the chosen survivor',
    directoryMergeSchema,
    200,
    directoryResultSchema,
  )
  merge(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.actions.merge(
      collaborationScope(request),
      validateInput(directoryMergeSchema, body),
    );
  }
  @Post('import')
  @HttpCode(200)
  @RequirePermission('directory.import')
  @CollaborationMutation(
    'Preview or atomically import CSV records',
    directoryImportSchema,
    200,
    directoryImportResultSchema,
  )
  importCsv(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.csv.import(
      collaborationScope(request),
      validateInput(directoryImportSchema, body),
    );
  }
  @Get('export')
  @RequirePermission('directory.export')
  @ApiOperation({ summary: 'Export filtered CRM records to a CSV file' })
  @ApiProduces('text/csv')
  @ApiResponse({ status: 200, schema: { type: 'string', format: 'binary' } })
  @ApiQuery({ name: 'kind', required: true, type: String })
  async exportCsv(
    @Req() request: TenantRequest,
    @Res() response: Response,
    @Query() query: unknown,
  ) {
    const input = validateInput(directoryQuerySchema, query);
    const csv = await this.csv.export(tenantContext(request), input);
    response
      .attachment(input.kind + '-records.csv')
      .type('text/csv')
      .send(csv);
  }
}
