import { Controller, Get, Inject, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { auditQuerySchema } from '@crm/contracts';
import {
  SessionGuard,
  accountContext,
  type AccountRequest,
} from '../auth/session.guard.js';
import { validateInput } from '../auth/auth-validation.js';
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import {
  PermissionGuard,
  RequirePermission,
} from '../authorization/permission.guard.js';
import { AuditRepository } from './audit.repository.js';
import { AuditRead } from './audit-openapi.js';

@ApiTags('Workspace audit')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@RequirePermission('audit.read')
@Controller('organizations/:organizationId/audit')
export class WorkspaceAuditController {
  constructor(
    @Inject(AuditRepository) private readonly audit: AuditRepository,
  ) {}
  @Get()
  @AuditRead('Search authorized workspace history; descending bounded pages')
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.audit.workspace(
      tenantContext(request),
      validateInput(auditQuerySchema, query),
    );
  }
}
@ApiTags('Account activity')
@ApiCookieAuth()
@UseGuards(SessionGuard)
@Controller('settings/activity')
export class AccountActivityController {
  constructor(
    @Inject(AuditRepository) private readonly audit: AuditRepository,
  ) {}
  @Get()
  @AuditRead('Search this account personal and security history')
  list(@Req() request: AccountRequest, @Query() query: unknown) {
    return this.audit.account(
      accountContext(request).userId,
      validateInput(auditQuerySchema, query),
    );
  }
}
