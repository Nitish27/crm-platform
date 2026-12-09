import {
  BadRequestException,
  PayloadTooLargeException,
  type INestApplication,
} from '@nestjs/common';
import { MAX_ATTACHMENT_BASE64 } from '@crm/contracts';
import express from 'express';
import { AuthError } from '../auth/auth-error.js';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import type { Request, Response, NextFunction } from 'express';
import type { AppConfig } from '../config/environment.js';
import { ProblemFilter } from './problem.filter.js';
import { AuthCookies } from '../auth/auth-cookies.js';

export function configureApp(app: INestApplication, config: AppConfig): void {
  app.setGlobalPrefix('api/v1');
  app.use(helmet({ referrerPolicy: { policy: 'no-referrer' } }));
  app.use(cookieParser());
  app.use(
    '/api/v1/payments/stripe/webhook',
    express.raw({
      type: 'application/json',
      limit: '256kb',
      inflate: false,
    }),
  );
  const cookies = new AuthCookies(config);
  app.use(
    [
      '/api/v1/auth',
      '/api/v1/organizations',
      '/api/v1/invitations',
      '/api/v1/settings',
      '/api/v1/platform',
    ],
    (request: Request, response: Response, next: NextFunction) => {
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('Pragma', 'no-cache');
      response.vary('Cookie');
      try {
        if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method))
          cookies.protect(request);
        next();
      } catch (error) {
        next(error);
      }
    },
  );
  const parseAttachment = express.json({
    limit: MAX_ATTACHMENT_BASE64 + 4096,
    inflate: false,
  });
  const uploadPath = /^\/api\/v1\/organizations\/[^/]+\/activities\/files\/?$/i;
  app.use((request: Request, response: Response, next: NextFunction) => {
    if (request.method !== 'POST' || !uploadPath.test(request.path)) {
      next();
      return;
    }
    if (!cookies.sessionToken(request)) {
      next(new AuthError('AUTH_REQUIRED'));
      return;
    }
    parseAttachment(request, response, (error?: { status?: number }) => {
      if (!error) next();
      else if (error.status === 413) next(new PayloadTooLargeException());
      else next(new BadRequestException());
    });
  });
  app.enableCors({ origin: config.WEB_ORIGIN, credentials: true });
  app.useGlobalFilters(new ProblemFilter());
}
