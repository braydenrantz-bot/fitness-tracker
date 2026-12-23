// Sending things to people: a challenge link, and the trick as a printed poster.

import { h } from '../ui/dom.js';
import { SKIES } from '../scene/world.js';
import { fitType, trailSign } from '../scene/designs.js';
import { nameParts, parseId, rating, GRABS, trickName } from '../core/tricks.js';
import { idealPath } from '../core/sim.js';

const num = (n) => Math.round(n).toLocaleString('en-US');

/** The address of this page, with a run packed on the end. */
export function linkFor(code, win = window) {
  const set = win.document.querySelector('meta[name="tamedog:url"]')?.content;
  return `${set || win.location.href.split('#')[0]}#line-${code.toLowerCase()}`;
}

export const codeFrom = (hash) => /^#?line-([0-9a-z]+)$/i.exec(hash || '')?.[1] || null;

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** When nothing else works, show the text so it can be copied by hand. */
function showText(app, title, text) {
  const box = h('textarea', { readonly: true, rows: 4, 'aria-label': title, style: { width: '100%', marginTop: '12px', padding: '11px', border: '0', borderRadius: '9px', boxShadow: 'inset 0 0 0 2.5px var(--ink)', background: 'transparent', color: 'inherit', font: '500 16px/1.35 Barlow, sans-serif', userSelect: 'text', webkitUserSelect: 'text', resize: 'none' } }); box.value = text;
  const close = () => { wrap.remove(); }; const wrap = h('div', { style: { position: 'absolute', inset: '0', zIndex: '8' } }, h('div.scrim', { onclick: close }), h('div.card.mid', { role: 'dialog', 'aria-label': title }, h('h2', title), box, h('div.stack', h('button.btn.red', { onclick: close }, 'Done'))));
  app.screen.el.append(wrap); box.focus(); box.select();
}

export async function shareLine(app, { run, code }) {
  const url = linkFor(code); const text = `I scored ${num(run.total)} on a Park Lap in Tamedog. Best trick: ${run.best ? trickName(run.best.id, run.best.switched) : 'falling over'}. Beat it.`;
  if (navigator.share && app.touch) { try { await navigator.share({ title: 'Tamedog', text, url }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  if (await copy(`${text} ${url}`)) { app.toast('Challenge copied. Paste it to a friend.', 'check'); return; }
  showText(app, 'Send this to a friend', `${text} ${url}`);
}

/** Paint the trick as a 4:5 poster and return it as a canvas. */
export function drawPoster(app, { jump, path, total, name }) {
  const { stage } = app; const W = 1080; const H = 1350; const m = 34; const sky = SKIES[stage.skyId];
  const keep = { w: stage.w, h: stage.h, frame: { ...stage.frame }, replay: stage.replay, t: stage.t, dpr: stage.dpr };
  // Set the type first; the flight gets what is left.
  const p = nameParts(jump.id, jump.switched); const tw = W - m * 2 - 92; const lines = [[p.pre, 92], [p.big, 250], [p.post, 130], [jump.grab ? GRABS[jump.grab].name : '', 88, true]].filter((l) => l[0]);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const set = lines.map(([s, cap, accent]) => { const fit = fitType(x, s.toUpperCase(), 0, 0, tw, cap, { dry: true }); const kx = fit.kx; const ky = fit.ky; const r = kx / ky; let wide = tw; let hh = cap; if (r > 1.22) wide = (tw * 1.22) / r; else if (r < 0.86) hh = cap * (r / 0.86); return { s: s.toUpperCase(), w: wide, h: hh, accent }; });
  const gap = 17; const block = set.reduce((a, l) => a + l.h, 0) + gap * (set.length - 1); const bottom = H - m - 146; const top = bottom - block;
  const shot = path || { path: idealPath(parseId(jump.id), { stance: app.d.stance, switched: jump.switched }), switched: jump.switched };
  try {
    stage.resize(W / 2, H / 2, 2); stage.setFrame({ x: m / 2, y: m / 2 + 14, w: (W - 2 * m) / 2, h: (top - m) / 2 - 10 });
    stage.poster(shot.path, { switched: shot.switched, instant: true }); stage.update(0); stage.world.puff.visible = false; stage.render();
    x.fillStyle = sky.paper; x.fillRect(0, 0, W, H); x.drawImage(stage.renderer.domElement, m, m, W - 2 * m, H - 2 * m, m, m, W - 2 * m, H - 2 * m);
  } finally {
    stage.resize(keep.w, keep.h, keep.dpr); stage.setFrame(keep.frame); if (keep.replay) stage.poster(keep.replay.path, { switched: keep.replay.switched, bail: keep.replay.bail, instant: true }); stage.update(0); stage.render();
  }
  let y = top;
  for (const l of set) {
    fitType(x, l.s, W / 2, y + l.h / 2, l.w, l.h, { fill: l.accent ? '#e8432c' : sky.ink });
    if (l.w < tw - 60) { const t = Math.max(6, l.h * 0.075); const L = (tw - l.w) / 2 - 26; for (const sx of [W / 2 - tw / 2, W / 2 + tw / 2 - L]) for (const dy of [-0.24, 0.24]) { x.fillStyle = l.accent ? '#e8432c' : sky.ink; x.fillRect(sx, y + l.h / 2 + dy * l.h - t / 2, L, t); } }
    y += l.h + gap;
  }
  // The strip at the foot: sign, points, and who made it.
  x.fillStyle = sky.ink; x.fillRect(m + 46, H - m - 116, W - 2 * m - 92, 5);
  trailSign(x, rating(jump.id), m + 78, H - m - 58, 27, { fill: { green: '#1f8a4c', blue: '#1e5fbf' }[rating(jump.id)] || '#10131c' });
  x.textBaseline = 'middle'; x.fillStyle = sky.ink; x.font = '700 38px Barlow, sans-serif'; x.textAlign = 'left'; x.fillText(`${num(jump.points || 0)} points${total && name ? `, ${name} ${num(total)}` : ''}`, m + (rating(jump.id) === 'double' ? 152 : 126), H - m - 56);
  fitType(x, 'TAMEDOG', W - m - 46 - 118, H - m - 58, 236, 44, { fill: sky.ink });
  return c;
}

export async function sharePoster(app, o) {
  if (!o.jump) { app.toast('Land something first.', 'board'); return; }
  const canvas = drawPoster(app, o); const blob = await new Promise((r) => canvas.toBlob(r, 'image/png')); if (!blob) return;
  const filename = `tamedog-${trickName(o.jump.id, o.jump.switched).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
  const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
  if (app.touch && file && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Tamedog' }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  if (app.host.save) { const ok = await app.host.save(filename, blob); if (ok) { app.toast('Poster saved.', 'check'); return; } }
  if (!app.host.embedded) { const a = h('a', { href: URL.createObjectURL(blob), download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); app.toast('Poster saved.', 'check'); return; }
  showPicture(app, blob);
}

function showPicture(app, blob) {
  const url = URL.createObjectURL(blob); const close = () => { wrap.remove(); URL.revokeObjectURL(url); };
  const wrap = h('div', { style: { position: 'absolute', inset: '0', zIndex: '8' } }, h('div.scrim', { onclick: close }), h('div.card.mid', { role: 'dialog', 'aria-label': 'Your poster' }, h('img', { src: url, alt: 'Your trick as a poster', style: { width: '100%', borderRadius: '6px', display: 'block', webkitTouchCallout: 'default', userSelect: 'auto' } }), h('p', { style: { marginTop: '10px' } }, 'Press and hold the picture to save it.'), h('div.stack', h('button.btn.red', { onclick: close }, 'Done'))));
  app.screen.el.append(wrap);
}
