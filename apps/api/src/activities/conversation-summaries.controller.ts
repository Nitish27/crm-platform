import {
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  activityResultSchema,
  conversationSummaryAccessSchema,
  conversationSummaryApprovalSchema,
  conversationSummaryDraftSchema,
  conversationSummaryInputSchema,
} from '@crm/contracts';
import { PassiveSession, SessionGuard } from '../auth/session.guard.js';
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
import { ConversationSummariesService } from './conversation-summaries.service.js';

@ApiTags('AI conversation summaries')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/activities/conversation-summary')
export class ConversationSummariesController {
  constructor(
    @Inject(ConversationSummariesService)
    private readonly summaries: ConversationSummariesService,
  ) {}

  @Get('access')
  @PassiveSession()
  @RequirePermission('activities.write')
  @CollaborationRead(
    'Check conversation summary availability',
    conversationSummaryAccessSchema,
  )
  access(@Req() request: TenantRequest) {
    return this.summaries.access(tenantContext(request));
  }

  @Post('draft')
  @RequirePermission('activities.write')
  @CollaborationMutation(
    'Generate an editable conversation summary',
    conversationSummaryInputSchema,
    201,
    conversationSummaryDraftSchema,
  )
  draft(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.summaries.draft(
      collaborationScope(request),
      validateInput(conversationSummaryInputSchema, body),
    );
  }

  @Post('approve')
  @RequirePermission('activities.write')
  @CollaborationMutation(
    'Save a reviewed conversation summary as a note',
    conversationSummaryApprovalSchema,
    201,
    activityResultSchema,
  )
  approve(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.summaries.approve(
      collaborationScope(request),
      validateInput(conversationSummaryApprovalSchema, body),
    );
  }
}
