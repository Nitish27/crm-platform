import { createCsrfToken, verifyCsrfToken } from './csrf.js';

describe('session-bound CSRF signatures', () => {
  it('accepts its session and rejects substitution, tampering, and malformed tokens', () => {
    const secret = 'a'.repeat(64);
    const token = createCsrfToken(secret, 'session-a');
    expect(verifyCsrfToken(secret, 'session-a', token)).toBe(true);
    expect(verifyCsrfToken(secret, 'session-b', token)).toBe(false);
    expect(verifyCsrfToken(secret, 'session-a', `${token}x`)).toBe(false);
    expect(verifyCsrfToken(secret, 'session-a', '')).toBe(false);
    expect(verifyCsrfToken('b'.repeat(64), 'session-a', token)).toBe(false);
  });
});
