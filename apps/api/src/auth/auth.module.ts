import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { MailModule } from '../mail/mail.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthCookies } from './auth-cookies.js';
import { RateLimiter } from './rate-limit.js';
import { AccountTokenService } from './account-token.service.js';
import { SessionService } from './session.service.js';
import { SessionGuard } from './session.guard.js';
@Module({
  imports: [InfrastructureModule, MailModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthCookies,
    RateLimiter,
    AccountTokenService,
    SessionService,
    SessionGuard,
  ],
  exports: [SessionService, SessionGuard, AuthCookies, RateLimiter],
})
export class AuthModule {}
