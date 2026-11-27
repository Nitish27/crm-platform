import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  collaborationQuerySchema,
  emptyRequestSchema,
  teamInputSchema,
  teamListSchema,
  teamMemberListSchema,
  teamResultSchema,
} from '@crm/contracts';
import { SessionGuard } from '../auth/session.guard.js';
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
import { collaborationScope } from './members.controller.js';
import {
  CollaborationMutation,
  CollaborationRead,
} from './collaboration-openapi.js';
import { TeamsRepository } from './teams.repository.js';
import { TeamsService } from './teams.service.js';

@ApiTags('Workspace teams')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/teams')
export class TeamsController {
  constructor(
    @Inject(TeamsRepository) private readonly repository: TeamsRepository,
    @Inject(TeamsService) private readonly teams: TeamsService,
  ) {}
  @Get()
  @RequirePermission('teams.read')
  @CollaborationRead('Search and page workspace teams', teamListSchema, true)
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.list(
      tenantContext(request),
      validateInput(collaborationQuerySchema, query),
    );
  }
  @Get(':teamId')
  @RequirePermission('teams.read')
  @CollaborationRead(
    'Read a workspace team and actual member count',
    teamResultSchema,
  )
  detail(@Req() request: TenantRequest, @Param('teamId') id: string) {
    return this.repository.detail(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }
  @Get(':teamId/members')
  @RequirePermission('teams.read')
  @CollaborationRead(
    'Search and page a team’s existing workspace members',
    teamMemberListSchema,
    true,
  )
  members(
    @Req() request: TenantRequest,
    @Param('teamId') id: string,
    @Query() query: unknown,
  ) {
    return this.repository.members(
      tenantContext(request),
      validateInput(z.uuid(), id),
      validateInput(collaborationQuerySchema, query),
    );
  }
  @Post()
  @RequirePermission('teams.create')
  @CollaborationMutation(
    'Create a workspace team',
    teamInputSchema,
    201,
    teamResultSchema,
  )
  create(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.teams.create(
      collaborationScope(request),
      validateInput(teamInputSchema, body),
    );
  }
  @Patch(':teamId')
  @RequirePermission('teams.update')
  @CollaborationMutation(
    'Edit a workspace team',
    teamInputSchema,
    200,
    teamResultSchema,
  )
  update(
    @Req() request: TenantRequest,
    @Param('teamId') id: string,
    @Body() body: unknown,
  ) {
    return this.teams.update(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(teamInputSchema, body),
    );
  }
  @Delete(':teamId')
  @RequirePermission('teams.delete')
  @CollaborationMutation(
    'Delete a team and its team assignments',
    emptyRequestSchema,
  )
  remove(
    @Req() request: TenantRequest,
    @Param('teamId') id: string,
    @Body() body: unknown,
  ) {
    validateInput(emptyRequestSchema, body);
    return this.teams.remove(
      collaborationScope(request),
      validateInput(z.uuid(), id),
    );
  }
  @Put(':teamId/members/:membershipId')
  @RequirePermission('teams.update')
  @CollaborationMutation(
    'Add an existing workspace membership to a team',
    emptyRequestSchema,
  )
  addMember(
    @Req() request: TenantRequest,
    @Param('teamId') id: string,
    @Param('membershipId') membershipId: string,
    @Body() body: unknown,
  ) {
    validateInput(emptyRequestSchema, body);
    return this.teams.member(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(z.uuid(), membershipId),
      true,
    );
  }
  @Delete(':teamId/members/:membershipId')
  @RequirePermission('teams.update')
  @CollaborationMutation(
    'Remove a team assignment while retaining workspace membership',
    emptyRequestSchema,
  )
  removeMember(
    @Req() request: TenantRequest,
    @Param('teamId') id: string,
    @Param('membershipId') membershipId: string,
    @Body() body: unknown,
  ) {
    validateInput(emptyRequestSchema, body);
    return this.teams.member(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(z.uuid(), membershipId),
      false,
    );
  }
}
