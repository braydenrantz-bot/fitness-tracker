/* Ties it together: the loop, the controls, saving, and the story at either end */
(function () {
  'use strict';
  const DH = globalThis.DH, { CX, H, LAYER, C } = DH, S = DH.Scene, $ = (id) => document.getElementById(id);
  const SAVE = 'deepest-hole-save-v1', SETTINGS = 'deepest-hole-settings-v1';
  const disk = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; /* private window: play on without it */ } } };
  const root = $('app'), cv = $('view'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const view = new DH.View(cv), snd = new DH.Sound(), title = new DH.Title();
  const waits = []; // things to do a moment from now, in game time
  let scene = 'boot', last = 0, clock = 0, stale = true, saveT = 0, ending = null, wrote = null; // wrote: the last save this page put on the device

  const app = {
    game: new DH.Game(), snd, view, touch: matchMedia('(pointer: coarse)').matches, set: { music: 0.6, sfx: 0.8, shake: true, left: false },
    after(sec, fn) { waits.push({ t: sec, fn }); },
    apply() { snd.vol.music = app.set.music; snd.vol.sfx = app.set.sfx; snd.volume(); view.opt.shake = app.set.shake; view.opt.calm = calm.matches; root.classList.toggle('lefty', !!app.set.left); disk.set(SETTINGS, JSON.stringify(app.set)); },
    resumed() { input.clear(); if (scene === 'dive') cv.focus({ preventScroll: true }); },
    canFull() { return !!document.fullscreenEnabled; },
    full() { try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p) p.catch(() => {}); } catch (e) { /* not allowed here */ } },

    /* The garden */
    buy(id) { return app.did(app.game.buy(id)); }, supply(k) { return app.did(app.game.buySupply(k)); }, crew(k) { return app.did(app.game.buyCrew(k)); },
    did(ok) { if (ok) { drain(); app.save(); } return ok; },
    swap(i) { if (app.game.swapOrder(i)) { snd.click(); app.save(); ui.garden(app.game); } else snd.no(); },
    collect() { const v = app.game.collectCrew(); if (v > 0) snd.coin(6); app.save(); ui.garden(app.game); },
    dive() { if (scene !== 'home' || ui.busy) return; const g = app.game; if (!g.dive(ui.fromK(g))) return; go('dive'); app.save(); if (g.stats.trips === 1) ui.tip(g, 'h-move', app.touch ? 'Drag anywhere and hold. Pip digs whichever way you drag.' : 'Hold an arrow key, or hold the mouse where you want to dig. WASD works too.', 9); },
    newHole(twist) { app.game.newLoop(undefined, twist); view.reset(); ui.last = null; ui.coin = null; ui.begin = 0; waits.length = 0; app.save(); ui.garden(app.game); go('story'); ui.tell([{ text: 'A different garden. The same three knocks.', run: () => knocks() }], () => { go('home'); ui.home(app.game, null); }); },
    wipe() { app.game = new DH.Game(); fresh(); app.wiped = true; app.save(true, true); toTitle(); },

    /* Saving */
    rev: 0, wiped: false, stored: true,
    save(must, now) { // must: even an untouched hole. now: do not wait to tell the account
      const g = app.game; saveT = 0; if (!must && !g.stats.trips) return;
      const there = disk.get(SAVE); if (there && there !== wrote && !must) { const o = read(there); if (o && o.id === g.id && ahead(o.time, o.rev)) { peek = true; return; } if (o) app.rev = Math.max(app.rev, o.rev); }
      app.rev++; const d = g.serialize(); d.rev = app.rev; wrote = JSON.stringify(d); app.stored = disk.set(SAVE, wrote); cloud.want = d; pushCloud(now);
    },
    leaving() { // the page is being hidden or closed. In the garden everything is saved already
      const there = disk.get(SAVE), o = there && there !== wrote ? read(there) : null; if ((scene === 'dive' || scene === 'end') && !(o && o.id !== app.game.id)) app.save(false, true); else pushCloud(true);
    },
    lost() { return !app.stored && cloud.settled && !cloud.doc; }, // nowhere to save at all
    export() { let s = ''; for (const b of new TextEncoder().encode(JSON.stringify(app.game.serialize()))) s += String.fromCharCode(b); return 'DH1.' + btoa(s); },
    import(code) { // returns what went wrong, or nothing
      let g; code = code.replace(/\s+/g, '');
      try { if (!code.startsWith('DH1.')) throw 0; g = new DH.Game().load(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.slice(4)), (ch) => ch.charCodeAt(0))))); } catch (e) { return code ? 'That is not a Deepest Hole code. Check that all of it was copied.' : 'Paste a code into the box first.'; }
      if (app.game.stats.trips && app.sure !== code) { app.sure = code; return 'That hole is ' + g.best + ' m deep. It will replace this one, which is ' + app.game.best + ' m deep. Press again to load it.'; }
      app.sure = null; ui.now.then = null; ui.close(); app.game = g; fresh(); app.save(true, true); arrive(); return '';
    },
  };
  const ui = new DH.UI(app);

  /* ---------- Scenes ---------- */
  function go(s) {
    if (s === scene) return;
    scene = s; ui.scene(s); stale = true; input.clear(); setInset();
    if (s === 'dive') cv.focus({ preventScroll: true });
    if (s === 'home') { view.skyI = S.skyIndex(app.game.stats.trips); $('b-dive').focus({ preventScroll: true }); }
  }
  function fresh() { view.reset(); view.crate = view.noDrill = view.hidePip = view.bare = false; ui.last = null; ui.coin = null; ui.lastDepots = -1; ui.begin = 0; ui.quiet(); ui.hush(); waits.length = 0; ending = null; }
  function size() {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return;
    view.resize(w, h, Math.min(devicePixelRatio || 1, app.quality || 2)); view.snap = true; stale = true; setInset();
  }
  function setInset() {
    const w = root.clientWidth, h = root.clientHeight, i = view.inset; i.t = i.r = i.b = i.l = 0;
    if (scene === 'home') { if (w >= 640 && w >= h) i.r = ui.shed.offsetWidth; else i.b = ui.shed.offsetHeight - 26; }
    else if (scene === 'story' || scene === 'end') i.b = Math.min(150, h * 0.24);
  }
  function toTitle() {
    const g = app.game, old = g.stats.trips > 0; go('title'); clock = 0;
    ui['title-note'].textContent = old ? (g.loop ? 'Hole ' + (g.loop + 1) + ', ' : '') + g.best + ' m deep, ' + DH.short(g.coins) + ' coins' : ''; ui['b-go'].textContent = old ? 'Keep digging' : 'Start digging'; ui['b-go'].focus({ preventScroll: true });
  }
  function start() { snd.wake(); if (app.game.stats.trips) arrive(); else intro(); }
  function arrive() { // into the garden from a save
    const g = app.game; let sum = g.rescued; g.rescued = null; if (!sum) { const v = g.collectCrew(); if (v > 0) sum = { items: [], orders: [], given: [], total: 0, crew: v, away: true }; }
    view.snap = true; go('home'); ui.home(g, sum); if (sum) app.save();
  }

  /* ---------- Story ---------- */
  function knocks(n, gap) { for (let i = 0; i < (n || 3); i++) app.after(0.35 + i * (gap || 0.62), () => { snd.knock(1); view.kick(0.45); const y = ending ? H - 1.5 : 1.6; for (let k = 0; k < 3; k++) view.ring(ending ? view.end.x + 0.5 : CX + 0.5, y, 1.2 + k * 1.3, '#fff4d8', 0.55 + k * 0.2); }); }
  function intro() {
    fresh(); view.skyI = 3; view.hidePip = view.bare = true; go('story');
    ui.tell([
      { auto: 2.5, run: () => knocks() },
      { text: 'Three knocks, from under the garden. You wait. Three more.', run: () => knocks() },
      { text: 'In the morning there is a crate on the lawn, right where the knocking was.', run: () => { view.skyI = 0; view.hidePip = view.bare = false; view.crate = view.noDrill = true; view.dust(CX + 0.5, 0, 8); snd.on({ type: 'arrive' }, app.game); } },
      { text: 'Inside is a rusty drill and a note.' },
    ], () => {
      view.skyI = 0; view.hidePip = view.bare = false; view.crate = view.noDrill = true;
      ui.open({ kind: 'paper note', body: [DH.el('p', null, 'Keep digging.')], acts: [['Dig', () => { ui.close(); view.crate = view.noDrill = false; go('home'); app.dive(); }, 'big']] });
    });
  }
  function bottom() {
    ending = {}; go('end'); ui.quiet(); app.save();
    app.after(5.4, () => ui.tell([
      { text: 'Past the last block there is grass.' },
      { text: 'There is a garden, and a small house you know very well. One window is lit.' },
      { text: 'It is last night here. Somebody inside has just heard three knocks.' },
      { text: 'You have a drill, a pen and ten pages in your own handwriting.' },
    ], choose));
  }
  function choose() { ui.open({ title: 'What do you do?', slow: 900, acts: [['Leave the drill for them', () => { ui.close(); leave(); }, 'big'], ['Keep the drill', () => { ui.close(); keep(); }, 'big']] }); }
  function leave() {
    const e = view.end, g = app.game; e.kind = 'leave';
    ui.tell([
      { text: 'You drop the pages down the hole one at a time, so they land where you found them.', run: () => { for (let i = 0; i < 10; i++) app.after(0.3 + i * 0.28, () => { snd.noise(0.12, { f: 3600, v: 0.05 }); view.part({ x: e.x + 2, y: H + 0.6, vx: -2.6 - Math.random() * 0.5, vy: 2.6, g: -7.5, life: 1.3, r: 0.17, col: '#fffaf0', k: 'chip' }); }); } },
      { text: 'You put the drill in a crate, and the crate over the hole so nobody falls in. It will be rusty by morning. It always is.', must: true, run: () => { e.crate = true; view.kick(0.3); snd.on({ type: 'thud', x: g.p.px, y: g.p.py }, g); } },
      { text: 'Then you write a note. Two words are enough.' },
      { text: 'In the morning somebody small will open that door. You would stay to see their face, but you remember it.' },
      { text: 'You give the ground three knocks for luck, and go home the long way.', run: () => knocks() },
    ], () => over('leave'));
  }
  function keep() {
    const e = view.end, g = app.game; e.kind = 'keep';
    ui.tell([
      { text: 'You keep the drill. You fill in the hole and pat it flat.', must: true, run: () => { for (let y = H - 12; y < H; y++) if (g.world.get(e.x, y) === C.EMPTY) { g.world.set(e.x, y, y === H - 1 ? C.LAST : C.DIRT); view.touch(e.x, y); } view.dust(e.x + 0.5, H, 10); snd.on({ type: 'thud', x: g.p.px, y: g.p.py }, g); } },
      { text: 'In the morning there is no crate, no note and no hole. The garden does very well that year.', must: true, run: () => { e.sky = 0; } },
      { text: 'At night, very faintly, something still knocks. You put the kettle on for it.', must: true, run: () => { e.sky = 3; knocks(); } },
    ], () => over('keep'));
  }
  function over(kind) {
    const g = app.game, both = g.endings.size + (g.endings.has(kind) ? 0 : 1) > 1; g.finish(kind); drain(); app.save();
    ui.open({ title: g.best >= H ? 'One thousand metres' : 'The bottom', body: [DH.el('p', null, both ? 'You have seen both mornings now. Thank you for digging.' : 'That was one of two endings. Your hole is still here if you want to come back down for the other.'), ui.tally(g)], acts: [
      ['Back to the garden', () => { ui.close(); ending = null; g.stay(); view.reset(); drain(); }, 'big'],
      ['Dig a new hole', () => { ui.close(); ending = null; view.reset(); go('home'); ui.again(); if (!ui.busy) return; const o = ui.now; o.then = () => { if (scene === 'home' && g === app.game && g.mode === 'ending') { g.stay(); drain(); } }; }, 'plain.quiet']] });
  }

  /* ---------- Controls ---------- */
  const DIRS = { ArrowUp: 1, KeyW: 1, ArrowRight: 2, KeyD: 2, ArrowDown: 3, KeyS: 3, ArrowLeft: 4, KeyA: 4 };
  const input = {
    keys: [], tap: null, thumb: null, mouse: null, want: {}, pad: {},
    clear() { this.thumb = this.mouse = this.tap = null; this.want = {}; $('stick').hidden = true; },
    toward(dx, dy, dead, was) { const x = Math.abs(dx), y = Math.abs(dy); if (Math.max(x, y) < dead) return 0; const side = was === 2 || was === 4 ? x * 1.4 >= y : was ? x > y * 1.4 : x > y; return side ? (dx > 0 ? 2 : 4) : dy > 0 ? 3 : 1; },
    fromPip(x, y, was) { const p = view.where(app.game), d = view.dpr; return this.toward(x - (p.x * view.T + view.ox) / d, y - (p.y * view.T + view.oy) / d, view.T / d * 0.45, was); },
    read(dt) {
      let dir = 0; const k = this.keys, w = this.want; this.want = {}; this.pads(w);
      if (k.length) dir = k[k.length - 1];
      else if (this.thumb) { const t = this.thumb; t.t += dt; if (t.moved) dir = t.dir; else if (t.t > 0.17) dir = t.dir = this.fromPip(t.x, t.y, t.dir); }
      else if (this.mouse) dir = this.mouse.dir = this.fromPip(this.mouse.x, this.mouse.y, this.mouse.dir);
      else if (this.pad.dir) dir = this.pad.dir;
      else if (this.tap) { dir = this.tap.dir; this.tap.t -= dt; if (this.tap.t <= 0) this.tap = null; }
      if (app.game.mode === 'travel') { w.skip = this.skip; } else this.skip = false;
      return { dir, rush: w.rush, bomb: w.bomb, jar: w.jar, home: w.home, skip: w.skip };
    },
    pads(w) {
      let g = null; try { for (const q of navigator.getGamepads ? navigator.getGamepads() : []) if (q && q.connected) { g = q; break; } } catch (e) { return; }
      if (!g) { this.pad.dir = 0; return; }
      const b = (i) => !!(g.buttons[i] && g.buttons[i].pressed), was = this.pad.was || {}, hit = (i) => b(i) && !was[i];
      this.pad.dir = b(12) ? 1 : b(15) ? 2 : b(13) ? 3 : b(14) ? 4 : this.toward(g.axes[0] || 0, g.axes[1] || 0, 0.45, this.pad.dir);
      if (hit(0)) { w.rush = true; this.skip = true; } if (hit(2)) w.bomb = true; if (hit(3)) w.jar = true; if (hit(1)) w.home = true; if (hit(9)) pause();
      this.pad.was = g.buttons.map((q) => q.pressed);
    },
    padMenus() { let g = null; try { for (const q of navigator.getGamepads ? navigator.getGamepads() : []) if (q && q.connected) { g = q; break; } } catch (e) { return; } if (!g) return; const on = !!(g.buttons[0] && g.buttons[0].pressed), was = this.pad.a; this.pad.a = on; if (!on || was || (scene === 'dive' && !ui.busy)) return; (this.pad.was = this.pad.was || [])[0] = true; snd.wake(); if (ui.busy) { const b = ui.sheet.querySelector('.acts button'); if (b) b.click(); } else if (ui.telling) ui.telling.next(); else if (scene === 'title') start(); else if (scene === 'home') app.dive(); },
  };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => {
    snd.wake(); if (e.button > 0) return; const [x, y] = at(e); app.touch = e.pointerType !== 'mouse';
    if (scene !== 'dive') return;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
    if (app.game.mode === 'travel') input.skip = true;
    if (app.touch) { if (input.thumb) return; input.thumb = { id: e.pointerId, ox: x, oy: y, x, y, t: 0, dir: 0, moved: false }; } else input.mouse = { id: e.pointerId, x, y, dir: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    const [x, y] = at(e), t = input.thumb, m = input.mouse; if (m && m.id === e.pointerId) { m.x = x; m.y = y; } if (!t || t.id !== e.pointerId) return;
    t.x = x; t.y = y; let dx = x - t.ox, dy = y - t.oy; const d = Math.hypot(dx, dy); if (!t.moved && d > 13) { t.moved = true; t.dir = 0; }
    if (!t.moved) return; if (d > 46) { t.ox += dx * (1 - 46 / d); t.oy += dy * (1 - 46 / d); dx = x - t.ox; dy = y - t.oy; }
    t.dir = input.toward(dx, dy, 9, t.dir); const s = $('stick'); s.hidden = false; s.style.left = t.ox + 'px'; s.style.top = t.oy + 'px'; s.firstChild.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  });
  const lift = (e) => { const t = input.thumb; if (input.mouse && input.mouse.id === e.pointerId) { if (!input.mouse.dir) input.mouse = null; else { input.tap = { dir: input.mouse.dir, t: 0.02 }; input.mouse = null; } } if (!t || t.id !== e.pointerId) return; if (!t.moved && t.t <= 0.17 && e.type === 'pointerup') { const d = input.fromPip(t.x, t.y, 0); if (d) input.tap = { dir: d, t: 0.14 }; } input.thumb = null; $('stick').hidden = true; };
  cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('pointerdown', () => { snd.wake(); root.classList.remove('keys'); }, true);

  addEventListener('keydown', (e) => {
    snd.wake(); root.classList.add('keys'); if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const d = DIRS[e.code], onButton = e.target.tagName === 'BUTTON'; if (d && !input.keys.includes(d)) input.keys.push(d);
    if (ui.busy) return;
    if (ui.telling) { if (e.repeat) { if (e.code === 'Space' || e.code === 'Enter') e.preventDefault(); return; } if (/^(Enter|Space|ArrowRight|ArrowDown)$/.test(e.code) && e.target.id !== 'story-skip') { e.preventDefault(); ui.telling.next(); } else if (e.code === 'Escape') { e.preventDefault(); $('story-skip').click(); } return; }
    if (scene === 'title') { if ((e.code === 'Enter' || e.code === 'Space') && !onButton) { e.preventDefault(); start(); } return; }
    if (scene === 'home') { if (e.code === 'Enter' && !onButton && !e.repeat) { e.preventDefault(); app.dive(); } else if (e.code === 'KeyM') ui.map(app.game); else if (e.code === 'Escape' || e.code === 'KeyP') pause(); return; }
    if (scene !== 'dive') return;
    app.touch = false; if (d) { e.preventDefault(); if (!e.repeat) input.skip = true; }
    if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
    if (e.code === 'Space') { if (!onButton) { e.preventDefault(); input.want.rush = true; input.skip = true; } } else if (e.code === 'KeyB' || e.code === 'KeyE') input.want.bomb = true; else if (e.code === 'KeyF' || e.code === 'KeyQ') input.want.jar = true; else if (e.code === 'KeyH' || e.code === 'KeyR') input.want.home = true;
    else if (e.code === 'KeyM') ui.map(app.game); else if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); pause(); }
  });
  addEventListener('keyup', (e) => { const d = DIRS[e.code]; if (d) input.keys = input.keys.filter((k) => k !== d); });
  addEventListener('blur', () => { input.keys = []; input.clear(); });
  const pause = () => { if (!ui.busy) ui.settings(scene === 'dive' ? 'Paused' : 'Settings', scene === 'title' ? 'title' : ''); };
  const tool = (id, what) => { // a second finger never makes a click, so fingers act on the way down
    let at = -1e9; const n = $(id), use = () => { input.want[what] = true; if (document.activeElement === n) cv.focus({ preventScroll: true }); };
    n.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; at = performance.now(); use(); }); n.addEventListener('click', () => { if (performance.now() - at > 700) use(); });
  };
  tool('t-home', 'home'); tool('t-bomb', 'bomb'); tool('t-jar', 'jar'); tool('t-rush', 'rush');
  $('b-pause').addEventListener('click', pause); $('b-menu').addEventListener('click', pause); $('b-title-menu').addEventListener('click', pause);
  for (const id of ['core', 'b-map']) $(id).addEventListener('click', () => { snd.click(); ui.map(app.game); });
  $('b-dive').addEventListener('click', () => app.dive()); $('b-go').addEventListener('click', start);

  /* ---------- The loop ---------- */
  function drain() {
    const g = app.game;
    while (g.events.length) for (const e of g.events.splice(0)) {
      view.on(e, g); snd.on(e, g); ui.on(e, g);
      if (e.type === 'home') { go('home'); ui.home(g, e.sum); app.save(false, true); }
      else if (e.type === 'bottom') bottom();
      else if (e.type === 'hurt' || e.type === 'relic' || e.type === 'page') try { if (navigator.vibrate) navigator.vibrate(e.type === 'hurt' ? 45 : [20, 50, 30]); } catch (err) { /* no buzz */ }
    }
  }
  let slow = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000; last = now; if (!app.held) tick(Math.min(0.05, Math.max(0.001, raw)));
    // on a slow machine, draw fewer pixels instead of fewer frames
    if (raw < 0.25 && scene !== 'title') { slow += (raw > 0.026 ? raw : -raw * 1.5); if (slow < 0) slow = 0; if (slow > 2.5 && view.dpr > 1) { slow = 0; app.quality = view.dpr > 1.5 ? 1.5 : 1; size(); } }
  }
  function tick(dt, blind) {
    together(); const g = app.game; clock += dt; input.padMenus();
    if (scene === 'title') { title.draw(view.c, view.w, view.h, view.dpr, clock, root.clientWidth >= 640 && root.clientWidth >= root.clientHeight ? 24 : 128, { calm: calm.matches, scarf: g.scarf, drill: g.up.drill }); return; }
    if (ui.busy && scene === 'dive') { if (stale) { stale = false; view.draw(g, 0); ui.hud(g, view, 0); } return; }
    if (scene === 'dive') { g.step(dt, input.read(dt)); saveT += dt; if (saveT > 20) app.save(); }
    else if (scene === 'home') { g.t += dt; } else if (scene === 'end') g.t += dt;
    for (let i = waits.length - 1; i >= 0; i--) { waits[i].t -= dt; if (waits[i].t <= 0) { const [w] = waits.splice(i, 1); w.fn(); } }
    drain(); stale = false;
    if (!blind) view.draw(g, dt);
    if (scene === 'dive') { ui.hud(g, view, dt); if (g.trip.top >= 12 && g.mode === 'dive' && !g.tips.has('h-climb') && !(ui.hintT > 0)) ui.tip(g, 'h-climb', 'Pip clings to walls, so you can climb back up along any of them.'); else if (g.mode === 'dive' && !g.tips.has('h-page') && !(ui.hintT > 0)) { const q = g.goal(); if (q.kind === 'page' && q.near) ui.tip(g, 'h-page', 'A journal page is close. Follow the arrow at the top.'); } } else if (scene === 'home') ui.purseTick(g, dt);
    snd.frame(g);
  }
  document.addEventListener('visibilitychange', () => { const off = document.hidden; snd.sleep(off); if (off) { app.leaving(); if (scene === 'dive' && !ui.busy && app.game.mode === 'dive') pause(); } else { last = performance.now(); if (scene === 'title' || scene === 'home') peek = true; } });
  addEventListener('pagehide', () => app.leaving());

  /* ---------- One hole, many places ----------
     The same hole can be open in two tabs and on two devices. Every save carries a counter (rev), and a page
     that is behind never writes over one that is ahead. */
  const calmNow = () => (scene === 'title' || scene === 'home') && !ui.busy && !ui.telling;
  const ahead = (time, rev) => time > app.game.stats.time + 1 || (Math.abs(time - app.game.stats.time) <= 1 && rev > app.rev);
  function read(text) { try { const d = JSON.parse(text), g = new DH.Game().load(d); return { g, id: g.id, time: g.stats.time, rev: d.rev | 0 }; } catch (e) { return null; } }
  function take(o) { app.game = o.g; app.rev = o.rev; fresh(); if (scene === 'home' && o.g.stats.trips) arrive(); else toTitle(); }
  let peek = false; // another tab has saved: look at it as soon as nothing is going on here
  function look() {
    peek = false; const text = disk.get(SAVE); if (!text || text === wrote) return;
    const o = read(text); if (!o) return; if (o.id !== app.game.id || ahead(o.time, o.rev)) { wrote = text; take(o); }
  }
  addEventListener('storage', (e) => { if (e.key === SAVE) peek = true; });

  const me = Math.random().toString(36).slice(2), STOP = /permission|unauth|invalid|not_found|precondition/;
  const cloud = { doc: null, ready: false, settled: false, busy: false, want: null, now: false, at: -1e9, seen: 0, fails: 0, timer: 0, far: null };
  const synced = { mem: null, get() { return this.mem || disk.get(SAVE + '-synced'); }, set(id, rev) { this.mem = id + ':' + rev; disk.set(SAVE + '-synced', this.mem); } };
  async function pushCloud(now) {
    cloud.now = cloud.now || !!now; if (!cloud.ready || !cloud.doc || cloud.busy || !cloud.want || cloud.far) return;
    const wait = cloud.fails || !cloud.now ? cloud.at + 25000 * (1 + cloud.fails) - performance.now() : 0;
    if (wait > 0) { if (!cloud.timer) cloud.timer = setTimeout(() => { cloud.timer = 0; pushCloud(); }, Math.min(wait, 150000)); return; }
    cloud.busy = true;
    try { // not heard from the account for a while? Ask before writing
      if (!document.hidden && performance.now() - cloud.seen > 60000 && cloud.doc.get) { const s = await cloud.doc.get(); cloud.seen = performance.now(); if (s && s.exists) heard(s.data()); }
      if (cloud.far) { cloud.busy = false; return; }
      const d = cloud.want; cloud.want = null; cloud.now = false; cloud.at = performance.now();
      try { await cloud.doc.set({ v: 1, id: d.id, by: me, rev: d.rev, time: Math.round(d.stats.time), best: d.best, at: d.at, save: JSON.stringify(d) }); cloud.fails = 0; cloud.seen = performance.now(); synced.set(d.id, d.rev); } catch (e) { cloud.want = cloud.want || d; throw e; }
    } catch (e) { cloud.at = performance.now(); if (STOP.test((e && e.code) || '') || ++cloud.fails > 5) cloud.doc = null; }
    cloud.busy = false; if (cloud.want) pushCloud();
  }
  function heard(d) { // what the account holds now
    if (cloud.ready && (!d || d.by === me || (d.id === app.game.id && !ahead(+d.time || 0, d.rev | 0)))) return;
    cloud.far = { d };
  }
  function meet(d) { // compare the copy kept with your account to the one on this device
    const g = app.game, o = d && typeof d.save === 'string' ? read(d.save) : null, clean = synced.get(), was = app.rev;
    const keep = () => { cloud.far = null; cloud.ready = true; if (o) app.rev = Math.max(app.rev, o.rev); if (o && o.id === g.id && o.rev === was && o.time === g.stats.time) synced.set(o.id, o.rev); else if (g.stats.trips || app.wiped) app.save(true); };
    const use = () => { cloud.far = null; cloud.ready = false; app.wiped = false; take(o); app.rev--; app.save(true); cloud.want = null; cloud.ready = true; synced.set(o.id, app.rev); };
    if (d && !o) { cloud.far = null; cloud.doc = null; return; } // made by something newer than this page: leave it alone
    if (!o || app.wiped) return keep();
    if (o.id === g.id && !ahead(o.time, o.rev)) return keep();
    const same = clean === g.id + ':' + app.rev; // nothing here that the account has not seen
    if (!g.stats.trips ? scene === 'title' : same || (o.id === g.id && !clean && scene === 'title')) return use();
    if (!cloud.ready && !o.g.stats.trips) return keep();
    const say = (q) => q.best + ' m deep, ' + DH.clock(q.stats.time) + ' underground';
    ui.open({ queue: true, title: 'You have two holes', body: [DH.el('p', null, 'On this device: ' + say(g) + '.'), DH.el('p', null, 'Saved with your account: ' + say(o.g) + '.'), DH.el('p', null, 'Which one do you want to keep?')], acts: [['The one on this device', () => { ui.close(); keep(); }, 'plain'], ['The one with my account', () => { ui.close(); use(); }, 'plain']] });
  }
  function together() { if (!calmNow()) return; if (peek) look(); if (cloud.far && !cloud.far.asked) { cloud.far.asked = true; meet(cloud.far.d); } }
  async function linkCloud() {
    try {
      if (!window.claude || !window.claude.use) return;
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      const doc = db.doc('data/users/' + id + '/save');
      doc.onSnapshot((s) => { if (s.metadata.fromCache || s.metadata.hasPendingWrites) return; cloud.settled = true; cloud.seen = performance.now(); if (!cloud.ready) cloud.doc = doc; heard(s.exists ? s.data() : null); }, () => { cloud.settled = true; });
      return;
    } catch (e) { /* no account copy: the one on this device still works */ } finally { if (!cloud.doc) setTimeout(() => { cloud.settled = true; if (scene === 'home' && !ui.busy) ui.garden(app.game); }, window.claude ? 8000 : 0); }
  }

  /* ---------- Go ---------- */
  function boot(hot) {
    try { Object.assign(app.set, JSON.parse(disk.get(SETTINGS) || '{}')); } catch (e) { /* defaults are fine */ }
    wrote = disk.get(SAVE); const saved = hot && hot.save ? hot.save : wrote;
    if (saved) try { const d = typeof saved === 'string' ? JSON.parse(saved) : saved; app.game.load(d); app.rev = d.rev | 0; } catch (e) { app.game = new DH.Game(); disk.set(SAVE + '-unread', typeof saved === 'string' ? saved : JSON.stringify(saved)); }
    app.apply(); size(); new ResizeObserver(size).observe(root); root.addEventListener('scroll', () => { root.scrollTop = root.scrollLeft = 0; }); // older phones, where clip is unknown
    calm.addEventListener('change', app.apply);
    if (hot && hot.scene === 'home' && app.game.stats.trips) arrive(); else toTitle();
    last = performance.now(); requestAnimationFrame(frame); linkCloud();
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load('40px "Dela Gothic One"'), document.fonts.load('800 20px Rubik')]).then(() => { view.yardCv = null; view.rooms.clear(); }).catch(() => {});
  }
  app.ui = ui; app.input = input; app.tick = tick; globalThis.DHapp = app; Object.defineProperty(app, 'scene', { get: () => scene });
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ save: app.game.stats.trips ? Object.assign(app.game.serialize(), { rev: app.rev }) : null, scene: scene === 'title' ? 'title' : 'home' }));
  if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data ? hot.data : {});
})();
