import { encryptMail, decryptMail } from './mail-crypto.js';
describe('pending email encryption', () => {
  it('round-trips a payload while rejecting tampering or a different server key', () => {
    const secret = 'a'.repeat(64);
    const payload = {
      to: 'person@example.test',
      subject: 'Verify email',
      text: 'private-token-link',
    };
    const encrypted = encryptMail(secret, payload);
    expect(encrypted).not.toMatch(/person|private-token/);
    expect(decryptMail(secret, encrypted)).toEqual(payload);
    expect(encryptMail(secret, payload)).not.toBe(encrypted);
    expect(() => decryptMail('b'.repeat(64), encrypted)).toThrow();
    expect(() => decryptMail(secret, `${encrypted}x`)).toThrow();
  });
});
