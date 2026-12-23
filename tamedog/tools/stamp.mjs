// Run before every release:  node tools/stamp.mjs
// Prints the dog into index.html, where he shows before any script has arrived,
// and into the page for lost visitors, which has no script at all. Then gives the
// offline worker a new version if any game file changed, so players get the new
// set. The host's rules count too: a kept page keeps the rules it came with.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dogHeadSVG } from '../src/ui/dog.js';

const root = new URL('../', import.meta.url);

/** The pages that have the dog in them, as they are and as they should be. */
export const PAGES = { 'index.html': { mood: 'still', goggles: 'down' }, '404.html': { mood: 'wince', goggles: 'up' } };
export function page(file = 'index.html') {
  const now = readFileSync(new URL(file, root), 'utf8'); const dog = dogHeadSVG(PAGES[file]).replace(/\s*\n\s*/g, '').replace(/dog-skull-\d+/g, 'dog-skull-print');
  return { now, want: now.replace(/(<span id="[a-z]+-dog">).*?(<\/span>)/s, (m, a, b) => a + dog + b) };
}

export function version() {
  const sw = readFileSync(new URL('sw.js', root), 'utf8'); const list = [...sw.slice(sw.indexOf('const FILES'), sw.indexOf('];')).matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './').sort();
  const hash = createHash('sha256').update(sw.replace(/const VERSION = '[^']*'/, '')); for (const f of [...list, '_headers']) hash.update(f).update(readFileSync(new URL(f, root)));
  return { now: /const VERSION = '([^']*)'/.exec(sw)[1], want: hash.digest('hex').slice(0, 10), sw };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of Object.keys(PAGES)) { const { now, want } = page(f); if (now !== want) writeFileSync(new URL(f, root), want); }
  const { now, want, sw } = version();
  if (now !== want) writeFileSync(new URL('sw.js', root), sw.replace(`const VERSION = '${now}'`, `const VERSION = '${want}'`));
  console.log(now === want ? `Already at ${want}` : `${now} -> ${want}`);
}
