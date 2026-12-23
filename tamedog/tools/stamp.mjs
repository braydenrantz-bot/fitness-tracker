// Run before every release:  node tools/stamp.mjs
// Prints the loading dog into index.html, where he shows before any script has
// arrived, and gives the offline worker a new version whenever any game file
// changes, so players get the new set.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dogHeadSVG } from '../src/ui/dog.js';

const root = new URL('../', import.meta.url);

/** The page with the current dog in it. */
export function page() {
  const now = readFileSync(new URL('index.html', root), 'utf8'); const dog = dogHeadSVG({ mood: 'still', goggles: 'down' }).replace(/\s*\n\s*/g, '').replace(/dog-skull-\d+/g, 'dog-skull-boot');
  return { now, want: now.replace(/(<span id="boot-dog">).*?(<\/span>)/s, (m, a, b) => a + dog + b) };
}

export function version() {
  const sw = readFileSync(new URL('sw.js', root), 'utf8'); const list = [...sw.slice(sw.indexOf('const FILES'), sw.indexOf('];')).matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './').sort();
  const hash = createHash('sha256').update(sw.replace(/const VERSION = '[^']*'/, '')); for (const f of list) hash.update(f).update(readFileSync(new URL(f, root)));
  return { now: /const VERSION = '([^']*)'/.exec(sw)[1], want: hash.digest('hex').slice(0, 10), sw };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = page(); if (html.now !== html.want) writeFileSync(new URL('index.html', root), html.want);
  const { now, want, sw } = version();
  if (now !== want) writeFileSync(new URL('sw.js', root), sw.replace(`const VERSION = '${now}'`, `const VERSION = '${want}'`));
  console.log(now === want ? `Already at ${want}` : `${now} -> ${want}`);
}
