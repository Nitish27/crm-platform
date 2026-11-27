import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import {
  emptyRequestSchema,
  optionalOnboardingStepSchema,
  workspaceHomeSchema,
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
  CollaborationRead,
  CollaborationMutation,
} from '../collaboration/collaboration-openapi.js';
import { HomeService } from './home.service.js';

@ApiTags('Workspace home')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@RequirePermission('organization.read')
@Controller('organizations/:organizationId')
export class HomeController {
  constructor(@Inject(HomeService) private readonly home: HomeService) {}
  @Get('home')
  @CollaborationRead(
    'Read real workspace counts, people and personalized setup progress',
    workspaceHomeSchema,
  )
  read(@Req() request: TenantRequest) {
    return this.home.read(tenantContext(request));
  }
  @Put('onboarding/:step')
  @CollaborationMutation(
    'Skip an optional setup step for this membership',
    emptyRequestSchema,
  )
  skip(
    @Req() request: TenantRequest,
    @Param('step') step: string,
    @Body() body: unknown,
  ) {
    validateInput(emptyRequestSchema, body);
    return this.home.dismiss(
      collaborationScope(request),
      validateInput(optionalOnboardingStepSchema, step),
      true,
    );
  }
  @Delete('onboarding/:step')
  @CollaborationMutation(
    'Restore an optional setup step for this membership',
    emptyRequestSchema,
  )
  restore(
    @Req() request: TenantRequest,
    @Param('step') step: string,
    @Body() body: unknown,
  ) {
    validateInput(emptyRequestSchema, body);
    return this.home.dismiss(
      collaborationScope(request),
      validateInput(optionalOnboardingStepSchema, step),
      false,
    );
  }
}
