// Gives the offline worker a new version whenever any game file changes, so
// players get the new set. Run before every release:  node tools/stamp.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

export function version() {
  const sw = readFileSync(new URL('sw.js', root), 'utf8'); const list = [...sw.slice(sw.indexOf('const FILES'), sw.indexOf('];')).matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './').sort();
  const hash = createHash('sha256').update(sw.replace(/const VERSION = '[^']*'/, '')); for (const f of list) hash.update(f).update(readFileSync(new URL(f, root)));
  return { now: /const VERSION = '([^']*)'/.exec(sw)[1], want: hash.digest('hex').slice(0, 10), sw };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { now, want, sw } = version();
  if (now !== want) writeFileSync(new URL('sw.js', root), sw.replace(`const VERSION = '${now}'`, `const VERSION = '${want}'`));
  console.log(now === want ? `Already at ${want}` : `${now} -> ${want}`);
}
