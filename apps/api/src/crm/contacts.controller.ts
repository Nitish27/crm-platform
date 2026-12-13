import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  contactInputSchema,
  contactListSchema,
  contactResultSchema,
  contactUpdateSchema,
  contactQuerySchema,
  crmRevisionInputSchema,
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
import { collaborationScope } from '../collaboration/members.controller.js';
import {
  CollaborationMutation,
  CollaborationRead,
} from '../collaboration/collaboration-openapi.js';
import { ContactsRepository } from './contacts.repository.js';
import { ContactsService } from './contacts.service.js';

@ApiTags('CRM contacts')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/contacts')
export class ContactsController {
  constructor(
    @Inject(ContactsRepository) private readonly repository: ContactsRepository,
    @Inject(ContactsService) private readonly service: ContactsService,
  ) {}
  @Get()
  @ApiQuery({ name: 'owner', required: false, enum: ['mine', 'unassigned'] })
  @RequirePermission('contacts.read')
  @CollaborationRead(
    'Search and page workspace contacts',
    contactListSchema,
    true,
  )
  @ApiQuery({ name: 'companyId', required: false, type: String })
  list(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.repository.list(
      tenantContext(request),
      validateInput(contactQuerySchema, query),
    );
  }
  @Get(':id')
  @RequirePermission('contacts.read')
  @CollaborationRead('Read a workspace contact', contactResultSchema)
  detail(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.repository.detail(
      tenantContext(request),
      validateInput(z.uuid(), id),
    );
  }
  @Post()
  @RequirePermission('contacts.create')
  @CollaborationMutation(
    'Create a workspace contact',
    contactInputSchema,
    201,
    contactResultSchema,
  )
  create(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.create(
      collaborationScope(request),
      validateInput(contactInputSchema, body),
    );
  }
  @Patch(':id')
  @RequirePermission('contacts.update')
  @CollaborationMutation(
    'Update a workspace contact',
    contactUpdateSchema,
    200,
    contactResultSchema,
  )
  update(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.update(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(contactUpdateSchema, body),
    );
  }
  @Delete(':id')
  @RequirePermission('contacts.delete')
  @CollaborationMutation('Delete a workspace contact', crmRevisionInputSchema)
  remove(
    @Req() request: TenantRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.service.remove(
      collaborationScope(request),
      validateInput(z.uuid(), id),
      validateInput(crmRevisionInputSchema, body).revision,
    );
  }
}
