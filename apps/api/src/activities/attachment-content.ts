import {
  MAX_ATTACHMENT_BYTES,
  isPlainActivityText,
  type CrmErrorCode,
} from '@crm/contracts';
import { SafeProblem } from '../common/safe-problem.js';

const signatures: Record<string, Buffer> = {
  pdf: Buffer.from('%PDF-'),
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: Buffer.from([0xff, 0xd8, 0xff]),
};
signatures.jpeg = signatures.jpg!;

function isText(content: Buffer) {
  try {
    return isPlainActivityText(
      new TextDecoder('utf-8', { fatal: true }).decode(content),
    );
  } catch {
    return false;
  }
}

export function attachmentContent(name: string, base64: string) {
  const content = Buffer.from(base64, 'base64');
  const extension = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  const signature = signatures[extension];
  const validType =
    extension === 'txt'
      ? isText(content)
      : Boolean(
          signature && content.subarray(0, signature.length).equals(signature),
        );
  if (
    !content.length ||
    content.length > MAX_ATTACHMENT_BYTES ||
    content.toString('base64') !== base64 ||
    !validType
  )
    throw new SafeProblem<CrmErrorCode>(
      'ATTACHMENT_INVALID',
      400,
      'Choose a supported file with matching content up to 1 MiB.',
    );
  return content;
}
