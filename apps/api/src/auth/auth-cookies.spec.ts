import 'reflect-metadata';
import {
  Controller,
  Get,
  Post,
  Req,
  Res,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request, Response } from 'express';
import request from 'supertest';
import { AuthCookies } from './auth-cookies.js';
import { configureApp } from '../common/configure-app.js';
import { parseEnvironment } from '../config/environment.js';

const config = parseEnvironment({
  NODE_ENV: 'test',
  WEB_ORIGIN: 'http://localhost:5174',
  DATABASE_URL: 'postgresql://localhost/crm_test',
  REDIS_URL: 'redis://localhost',
  AUTH_SECRET: 'a'.repeat(64),
});
const cookies = new AuthCookies(config);
@Controller('auth')
class ProbeController {
  @Get('probe')
  read(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return { csrfToken: cookies.ensureCsrf(req, res) };
  }
  @Post('probe')
  write() {
    return { ok: true };
  }
}

describe('authentication mutation boundary', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProbeController],
    }).compile();
    app = module.createNestApplication({ bodyParser: false });
    configureApp(app, config);
    await app.init();
  });
  afterAll(async () => app?.close());

  it('requires Origin, JSON, and the session-bound token submitted separately from its cookie', async () => {
    const agent = request.agent(app.getHttpServer());
    const seed = await agent.get('/api/v1/auth/probe').expect(200);
    const token = seed.body.csrfToken as string;
    await agent.post('/api/v1/auth/probe').send({}).expect(403);
    await agent
      .post('/api/v1/auth/probe')
      .set('Origin', config.WEB_ORIGIN)
      .send({})
      .expect(403);
    await agent
      .post('/api/v1/auth/probe')
      .set('Origin', 'https://attacker.test')
      .set('X-CSRF-Token', token)
      .send({})
      .expect(403);
    await agent
      .post('/api/v1/auth/probe')
      .set('Origin', config.WEB_ORIGIN)
      .set('X-CSRF-Token', token)
      .type('form')
      .send('test=value')
      .expect(403);
    await agent
      .post('/api/v1/auth/probe')
      .set('Origin', config.WEB_ORIGIN)
      .set('X-CSRF-Token', `${token}x`)
      .send({})
      .expect(403);
    await agent
      .post('/api/v1/auth/probe')
      .set('Origin', config.WEB_ORIGIN)
      .set('X-CSRF-Token', token)
      .send({})
      .expect(201);
    expect(seed.headers['cache-control']).toContain('no-store');
    const setCookie = String(seed.headers['set-cookie']?.[0]);
    expect(setCookie).toMatch(/HttpOnly.*SameSite=Lax/);
    expect(setCookie).not.toContain('Domain=');
  });
});
