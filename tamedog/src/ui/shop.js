// The shop: boards and skies, paid for with flakes. Nothing costs real money.

import { h, raw, fill, num } from './dom.js';
import { ICONS } from './icons.js';
import { DESIGNS, designById, outline, paint } from '../scene/designs.js';
import { SKIES } from '../scene/world.js';
import { Home } from './home.js';

const icon = (k, px) => raw(ICONS[k].replace('<svg', `<svg width="${px}" height="${px}"`));

function thumb(d) { const c = document.createElement('canvas'); const img = paint(d, 'top', 114); c.width = 114; c.height = img.height; const x = c.getContext('2d'); outline(x, c.width, c.height); x.clip(); x.drawImage(img, 0, 0); return c; }

function skyThumb(s) {
  const c = document.createElement('canvas'); c.width = 156; c.height = 250; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 200); s.sky.forEach((k, i) => g.addColorStop(i / 3, k)); x.fillStyle = g; x.fillRect(0, 0, 156, 250);
  x.fillStyle = s.sun.color; x.beginPath(); x.arc(s.evening ? 112 : 48, s.evening ? 104 : 52, 15, 0, 7); x.fill();
  const poly = (p, f) => { x.fillStyle = f; x.beginPath(); p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...q)); x.closePath(); x.fill(); };
  poly([[0, 170], [30, 138], [48, 150], [84, 86], [112, 132], [128, 124], [156, 160], [156, 200], [0, 200]], s.peak[3]); poly([[84, 86], [96, 128], [82, 146], [94, 186], [40, 186], [58, 152], [66, 118]], s.peak[4]); poly([[84, 86], [75, 103], [83, 112], [91, 101]], s.peak[0]);
  x.fillStyle = s.wood[4]; for (let i = 0; i < 30; i++) { const X = i * 5.6 - 4; const H = 17 + ((i * 7) % 5) * 3; poly([[X, 206], [X + 5, 206 - H], [X + 10, 206]], s.wood[(i % 3) ? 4 : 3]); }
  poly([[0, 196], [156, 188], [156, 250], [0, 250]], s.snow[0]); return c;
}

export function Shop(app, tab = 'boards') {
  let kind = tab; let sel = tab === 'boards' ? app.d.board : app.d.sky;
  const money = h('span.money'); const info = h('div'); const rack = h('div.rack', { role: 'group' }); const sheet = h('div.sheet', info, rack);
  const owned = (id) => app.d[kind].includes(id);
  const locked = (d) => d.unlock && app.d.stats.bails < d.unlock.bails;

  function pick(id) { sel = id; if (kind === 'boards') app.wear(id); else app.theme({ sky: id }); draw(); }

  function act() {
    const it = kind === 'boards' ? designById(sel) : SKIES[sel]; const slot = kind === 'boards' ? 'board' : 'sky';
    if (locked(it)) return;
    if (!owned(sel)) {
      if (app.d.flakes < it.price) { app.sound.play('nope'); return; }
      app.d.flakes -= it.price; app.d[kind].push(sel); app.sound.play('buy'); app.haptics.play('win');
    }
    app.store.set({ [slot]: sel }); app.theme(); draw();
  }

  function draw() {
    const it = kind === 'boards' ? designById(sel) : SKIES[sel]; const on = app.d[kind === 'boards' ? 'board' : 'sky'] === sel; const lock = locked(it); const price = it.price || 0;
    fill(money, icon('flake', 19), num(app.d.flakes)); money.setAttribute('aria-label', `${app.d.flakes} flakes`);
    const short = !owned(sel) && !lock && app.d.flakes < price;
    const label = on ? (kind === 'boards' ? 'Riding it' : 'Out the window now') : lock ? `Bail ${it.unlock.bails - app.d.stats.bails} more ${it.unlock.bails - app.d.stats.bails === 1 ? 'time' : 'times'}` : owned(sel) ? (kind === 'boards' ? 'Ride this' : 'Use this sky') : price ? `Buy for ${num(price)} flakes` : 'Claim it';
    info.replaceChildren(h('h2', { 'data-focus': true, tabindex: '-1' }, it.name), h('p', { style: { margin: '8px 0 14px', minHeight: '47px' } }, kind === 'boards' ? it.blurb : SKY_BLURB[sel], short ? ` You need ${num(price - app.d.flakes)} more. Land new tricks and punch your Day Pass.` : ''), h('button.btn', { class: on || lock || short ? '' : 'red', disabled: on || lock || short, style: { width: '100%' }, onclick: act }, lock ? icon('lock', 20) : null, label));
    [...rack.children].forEach((b) => { const id = b.dataset.id; b.setAttribute('aria-pressed', String(id === sel)); const d2 = kind === 'boards' ? designById(id) : SKIES[id]; b.classList.toggle('locked', !!locked(d2)); fill(b.querySelector('.tag'), owned(id) ? icon('check', 14) : locked(d2) ? icon('lock', 13) : d2.price ? [icon('flake', 13), num(d2.price)] : 'Free'); });
    app.screen && layout();
  }

  function stock() {
    const list = kind === 'boards' ? DESIGNS : Object.entries(SKIES).map(([id, s]) => ({ id, ...s })); rack.setAttribute('aria-label', kind === 'boards' ? 'Boards' : 'Skies');
    rack.replaceChildren(...list.map((d) => h(`button${kind === 'skies' ? '.sky' : ''}`, { 'data-id': d.id, 'aria-label': d.name, onclick: () => pick(d.id) }, kind === 'boards' ? thumb(d) : skyThumb(d), h('span.tag'))));
    rack.querySelector(`[data-id="${sel}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' }); draw();
  }

  const tabs = h('div.tabs', { role: 'tablist' }, [['boards', 'Boards'], ['skies', 'Skies']].map(([k, n]) => h('button', { role: 'tab', 'aria-selected': String(k === kind), onclick: () => { app.theme(); app.show(Shop, k); } }, n)));
  const layout = () => { const { rig, stage } = app; const wide = rig.el.dataset.shape === 'wide'; if (kind === 'skies') { stage.wordAt = wide ? 0.21 : 0.30; stage.setFrame(wide ? { x: rig.w * 0.42, y: 0, w: rig.w * 0.58, h: rig.h * 0.96 } : { x: 0, y: rig.inset[0] + 24, w: rig.w, h: Math.max(160, sheet.offsetTop - rig.inset[0] - 20) }); } else stage.setFrame(wide ? { x: rig.w * 0.42, y: rig.h * 0.06, w: rig.w * 0.56, h: rig.h * 0.86 } : { x: 0, y: rig.inset[0] + 50, w: rig.w, h: Math.max(160, sheet.offsetTop - rig.inset[0] - 56) }); };
  const el = h('div.screen', h('div.topbar', h('button.round', { 'aria-label': 'Back', onclick: () => app.show(Home) }, raw(ICONS.back)), tabs, money), sheet);
  return { el, enter() { stock(); if (kind === 'boards') app.stage.rack(); else app.stage.home(); }, leave() { app.theme(); }, layout };
}

const SKY_BLURB = { bluebird: 'Not a cloud that matters. The day everyone calls in sick.', lastchair: 'Four in the afternoon. The snow turns the colour of a peach.', nightlaps: 'Floodlights, stars, and nobody in the queue.', powderday: 'You cannot see the lift, so nobody can see you fall.', slushcup: 'April. T-shirts. Snow like a milkshake.' };
