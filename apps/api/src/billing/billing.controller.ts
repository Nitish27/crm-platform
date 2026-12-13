import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
  billingCommandSchema,
  billingInvoicesSchema,
  billingLinkSchema,
  billingViewSchema,
  checkoutInputSchema,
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
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import {
  TenantGuard,
  tenantContext,
  type TenantRequest,
} from '../organizations/tenant.guard.js';
import { BillingService } from './billing.service.js';
import { planError } from './entitlements.js';
import { readStripeEvent } from './stripe-events.js';
import { StripeProvider } from './stripe-provider.js';

@ApiTags('Workspace billing')
@ApiCookieAuth()
@UseGuards(SessionGuard, TenantGuard, PermissionGuard)
@Controller('organizations/:organizationId/billing')
export class BillingController {
  constructor(
    @Inject(BillingService) private readonly billing: BillingService,
  ) {}

  @Get()
  @PassiveSession()
  @RequirePermission('billing.read')
  @CollaborationRead('Read workspace plan and usage', billingViewSchema)
  summary(@Req() request: TenantRequest) {
    return this.billing.summary(tenantContext(request));
  }

  @Get('invoices')
  @RequirePermission('billing.read')
  @CollaborationRead('Read recent workspace invoices', billingInvoicesSchema)
  invoices(@Req() request: TenantRequest) {
    return this.billing.invoices(tenantContext(request));
  }

  @Post('checkout')
  @HttpCode(200)
  @RequirePermission('billing.manage')
  @CollaborationMutation(
    'Open Stripe Checkout',
    checkoutInputSchema,
    200,
    billingLinkSchema,
  )
  checkout(@Req() request: TenantRequest, @Body() body: unknown) {
    const { cycle } = validateInput(checkoutInputSchema, body);
    return this.billing.checkout(collaborationScope(request), cycle);
  }

  @Post('portal')
  @HttpCode(200)
  @RequirePermission('billing.manage')
  @CollaborationMutation(
    'Open the Stripe billing portal',
    billingCommandSchema,
    200,
    billingLinkSchema,
  )
  portal(@Req() request: TenantRequest, @Body() body: unknown) {
    validateInput(billingCommandSchema, body);
    return this.billing.portal(collaborationScope(request));
  }

  @Post('sync')
  @HttpCode(200)
  @RequirePermission('billing.manage')
  @CollaborationMutation(
    'Refresh subscription status from Stripe',
    billingCommandSchema,
  )
  sync(@Req() request: TenantRequest, @Body() body: unknown) {
    validateInput(billingCommandSchema, body);
    return this.billing.sync(collaborationScope(request));
  }
}

@ApiTags('Payment provider')
@Controller('payments/stripe')
export class StripeWebhookController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(StripeProvider) private readonly stripe: StripeProvider,
  ) {}

  @Post('webhook')
  @HttpCode(200)
  @ApiOperation({ summary: 'Receive a signed Stripe subscription event' })
  @ApiHeader({ name: 'Stripe-Signature', required: true })
  async webhook(
    @Req() request: Request,
    @Headers('stripe-signature') signature?: string,
  ) {
    if (!this.config.STRIPE_WEBHOOK_SECRET || this.stripe.mode === 'DISABLED')
      throw planError(
        'PAYMENTS_UNAVAILABLE',
        503,
        'The payment event endpoint is unavailable.',
      );
    const event = readStripeEvent(
      request.body,
      signature,
      this.config.STRIPE_WEBHOOK_SECRET,
      this.stripe.mode === 'LIVE',
    );
    if (event) await this.billing.paymentEvent(event);
    return { ok: true as const };
  }
}
