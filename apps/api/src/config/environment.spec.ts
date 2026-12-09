import { parseEnvironment } from './environment.js';

const input = {
  NODE_ENV: 'test',
  WEB_ORIGIN: 'http://localhost:5174',
  DATABASE_URL: 'postgresql://localhost/crm_test',
  REDIS_URL: 'redis://localhost',
  AUTH_SECRET: 'a'.repeat(64),
};
describe('authentication configuration', () => {
  it('rejects missing secrets and insecure production configuration without exposing values', () => {
    expect(() =>
      parseEnvironment({ ...input, AUTH_SECRET: undefined }),
    ).toThrow('AUTH_SECRET');
    expect(() =>
      parseEnvironment({ ...input, NODE_ENV: 'production' }),
    ).toThrow('WEB_ORIGIN');
    expect(() =>
      parseEnvironment({ ...input, SMTP_PASSWORD: 'private-password' }),
    ).toThrow('SMTP_USER');
    expect(() =>
      parseEnvironment({ ...input, SMTP_PASSWORD: 'private-password' }),
    ).not.toThrow('private-password');
  });
});
