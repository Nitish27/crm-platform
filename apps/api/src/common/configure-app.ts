import {
  BadRequestException,
  PayloadTooLargeException,
  RequestMethod,
  type INestApplication,
} from '@nestjs/common';
import {
  MAX_ATTACHMENT_BASE64,
  MAX_MEETING_AUDIO_BASE64,
} from '@crm/contracts';
import express from 'express';
import { AuthError } from '../auth/auth-error.js';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import type { Request, Response, NextFunction } from 'express';
import type { AppConfig } from '../config/environment.js';
import { ProblemFilter } from './problem.filter.js';
import { AuthCookies } from '../auth/auth-cookies.js';
import { mcpMetadataPath } from '../mcp/mcp-oauth.js';

export function configureApp(app: INestApplication, config: AppConfig): void {
  app.setGlobalPrefix('api/v1', {
    exclude: [{ path: mcpMetadataPath, method: RequestMethod.GET }],
  });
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
  const parseMcp = express.json({ limit: '32kb', inflate: false });
  app.use(
    '/api/v1/mcp',
    (request: Request, response: Response, next: NextFunction) =>
      parseMcp(request, response, next),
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
  const parseAudio = express.json({
    limit: MAX_MEETING_AUDIO_BASE64 + 4096,
    inflate: false,
  });
  const audioPath =
    /^\/api\/v1\/organizations\/[^/]+\/integrations\/meetings\/[^/]+\/recap\/transcribe\/?$/i;
  app.use((request: Request, response: Response, next: NextFunction) => {
    const parseUpload = audioPath.test(request.path)
      ? parseAudio
      : uploadPath.test(request.path)
        ? parseAttachment
        : null;
    if (request.method !== 'POST' || !parseUpload) {
      next();
      return;
    }
    if (!cookies.sessionToken(request)) {
      next(new AuthError('AUTH_REQUIRED'));
      return;
    }
    parseUpload(request, response, (error?: { status?: number }) => {
      if (!error) next();
      else if (error.status === 413) next(new PayloadTooLargeException());
      else next(new BadRequestException());
    });
  });
  app.enableCors({ origin: config.WEB_ORIGIN, credentials: true });
  app.useGlobalFilters(new ProblemFilter());
}
