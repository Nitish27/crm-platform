import {
  Body,
  Controller,
  Get,
  Inject,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  DEAL_CURRENCIES,
  salesReportQuerySchema,
  salesReportSchema,
  salesTargetInputSchema,
  salesTargetResultSchema,
} from '@crm/contracts';
import { validateInput } from '../auth/auth-validation.js';
import { SessionGuard } from '../auth/session.guard.js';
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
import { SalesService } from './sales.service.js';

@ApiTags('Sales intelligence')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/sales')
export class SalesController {
  constructor(@Inject(SalesService) private readonly service: SalesService) {}

  @Get('report')
  @RequirePermission('sales.read')
  @ApiQuery({ name: 'month', type: String, example: '2027-01' })
  @ApiQuery({ name: 'currency', enum: DEAL_CURRENCIES })
  @CollaborationRead(
    'Read the workspace monthly sales report',
    salesReportSchema,
  )
  report(@Req() request: TenantRequest, @Query() query: unknown) {
    return this.service.report(
      tenantContext(request),
      validateInput(salesReportQuerySchema, query),
    );
  }

  @Put('target')
  @RequirePermission('sales.targets.manage')
  @CollaborationMutation(
    'Save a monthly workspace sales target',
    salesTargetInputSchema,
    200,
    salesTargetResultSchema,
  )
  updateTarget(@Req() request: TenantRequest, @Body() body: unknown) {
    return this.service.updateTarget(
      collaborationScope(request),
      validateInput(salesTargetInputSchema, body),
    );
  }
}
