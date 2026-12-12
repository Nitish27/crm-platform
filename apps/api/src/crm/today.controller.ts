import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { todaySchema } from '@crm/contracts';
import { PassiveSession, SessionGuard } from '../auth/session.guard.js';
import {
  PermissionGuard,
  RequirePermission,
} from '../authorization/permission.guard.js';
import { CollaborationRead } from '../collaboration/collaboration-openapi.js';
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import { TodayService } from './today.service.js';

@ApiTags('Workspace home')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/today')
export class TodayController {
  constructor(@Inject(TodayService) private readonly today: TodayService) {}

  @Get()
  // The navigation refreshes this count, so it must not keep a session alive.
  @PassiveSession()
  @RequirePermission('organization.read')
  @CollaborationRead(
    'Read due tasks, deals that need attention, and meetings for today',
    todaySchema,
  )
  read(@Req() request: TenantRequest) {
    return this.today.read(tenantContext(request));
  }
}
