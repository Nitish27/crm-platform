import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  collaborationQuerySchema,
  emptyRequestSchema,
  memberListSchema,
  memberRoleInputSchema,
  roleCatalogSchema,
  workspaceAccessSchema,
} from '@crm/contracts';
import {
  accountContext,
  PassiveSession,
  SessionGuard,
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
import { CollaborationRepository } from './collaboration.repository.js';
import { MembersService } from './members.service.js';
import {
  CollaborationMutation,
  CollaborationRead,
} from './collaboration-openapi.js';

export const collaborationScope = (request: TenantRequest) => ({
  account: accountContext(request),
  tenant: tenantContext(request),
});
@ApiTags('Workspace people')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId')
export class MembersController {
  constructor(
    @Inject(CollaborationRepository)
    private readonly repository: CollaborationRepository,
    @Inject(MembersService) private readonly members: MembersService,
  ) {}
  @Get('access')
  @PassiveSession()
  @RequirePermission('organization.read')
  @CollaborationRead(
    'Current membership permissions and assignable roles; passive refresh',
    workspaceAccessSchema,
  )
  access(@Req() request: TenantRequest) {
    return this.repository.access(tenantContext(request));
  }
  @Get('roles')
  @RequirePermission('roles.read')
  @CollaborationRead(
    'Read default organization role mappings',
    roleCatalogSchema,
  )
  roles(@Req() request: TenantRequest) {
    return this.repository.roles(tenantContext(request));
  }
  @Get('members')
  @RequirePermission('members.read')
  @CollaborationRead(
    'Search and page workspace members',
    memberListSchema,
    true,
  )
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.members(
      tenantContext(request),
      validateInput(collaborationQuerySchema, query),
    );
  }
  @Patch('members/:membershipId')
  @RequirePermission('members.update')
  @CollaborationMutation(
    'Change an eligible member role, preserving an owner',
    memberRoleInputSchema,
  )
  changeRole(
    @Req() request: TenantRequest,
    @Param('membershipId') id: string,
    @Body() body: unknown,
  ) {
    return this.members.changeRole(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(memberRoleInputSchema, body).roleId,
    );
  }
  @Delete('members/:membershipId')
  @RequirePermission('members.remove')
  @CollaborationMutation(
    'Remove an eligible member, preserving an owner',
    emptyRequestSchema,
  )
  remove(
    @Req() request: TenantRequest,
    @Param('membershipId') id: string,
    @Body() body: unknown,
  ) {
    validateInput(emptyRequestSchema, body);
    return this.members.remove(
      collaborationScope(request),
      validateInput(z.uuid(), id),
    );
  }
}
