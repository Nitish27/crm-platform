import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { SessionService, type SessionContext } from './session.service.js';
import { AuthCookies } from './auth-cookies.js';
import { AuthError } from './auth-error.js';

export type AccountRequest = Request & { auth?: SessionContext };
export function accountContext(request: AccountRequest): SessionContext {
  if (!request.auth) throw new AuthError('AUTH_REQUIRED');
  return request.auth;
}
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AuthCookies) private readonly cookies: AuthCookies,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AccountRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const session = await this.sessions.resolve(
      this.cookies.sessionToken(request),
      request.method !== 'GET',
    );
    if (!session) {
      this.cookies.clearSession(response);
      this.cookies.rotateCsrf(response);
      throw new AuthError('AUTH_REQUIRED');
    }
    request.auth = session;
    return true;
  }
}
