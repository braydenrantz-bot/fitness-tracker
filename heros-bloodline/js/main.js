/* Ties it together: what each press does, the story moments, sound, settings and keys */
(function () {
  'use strict';
  const HB = globalThis.HB, el = HB.el, $ = (id) => document.getElementById(id), SETTINGS = 'heros-bloodline-settings-v1', PAST = 'heros-bloodline-past-v1', { disk, Store, Game, REGIONS } = HB, calm = matchMedia('(prefers-reduced-motion: reduce)'), snd = new HB.Sound();
  const app = {
    g: new Game(), scene: 'title', snd, set: { music: 0.6, sfx: 0.8, fast: false }, busy: false, calm: () => calm.matches, ms: (n) => (app.set.fast ? n * 0.45 : n), wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    /* Every action goes through here: change the state, count it, save it, show it */
    soon: () => performance.now() - (app.at || 0) < app.gap, gap: 300, // a second tap meant for the page before
    done(urgent) { const s = app.g.s; s.acts++; store.save(urgent); app.sung(); ui.draw(); if (store.lost() && !app.warned) { app.warned = true; ui.note('This browser can’t save here', 'Copy your save code in Settings before you close the game', 'lock'); } },
    sung() { const q = app.g.sung; app.g.sung = null; if (q) q.forEach((id) => { const a = HB.SONGS.find((z) => z.id === id); ui.note('New song: ' + a.name, a.text, 'song'); }); },
    past() { // what a new family starts with: kept apart from the save, so ending a family never loses it
      const s = app.g.s; let p = null; try { p = JSON.parse(disk.get(PAST) || 'null'); } catch (e) { /* nothing yet */ } const ok = p && p.wins > 0 && Array.isArray(p.ends) && Array.isArray(p.songs); if (!ok) p = null; if (!s || !s.wins) return p;
      const both = (a, b, all) => [...new Set(a.concat(b))].filter((k) => all.includes(k)), q = { wins: Math.max(s.wins, p ? p.wins : 0), ends: both(s.ends, p ? p.ends : [], Object.keys(HB.ENDS)), songs: both(s.songs, p ? p.songs : [], HB.SONGS.map((z) => z.id)), lines: Math.max(s.lines + 1, p ? p.lines | 0 : 0) }; disk.set(PAST, JSON.stringify(q)); return q;
    },

    async play() { snd.wake(); snd.click(); if (!app.g.s) return ui.create(app.past()); app.scene = 'play'; ui.draw(); await app.tale(); app.look(); app.tips(); },
    async found(o) { // a new family, and the story it starts with
      if (app.g.s) store.end(app.g.s); app.g.begin(o); ui.fresh(); ui.tab = 'road'; app.scene = 'play'; const first = !o.past; snd.quiet = true; if (first) { [0.3, 0.8, 1.3].forEach((t) => snd.knock(0.8, t)); } app.g.s.acts = 0; store.save(true, true); app.done(true);
      if (first) for (let i = 0; i < HB.INTRO.length; i++) { const cut = await ui.story(HB.INTRO[i], { pic: i < 2 ? HB.titleScene(i ? 0.25 : 1, { tall: innerWidth < innerHeight }) : HB.hallScene({ colour: o.colour, crest: o.crest, near: 0 }) }); if (cut) break; } else await ui.story(['A different family, a different winter.', 'The same three knocks.'], { pic: HB.titleScene(1, { tall: innerWidth < innerHeight }) });
      snd.quiet = false; ui.draw(); app.tips();
    },
    setOut(r) { if (app.g.setOut(r)) { snd.good(); app.done(); app.tips(); } },
    buy(id) { if (app.g.buy(id)) { snd.coin(4); snd.good(); app.done(); } else snd.no(); },
    carver() { if (app.g.carve()) { snd.coin(5); snd.page(); app.done(); } else snd.no(); },
    async pick(i, o) {
      if (app.busy || app.soon()) return; const s = app.g.s, c = s.road.cards[i]; const r = app.g.pick(i, o); if (!r) return snd.no();
      if (s.phase === 'fight') { snd.dice(); app.done(); app.tips(); await app.tumble(); return; } if (c.type === 'feast') { if (s.hero.mate) { snd.bells(); ui.say(`${s.hero.name} and ${s.hero.mate.name}. The fiddler plays until dawn.`); } } else snd.click();
      app.done(); if (c.type === 'market' && !o.leave) app.again = i; app.shop(); app.tips();
    },
    shop() { const s = app.g.s; if (app.again === undefined || !s || s.queue.length || s.phase !== 'road') return; const i = app.again; app.again = undefined; if (s.road.cards[i] && s.road.cards[i].type === 'market') ui.market(i); },
    /* Something on the road was opened. It stays opened, also after a reload */
    look(i) { const s = app.g.s; if (!s || s.phase !== 'road' || s.queue.length || app.scene !== 'play' || (i !== undefined && app.soon())) return; const c = s.road.cards; if (i === undefined) i = c.findIndex((q) => q.open); if (i < 0 || !c[i]) return; if (c[i].type === 'market') return ui.market(i); if (!c[i].open) { c[i].open = 1; app.done(); } ui.event(i, c[i].id); },
    async event(i, k, a) {
      const s = app.g.s, card = s.road && s.road.cards[i], out = app.g.pick(i, { choose: k }); if (!out) return; snd.page(); app.done();
      const lines = out.map(([t, v]) => (t === 'gold' ? (v < 0 ? `${HB.num(-v)} gold lighter` : `${HB.num(v)} gold`) : t === 'hp' ? (v < 0 ? `${HB.num(-v)} health lost` : v ? `${HB.num(v)} health back` : '') : t === 'max' ? `${HB.num(v)} more health for life` : t === 'renown' ? `${HB.num(v)} renown` : t === 'trait' ? `New trait: ${HB.TR[v].name}` : '')), say = (bad) => { const l = lines.filter((t, i) => t && (out[i][1] < 0) === bad); return l.length ? el(bad ? 'p.bad' : 'p.good', null, l.join('. ') + '.') : null; }; ui.open({ title: 'What came of it', body: [el('p', null, HB.fill(a.say, card)), say(false), say(true)], acts: [['Go on', () => { ui.close(); if (s.phase === 'fight') app.tumble(); else app.tips(); }]] });
    },
    choose(i, d, f) { if (app.soon()) return; const q = app.g.s.queue[0], kind = q && q.kind, s = app.g.s; if (!app.g.choose(i, d, f)) return snd.no(); if (i < 0) snd.click(); else if (kind === 'forge' || kind === 'mark') snd.carve(); else snd.good(); app.done(kind === 'mark'); if (s.phase === 'end') app.done(true); app.shop(); app.tips(); },
    redraw() { if (app.g.redraw()) { snd.dice(3); app.done(); } },
    goHome() { const s = app.g.s, h = s.hero, n = app.g.kids(); ui.open({ x: true, title: 'Go home?', body: [el('p', null, `${h.name} hangs up the sword at ${h.age}, keeps everything, and leaves two marks on the dice instead of one.`), el('p.soft', null, h.mate ? `${n === 1 ? 'One child is' : n + ' children are'} waiting.` + (n < 3 ? ' The longer the road, the bigger the family.' : '') : 'Nobody is waiting, but the fire is lit.')], acts: [['Go home', () => { ui.close(true); if (app.g.retire()) { snd.bells(); app.done(true); app.tips(); } }], ['Keep going', () => ui.close(), 'quiet']], soft: true }); },
    inherit(i) { if (app.soon()) return; if (app.g.inherit(i)) { snd.born(); ui.tab = 'road'; ui.hush(); app.done(true); if (app.g.s.tell) app.tale(); app.tips(); if (app.g.s.gen === HB.LAST && !app.g.s.won) app.lastNight(); } },
    async lastNight() { snd.quiet = true; [0.2, 0.9, 1.6].forEach((t) => snd.knock(1, t)); await ui.story([`${app.g.s.hero.name} is the fiftieth.`, 'It is snowing. Nobody has touched supper.', 'Three knocks.'], { pic: HB.titleScene(1, { hall: 30, tall: innerWidth < innerHeight }) }); snd.quiet = false; },
    carryOn() { app.g.carryOn(); app.done(true); },

    /* Fighting */
    lock(i) { if (app.busy || app.g.s.phase !== 'fight') return; if (app.g.lock(i)) { snd.keep(app.g.s.fight.dice[i].lock); store.save(); ui.draw(); } else snd.no(); },
    aim(i) { if (app.busy) return; if (app.g.aim(i)) { snd.click(); ui.draw(); } },
    async tumble(which) {
      const s = app.g.s, f = s && s.fight; if (!f) return; app.busy = true; document.body.classList.add('busy'); snd.dice(which ? which.length : f.dice.length); try { await ui.roll(which || f.dice.map((_, i) => i)); } finally { app.busy = false; document.body.classList.remove('busy'); } if (app.g.s !== s || s.fight !== f) return;
      ui.draw(); const t = app.g.tally(); if (t.top >= 3) { snd.match(t.top); if (t.top >= 4) ui.say({ 4: 'Four of a kind', 5: 'Five of a kind', 6: 'Six of a kind', 7: 'Seven of a kind' }[t.top]); } app.tell();
    },
    /* For screen readers: one line in one place, instead of the whole page again */
    tell() { const s = app.g.s, f = s && s.fight; if (!f) return; const t = app.g.tally(), N = { s: 'sword', b: 'arrow', f: 'flame', d: 'shield', h: 'heart', c: 'coin' }; $('live').textContent = f.foes.filter((q) => q.hp > 0).map((q) => ui.intent(q).say).join(' ') + ' You have ' + (Object.keys(N).filter((k) => t[k]).map((k) => t[k] + ' ' + N[k]).join(', ') || 'nothing') + `. ${f.rr} rerolls left.`; },
    /* Ask somebody on the dice for help */
    calling() {
      const s = app.g.s, g = app.g; if (app.busy || !g.calls()) return; const list = s.fight.dice.map((d, i) => [i, g.face(i)]).filter(([i, q]) => q && q.by && !s.fight.dice[i].twice);
      ui.open({ x: true, title: 'Who do you call on?', body: [el('p', null, g.calls() > 1 ? `What they carved counts twice this turn. You can do this ${g.calls()} more times in this life.` : 'What they carved counts twice this turn. You can do this once in a life.'), list.map(([i, q]) => { const l = s.line.find((z) => z.gen === q.g); return el('button.suitor', { on: () => { ui.close(true); if (!g.call(i)) return; const say = l && l.fate.how === 'fell' && i % 2 ? HB.CALLS_FELL : HB.CALLS; snd.good(); ui.say(`${q.by}: ${say[(q.g + s.gen) % say.length]}`); app.done(); app.tell(); } }, l ? el('span.portrait', { html: HB.face(l.look, { age: Math.min(82, l.age), dead: l.fate.how === 'fell', colour: HB.COLOURS[s.colour] }) }) : null, el('span.txt', null, el('b', null, q.by), el('small', null, `${HB.nth(q.g)} generation. Carved ${HB.FACE[q.t].name.toLowerCase()} ${q.n}.`))); })] });
    },
    async reroll() { if (app.busy || app.g.s.phase !== 'fight') return; const which = app.g.s.fight.dice.map((d, i) => (!d.gone && !d.ice && !d.lock ? i : -1)).filter((i) => i >= 0); if (!app.g.reroll()) return snd.no(); app.g.s.acts++; store.save(); app.sung(); ui.draw(); await app.tumble(which); app.tips(); },
    async strike() {
      if (app.busy || app.soon() || app.g.s.phase !== 'fight') return; const s = app.g.s, foes = s.fight.foes.map((f) => Object.assign({}, f)), tune = app.tune(); app.busy = true; app.hold = tune; document.body.classList.add('busy'); ui.hush(); const ev = app.g.strike(), got = (k) => ev.find((e) => e.e === k), free = got('freed'); if (free) s.tell = { freed: free.region }; if (s.won === 'new') s.tell = { end: s.end }; s.acts++; store.save(s.phase !== 'fight');
      try { await ui.play(ev, foes); } finally { app.busy = false; app.hold = null; document.body.classList.remove('busy'); } if (app.g.s !== s) return;
      const purse = got('purse'); if (purse) { snd.on(purse); ui.note(`${HB.num(purse.n)} gold`, null, 'c'); } const av = got('avenged'); if (av) { snd.on(av); ui.note('A grudge settled', `That was for ${av.by}. Your family does 2% more damage for good, and 3% more to bosses.`, 'skull'); }
      if (free) snd.on(free); await app.tale(); if (app.g.s !== s) return; app.sung(); ui.draw(); if (s.phase === 'fight') await app.tumble(); app.tips();
    },
    /* A story that is owed. It stays in the save until it has been told */
    async tale() { const s = app.g.s, t = s && s.tell; if (!t) return; if (REGIONS[t.freed]) await ui.story([`${REGIONS[t.freed].name} is free.`].concat(HB.TRUTHS[t.freed], t.freed === 9 && !s.won && s.gen < HB.LAST ? HB.READY : []), { pic: HB.scene(REGIONS[t.freed].id) }); if (t.wait) await ui.story(HB.WAIT, { pic: HB.titleScene(1, { hall: 30, tall: innerWidth < innerHeight }) }); if (HB.ENDS[t.end]) await app.ending(); if (app.g.s !== s) return; delete s.tell; s.acts++; store.save(true); ui.draw(); },
    async ask() { const s = app.g.s; if (app.busy || app.soon() || !app.g.ask()) return; s.tell = { end: s.end }; app.done(true); await app.tale(); },
    async ending() { const s = app.g.s, e = HB.ENDS[s.end]; app.hold = 'hall'; await ui.story(e.lines.map((l) => l.replace('{n}', s.line.length)), { pic: HB.hallScene(Object.assign(ui.hallOf(1))) + `<span class="gueststar">${HB.beast(s.end === 'chair' ? 'guestkind' : 'guest')}</span>`, dark: s.end === 'door' }); app.hold = null; },

    /* A word of help the first time something comes up */
    tips() {
      const s = app.g.s; if (!s || ui.telling || ui.dlg.length || app.scene !== 'play') return; const f = s.fight, q = s.queue[0], h = s.hero;
      if (s.phase === 'fight') { if (s.tips.dice && f.dice.some((d, i) => (app.g.face(i) || {}).t === 'w') && !s.tips.crown) return ui.tip('crown', 'The crown joins whatever you rolled most of, and counts as one more of it.'); if (f.turn === 1 && !s.tips.dice) return ui.tip('dice', 'Tap the dice you want to keep, then reroll the rest. Three alike count for more. The striped part of a health bar is what this roll takes off.'); if (app.g.calls() && !s.tips.call && f.dice.some((d, i) => (app.g.face(i) || {}).by)) return ui.tip('call', 'A die is showing something an ancestor carved. Once in a life you can call on them, and it counts twice.'); if (f.foes.length > 1) return ui.tip('aim', 'Tap an enemy to aim at it. What is left of a killing blow carries over to the next one.'); if (f.turn > 1) return ui.tip('does', 'The bubble over an enemy shows what it does next. Shields stop it.'); return; }
      if (q && s.phase !== 'legacy' && q.kind === 'forge') return ui.tip('carve', 'Blanks and small numbers are good places to carve.'); if (q && q.kind === 'mark' && (q.paid || ui.mourned === s.gen)) return ui.tip('mark', 'This is how a family gets stronger. These dice are handed down for fifty generations.');
      if (s.phase === 'road' && !q && h.step === 2) return ui.tip('ways', 'Each way on shows what you win. Nine stops, then the boss. Between fights you heal a little.'); if (s.phase === 'road' && !q && h.step === 5) return ui.tip('home', 'You can go home from here on. Go on for more, or go home alive and leave two marks instead of one.'); if (s.phase === 'heirs') return ui.tip('heirs', 'Children mix their parents’ looks and traits. If both parents share one, it comes out stronger.'); if (s.phase === 'hall' && s.gen === 2) return ui.tip('house', 'Gold is for the house. What you build helps everybody who comes after.');
      if (s.phase === 'hall' && s.short >= 3 && s.freed) return ui.tip('short', 'Three short lives in a row. Go somewhere you have already freed, and bring something home for the next one.');
      if (s.phase === 'hall' && s.nem.length && s.gen > 2) return ui.tip('nem', `${s.nem[0].name} is still out there, with something of yours. Whoever gets it back, gets it back better.`);
    },
    tune() { const s = app.g.s; if (app.hold) return app.hold; if (app.scene === 'title' || !s) return 'hall'; if (s.phase === 'fight') return s.fight.type === 'guest' ? 'guest' : ['boss', 'grudge'].includes(s.fight.type) ? 'boss' : REGIONS[s.hero.region].id; return s.phase === 'road' && s.hero.region < 10 ? REGIONS[s.hero.region].id : 'hall'; },

    /* Settings */
    settings() {
      if (app.busy) return;
      const s = app.g.s, range = (k, name) => el('label.field.range', null, el('span', null, name), el('input', { type: 'range', id: 'set-' + k, min: 0, max: 1, step: 0.05, value: app.set[k], 'aria-label': name, input: (e) => { app.set[k] = +e.target.value; app.apply(); snd.wake(); if (k === 'sfx') snd.click(); } })), way = HB.install.way();
      const share = globalThis.claude && globalThis.claude.use ? el('div.pair', { id: 'claude-ui' }) : null; ui.open({ x: true, title: 'Settings', body: [range('music', 'Music'), range('sfx', 'Sounds'), el('label.field.check', null, el('input', { type: 'checkbox', id: 'set-fast', checked: app.set.fast, input: (e) => { app.set.fast = e.target.checked; app.apply(); } }), el('span', null, 'Faster fights')), matchMedia('(pointer: fine)').matches ? el('p.soft', null, 'Keys in a fight: 1 to 7 keep a die, R rerolls, S strikes, arrows aim.') : null, way ? el('button.opt', { on: () => (way === 'ask' ? HB.install.go() : ui.open({ x: true, title: 'Put it on your home screen', body: [el('p', null, 'In Safari, press the Share button, then “Add to Home Screen”. It opens on its own and works without a signal.')] })) }, el('b', null, 'Install the game'), el('small', null, 'Opens like an app and works without a signal')) : null,
        s && app.scene === 'play' ? el('button.opt', { on: () => { ui.close(true); app.scene = 'title'; ui.hush(); ui.draw(); } }, el('b', null, 'Back to the title')) : null, el('button.opt', { on: () => app.moving() }, el('b', null, 'Move your save'), el('small', null, 'Copy it to another device or browser')), s ? el('button.opt', { on: () => ui.open({ x: true, title: 'Start over?', body: [el('p', null, `House ${s.house} ends at the ${HB.nth(s.gen)} generation. The portraits, the dice and the house are gone. This can’t be undone.` + (s.wins ? ' New beginnings and harder winters stay open.' : ''))], acts: [['End this bloodline', () => app.wipe(), 'big danger'], ['Keep it', () => ui.close(), 'quiet']], soft: true }) }, el('b', null, 'Start over')) : null, share] }); if (share) app.chrome(share);
    },
    async chrome(box) { try { const u = await globalThis.claude.use('ui'); if (!u || !box.isConnected) return; const add = (t, fn) => box.append(el('button.quiet', { on: () => { Promise.resolve(fn.call(u)).catch(() => {}); } }, t)); if (u.openShare) add('Share', u.openShare); if (u.openComments) add('Comments', u.openComments); } catch (e) { /* not in claude.ai */ } },
    moving() {
      const s = app.g.s, box = el('textarea', { id: 'code', rows: 4, 'aria-label': 'Save code', spellcheck: 'false', placeholder: 'Paste a code here' }), msg = el('p.good', { role: 'status' }); let sure = null; if (s) box.value = store.code();
      ui.open({ x: true, title: 'Move your save', body: [el('p', null, 'Copy this code and paste it into the game somewhere else. Or paste a code here and load it.'), box, msg], acts: [['Copy the code', async () => { if (!s) { msg.textContent = 'There is nothing to copy yet.'; return; } box.value = store.code(); try { await navigator.clipboard.writeText(box.value); msg.textContent = 'Copied.'; } catch (e) { box.focus(); box.select(); msg.textContent = 'Press and hold the code to copy it.'; } }, 'quiet'], ['Load this code', () => { const d = Store.decode(box.value); if (!d) { msg.textContent = 'That is not a Hero’s Bloodline code. Check that all of it was copied.'; return; } if (s && sure !== box.value) { sure = box.value; msg.textContent = `That is House ${d.house}, generation ${d.gen}. It will replace House ${s.house}, generation ${s.gen}. Press again to load it.`; return; } ui.close(true); const same = s && s.id === d.id; if (s && !same) store.end(s); store.back(d.id); d.acts = Math.max(d.acts, same ? s.acts : 0, +(store.synced() || '').split(d.id + ':')[1] || 0) + 1; use(d); store.save(true, true); }]] });
    },
    wipe() { ui.close(true); app.past(); store.end(app.g.s); use(null); },
    apply() { snd.vol.music = app.set.music; snd.vol.sfx = app.set.sfx; snd.volume(); document.body.classList.toggle('fast', app.set.fast); disk.set(SETTINGS, JSON.stringify(app.set)); },
  };
  const ui = (app.ui = new HB.UI(app)); function use(d) { app.g = d ? Game.load(d) : new Game(); if (!d) app.scene = 'title'; ui.fresh(); app.again = undefined; ui.draw(); app.look(); }
  const store = (app.store = new Store({ state: () => app.g.s, use, calm: () => !app.busy && !ui.dlg.length && !ui.telling, ask: (a, b, keep, take) => { const say = (s) => `House ${s.house}, generation ${s.gen}, ${s.line.reduce((n, l) => n + l.won, 0)} fights won`; ui.open({ title: 'You have two families', body: [el('p', null, 'On this device: ' + say(a) + '.'), el('p', null, 'With your account: ' + say(b) + '.'), el('p', null, 'Which one do you want to keep?')], acts: [['The one on this device', () => { ui.close(); keep(); }, 'quiet'], ['The one with my account', () => { ui.close(); take(); }, 'quiet']] }); } }));

  /* ---------- Keys ---------- */
  addEventListener('keydown', (e) => {
    if (e.repeat && e.key === 'Enter' && e.target.tagName === 'BUTTON') { e.preventDefault(); return; } snd.wake(); const modal = !$('modal').hidden, tag = e.target.tagName; if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab' && (modal || ui.telling)) { const box = modal ? $('sheet') : $('story'), all = [...box.querySelectorAll('button:not(:disabled),input,textarea,summary')], i = all.indexOf(document.activeElement); if (all.length) { e.preventDefault(); all[(i + (e.shiftKey ? all.length - 1 : 1)) % all.length].focus(); } return; }
    if (e.key === 'Escape' && modal) { const x = $('sheet').querySelector('.x'); if (x) x.click(); return; } if (modal || ui.telling || /INPUT|TEXTAREA/.test(tag) || e.repeat) return;
    const s = app.g.s; if (app.scene !== 'play' || !s || s.phase !== 'fight') return; const k = e.key.toLowerCase();
    if (k >= '1' && k <= '7') app.lock(+k - 1); else if (k === 'r') app.reroll(); else if (k === 's') app.strike(); else if (k === 'arrowright' || k === 'arrowleft') { const n = s.fight.foes.length; let t = s.fight.target; for (let j = 0; j < n; j++) { t = (t + (k === 'arrowright' ? 1 : n - 1)) % n; if (s.fight.foes[t].hp > 0) break; } app.aim(t); }
  });
  addEventListener('pointerdown', () => snd.wake()); document.addEventListener('visibilitychange', () => { snd.sleep(document.hidden); if (document.hidden) store.leaving(); }); addEventListener('pagehide', () => store.leaving());

  /* ---------- Go ---------- */
  function ground() { const b = $('stage').getBoundingClientRect(); if (b.width) $('stage').style.setProperty('--g', Math.round(Math.max(b.width / 1200, b.height / 600) * 58) + 'px'); }
  function boot(hot) {
    try { Object.assign(app.set, JSON.parse(disk.get(SETTINGS) || '{}')); } catch (e) { /* defaults are fine */ } let d = store.first(); if (hot && hot.save) { const o = Store.read(hot.save); if (o && (!d || o.id !== d.id || o.acts > d.acts)) d = o; } if (d) app.g = Game.load(d); if (hot && hot.scene === 'play' && d) app.scene = 'play';
    app.apply(); new ResizeObserver(ground).observe($('stage')); ground(); ui.draw(); store.link(); setInterval(() => { snd.frame(app.tune()); }, 100); setInterval(() => store.tick(), 700); setInterval(() => { if (app.g.s && !document.hidden && app.scene === 'play') app.g.s.t++; }, 1000);
  }
  globalThis.HBapp = app; const hot = globalThis.claude && globalThis.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ save: app.g.s ? JSON.stringify(app.g.s) : null, scene: app.scene })); if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data ? hot.data : {});
})();
