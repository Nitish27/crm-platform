import {
  Body,
  Controller,
  Get,
  Inject,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  accountSettingsSchema,
  profileInputSchema,
  preferencesInputSchema,
  appearanceInputSchema,
} from '@crm/contracts';
import {
  SessionGuard,
  PassiveSession,
  accountContext,
  type AccountRequest,
} from '../auth/session.guard.js';
import { validateInput } from '../auth/auth-validation.js';
import {
  CollaborationRead,
  CollaborationMutation,
} from '../collaboration/collaboration-openapi.js';
import { AccountSettingsService } from './account-settings.service.js';

@ApiTags('Personal settings')
@ApiCookieAuth()
@UseGuards(SessionGuard)
@Controller('settings')
export class AccountSettingsController {
  constructor(
    @Inject(AccountSettingsService)
    private readonly settings: AccountSettingsService,
  ) {}
  @Get('account')
  @PassiveSession()
  @CollaborationRead(
    'Read this account profile and preferences; passive',
    accountSettingsSchema,
  )
  read(@Req() request: AccountRequest) {
    return this.settings.read(accountContext(request).userId);
  }
  @Patch('profile')
  @CollaborationMutation(
    'Update this account display name with revision protection',
    profileInputSchema,
    200,
    accountSettingsSchema,
  )
  profile(@Req() request: AccountRequest, @Body() body: unknown) {
    return this.settings.profile(
      accountContext(request),
      validateInput(profileInputSchema, body),
    );
  }
  @Patch('appearance')
  @CollaborationMutation(
    'Save appearance defaults for this account',
    appearanceInputSchema,
    200,
    accountSettingsSchema,
  )
  appearance(@Req() request: AccountRequest, @Body() body: unknown) {
    return this.settings.appearance(
      accountContext(request),
      validateInput(appearanceInputSchema, body),
    );
  }
  @Patch('preferences')
  @CollaborationMutation(
    'Save account formatting and team notification preferences',
    preferencesInputSchema,
    200,
    accountSettingsSchema,
  )
  preferences(@Req() request: AccountRequest, @Body() body: unknown) {
    return this.settings.preferences(
      accountContext(request),
      validateInput(preferencesInputSchema, body),
    );
  }
}
