import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCookieAuth,
  ApiHeader,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  platformAccessSchema,
  platformActionSchema,
  platformDirectoryQuerySchema,
  platformOverviewSchema,
  platformWorkspaceSchema,
  platformWorkspacesSchema,
  successSchema,
} from '@crm/contracts';
import { apiSchema } from '../auth/auth-openapi.js';
import { validateInput } from '../auth/auth-validation.js';
import {
  accountContext,
  PassiveSession,
  SessionGuard,
  type AccountRequest,
} from '../auth/session.guard.js';
import { CollaborationRead } from '../collaboration/collaboration-openapi.js';
import { PlatformAccess } from './platform-access.js';
import { PlatformService } from './platform.service.js';

@ApiTags('Platform administration')
@ApiCookieAuth()
@UseGuards(SessionGuard)
@Controller('platform')
export class PlatformController {
  constructor(
    @Inject(PlatformAccess) private readonly accessService: PlatformAccess,
    @Inject(PlatformService) private readonly platform: PlatformService,
  ) {}

  @Get('access')
  @PassiveSession()
  @CollaborationRead(
    'Read the signed-in account’s platform role',
    platformAccessSchema,
  )
  access(@Req() request: AccountRequest) {
    return { role: this.accessService.role(accountContext(request)) };
  }

  @Get('overview')
  @PassiveSession()
  @CollaborationRead(
    'Read platform counts and recent operator activity',
    platformOverviewSchema,
  )
  overview(@Req() request: AccountRequest) {
    return this.platform.overview(accountContext(request));
  }

  @Get('workspaces')
  @PassiveSession()
  @CollaborationRead(
    'List workspace summaries for operators',
    platformWorkspacesSchema,
  )
  @ApiQuery({ name: 'q', required: false, type: String })
  @ApiQuery({
    name: 'state',
    required: false,
    enum: ['all', 'active', 'suspended'],
  })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  directory(@Req() request: AccountRequest, @Query() query: unknown) {
    const account = accountContext(request);
    this.accessService.require(account, 'SUPPORT');
    return this.platform.directory(
      account,
      validateInput(platformDirectoryQuerySchema, query),
    );
  }

  @Get('workspaces/:organizationId')
  @PassiveSession()
  @CollaborationRead(
    'Read workspace operations and billing status',
    platformWorkspaceSchema,
  )
  workspace(
    @Req() request: AccountRequest,
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
  ) {
    return this.platform.workspace(accountContext(request), organizationId);
  }

  @Post('workspaces/:organizationId/actions')
  @HttpCode(200)
  @ApiHeader({ name: 'X-CSRF-Token', required: true })
  @ApiBody({ schema: apiSchema(platformActionSchema, 'input') })
  @ApiResponse({ status: 200, schema: apiSchema(successSchema) })
  @ApiResponse({
    status: 403,
    description: 'Platform administrator role or CSRF proof required.',
  })
  @ApiResponse({
    status: 409,
    description: 'The revision changed or the action is unavailable.',
  })
  action(
    @Req() request: AccountRequest,
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
    @Body() body: unknown,
  ) {
    const account = accountContext(request);
    this.accessService.require(account, 'ADMIN');
    return this.platform.action(
      account,
      organizationId,
      validateInput(platformActionSchema, body),
    );
  }
}
