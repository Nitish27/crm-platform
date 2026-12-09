import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  registrationSchema,
  loginSchema,
  verificationSchema,
  reauthenticationSchema,
  emptyRequestSchema,
  emailRequestSchema,
  passwordResetSchema,
  authSessionSchema,
  sessionListSchema,
} from '@crm/contracts';
import { z } from 'zod';
import { AuthService } from './auth.service.js';
import { AuthCookies } from './auth-cookies.js';
import { RateLimiter } from './rate-limit.js';
import { validateInput } from './auth-validation.js';
import { AccountTokenService } from './account-token.service.js';
import { SessionService } from './session.service.js';
import { AuthMutation, apiSchema } from './auth-openapi.js';
import {
  SessionGuard,
  accountContext,
  type AccountRequest,
} from './session.guard.js';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AuthCookies) private readonly cookies: AuthCookies,
    @Inject(RateLimiter) private readonly rate: RateLimiter,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AccountTokenService) private readonly tokens: AccountTokenService,
  ) {}
  @Get('session')
  @ApiOperation({
    summary:
      'Resolve the current account and obtain CSRF proof; anonymous callers receive a null user.',
  })
  @ApiOkResponse({ schema: apiSchema(authSessionSchema) })
  async session(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = this.cookies.sessionToken(req);
    const context = await this.sessions.resolve(token);
    const csrfToken =
      !context && token
        ? (this.cookies.clearSession(res), this.cookies.rotateCsrf(res))
        : this.cookies.ensureCsrf(req, res);
    return {
      user: context?.user ?? null,
      session: context
        ? { id: context.id, expiresAt: context.expiresAt.toISOString() }
        : null,
      csrfToken,
    };
  }
  @Post('register')
  @AuthMutation(
    'Request registration and verification email. The acknowledgement does not disclose account existence.',
    registrationSchema,
    202,
  )
  @HttpCode(202)
  async register(@Body() body: unknown, @Req() req: Request) {
    const input = validateInput(registrationSchema, body);
    await this.rate.enforce('register', req.ip ?? 'unknown', input.email);
    await this.auth.register(input);
    return { ok: true };
  }
  @Post('login')
  @AuthMutation(
    'Sign in with verified email and rotate the browser session.',
    loginSchema,
    200,
    authSessionSchema,
  )
  @HttpCode(200)
  async login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = validateInput(loginSchema, body);
    await this.rate.enforce('login', req.ip ?? 'unknown', input.email);
    const { token, context } = await this.auth.login(
      input,
      this.cookies.sessionToken(req),
      req.get('User-Agent') ?? '',
    );
    this.cookies.setSession(res, token);
    return {
      user: context.user,
      session: { id: context.id, expiresAt: context.expiresAt.toISOString() },
      csrfToken: this.cookies.rotateCsrf(res, token),
    };
  }
  @Post('verify-email')
  @AuthMutation(
    'Confirm a single-use email link. This operation does not sign in.',
    verificationSchema,
  )
  @HttpCode(200)
  async verify(@Body() body: unknown, @Req() req: Request) {
    const input = validateInput(verificationSchema, body);
    await this.rate.enforce('verify', req.ip ?? 'unknown');
    await this.tokens.confirm(input.token);
    return { ok: true };
  }
  @Get('sessions')
  @ApiCookieAuth()
  @ApiOkResponse({ schema: apiSchema(sessionListSchema) })
  @UseGuards(SessionGuard)
  async list(@Req() req: AccountRequest) {
    return { sessions: await this.sessions.list(accountContext(req)) };
  }

  @Post('logout')
  @AuthMutation(
    'Revoke the current browser session and clear its cookie.',
    emptyRequestSchema,
  )
  @HttpCode(200)
  async logout(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    validateInput(emptyRequestSchema, body);
    await this.sessions.end(this.cookies.sessionToken(req));
    this.cookies.clearSession(res);
    this.cookies.rotateCsrf(res);
    return { ok: true };
  }
  @Delete('sessions/:id')
  @ApiCookieAuth()
  @AuthMutation(
    'Revoke one session owned by the authenticated account.',
    emptyRequestSchema,
  )
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async revoke(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: AccountRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    validateInput(emptyRequestSchema, body);
    const sessionId = validateInput(z.uuid(), id);
    const context = accountContext(req);
    await this.sessions.revoke(context, sessionId);
    if (sessionId === context.id) {
      this.cookies.clearSession(res);
      this.cookies.rotateCsrf(res);
    }
    return { ok: true };
  }
  @Post('sessions/revoke-others')
  @ApiCookieAuth()
  @AuthMutation(
    'Confirm the current password and revoke every other session.',
    reauthenticationSchema,
  )
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async revokeOthers(@Body() body: unknown, @Req() req: AccountRequest) {
    const input = validateInput(reauthenticationSchema, body);
    const context = accountContext(req);
    await this.rate.enforce(
      'reauthenticate',
      req.ip ?? 'unknown',
      context.user.email,
    );
    await this.sessions.revokeOthers(context, input.password);
    return { ok: true };
  }
  @Post('resend-verification')
  @AuthMutation(
    'Request a replacement verification email without disclosing account existence.',
    emailRequestSchema,
    202,
  )
  @HttpCode(202)
  async resend(@Body() body: unknown, @Req() req: Request) {
    const input = validateInput(emailRequestSchema, body);
    await this.rate.enforce('resend', req.ip ?? 'unknown', input.email);
    await this.auth.requestLink(input.email, 'verify');
    return { ok: true };
  }
  @Post('forgot-password')
  @AuthMutation(
    'Request password recovery without disclosing account existence.',
    emailRequestSchema,
    202,
  )
  @HttpCode(202)
  async forgot(@Body() body: unknown, @Req() req: Request) {
    const input = validateInput(emailRequestSchema, body);
    await this.rate.enforce('forgot', req.ip ?? 'unknown', input.email);
    await this.auth.requestLink(input.email, 'reset');
    return { ok: true };
  }
  @Post('reset-password')
  @AuthMutation(
    'Consume a reset link, update the password, and revoke every session. A fresh sign-in is required.',
    passwordResetSchema,
  )
  @HttpCode(200)
  async reset(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const input = validateInput(passwordResetSchema, body);
    await this.rate.enforce('reset', req.ip ?? 'unknown');
    await this.tokens.reset(input.token, input.password);
    this.cookies.clearSession(res);
    this.cookies.rotateCsrf(res);
    return { ok: true };
  }
}
