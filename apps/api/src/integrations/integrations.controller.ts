import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  crmRevisionInputSchema,
  emailTemplateInputSchema,
  emailTemplateResultSchema,
  emailTemplateUpdateSchema,
  integrationsOverviewSchema,
  meetingInputSchema,
  meetingResultSchema,
  meetingUpdateSchema,
  aiEmailDraftInputSchema,
  aiEmailDraftResultSchema,
  queueDraftEmailSchema,
  queueEmailSchema,
  queuedEmailResultSchema,
  webhookTargetsSchema,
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
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import { calendarFile } from './calendar-file.js';
import { AiEmailService } from './ai-email.service.js';
import { IntegrationsService } from './integrations.service.js';
import { WebhookTargets } from './webhook-targets.js';

const asId = (id: string) => validateInput(z.uuid(), id);

@ApiTags('Workspace integrations')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/integrations')
export class IntegrationsController {
  constructor(
    @Inject(IntegrationsService)
    private readonly integrations: IntegrationsService,
    @Inject(WebhookTargets) private readonly webhooks: WebhookTargets,
    @Inject(AiEmailService) private readonly aiEmail: AiEmailService,
  ) {}

  @Get()
  @PassiveSession()
  @RequirePermission('integrations.read')
  @CollaborationRead(
    'Read templates and integration history',
    integrationsOverviewSchema,
  )
  overview(@Req() request: TenantRequest) {
    return this.integrations.overview(tenantContext(request));
  }
  @Get('webhook-targets')
  @RequirePermission('webhooks.use')
  @CollaborationRead(
    'List configured workflow destinations',
    webhookTargetsSchema,
  )
  targets(@Req() request: TenantRequest) {
    return {
      targets: this.webhooks.list(tenantContext(request).organizationId),
    };
  }
  @Post('templates')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Create a plain-text email template',
    emailTemplateInputSchema,
    201,
    emailTemplateResultSchema,
  )
  createTemplate(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.integrations.template(
      collaborationScope(request),
      validateInput(emailTemplateInputSchema, body),
    );
  }
  @Patch('templates/:id')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Update a workspace email template',
    emailTemplateUpdateSchema,
    200,
    emailTemplateResultSchema,
  )
  updateTemplate(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const { revision, ...input } = validateInput(
      emailTemplateUpdateSchema,
      body,
    );
    return this.integrations.template(collaborationScope(request), input, {
      id: asId(id),
      revision,
    });
  }
  @Post('email')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Queue a templated email to a workspace contact',
    queueEmailSchema,
    201,
    queuedEmailResultSchema,
  )
  queue(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.integrations.queue(
      collaborationScope(request),
      validateInput(queueEmailSchema, body),
    );
  }
  @Post('email/draft')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Generate an editable email draft for a workspace contact',
    aiEmailDraftInputSchema,
    201,
    aiEmailDraftResultSchema,
  )
  draft(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.aiEmail.draft(
      collaborationScope(request),
      validateInput(aiEmailDraftInputSchema, body),
    );
  }
  @Post('email/reviewed')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Queue reviewed text for a workspace contact',
    queueDraftEmailSchema,
    201,
    queuedEmailResultSchema,
  )
  reviewed(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.integrations.queue(
      collaborationScope(request),
      validateInput(queueDraftEmailSchema, body),
    );
  }
  @Post('meetings')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Schedule a workspace meeting',
    meetingInputSchema,
    201,
    meetingResultSchema,
  )
  createMeeting(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.integrations.saveMeeting(
      collaborationScope(request),
      validateInput(meetingInputSchema, body),
    );
  }
  @Patch('meetings/:id')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Update a workspace meeting',
    meetingUpdateSchema,
    200,
    meetingResultSchema,
  )
  updateMeeting(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.integrations.saveMeeting(
      collaborationScope(request),
      validateInput(meetingUpdateSchema, body),
      asId(id),
    );
  }
  @Patch('meetings/:id/cancel')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Cancel a workspace meeting',
    crmRevisionInputSchema,
    200,
    meetingResultSchema,
  )
  cancelMeeting(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.integrations.cancelMeeting(
      collaborationScope(request),
      asId(id),
      validateInput(crmRevisionInputSchema, body).revision,
    );
  }
  @Get('meetings/:id/ics')
  @RequirePermission('integrations.read')
  @ApiResponse({ status: 200, description: 'iCalendar meeting file.' })
  async calendar(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Res() response: Response,
  ) {
    const meeting = await this.integrations.getMeeting(
      tenantContext(request),
      asId(id),
    );
    response
      .attachment('crm-meeting.ics')
      .type('text/calendar')
      .send(calendarFile(meeting));
  }
}
