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
  emptyRequestSchema,
  notificationListSchema,
  notificationQuerySchema,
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
import { NotificationsService } from './notifications.service.js';

@ApiTags('Account notifications')
@ApiCookieAuth()
@UseGuards(SessionGuard)
@Controller('settings/notifications')
export class NotificationsController {
  constructor(
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
  ) {}
  @Get()
  @PassiveSession()
  @CollaborationRead(
    'Read authorized team assignment notifications; passive',
    notificationListSchema,
    true,
  )
  list(@Req() request: AccountRequest, @Query() query: unknown) {
    return this.notifications.list(
      accountContext(request),
      validateInput(notificationQuerySchema, query),
    );
  }
  @Post(':notificationId/read')
  @HttpCode(200)
  @CollaborationMutation(
    'Mark an owned, currently authorized notification read',
    emptyRequestSchema,
  )
  read(
    @Req() request: AccountRequest,
    @Param('notificationId') id: string,
    @Body() body: unknown,
  ) {
    validateInput(emptyRequestSchema, body);
    return this.notifications.read(
      accountContext(request),
      validateInput(z.uuid(), id),
    );
  }
}
