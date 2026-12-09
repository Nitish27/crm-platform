import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

function signature(secret: string, session: string, nonce: string): string {
  return createHmac('sha256', Buffer.from(secret, 'hex'))
    .update(JSON.stringify(['crm:csrf:v1', session, nonce]))
    .digest('hex');
}

export function createCsrfToken(secret: string, session: string): string {
  const nonce = randomBytes(32).toString('hex');
  return `${nonce}.${signature(secret, session, nonce)}`;
}

export function verifyCsrfToken(
  secret: string,
  session: string,
  token: string,
): boolean {
  if (!/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token)) return false;
  const [nonce, digest] = token.split('.');
  if (!nonce || !digest) return false;
  return timingSafeEqual(
    Buffer.from(digest, 'hex'),
    Buffer.from(signature(secret, session, nonce), 'hex'),
  );
}
