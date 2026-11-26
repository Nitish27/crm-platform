import { hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('uses salted Argon2id and rejects incorrect passwords', async () => {
    const password = 'a long, memorable passphrase';
    const hash = await hashPassword(password);
    expect(hash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
    expect(hash).not.toContain(password);
    expect(await verifyPassword(hash, password)).toBe(true);
    expect(await verifyPassword(hash, 'incorrect passphrase')).toBe(false);
    expect(await hashPassword(password)).not.toBe(hash);
  });
});
