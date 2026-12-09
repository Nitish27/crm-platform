import type { INestApplication } from '@nestjs/common';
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
  const cookies = new AuthCookies(config);
  app.use(
    [
      '/api/v1/auth',
      '/api/v1/organizations',
      '/api/v1/invitations',
      '/api/v1/settings',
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
  app.enableCors({ origin: config.WEB_ORIGIN, credentials: true });
  app.useGlobalFilters(new ProblemFilter());
}
