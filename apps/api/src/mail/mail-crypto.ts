import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import { z } from 'zod';

const mailSchema = z.strictObject({
  to: z.email(),
  subject: z.string().min(1).max(200),
  text: z.string().min(1).max(12000),
});
export type MailPayload = z.infer<typeof mailSchema>;
function key(secret: string): Buffer {
  return Buffer.from(
    hkdfSync(
      'sha256',
      Buffer.from(secret, 'hex'),
      Buffer.alloc(0),
      'crm:mail:v1',
      32,
    ),
  );
}
export function encryptMail(secret: string, payload: MailPayload): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(secret), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(mailSchema.parse(payload)), 'utf8'),
    cipher.final(),
  ]);
  return `${iv.toString('hex')}.${cipher.getAuthTag().toString('hex')}.${encrypted.toString('hex')}`;
}
export function decryptMail(secret: string, encrypted: string): MailPayload {
  if (!/^[a-f0-9]{24}\.[a-f0-9]{32}\.(?:[a-f0-9]{2})+$/.test(encrypted))
    throw new Error('Invalid encrypted mail');
  const [iv, tag, content] = encrypted.split('.');
  if (!iv || !tag || !content) throw new Error('Invalid encrypted mail');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    key(secret),
    Buffer.from(iv, 'hex'),
  );
  decipher.setAuthTag(Buffer.from(tag, 'hex'));
  return mailSchema.parse(
    JSON.parse(
      Buffer.concat([
        decipher.update(Buffer.from(content, 'hex')),
        decipher.final(),
      ]).toString('utf8'),
    ),
  );
}
