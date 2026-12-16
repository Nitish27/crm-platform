import {
  applyDecorators,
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
import { z } from 'zod';
import type { Response } from 'express';
import {
  activityCountsQuerySchema,
  activityCountsSchema,
  activityFileInputSchema,
  activityInputSchema,
  activityKindSchema,
  activityListSchema,
  activityOutcomeSchema,
  activityQuerySchema,
  activityRecordKindSchema,
  activityResultSchema,
  activityUpdateSchema,
  crmRevisionInputSchema,
  taskDueSchema,
  taskPrioritySchema,
  taskStateSchema,
  taskStatusSchema,
  taskSummaryQuerySchema,
  taskSummarySchema,
} from '@crm/contracts';
import { SessionGuard } from '../auth/session.guard.js';
import { validateInput } from '../auth/auth-validation.js';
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
import { ActivitiesRepository } from './activities.repository.js';
import { ActivitiesService } from './activities.service.js';

/** The filters the feed and its counts share. */
function FeedQueries() {
  return applyDecorators(
    ApiQuery({
      name: 'recordKind',
      required: false,
      enum: activityRecordKindSchema.options,
    }),
    ApiQuery({ name: 'recordId', required: false, type: String }),
    ApiQuery({
      name: 'related',
      required: false,
      enum: ['true'],
      description:
        "With a company or contact, include its contacts' and deals' activity.",
    }),
    ApiQuery({
      name: 'author',
      required: false,
      type: String,
      description:
        '"me", "automation", or a membership ID (needs members.read).',
    }),
    ApiQuery({
      name: 'recordType',
      required: false,
      enum: activityRecordKindSchema.options,
    }),
    ApiQuery({
      name: 'from',
      required: false,
      type: String,
      description: 'Happened at or after this ISO time.',
    }),
    ApiQuery({
      name: 'to',
      required: false,
      type: String,
      description: 'Happened before this ISO time.',
    }),
    ApiQuery({
      name: 'outcome',
      required: false,
      enum: activityOutcomeSchema.options,
    }),
  );
}

@ApiTags('CRM activities')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/activities')
export class ActivitiesController {
  constructor(
    @Inject(ActivitiesRepository)
    private readonly repository: ActivitiesRepository,
    @Inject(ActivitiesService) private readonly service: ActivitiesService,
  ) {}

  @Get()
  @RequirePermission('activities.read')
  @CollaborationRead(
    'Browse workspace activities and assigned tasks',
    activityListSchema,
    true,
  )
  @FeedQueries()
  @ApiQuery({ name: 'pinned', required: false, enum: ['true'] })
  @ApiQuery({ name: 'kind', required: false, enum: activityKindSchema.options })
  @ApiQuery({
    name: 'taskState',
    required: false,
    enum: taskStateSchema.options,
  })
  @ApiQuery({ name: 'mine', required: false, enum: ['true'] })
  @ApiQuery({
    name: 'taskStatus',
    required: false,
    enum: taskStatusSchema.options,
  })
  @ApiQuery({ name: 'due', required: false, enum: taskDueSchema.options })
  @ApiQuery({
    name: 'priority',
    required: false,
    enum: taskPrioritySchema.options,
  })
  @ApiQuery({
    name: 'assignee',
    required: false,
    description: 'A membership ID, or "unassigned".',
    type: String,
  })
  @ApiQuery({ name: 'completedDays', required: false, type: Number })
  @ApiQuery({
    name: 'sort',
    required: false,
    enum: ['newest', 'due', 'completed'],
  })
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.list(
      tenantContext(request),
      validateInput(activityQuerySchema, query),
    );
  }

  @Get('counts')
  @RequirePermission('activities.read')
  @CollaborationRead(
    'Count activities of each type under the feed filters',
    activityCountsSchema,
  )
  @FeedQueries()
  @ApiQuery({ name: 'q', required: false, type: String })
  counts(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.counts(
      tenantContext(request),
      validateInput(activityCountsQuerySchema, query),
    );
  }

  @Get('tasks/summary')
  @RequirePermission('activities.read')
  @CollaborationRead(
    'Count open, overdue and high-priority tasks',
    taskSummarySchema,
  )
  @ApiQuery({ name: 'scope', required: false, enum: ['mine', 'all'] })
  taskSummary(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.taskSummary(
      tenantContext(request),
      validateInput(taskSummaryQuerySchema, query),
    );
  }

  @Get(':id')
  @RequirePermission('activities.read')
  @CollaborationRead('Read one record activity', activityResultSchema)
  read(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.repository.read(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }

  @Post()
  @RequirePermission('activities.write')
  @CollaborationMutation(
    'Add a note, task, tag, call, or meeting to a record',
    activityInputSchema,
    201,
    activityResultSchema,
  )
  create(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.create(
      collaborationScope(request),
      validateInput(activityInputSchema, body),
    );
  }

  @Patch(':id')
  @RequirePermission('activities.write')
  @CollaborationMutation(
    'Edit, complete, or reopen a record activity',
    activityUpdateSchema,
    200,
    activityResultSchema,
  )
  update(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(activityUpdateSchema, body),
    );
  }

  @Delete(':id')
  @RequirePermission('activities.delete')
  @CollaborationMutation(
    'Remove a record activity or attachment',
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

  @Post('files')
  @RequirePermission('activities.write')
  @CollaborationMutation(
    'Upload a supported attachment up to 1 MiB as base64',
    activityFileInputSchema,
    201,
    activityResultSchema,
  )
  @ApiResponse({ status: 413, description: 'Attachment request too large.' })
  upload(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.upload(
      collaborationScope(request),
      validateInput(activityFileInputSchema, body),
    );
  }

  @Get(':id/file')
  @RequirePermission('activities.read')
  @ApiOperation({
    summary: 'Download an attachment from a readable CRM record',
  })
  @ApiProduces('application/octet-stream')
  @ApiResponse({ status: 200, schema: { type: 'string', format: 'binary' } })
  async download(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Res() response: Response,
  ) {
    const file = await this.repository.download(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
    response
      .attachment(file.name)
      .type('application/octet-stream')
      .send(Buffer.from(file.content));
  }
}
