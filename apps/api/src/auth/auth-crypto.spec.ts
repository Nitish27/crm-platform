import { generateToken, hashToken } from './auth-crypto.js';
describe('opaque account tokens', () => {
  it('creates independent 256-bit values and stable one-way storage digests', () => {
    const token = generateToken();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(generateToken()).not.toBe(token);
    expect(hashToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(hashToken(token)).not.toBe(token);
    expect(hashToken(token)).toBe(hashToken(token));
  });
});
