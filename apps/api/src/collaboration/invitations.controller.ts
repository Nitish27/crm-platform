import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  collaborationQuerySchema,
  emptyRequestSchema,
  invitationInputSchema,
  invitationListSchema,
} from '@crm/contracts';
import { SessionGuard } from '../auth/session.guard.js';
import { validateInput } from '../auth/auth-validation.js';
import { RateLimiter } from '../auth/rate-limit.js';
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import {
  PermissionGuard,
  RequirePermission,
} from '../authorization/permission.guard.js';
import { collaborationScope } from './members.controller.js';
import {
  CollaborationMutation,
  CollaborationRead,
} from './collaboration-openapi.js';
import { InvitationsRepository } from './invitations.repository.js';
import { InvitationsService } from './invitations.service.js';

@ApiTags('Workspace invitations')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@RequirePermission('members.invite')
@Controller('organizations/:organizationId/invitations')
export class InvitationsController {
  constructor(
    @Inject(InvitationsRepository)
    private readonly repository: InvitationsRepository,
    @Inject(InvitationsService)
    private readonly invitations: InvitationsService,
    @Inject(RateLimiter) private readonly limits: RateLimiter,
  ) {}
  @Get()
  @CollaborationRead(
    'Search and page invitation status without credentials',
    invitationListSchema,
    true,
  )
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.list(
      tenantContext(request),
      validateInput(collaborationQuerySchema, query),
    );
  }
  @Post()
  @CollaborationMutation(
    'Queue a seven-day invitation to an eligible role',
    invitationInputSchema,
    201,
  )
  async create(@Req() request: TenantRequest, @Body() body: unknown) {
    const input = validateInput(invitationInputSchema, body);
    const scope = collaborationScope(request);
    await this.limits.enforce(
      'invitation-issue',
      request.ip ?? '',
      scope.account.userId,
    );
    return this.invitations.create(scope, input);
  }
  @Post(':invitationId/resend')
  @HttpCode(200)
  @CollaborationMutation(
    'Rotate an invitation and queue a replacement email',
    emptyRequestSchema,
  )
  async resend(
    @Req() request: TenantRequest,
    @Param('invitationId') id: string,
    @Body() body: unknown,
  ) {
    validateInput(emptyRequestSchema, body);
    const scope = collaborationScope(request);
    await this.limits.enforce(
      'invitation-resend',
      request.ip ?? '',
      scope.account.userId,
    );
    return this.invitations.resend(scope, validateInput(z.uuid(), id));
  }
  @Post(':invitationId/revoke')
  @HttpCode(200)
  @CollaborationMutation(
    'Revoke an invitation and cancel pending mail',
    emptyRequestSchema,
  )
  revoke(
    @Req() request: TenantRequest,
    @Param('invitationId') id: string,
    @Body() body: unknown,
  ) {
    validateInput(emptyRequestSchema, body);
    return this.invitations.revoke(
      collaborationScope(request),
      validateInput(z.uuid(), id),
    );
  }
}
