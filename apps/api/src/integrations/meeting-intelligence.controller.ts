import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  meetingAudioInputSchema,
  meetingRecapApprovalSchema,
  meetingRecapDraftSchema,
  meetingRecapInputSchema,
  meetingRecapSchema,
  meetingRecapStateSchema,
  meetingTranscriptResultSchema,
} from '@crm/contracts';
import { z } from 'zod';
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
import { MeetingIntelligenceService } from './meeting-intelligence.service.js';

@ApiTags('AI meeting intelligence')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/integrations/meetings/:id/recap')
export class MeetingIntelligenceController {
  constructor(
    @Inject(MeetingIntelligenceService)
    private readonly service: MeetingIntelligenceService,
  ) {}

  @Get()
  @PassiveSession()
  @RequirePermission('integrations.read')
  @CollaborationRead(
    'Read the saved meeting recap and AI availability',
    meetingRecapStateSchema,
  )
  state(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.service.state(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }

  @Post('transcribe')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Transcribe an audio clip',
    meetingAudioInputSchema,
    201,
    meetingTranscriptResultSchema,
  )
  transcribe(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.transcribe(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(meetingAudioInputSchema, body),
    );
  }

  @Post('draft')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Draft a meeting recap from a transcript',
    meetingRecapInputSchema,
    201,
    meetingRecapDraftSchema,
  )
  draft(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.draft(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(meetingRecapInputSchema, body),
    );
  }

  @Post('approve')
  @RequirePermission('integrations.manage')
  @CollaborationMutation(
    'Save a reviewed meeting recap',
    meetingRecapApprovalSchema,
    201,
    meetingRecapSchema,
  )
  approve(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.approve(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(meetingRecapApprovalSchema, body),
    );
  }
}
