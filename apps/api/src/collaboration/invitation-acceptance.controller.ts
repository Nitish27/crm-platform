import {
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  invitationAcceptedSchema,
  invitationPreviewSchema,
  invitationTokenInputSchema,
} from '@crm/contracts';
import {
  accountContext,
  SessionGuard,
  type AccountRequest,
} from '../auth/session.guard.js';
import { validateInput } from '../auth/auth-validation.js';
import { RateLimiter } from '../auth/rate-limit.js';
import { CollaborationMutation } from './collaboration-openapi.js';
import { InvitationAcceptanceService } from './invitation-acceptance.service.js';

@ApiTags('Invitation acceptance')
@ApiCookieAuth()
@UseGuards(SessionGuard)
@Controller('invitations')
export class InvitationAcceptanceController {
  constructor(
    @Inject(InvitationAcceptanceService)
    private readonly invitations: InvitationAcceptanceService,
    @Inject(RateLimiter) private readonly limits: RateLimiter,
  ) {}
  @Post('inspect')
  @HttpCode(200)
  @CollaborationMutation(
    'Review a valid invitation for this verified email',
    invitationTokenInputSchema,
    200,
    invitationPreviewSchema,
  )
  async inspect(@Req() request: AccountRequest, @Body() body: unknown) {
    const input = validateInput(invitationTokenInputSchema, body);
    const account = accountContext(request);
    await this.limits.enforce(
      'invitation-inspect',
      request.ip ?? '',
      account.userId,
    );
    return this.invitations.inspect(account, input.token);
  }
  @Post('accept')
  @HttpCode(200)
  @CollaborationMutation(
    'Consume an invitation for this verified email and select the workspace',
    invitationTokenInputSchema,
    200,
    invitationAcceptedSchema,
  )
  async accept(@Req() request: AccountRequest, @Body() body: unknown) {
    const input = validateInput(invitationTokenInputSchema, body);
    const account = accountContext(request);
    await this.limits.enforce(
      'invitation-accept',
      request.ip ?? '',
      account.userId,
    );
    return this.invitations.accept(account, input.token);
  }
}
