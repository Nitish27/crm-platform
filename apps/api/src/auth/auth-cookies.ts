import { Inject, Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config/environment.js';
import { createCsrfToken, verifyCsrfToken } from './csrf.js';
import { AuthError } from './auth-error.js';

export const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000;
export const SESSION_IDLE_MS = 30 * 60 * 1000;

@Injectable()
export class AuthCookies {
  readonly sessionName: string;
  readonly csrfName: string;
  private readonly options: CookieOptions;
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    const production = config.NODE_ENV === 'production';
    this.sessionName = production ? '__Host-crm_session' : 'crm_session';
    this.csrfName = production ? '__Host-crm_csrf' : 'crm_csrf';
    this.options = {
      httpOnly: true,
      secure: production,
      sameSite: 'lax',
      path: '/',
    };
  }

  private read(request: Request, name: string): string {
    const value: unknown = request.cookies?.[name];
    return typeof value === 'string' ? value : '';
  }

  sessionToken(request: Request): string {
    const token = this.read(request, this.sessionName);
    return /^[a-f0-9]{64}$/.test(token) ? token : '';
  }

  ensureCsrf(request: Request, response: Response): string {
    const session = this.sessionToken(request);
    const existing = this.read(request, this.csrfName);
    if (verifyCsrfToken(this.config.AUTH_SECRET, session, existing))
      return existing;
    return this.rotateCsrf(response, session);
  }

  rotateCsrf(response: Response, session = ''): string {
    const token = createCsrfToken(this.config.AUTH_SECRET, session);
    response.cookie(this.csrfName, token, {
      ...this.options,
      maxAge: SESSION_LIFETIME_MS,
    });
    return token;
  }

  setSession(response: Response, token: string): void {
    response.cookie(this.sessionName, token, {
      ...this.options,
      maxAge: SESSION_LIFETIME_MS,
    });
  }

  clearSession(response: Response): void {
    response.clearCookie(this.sessionName, this.options);
  }

  protect(request: Request): void {
    const header = request.get('X-CSRF-Token');
    if (
      request.get('Origin') !== this.config.WEB_ORIGIN ||
      request.get('Sec-Fetch-Site') === 'cross-site' ||
      !request.is('application/json') ||
      !header ||
      header !== this.read(request, this.csrfName) ||
      !verifyCsrfToken(
        this.config.AUTH_SECRET,
        this.sessionToken(request),
        header,
      )
    )
      throw new AuthError('CSRF_FAILED');
  }
}
