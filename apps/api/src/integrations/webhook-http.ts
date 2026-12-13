import { Resolver } from 'node:dns/promises';
import { request as http } from 'node:http';
import { request as https } from 'node:https';
import { BlockList, isIP } from 'node:net';
import type { WebhookTarget } from './webhook-targets.js';

const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const)
  blocked.addSubnet(address, prefix);

export async function deliverWebhook(
  target: WebhookTarget,
  body: string,
  headers: Record<string, string>,
) {
  const url = new URL(target.url);
  const host = url.hostname;
  let address = host;
  if (!target.local && !isIP(host)) {
    const resolver = new Resolver({ timeout: 1500, tries: 1 });
    const addresses = await resolver.resolve4(host);
    address = addresses.find((candidate) => !blocked.check(candidate)) ?? '';
  }
  if (isIP(address) !== 4 || (!target.local && blocked.check(address)))
    throw new Error('Webhook endpoint is unavailable');
  return new Promise<boolean>((resolve, reject) => {
    const send = target.local ? http : https;
    const request = send(
      url,
      {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          'Content-Length': String(Buffer.byteLength(body)),
        },
        family: 4,
        lookup: (_hostname, _options, callback) => callback(null, address, 4),
        signal: AbortSignal.timeout(5_000),
      },
      (response) => {
        const status = response.statusCode ?? 0;
        response.destroy();
        resolve(status >= 200 && status < 300);
      },
    );
    request.on('error', reject);
    request.end(body);
  });
}
