/* Everything made of HTML: the gauges while digging, the garden panel, dialogs and story captions.
   Names, numbers and sentences always go in as text. Only our own drawings go in as markup. */
(function (root) {
  'use strict';
  const DH = root.DH, { LAYER, H, BIOMES, ORES, RELICS, SETS, PAGES, FOLK, BADGES, SCARVES } = DH, short = DH.short;
  const $ = (id) => document.getElementById(id);
  const el = (spec, at, ...kids) => {
    const [tag, ...cls] = spec.split('.'), n = document.createElement(tag);
    if (cls.length) n.className = cls.join(' ');
    for (const k in at || {}) {
      const v = at[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') n.addEventListener('click', v);
      else if (k === 'css') for (const p in v) n.style.setProperty(p, v[p]);
      else if (k === 'draw') n.innerHTML = v; // a drawing from art.js
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat(3).filter((c) => c !== null && c !== undefined && c !== false && c !== ''));
    return n;
  };
  const ico = (name, cls) => el('span.ico' + (cls ? '.' + cls : ''), { draw: DH.ICON[name] });
  const art = (svg) => el('span.art', { draw: svg });
  const gems = [], gem = (i) => el('img', { src: gems[i] || (gems[i] = DH.gemSprite(i).toDataURL()), alt: '', width: 40, height: 40, draggable: 'false' });
  const walls = [], wall = (L) => walls[L] || (walls[L] = 'url(' + DH.swatch(L, 11, 5, 44).toDataURL('image/jpeg', 0.86) + ')');
  const text = (n, v) => { if (n._t !== v) { n._t = v; n.textContent = v; } };
  const css = (n, k, v) => { const c = n._c || (n._c = {}); if (c[k] !== v) { c[k] = v; if (k[0] === '-') n.style.setProperty(k, v); else n.style[k] = v; } };
  const flag = (n, k, on) => { const c = n._f || (n._f = {}); on = !!on; if (c[k] !== on) { c[k] = on; n.classList.toggle(k, on); } };
  const oreName = (i) => ORES[i].name.toLowerCase();
  const folk = (id) => FOLK.find((f) => f.id === id);
  const spelled = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const pct = (v) => (Math.max(0, Math.min(1, v)) * 100).toFixed(1) + '%';
  /* "45 s of light" and "54 s of light" become "45 → 54 s of light" */
  const change = (a, b) => {
    const A = a.split(' '), B = b.split(' '); let s = 0, p = 0;
    while (s < Math.min(A.length, B.length) && A[A.length - 1 - s] === B[B.length - 1 - s]) s++;
    while (p < Math.min(A.length, B.length) - s && A[p] === B[p]) p++;
    if (!s && !p) return b;
    return [...A.slice(0, p), A.slice(p, A.length - s).join(' '), '→', B.slice(p, B.length - s).join(' '), ...B.slice(B.length - s)].join(' ');
  };
  const TABS = [['shop', 'Upgrades', 'shop'], ['orders', 'Orders', 'list'], ['museum', 'Museum', 'museum'], ['journal', 'Journal', 'page'], ['crew', 'Crew', 'crew']];

  /* What to do next, in one sentence */
  DH.objective = (g) => {
    const k = g.depots, inn = (i) => BIOMES[i].name.replace(/^The /, 'the ');
    if (g.endings.size) {
      if (g.endings.size < 2) return ['star', 'The other morning is still down there, at 1,000\u00a0m.'];
      if (g.relics.size < 30) return ['star', (30 - g.relics.size === 1 ? 'One relic is' : 30 - g.relics.size + ' relics are') + ' still buried. Or dig a new hole.'];
      return ['star', 'This hole is finished. The next one is knocking.'];
    }
    if (k > 0 && !g.pages.has(k - 1)) return ['page', 'Find page ' + spelled[k - 1] + ' in ' + BIOMES[k - 1].name.replace(/^The /, 'the ') + '. It opens the hatch at ' + k * LAYER + '\u00a0m.'];
    if (k < 9 && !g.pages.has(k)) return ['page', 'Find page ' + spelled[k] + ', about halfway down ' + inn(k) + '. It opens the way below ' + (k + 1) * LAYER + '\u00a0m.'];
    if (k < 9) return ['home', 'Next: the depot at ' + (k + 1) * LAYER + '\u00a0m.' + (g.best ? ' Best so far: ' + g.best + '\u00a0m.' : '')];
    if (!g.pages.has(9)) return ['page', 'Find page ten in the Underside.'];
    return ['star', 'Dig to the last block, at ' + DH.short(H) + ' m.'];
  };

  class UI {
    constructor(app) {
      this.app = app; this.tab = 'shop'; this.shelf = 'relics'; this.begin = 0; this.fresh = new Set(); this.queue = []; this.coin = null; this.got = 0; this.last = null; this.toastKeys = new Map();
      document.querySelectorAll('[data-icon]').forEach((n) => { n.innerHTML = DH.ICON[n.dataset.icon]; });
      this.root = $('app');
      for (const id of ['lamp', 'lamp-n', 'bag', 'money', 'streak', 'sign-page', 'sign-relic', 'core', 'core-rock', 'core-flag', 't-home', 't-jar', 't-bomb', 't-rush', 'banner', 'toasts', 'hint', 'shed', 'purse', 'tabs', 'page', 'aim', 'from', 'b-dive', 'story', 'story-line', 'modal', 'sheet', 'title-note', 'b-go']) this[id] = $(id);
      this.fill = this.lamp.querySelector('.fill'); this.rock = BIOMES.map((b) => el('i', { css: { '--c': b.pal.base } })); this['core-rock'].append(...this.rock);
      TABS.forEach(([id, name, icon]) => { const b = el('button', { role: 'tab', id: 'tab-' + id, 'aria-controls': 'page', on: () => { app.snd.click(); this.show(id); } }, ico(icon), name); this.tabs.append(b); });
      this.tabs.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; const on = [...this.tabs.children].filter((b) => !b.hidden), n = on[(on.indexOf(document.activeElement) + d + on.length) % on.length]; n.focus(); n.click(); e.preventDefault(); e.stopPropagation(); });
      this.sheet.tabIndex = -1;
      this.modal.addEventListener('pointerdown', (e) => { if (e.target !== this.modal) return; e.preventDefault(); if (this.now && this.now.x) this.close(); });
      this.modal.addEventListener('keydown', (e) => this.trap(e));
    }
    scene(s) { this.root.dataset.scene = s; }

    /* ---------- While digging ---------- */
    hud(g, view, dt) {
      const p = g.p, max = g.maxLight(), dive = g.mode === 'dive', safe = !dive || p.y < 0 || g.depotAt(p.x, p.y), cost = safe ? 0 : g.homeCost(), low = dive && !safe && g.light < cost + 5;
      text(this['lamp-n'], String(Math.ceil(g.light))); css(this.fill, 'transform', 'scaleX(' + Math.max(0, g.light / max).toFixed(4) + ')');
      css(this.lamp, '--need', (cost / max * 100).toFixed(1) + '%'); css(this.lamp, '--tick', (1000 / max).toFixed(2) + '%'); flag(this.lamp, 'low', low); flag(this.lamp, 'late', dive && !safe && g.light <= cost);
      const sec = Math.ceil(g.light); if (this.sec !== sec) { this.sec = sec; this.lamp.setAttribute('aria-valuenow', sec); this.lamp.setAttribute('aria-valuemax', max); }
      const cap = g.cap(); text(this.bag.lastChild, g.bagN + '/' + cap); css(this.bag, '--full', pct(g.bagN / cap)); flag(this.bag, 'full', g.bagN >= cap);
      if (view.got !== this.got) { this.got = view.got; this.bag.classList.remove('pop'); void this.bag.offsetWidth; this.bag.classList.add('pop'); }
      text(this.money.lastChild, short(this.count(g.coins, dt)));
      const st = g.streak >= 3 && dive; flag(this.streak, 'on', st); if (st) { text(this.streak.firstChild, 'Streak ' + g.streak + ', +' + 4 * Math.min(g.streak - 2, 15) + '%'); css(this.streak.lastChild, 'transform', 'scaleX(' + (g.streakT / 4).toFixed(3) + ')'); }
      this.signT = (this.signT || 0) - dt; if (this.signT <= 0) { this.signT = 0.15; this.signs(g, dive); }
      const d = g.mode === 'travel' ? Math.max(0, Math.round(view.where(g).y)) : g.depth(); text(this['core-flag'].firstChild, d + ' m'); css(this['core-flag'], 'transform', 'translateY(' + (d / H * this.core.clientHeight).toFixed(1) + 'px)'); flag(this['core-flag'], 'new', dive && d === g.best && g.best > g.paidDepth);
      if (this.deep !== g.best || this.stops !== g.depots) { this.deep = g.best; this.stops = g.depots; this.rock.forEach((n, L) => { flag(n, 'dark', g.best <= L * LAYER); flag(n, 'stop', g.depots > L); }); }
      flag(this['t-home'], 'now', low && g.light > cost); flag(this['t-home'], 'none', dive && (p.y < 0 || (!safe && g.light <= cost))); flag(this['t-home'], 'go', dive && !low && g.bagN >= cap && g.stats.trips < 6);
      const tool = (n, have, tip) => { n.hidden = !(have || g.tips.has(tip)); text(n.querySelector('em'), String(have)); flag(n, 'none', !have); };
      tool(this['t-jar'], g.jars, 'h-jar'); tool(this['t-bomb'], g.bombs, 'h-bomb');
      const r = this['t-rush'], on = g.rushT > 0; r.hidden = !g.rushOpen(); flag(r, 'on', on); flag(r, 'ready', !on && g.rush >= 1); css(r, '--p', pct(on ? g.rushT / g.val('rush') : g.rush));
      if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) flag(this.hint, 'on', false); }
      if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) { flag(this.banner, 'on', false); this.bigNews = false; if (this.nextSay) { const n = this.nextSay; this.nextSay = null; this.say(...n); } } }
    }
    count(to, dt) { if (this.coin === null || Math.abs(to - this.coin) < 1) this.coin = to; else this.coin += (to - this.coin) * Math.min(1, dt * 9); return Math.round(this.coin); }
    signs(g, dive) {
      const point = (n, label, a, near) => { flag(n, 'on', true); text(n.children[1], label); n.lastChild.style.display = near ? '' : 'none'; if (near) css(n.lastChild, 'transform', 'rotate(' + Math.round(Math.atan2(a.dx, -a.dy) * 57.3) + 'deg)'); };
      const s = this['sign-page'], r = this['sign-relic'], a = dive && g.p.y >= 0 ? g.goal() : null, b = dive && g.p.y >= 0 ? g.relicNear() : null;
      if (!a) flag(s, 'on', false); else point(s, a.kind === 'page' ? (a.near ? 'Page ' + a.d + ' m' : 'Page ? m') : (a.kind === 'last' ? 'Bottom ' : a.kind === 'hatch' ? 'Way down ' : 'Depot ') + a.d + ' m', a, a.near && a.d > 0); if (a) s.firstChild.style.display = a.kind === 'page' ? '' : 'none';
      if (!b) flag(r, 'on', false); else point(r, 'Relic ' + Math.max(1, Math.round(b.d)) + ' m', b, true);
    }
    say(title, line, sec, big) { if (this.bigNews && !big && this.bannerT > 0) { this.nextSay = [title, line, sec]; return; } this.bigNews = !!big; text(this.banner.firstChild, title); text(this.banner.lastChild, line || ''); this.banner.lastChild.style.display = line ? '' : 'none'; flag(this.banner, 'on', true); this.bannerT = sec || 3; }
    quiet() { flag(this.banner, 'on', false); flag(this.hint, 'on', false); this.bannerT = this.hintT = 0; this.bigNews = false; this.nextSay = null; }
    tip(g, key, line, sec) { if (key) { if (g.tips.has(key)) return false; g.tips.add(key); } text(this.hint, line); flag(this.hint, 'on', true); this.hintT = sec || 6; return true; }
    toast(pic, title, line, key) {
      const old = key && this.toastKeys.get(key); if (old) old.remove();
      const n = el('div.toast', null, pic, el('div', null, title, line && el('small', null, line))); this.toasts.append(n); if (key) this.toastKeys.set(key, n);
      while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
      setTimeout(() => { n.classList.add('off'); setTimeout(() => n.remove(), 260); }, line ? 3800 : 2600);
    }

    /* Things the rules report */
    on(e, g) {
      const touch = this.app.touch, k = (a, b) => (touch ? a : b);
      switch (e.type) {
        case 'layer': this.say(BIOMES[e.L].name, e.first ? BIOMES[e.L].line : e.L * LAYER + ' m', e.first ? 3.6 : 1.8); break;
        case 'arrive': this.say(BIOMES[DH.layerOf(g.p.y)].name, 'Depot ' + e.depot + ', ' + e.depot * LAYER + ' m', 2); break;
        case 'depot': this.say('Depot ' + e.k, (g.twist === 'dim' ? 'The lift' : 'It fills your lamp once a trip, and the lift') + ' stops at ' + e.k * LAYER + ' m from now on.', 4.2, true); this.fresh.add('crew'); break;
        case 'hatch': this.toast(ico('lock'), 'The hatch at ' + e.k * LAYER + ' m is open'); break;
        case 'locked': this.tip(g, null, e.k === 10 ? 'Something is holding the last block shut. Page ten knows how to ask.' : 'Locked. The page hidden on this layer opens it. The sign up top points the way.', 6); break;
        case 'ore': if (e.first) { this.toast(gem(e.i), 'New: ' + ORES[e.i].name, 'Sells for ' + short(g.oreValue(e.i))); this.fresh.add('museum'); this.shelf = 'ores'; } this.tip(g, 'h-ore', ORES[e.i].name + '! Fill your bag, then take it home to sell.'); if (e.dusted) this.tip(g, 'h-dust', 'With a full bag, better stones push out worse ones. The rest turns to dust you can still sell.'); break;
        case 'bagFull': this.tip(g, 'h-full', 'Bag full. ' + k('Tap Home', 'Press H') + ' to go and sell it.'); break;
        case 'rushReady': this.tip(g, 'h-rush', k('Rush is ready. Tap the bolt', 'Rush is ready. Press Space') + ' for four times the power, and it burns no light.'); break;
        case 'rushEnd': if (e.n >= 8) this.toast(ico('bolt'), e.n + ' blocks in one rush', e.n >= g.stats.bestRush && g.stats.rushes > 1 ? 'Your best yet' : ''); break;
        case 'gift': this.tip(g, 'h-' + e.kind, e.kind === 'bomb' ? 'A bomb. It clears a wide hole and will not hurt you, but gas will.' + k('', ' Press B.') : 'A jar of light. Open it when the dark gets close.' + k('', ' Press F.')); break;
        case 'tooHard': this.tip(g, null, 'Too tough for this drill. Go around, or come back with a better one.', 3); break;
        case 'lowLight': if (e.late) this.tip(g, null, g.depots ? 'Not enough light for the winch. Head for the shaft or a depot.' : 'Too late for the winch. Climb!', 2); else this.tip(g, 'h-low', 'Your lantern is running down. ' + k('Tap Home', 'Press H') + ' and the winch pulls you up. The striped part of the bar is what the ride costs.', 8); break;
        case 'tooFar': this.tip(g, null, g.depots ? 'Not enough light for the winch. Head for the shaft or a depot.' : 'Too late for the winch. Climb!', 3); break;
        case 'slip': this.tip(g, 'h-slip', 'Nothing to hold on to up there. Go to a wall and climb that.', 4); break;
        case 'noRefill': this.toast(ico('lamp'), 'Already filled here', 'Each depot fills your lamp once a trip', 'refill'); break;
        case 'wobble': if (DH.layerOf(e.y) === 1) this.tip(g, 'h-rock', 'That boulder is about to drop. Get out from under it.', 4); break;
        case 'refill': break;
        case 'sack': this.toast(ico('coin'), 'You got your sack back', '+' + short(e.v) + ' coins'); break;
        case 'sold': this.toast(ico('coin'), 'Parcel tube: +' + short(e.sum.total)); break;
        case 'order': if (g.mode === 'dive') this.toast(ico('list'), folk(e.who).name + ' paid ' + short(e.pay), '', 'order'); break;
        case 'badge': { const b = BADGES.find((q) => q.id === e.id); this.toast(ico('star'), 'Badge: ' + b.name, b.scarf ? 'You earned the ' + SCARVES.find((q) => q.id === b.scarf).name + ' scarf' : b.text); this.fresh.add('museum'); break; }
        case 'relic': this.fresh.add('museum'); this.shelf = 'relics'; this.app.after(0.7, () => this.relic(g, e.id, e.set)); break;
        case 'page': this.fresh.add('journal'); this.app.after(0.7, () => this.leaf(g, e.id)); break;
        default:
      }
    }

    /* ---------- The garden panel ---------- */
    home(g, sum) {
      this.last = sum; if (this.lastDepots !== g.depots) { this.begin = g.depots; this.lastDepots = g.depots; }
      this.quiet(); this.tab = 'shop'; this.page.scrollTop = 0; this.countIn = !!(sum && sum.items.length); this.wide = false; if (g.orders.length && !g.tips.has('orders')) { g.tips.add('orders'); this.fresh.add('orders'); this.askNews = true; } else this.askNews = false; this.garden(g); this.countIn = false;
    }
    tabsFor(g) { return { shop: true, orders: g.orders.length > 0, museum: g.relics.size + g.badges.size > 0 || g.stats.trips > 1, journal: g.pages.size > 0 || g.tips.has('layer1'), crew: g.depots > 0 }; }
    show(id) { this.tab = id; this.fresh.delete(id); this.page.scrollTop = 0; this.garden(this.app.game); }
    garden(g) { // redraw the panel
      const open = this.tabsFor(g), at = document.activeElement, key = at && this.shed.contains(at) ? at.dataset.k : null; if (!open[this.tab]) this.tab = 'shop';
      TABS.forEach(([id]) => { const b = $('tab-' + id); b.hidden = !open[id]; b.setAttribute('aria-selected', id === this.tab); b.tabIndex = id === this.tab ? 0 : -1; b.classList.toggle('fresh', this.fresh.has(id) && id !== this.tab); });
      this.tabs.hidden = Object.values(open).filter(Boolean).length < 2; this.page.setAttribute('aria-labelledby', 'tab-' + this.tab);
      const y = this.page.scrollTop; this.page.replaceChildren(...this[this.tab === 'shop' ? 'shop' : this.tab](g).filter(Boolean)); this.page.scrollTop = y;
      const [i, line] = DH.objective(g); this.aim.replaceChildren(ico(i), line);
      this.from_(g); if (key) { const n = this.shed.querySelector('[data-k="' + key + '"]'); (n && !n.disabled ? n : $('tab-' + this.tab)).focus({ preventScroll: true }); }
    }
    from_(g) {
      const pick = (k) => { this.begin = k; this.app.snd.click(); this.from_(g); };
      this['from'].replaceChildren(...(g.depots ? [0, ...Array.from({ length: g.depots }, (_, i) => i + 1)] : []).map((k) => el('button', { 'aria-pressed': String(k === this.fromK(g)), 'data-k': 'from' + k, on: () => pick(k) }, k ? k * LAYER + ' m' : 'Surface')));
      const on = this['from'].querySelector('[aria-pressed=true]'); if (on) this['from'].scrollLeft = on.offsetLeft - this['from'].clientWidth / 2 + on.offsetWidth / 2;
    }
    fromK(g) { return Math.min(this.begin, g.depots); }
    purseTick(g, dt) { const v = this.count(g.coins, dt); text(this.purse, v >= 1e7 ? short(v) : v.toLocaleString('en-US')); }

    receipt(g) {
      const s = this.last; if (!s) return null;
      const out = g.lastOut, lines = [];
      if (out && out.lost) lines.push(['The rest of the ore, worth ', el('b', null, short(out.lost)), ', is in a sack at ' + (out.y + 1) + ' m. Go and get it.']);
      if (s.dust) lines.push(['Dust and crumbs: ', el('b', null, '+' + short(s.dust))]);
      if (s.metres) lines.push(['New ground, ' + s.metres + ' m: ', el('b', null, '+' + short(s.record))]);
      s.orders.forEach((o) => lines.push([folk(o.who).name + ' paid ', el('b', null, short(o.pay)), o.gift ? ' and gave you a ' + (o.gift === 'bomb' ? 'bomb' : 'jar of light') + '.' : '.']));
      const part = s.given.filter((q) => !s.orders.some((o) => o.who === q.who)); part.forEach((q) => { const o = g.orders.find((w) => w.who === q.who); lines.push([q.n + ' ' + DH.oreWord(q.ore, q.n) + ' set aside for ' + folk(q.who).name + '. ', o && [o.got + ' of ' + o.need + ' so far, pays ', el('b', null, short(g.orderPay(o)))]]); });
      if (this.askNews) lines.push(['The neighbours have started asking for ore, and they pay more than double. See Orders.']);
      if (s.crew) lines.push(['Your crews dug up ', el('b', null, '+' + short(s.crew))]);
      const all = s.total + (s.record || 0) + (s.crew || 0) + s.orders.reduce((a, o) => a + o.pay, 0);
      const small = lines.length + s.items.length > 0 && !this.wide && !out && !this.askNews && innerWidth < 640; // on a phone the shop matters more than the slip
      return el('div.receipt' + (out ? '.dark' : '') + (small ? '.slim' : ''), null, el('h2', null, el('span', null, out ? 'The dark sent you home' : s.away ? 'Welcome back' : s.depth ? 'Back from ' + s.depth + ' m' : 'Back in the garden'), el('b', null, '+' + short(all)), small && el('button.more', { 'data-k': 'slip', on: () => { this.wide = true; this.garden(g); } }, 'Details')),
        el('ul.haul', null, s.items.map((q, i) => el('li', { css: { 'animation-delay': this.countIn ? 0.25 + i * 0.09 + 's' : null, 'animation-name': this.countIn ? null : 'none' }, title: ORES[q.ore].name }, gem(q.ore), String(q.n)))), !small && lines.map((l) => el('p', null, ...l)));
    }
    buyer(key, label, cost, coins, go, done) {
      if (done) return el('span.buy.done', null, ico('check'), done);
      const ok = coins >= cost, b = el('button.buy', { 'data-k': key, 'aria-disabled': String(!ok), 'aria-label': label + ', ' + short(cost) + ' coins', css: { '--p': pct(coins / cost) } }, ico('coin'), short(cost));
      b.addEventListener('click', () => { if (go()) this.bumped(key); else { this.app.snd.no(); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); } }); return b;
    }
    bumped(key) { this.garden(this.app.game); const b = this.page.querySelector('[data-row="' + key + '"]'); if (b) b.classList.add('bump'); }
    row(key, pic, title, line, now, bar, buy) { return el('div.row', { 'data-row': key }, pic, el('div', null, el('h3', null, title), line && el('p', null, line), now && el('p', null, el('b', null, now)), bar && el('i.pips', { css: { '--n': bar[1], '--k': pct(bar[0] / bar[1]) } })), buy); }

    shop(g) {
      const app = this.app, up = DH.UPGRADES.filter((u) => g.shown(u)), soon = DH.UPGRADES.filter((u) => !g.shown(u)).sort((a, b) => a.at - b.at)[0];
      const rows = up.map((u) => { const l = g.up[u.id], max = g.maxed(u.id), name = u.tiers ? u.tiers[l] : u.name; return this.row(u.id, art(DH.UPART[u.id]), name, l && innerWidth < 640 ? '' : u.does, max ? u.show(l) : change(u.show(l), u.show(l + 1)), u.max > 1 && [l, u.max], this.buyer(u.id, 'Upgrade ' + u.name, max ? 0 : g.cost(u.id), g.coins, () => app.buy(u.id), max && 'Best')); });
      const can = up.filter((u) => !g.maxed(u.id) && g.cost(u.id) <= g.coins).length;
      if (soon) rows.push(el('div.row.shut', null, ico('lock'), el('p', null, 'Something new on this shelf when you reach ' + soon.at + ' m.')));
      const kit = g.best >= 60 || g.bombs || g.jars ? [['bomb', 'Bomb', 'Clears a wide hole. Safe to stand on, unless there is gas about.', g.bombs, g.bombCap()], ['jar', 'Jar of light', 'Refills almost half your lantern.', g.jars, g.jarCap()]].map(([k, name, does, n, cap]) => this.row(k, art(DH.UPART[k]), name, does, n + ' of ' + cap + ' in your belt', null, this.buyer(k, 'Buy a ' + name.toLowerCase(), g.price(k), g.coins, () => app.supply(k), n >= cap && 'Full'))) : null;
      return [app.lost() && el('p.warn', null, 'This browser can’t save here. Before you close the game, open Settings, choose “Move your save” and copy the code.'), this.receipt(g), g.endings.size > 0 && el('div.row', null, ico('star'), el('div', null, el('h3', null, 'Dig a new hole'), el('p', null, 'A fresh garden, ten new pages and richer ore. You keep the museum.')), el('button.plain', { 'data-k': 'again', on: () => this.again() }, 'Look')), can > 1 && el('p.can', null, can + ' upgrades you can afford'), el('div.rows', null, rows), kit && el('h2.sub', null, 'For the belt'), kit && el('div.rows', null, kit)];
    }
    orders(g) {
      const app = this.app;
      return [el('h2.sub', null, 'What the neighbours want'), el('p', null, 'Orders fill from your bag as soon as you get home, and pay more than double. You can swap one per trip.'), el('div.rows', null, g.orders.map((o, i) => {
        const f = folk(o.who), L = DH.oreLayer(o.ore), line = o.line.replace('{n}', o.need).replace('{ores}', DH.oreWord(o.ore, 2)).replace('{ore}', DH.oreWord(o.ore, o.need)), pay = g.orderPay(o);
        return el('div.row.order', null, art(DH.FOLK_ART[o.who]), el('div', null, el('h3', null, f.name + ', ' + f.job.toLowerCase()), el('q', null, line)), el('div.foot', null,
          el('div.want', null, gem(o.ore), el('span', null, o.got + ' of ' + o.need + ' ' + DH.oreWord(o.ore, o.need), el('small', null, 'Found in ' + BIOMES[L].name.replace(/^The /, 'the ')))),
          el('span.pay', null, ico('coin'), short(pay), o.gift && ico(o.gift)), el('button.plain.quiet', { 'data-k': 'swap' + i, disabled: g.swaps < 1, on: () => app.swap(i) }, g.swaps < 1 ? 'Swapped' : 'Swap')));
      }))];
    }
    museum(g) {
      const deep = DH.layerOf(Math.max(0, g.best - 1)), kinds = [['relics', 'Relics'], ['ores', 'Ores'], ['badges', 'Badges'], ['scarves', 'Scarves']];
      const seg = el('div.seg', { role: 'group', 'aria-label': 'Museum room' }, kinds.map(([k, n]) => el('button', { 'aria-pressed': String(this.shelf === k), 'data-k': 'seg-' + k, on: () => { this.shelf = k; this.app.snd.click(); this.garden(g); } }, n)));
      const list = { relics: () => [el('h2.sub', null, g.relics.size + ' of 30 relics'), el('p', null, 'Three are buried on every layer. A full set gives you something for good.'), ...BIOMES.map((b, L) => L).filter((L) => L <= deep || g.relics.has(L * 3) || g.relics.has(L * 3 + 1) || g.relics.has(L * 3 + 2)).reverse().map((L) => { const done = g.setDone(L); return el('div.shelf' + (done ? '.done' : ''), null, el('h3', null, BIOMES[L].name, el('small', null, [0, 1, 2].filter((k) => g.relics.has(L * 3 + k)).length + ' of 3')), el('div.cases', null, [0, 1, 2].map((k) => { const id = L * 3 + k; return g.relics.has(id) ? el('button.case', { 'data-k': 'r' + id, css: { '--wall': BIOMES[L].pal.back }, on: () => this.relic(g, id, false, true) }, el('span', { draw: DH.RELIC_ART[id] }), RELICS[id].name) : el('div.case.none', null, ico('lock'), 'Still buried'); })), el('p', null, done ? SETS[L].text + '.' : 'Find all three: ' + SETS[L].text.charAt(0).toLowerCase() + SETS[L].text.slice(1) + '.')); })],
        ores: () => [el('h2.sub', null, g.oreKinds() + ' of 30 kinds of ore'), ...BIOMES.map((b, L) => L).filter((L) => L <= deep).reverse().map((L) => el('div.shelf', null, el('h3', null, BIOMES[L].name), el('div.cases.ores', null, [0, 1, 2].map((k) => { const i = L * 3 + k, n = g.oreLog[i]; return el('div.case' + (n ? '' : '.none'), null, gem(i), n ? ORES[i].name : 'Not found', el('small', null, n ? short(n) + ' dug, sells for ' + short(g.oreValue(i)) : ['Common', 'Uncommon', 'Rare'][k])); }))))],
        badges: () => [el('h2.sub', null, g.badges.size + ' of ' + BADGES.length + ' badges'), el('div.rows', null, BADGES.slice().sort((a, b) => g.badges.has(b.id) - g.badges.has(a.id)).map((b) => { const has = g.badges.has(b.id), s = b.scarf && SCARVES.find((q) => q.id === b.scarf); return el('div.row.badge' + (has ? '' : '.shut'), null, ico(has ? 'star' : 'lock'), el('div', null, el('h3', null, b.id === 'both' && !g.endings.size ? '???' : b.name), el('p', null, b.id === 'both' && !g.endings.size ? 'Not yet.' : b.text + (s ? '. Gives the ' + s.name + ' scarf.' : '.')))); }))],
        scarves: () => { const have = g.scarves(); return [el('h2.sub', null, 'Pip’s scarves'), el('div.scarves', null, SCARVES.map((s) => { const ok = have.has(s.id), b = BADGES.find((q) => q.scarf === s.id); return el('button', { 'aria-pressed': String(g.scarf === s.id), 'data-k': 'scarf-' + s.id, disabled: !ok, on: () => { g.scarf = s.id; this.app.snd.click(); this.app.save(); this.garden(g); } }, el('i', { css: { '--c': s.c, '--d': s.d } }), s.name, !ok && el('small', null, b.name)); }))]; } }[this.shelf]();
      return [seg, ...list];
    }
    journal(g) {
      const next = PAGES.findIndex((q, i) => !g.pages.has(i)), left = 10 - g.pages.size;
      return [el('h2.sub', null, g.pages.size + ' of 10 pages'), next >= 0 && next <= DH.layerOf(Math.max(0, g.best - 1)) && el('div.leaf.blank', null, 'Page ' + spelled[next] + ' is somewhere in ' + BIOMES[next].name.replace(/^The /, 'the ') + '. ' + (next < 9 ? 'Finding it opens the hatch at ' + (next + 1) * LAYER + ' m.' : 'Finding it is the last thing left to do before the bottom.')),
        ...PAGES.map((q, i) => i).filter((i) => g.pages.has(i)).reverse().map((i) => el('article.leaf', null, el('h3', null, PAGES[i].title), g.pageText[i].map((l) => el('p', null, l)))), left > 1 && el('div.leaf.blank', null, left + ' pages are still down there, one on each layer.')];
    }
    crew(g) {
      const app = this.app, wait = g.crewPending(), mul = (1 + g.has('val')) * (1 + 0.5 * g.loop), rate = (k, l) => short(DH.crewRate(k, l) * mul * 10 >= 100 ? DH.crewRate(k, l) * mul : 0) || '0', num = (k, l) => { const v = DH.crewRate(k, l) * mul; return v < 100 ? String(Math.round(v * 10) / 10) : rate(k, l); };
      return [el('div.receipt', null, el('h2', null, 'Waiting for you', el('b', null, short(wait))), el('p', null, g.crewPerMin() ? 'Your crews dig up ' + (g.crewPerMin() < 100 ? Math.round(g.crewPerMin() * 10) / 10 : short(g.crewPerMin())) + ' coins a minute, even while you are away. The crates hold ' + DH.CREW_HOURS + ' hours’ worth.' : 'Hire a crew at a depot and they keep digging while you are away.'), wait > 0 && el('p', null, el('button.plain', { 'data-k': 'collect', on: () => app.collect() }, 'Collect ' + short(wait)))),
        el('div.rows', null, Array.from({ length: g.depots }, (_, i) => g.depots - i).map((k) => { const l = g.crew[k] || 0, max = l >= DH.CREW_MAX; return this.row('crew' + k, art(DH.UPART.crew), 'Crew at ' + k * LAYER + ' m', l >= DH.CREW_MAX ? BIOMES[k - 1].name : 'Pays for itself in ' + DH.clock(DH.crewCost(k, l) / ((DH.crewRate(k, l + 1) - DH.crewRate(k, l)) * mul) * 60), max ? num(k, l) + ' coins a minute' : l ? num(k, l) + ' → ' + num(k, l + 1) + ' a minute' : num(k, 1) + ' coins a minute', [l, DH.CREW_MAX], this.buyer('crew' + k, (l ? 'Grow the crew at ' : 'Hire a crew at ') + k * LAYER + ' metres', max ? 0 : DH.crewCost(k, l), g.coins, () => app.crew(k), max && 'Full')); }),
          g.depots < 9 && el('div.row.shut', null, ico('lock'), el('p', null, 'Reach the depot at ' + (g.depots + 1) * LAYER + ' m to hire there too.')))];
    }

    /* ---------- Dialogs ---------- */
    get busy() { return !this.modal.hidden; }
    open(o) { if (this.now && o.queue) { this.queue.push(o); return; } this.back = this.now ? this.back : document.activeElement; this.now = o; this.sheet.className = o.kind || '';
      const acts = (o.acts || []).map(([label, go, cls]) => el('button.' + (cls || 'plain'), { on: () => { if (performance.now() - this.openAt < (o.slow || (o.queue ? 350 : 0))) return; this.app.snd.click(); go(); } }, label)); // a held key must not close a find
      this.sheet.replaceChildren(...[o.x && el('button.knob.flat.x', { 'aria-label': 'Close', on: () => this.close() }, ico('close')), o.stage, o.title && el('h2', { id: 'sheet-title' }, o.title), ...(o.body || []), acts.length && el('div.acts' + (o.two ? '.two' : ''), null, acts)].filter(Boolean));
      this.modal.hidden = false; this.sheet.scrollTop = 0; this.openAt = performance.now(); ((!o.slow && acts[0]) || this.sheet).focus({ preventScroll: true }); }
    hush() { clearTimeout(this.beatT); this.telling = null; this.story.hidden = true; }
    close() { const o = this.now; if (!o) return; this.now = null; this.modal.hidden = true; if (this.queue.length) this.open(this.queue.shift()); else if (this.back && this.back.isConnected && this.back !== document.body) this.back.focus({ preventScroll: true }); if (o.then) o.then(); }
    trap(e) {
      if (e.key === 'Escape') { if (this.now && (this.now.x || this.now.esc)) this.close(); e.preventDefault(); e.stopPropagation(); return; }
      if (e.key !== 'Tab') return; const f = [...this.sheet.querySelectorAll('button:not(:disabled), input, textarea')], a = f[0], z = f[f.length - 1]; if (!f.length) return;
      if (e.shiftKey && (document.activeElement === a || document.activeElement === this.sheet)) { z.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); }
    }
    relic(g, id, set, again) {
      const r = RELICS[id], L = (id / 3) | 0, n = [0, 1, 2].filter((k) => g.relics.has(L * 3 + k)).length;
      this.open({ kind: 'found', queue: true, esc: true, x: again, title: r.name, stage: el('div.stage', { css: { '--wall': wall(L) }, draw: DH.RELIC_ART[id] }), body: [el('p.says', null, DH.relicText(id, g.relics)), set ? el('p.won', null, 'That is the full set. ' + SETS[L].text + '.') : el('p', null, BIOMES[L].name + ', ' + n + ' of 3 relics')], acts: again ? [] : [['Keep digging', () => this.close(), 'big']] });
    }
    leaf(g, id) {
      const foot = id === 9 ? 'All ten pages. Now for the last block.' : g.depots > id ? 'Somewhere below, a hatch swings open.' : 'This will open the hatch at ' + (id + 1) * LAYER + ' m.';
      this.open({ kind: 'paper', queue: true, esc: true, title: PAGES[id].title, body: [...g.pageText[id].map((l) => el('p', null, l)), el('small', null, foot)], acts: [['Keep digging', () => this.close(), 'big']] });
    }
    map(g) {
      const here = g.mode === 'home' ? -1 : DH.layerOf(Math.max(0, g.p.y));
      this.open({ x: true, then: () => this.app.resumed(), title: g.loop ? 'Hole ' + (g.loop + 1) + ' so far' : 'The hole so far', body: [el('p', null, 'Deepest: ' + g.best + ' m of ' + H.toLocaleString('en-US') + '.'), el('ol.strata', null, BIOMES.map((b, L) => {
        if (g.best <= L * LAYER) return el('li.dark', null, el('b', null, L * LAYER + ' m'), el('div', null, el('strong', null, 'Nobody knows')), el('span'));
        const n = [0, 1, 2].filter((k) => g.relics.has(L * 3 + k)).length, page = g.pages.has(L);
        return el('li' + (here === L ? '.here' : ''), { css: { '--c': b.pal.base, '--d': b.pal.fog === '#fbe9ee' ? '#6b2f55' : b.pal.back2 } }, DH.swatch(L, 12, 2, 32, true), el('b', null, L * LAYER + ' m'), el('div', null, el('strong', null, b.name), el('small', null, page ? 'Page found.' : 'Page still missing.', el('br'), L > 8 ? '' : g.depots > L ? 'Lift stops at ' + (L + 1) * LAYER + ' m.' : 'Depot at ' + (L + 1) * LAYER + ' m, not reached.')), el('span.bits', null, ico('star'), n + '/3'));
      }))] });
    }
    settings(title, extra) {
      const app = this.app, s = app.set, slide = (id, name, k) => { const i = el('input', { type: 'range', id, min: 0, max: 100, step: 5, value: Math.round(s[k] * 100) }); i.addEventListener('input', () => { s[k] = i.value / 100; app.apply(); if (k === 'sfx') app.snd.coin(1); }); return [el('label', { for: id }, name), i]; };
      const flip = (name, k) => { const b = el('button.flip', { role: 'switch', 'aria-checked': String(!!s[k]), on: () => { s[k] = !s[k]; b.setAttribute('aria-checked', String(!!s[k])); app.apply(); app.snd.click(); } }, name); return b; };
      this.open({ x: true, title, then: () => app.resumed(), body: [el('div.set', null, slide('v-music', 'Music', 'music'), slide('v-sfx', 'Sounds', 'sfx'), flip('Screen shake', 'shake'), app.touch && flip('Buttons for the left hand', 'left'))], acts: [[extra === 'title' ? 'Done' : 'Carry on', () => this.close(), 'big'], ['How to play', () => this.how(title, extra), 'plain.quiet'], DH.install.way() && ['Install the game', () => { if (DH.install.way() === 'ask') { DH.install.go(); this.close(); } else this.addHome(title, extra); }, 'plain.quiet'], app.canFull() && !DH.install.alone() && [document.fullscreenElement ? 'Leave full screen' : 'Full screen', () => { app.full(); this.close(); }, 'plain.quiet'], [app.game.stats.trips > 0 ? 'Move your save to another device' : 'Bring a save from another device', () => this.code(title, extra), 'plain.quiet'], app.game.endings.size > 0 && extra !== 'title' && app.game.mode === 'home' && ['Dig a new hole', () => this.again(), 'plain.quiet'], app.game.stats.trips > 0 && ['Start over', () => this.wipe(title, extra), 'plain.quiet']].filter(Boolean) });
      // these two only show themselves where claude.ai offers them
      this.sheet.append(el('div.share', null, el('claude-share', { hidden: true }, el('button.plain.quiet', null, 'Share')), el('claude-comment', { hidden: true }, el('button.plain.quiet', null, 'Comment'))));
    }
    addHome(title, extra) { this.open({ x: true, title: 'Install the game', then: () => this.app.resumed(), body: [el('p', null, 'Tap the Share button in your browser, then “Add to Home Screen”. The game gets its own icon, fills the screen and works without a signal.'), this.app.game.stats.trips > 0 && el('p', null, 'The installed game starts with an empty garden. To bring this hole along, copy your save code first and paste it there.')], acts: [['Back', () => this.settings(title, extra), 'big'], this.app.game.stats.trips > 0 && ['Copy my save code', () => this.code(title, extra), 'plain.quiet']].filter(Boolean) }); }
    how(title, extra) {
      const li = (i, t) => el('li', null, ico(i), el('p', null, t)), keys = [['Arrows or WASD', 'Dig and climb. Hold to keep going.'], ['Space', 'Rush'], ['H', 'Home'], ['B', 'Bomb'], ['F', 'Jar of light'], ['M', 'Map'], ['Esc', 'Pause'], ['Enter', 'Dive']];
      this.open({ x: true, title: 'How to play', then: () => this.app.resumed(), body: [el('ul.how', null, li('arrow', this.app.touch ? 'Drag anywhere and hold to dig that way. Pip climbs walls, so you can always get back up.' : 'Hold a direction to dig that way, or hold the mouse where you want to go. Pip climbs walls, so you can always get back up.'), li('lamp', 'Light is time. The striped part of the bar is what the winch ride home costs, so go before the light drops to it.'), li('bag', 'Take ore home to sell it. If the dark gets you first, you keep a bit over half and the rest waits in a sack where you fell.'), li('page', 'Every layer hides one journal page. It opens the hatch to the next layer. The sign at the top points to it once you are near.'), li('star', 'Three relics are buried on each layer. A full set gives a bonus for good.'), li('bolt', 'Breaking blocks charges Rush: four times the power and no light used.')), !this.app.touch && el('h3.sub', null, 'Keys'), !this.app.touch && el('div.keylist', null, keys.map(([k, t]) => [el('kbd', null, k), el('span', null, t)]))], acts: [['Back', () => this.settings(title, extra), 'big']] });
    }
    code(title, extra) {
      const app = this.app, mine = el('textarea', { readonly: true, 'aria-label': 'Your save code', spellcheck: 'false' }), theirs = el('textarea', { 'aria-label': 'Paste a save code here', placeholder: 'Paste a code here', spellcheck: 'false', autocapitalize: 'off' }), note = el('p', { role: 'status' }); mine.value = app.export();
      const copy = () => { const no = () => { mine.focus(); mine.select(); note.textContent = 'Copying is blocked here. The code is selected, so copy it by hand.'; }; try { navigator.clipboard.writeText(mine.value).then(() => { note.textContent = 'Copied. Paste it into Deepest Hole on the other device.'; }, no); } catch (e) { no(); } };
      const old = app.game.stats.trips > 0;
      this.open({ x: true, title: old ? 'Move your save' : 'Bring your save', then: () => app.resumed(), body: [el('p', null, old ? 'This code is your whole hole. Copy it, open the game somewhere else and paste it there.' : 'On the other device, open Settings, choose “Move your save” and copy the code. Then paste it here.'), old && mine, old && el('div.acts', null, el('button.big', { on: copy }, 'Copy the code')), old && note, old && el('h3.sub', null, 'Got a code?'), theirs, !old && note, el('div.acts', null, el('button.plain.quiet', { on: () => { const bad = app.import(theirs.value); if (bad) note.textContent = bad, note.scrollIntoView({ block: 'center' }); } }, 'Load this code'))], acts: [['Back', () => this.settings(title, extra), 'plain.quiet']] });
    }
    wipe(title, extra) { this.open({ title: 'Fill in the hole?', then: () => this.app.resumed(), body: [el('p', null, 'You lose ' + this.app.game.best + ' m of hole, every upgrade, the museum and the journal. This cannot be undone.')], acts: [['Keep my hole', () => this.settings(title, extra), 'big'], ['Fill it in and start over', () => { this.now.then = null; this.close(); this.app.wipe(); }, 'plain.danger']] }); }
    again() { let pick = 'plain'; const list = el('div.twists', { role: 'group', 'aria-label': 'Choose a twist' }, DH.TWISTS.map((t) => el('button', { 'aria-pressed': String(t.id === pick), on: (e) => { pick = t.id; [...list.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); this.app.snd.click(); } }, el('b', null, t.name), el('small', null, t.text))));
      this.open({ title: 'Dig a new hole?', x: true, body: [el('p', null, 'A new garden with everything in a different place. You keep the museum, badges and scarves. Coins, upgrades, depots, crews and the journal start again.'), el('p', null, 'Ore will sell for ' + 50 * (this.app.game.loop + 1) + '% more than the first time, and your drill starts ' + 20 * (this.app.game.loop + 1) + '% stronger. Pick a twist if you like:'), list], acts: [['Dig hole ' + (this.app.game.loop + 2), () => { this.close(); this.app.newHole(pick); }, 'big'], ['Stay here', () => this.close(), 'plain.quiet']] }); }
    tally(g) { const s = g.stats, n = (v) => Math.round(v).toLocaleString('en-US'); return el('dl.tally', null, [['Time underground', DH.clock(s.time)], ['Blocks dug', n(s.blocks)], ['Ore found', n(s.ores)], ['Coins earned', short(s.earned)], ['Trips', n(s.trips)], ['Sent home by the dark', n(s.blackouts)], ['Best streak', n(s.bestStreak)], ['Relics', g.relics.size + ' of 30'], ['Badges', g.badges.size + ' of ' + BADGES.length]].map(([a, b]) => [el('dt', null, a), el('dd', null, b)])); }

    /* ---------- Story ---------- */
    tell(beats, done) { // each beat: { text, run, wait }
      const line = this['story-line'], span = line.firstChild, skip = $('story-skip'); let i = -1, shut = false;
      const end = () => { if (shut) return; shut = true; this.story.hidden = true; line.onclick = skip.onclick = null; this.telling = null; done(); };
      const next = () => { i++; if (i >= beats.length) { end(); return; } const b = beats[i]; if (b.run) b.run(); const s = span.cloneNode(false); s.textContent = b.text || ''; s.style.visibility = b.text ? '' : 'hidden'; line.replaceChild(s, line.firstChild); line.lastChild.style.visibility = b.auto ? 'hidden' : ''; clearTimeout(this.beatT); if (b.auto) this.beatT = setTimeout(() => { if (this.telling === me && !shut) next(); }, b.auto * 1000); };
      const me = { next: () => { this.app.snd.click(); clearTimeout(this.beatT); next(); }, end: () => { clearTimeout(this.beatT); end(); } }; this.telling = me; this.story.hidden = false; line.onclick = me.next; skip.onclick = () => { this.app.snd.click(); beats.slice(i + 1).forEach((b) => { if (b.run && b.must) b.run(); }); me.end(); }; next(); line.focus({ preventScroll: true });
    }
  }
  DH.UI = UI; DH.el = el; DH.change = change;
})(typeof globalThis !== 'undefined' ? globalThis : this);
