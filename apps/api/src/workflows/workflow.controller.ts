import {
  Body,
  Controller,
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
  aiWorkflowAccessSchema,
  aiWorkflowDraftSchema,
  aiWorkflowRequestSchema,
  workflowCommandSchema,
  workflowInputSchema,
  workflowListSchema,
  workflowResultSchema,
  workflowRunsQuerySchema,
  workflowRunsSchema,
  workflowStateSchema,
  workflowUpdateSchema,
} from '@crm/contracts';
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
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import { WorkflowService } from './workflow.service.js';
import { WorkflowHistory } from './workflow-history.js';
import { AiWorkflowsService } from './ai-workflows.service.js';

@ApiTags('Workflow automation')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/workflows')
export class WorkflowController {
  constructor(
    @Inject(WorkflowService) private readonly workflows: WorkflowService,
    @Inject(WorkflowHistory) private readonly history: WorkflowHistory,
    @Inject(AiWorkflowsService)
    private readonly aiWorkflows: AiWorkflowsService,
  ) {}

  @Get()
  @RequirePermission('workflows.read')
  @CollaborationRead('List workspace workflows', workflowListSchema)
  list(@Req() request: TenantRequest) {
    return this.workflows.list(tenantContext(request));
  }

  @Get('generate/access')
  @PassiveSession()
  @RequirePermission('workflows.manage')
  @CollaborationRead(
    'Check AI workflow drafting availability',
    aiWorkflowAccessSchema,
  )
  generationAccess(@Req() request: TenantRequest) {
    return this.aiWorkflows.access(tenantContext(request));
  }

  @Post('generate')
  @RequirePermission('workflows.manage')
  @CollaborationMutation(
    'Generate an editable workflow draft',
    aiWorkflowRequestSchema,
    201,
    aiWorkflowDraftSchema,
  )
  generate(@Req() request: TenantRequest, @Body() body: unknown) {
    const { query } = validateInput(aiWorkflowRequestSchema, body);
    return this.aiWorkflows.generate(collaborationScope(request), query);
  }

  @Get(':id')
  @RequirePermission('workflows.read')
  @CollaborationRead('Read a workspace workflow', workflowResultSchema)
  detail(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.workflows.detail(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }

  @Post()
  @RequirePermission('workflows.manage')
  @CollaborationMutation(
    'Create a workflow draft',
    workflowInputSchema,
    201,
    workflowResultSchema,
  )
  create(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.workflows.create(
      collaborationScope(request),
      validateInput(workflowInputSchema, body),
    );
  }

  @Patch(':id')
  @RequirePermission('workflows.manage')
  @CollaborationMutation(
    'Update and pause a workflow',
    workflowUpdateSchema,
    200,
    workflowResultSchema,
  )
  update(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.workflows.update(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(workflowUpdateSchema, body),
    );
  }

  @Patch(':id/state')
  @RequirePermission('workflows.manage')
  @CollaborationMutation(
    'Enable or pause a workflow',
    workflowStateSchema,
    200,
    workflowResultSchema,
  )
  state(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.workflows.changeState(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(workflowStateSchema, body),
    );
  }

  @Get(':id/runs')
  @PassiveSession()
  @RequirePermission('workflows.read')
  @ApiQuery({ name: 'cursor', required: false, type: String })
  @CollaborationRead('Read workflow execution history', workflowRunsSchema)
  runs(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Query() query: unknown,
  ) {
    return this.history.list(
      tenantContext(request),
      validateInput(z.uuid(), id),
      validateInput(workflowRunsQuerySchema, query).cursor,
    );
  }

  @Post(':id/runs/:runId/approve')
  @RequirePermission('workflows.manage')
  @CollaborationMutation(
    'Approve a pending workflow run',
    workflowCommandSchema,
    201,
  )
  approve(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Param('runId') runId: string,
    @Body() body: unknown,
  ) {
    validateInput(workflowCommandSchema, body);
    return this.workflows.command(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(z.uuid(), runId),
      'approve',
    );
  }

  @Post(':id/runs/:runId/retry')
  @RequirePermission('workflows.manage')
  @CollaborationMutation(
    'Retry a failed workflow run',
    workflowCommandSchema,
    201,
  )
  retry(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Param('runId') runId: string,
    @Body() body: unknown,
  ) {
    validateInput(workflowCommandSchema, body);
    return this.workflows.command(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(z.uuid(), runId),
      'retry',
    );
  }
}
