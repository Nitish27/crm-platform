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
  naturalSearchAccessSchema,
  naturalSearchInputSchema,
  naturalSearchResultsSchema,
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
import { NaturalSearchService } from './natural-search.service.js';

@ApiTags('CRM directory')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/directory/natural-search')
export class NaturalSearchController {
  constructor(
    @Inject(NaturalSearchService)
    private readonly service: NaturalSearchService,
  ) {}

  @Get('access')
  @PassiveSession()
  @RequirePermission('directory.read')
  @CollaborationRead(
    'Check natural-language search availability',
    naturalSearchAccessSchema,
  )
  access(@Req() request: TenantRequest) {
    return this.service.access(tenantContext(request).organizationId);
  }

  @Post()
  @RequirePermission('directory.read')
  @CollaborationMutation(
    'Search CRM records in plain language',
    naturalSearchInputSchema,
    201,
    naturalSearchResultsSchema,
  )
  search(@Req() request: TenantRequest, @Body() body: unknown) {
    const { query } = validateInput(naturalSearchInputSchema, body);
    return this.service.search(collaborationScope(request), query);
  }
}
