// The offline list has to match what is really in the folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES, page, version } from '../tools/stamp.mjs';
import { LANDINGS } from '../src/core/tricks.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'); const read = (f) => readFileSync(join(root, f), 'utf8');
const walk = (d) => readdirSync(join(root, d)).flatMap((f) => { const p = `${d}/${f}`; return statSync(join(root, p)).isDirectory() ? walk(p) : [p]; });
const listed = [...read('sw.js').match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('every module and asset is kept for offline play, and nothing missing is listed', () => {
  for (const f of listed) assert.ok(existsSync(join(root, f)), `${f} is listed but does not exist`);
  for (const f of [...walk('src'), ...walk('assets/art'), ...walk('assets/fonts').filter((x) => x.endsWith('.woff2'))]) assert.ok(listed.includes(f), `${f} is not in the offline list`);
});

test('every import points at a real file and a real export', () => {
  for (const f of walk('src')) for (const [, names, from] of read(f).matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)) {
    const target = relative(root, resolve(root, dirname(f), from)); assert.ok(existsSync(join(root, target)), `${f} imports ${from}`);
    if (target.startsWith('vendor')) continue;
    const src = read(target); for (const n of names.split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) assert.match(src, new RegExp(`export (?:async )?(?:const|function|class|let) ${n}\\b|export \\{[^}]*\\b${n}\\b`), `${f} wants ${n} from ${from}`);
  }
});

test('the page and the manifest only name files that exist', () => {
  for (const [, f] of read('index.html').matchAll(/(?:href|src|content)="((?:assets|src|vendor|style|manifest)[^"]*)"/g)) assert.ok(existsSync(join(root, f)), f);
  for (const i of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(existsSync(join(root, i.src)), i.src);
});

const size = { png: (b) => [b.readUInt32BE(16), b.readUInt32BE(20)], jpg: (b) => { let i = 2; while (b[i + 1] < 0xc0 || b[i + 1] > 0xc2) i += 2 + b.readUInt16BE(i + 2); return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; } };
const measure = (f) => size[f.split('.').pop()](readFileSync(join(root, f)));

test('pictures for installing are the size they claim to be', () => {
  const lines = [...read('index.html').matchAll(/device-width:(\d+)px\) and \(device-height:(\d+)px\) and \(-webkit-device-pixel-ratio:(\d)\)[^>]*href="([^"]+)"/g)]; assert.ok(lines.length > 10); assert.equal(lines.length, walk('assets/launch').length);
  for (const [, w, h, k, f] of lines) assert.deepEqual(measure(f), [w * k, h * k], f);
  const { icons, screenshots } = JSON.parse(read('manifest.webmanifest')); assert.equal(screenshots.length, walk('assets/shots').length);
  for (const { src, sizes, form_factor: form } of [...icons, ...screenshots]) { const [w, h] = measure(src); assert.equal(`${w}x${h}`, sizes, src); if (form) assert.ok(Math.max(w, h) <= 2.3 * Math.min(w, h) && (form === 'wide') === w > h, `browsers will not show ${src}`); }
});

test('the dog on the loading screen is the dog in the game', () => { for (const f of Object.keys(PAGES)) { const { now, want } = page(f); assert.equal(now, want, 'run: node tools/stamp.mjs'); } });

test('the offline worker carries the version of these files', () => { const { now, want } = version(); assert.equal(now, want, 'run: node tools/stamp.mjs'); });

test('every sound and every buzz the game asks for exists', () => {
  const calls = (what) => walk('src').flatMap((f) => { const src = read(f); const out = []; for (let i = src.indexOf(`${what}.play(`); i >= 0; i = src.indexOf(`${what}.play(`, i + 1)) { let k = i + what.length + 6; let depth = 1; const from = k; while (depth) { const c = src[k++]; if (c === '(') depth++; if (c === ')') depth--; } const arg = src.slice(from, k - 1); out.push(...[...arg.replace(/[=!]== '\w+'|contains\('\w+'\)/g, '').matchAll(/'(\w+)'/g)].map((m) => [m[1], f])); if (/landing/.test(arg)) out.push(...Object.keys(LANDINGS).map((l) => [l, f])); } return out; });
  const sounds = [...read('src/platform/audio.js').matchAll(/case '(\w+)':/g)].map((m) => m[1]); const buzzes = [...read('src/platform/haptics.js').match(/PATTERNS = \{([^}]*)\}/)[1].matchAll(/(\w+):/g)].map((m) => m[1]);
  const asked = calls('sound'); assert.ok(asked.length > 25, `only found ${asked.length}`); for (const [n, f] of asked) assert.ok(sounds.includes(n), `${f} plays "${n}", which is silent`);
  for (const [n, f] of calls('haptics')) assert.ok(buzzes.includes(n), `${f} buzzes "${n}", which is not a pattern`);
});
