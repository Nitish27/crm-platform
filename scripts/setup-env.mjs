import { readFile, writeFile, access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const target = new URL('../.env', import.meta.url);
let exists = true;
try {
  await access(target);
} catch {
  exists = false;
}
let content = await readFile(
  exists ? target : new URL('../.env.example', import.meta.url),
  'utf8',
);
if (!/^AUTH_SECRET=[a-f0-9]{64}$/m.test(content)) {
  if (
    /^AUTH_SECRET=.+$/m.test(content) &&
    !content.includes('AUTH_SECRET=generate-with-pnpm-env-setup')
  )
    throw new Error(
      'Existing AUTH_SECRET is invalid; correct it without exposing its value.',
    );
  content = content.replace(/^AUTH_SECRET=.*\n?/m, '');
  content += `\nAUTH_SECRET=${randomBytes(32).toString('hex')}\n`;
  await writeFile(target, content, { mode: 0o600 });
} else if (!exists) await writeFile(target, content, { mode: 0o600 });
process.stdout.write(
  'Project environment is ready. Existing values were preserved.\n',
);
