import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { HealthModule } from '../src/health/health.module.js';
import { DatabaseService } from '../src/infrastructure/database.service.js';
import { RedisService } from '../src/infrastructure/redis.service.js';
import { APP_CONFIG } from '../src/config/environment.js';

describe('health HTTP boundary', () => {
  let app: INestApplication;
  let databaseAvailable = true;
  let redisAvailable = true;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [HealthModule] })
      .overrideProvider(APP_CONFIG)
      .useValue({ NODE_ENV: 'test' })
      .overrideProvider(DatabaseService)
      .useValue({
        check: async () => {
          if (!databaseAvailable)
            throw new Error('postgresql://private:secret@database');
          return true;
        },
      })
      .overrideProvider(RedisService)
      .useValue({ check: async () => redisAvailable })
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => {
    databaseAvailable = true;
    redisAvailable = true;
  });

  it('serves liveness independently of infrastructure', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .expect(200);
    expect(response.body).toEqual({
      status: 'ok',
      timestamp: expect.any(String),
    });
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
  });

  it('returns 503 and safe dependency states when the database fails', async () => {
    databaseAvailable = false;
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(503);
    expect(response.body).toEqual({
      status: 'degraded',
      timestamp: expect.any(String),
      dependencies: { database: 'down', redis: 'up' },
    });
    expect(JSON.stringify(response.body)).not.toContain('secret');
    await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
  });

  it('reports ready only when both dependencies are available', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200);
    expect(response.body.dependencies).toEqual({ database: 'up', redis: 'up' });
    expect(response.body.status).toBe('ok');
  });

  it('does not report ready when Redis returns a negative check', async () => {
    redisAvailable = false;
    const response = await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(503);
    expect(response.body.dependencies).toEqual({
      database: 'up',
      redis: 'down',
    });
  });
});
