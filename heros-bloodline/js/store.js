/* Saving. One copy on this device, and one with the account where the page has one.
   The same family can be open in two tabs or on two devices, so:
   - every save carries its family's id and how many moves were made (acts);
   - each device remembers the last state the account was known to hold ("synced"). If the account now holds something
     else and this device has also moved on, the family has two versions, and the player is asked;
   - a family that was ended is written down, so that an old copy somewhere can't bring it back. */
(function (root) {
  'use strict';
  const HB = root.HB, SAVE = 'heros-bloodline-save-v1', ENDED = SAVE + '-ended', STOP = /permission|unauth|invalid|not_found|precondition/;
  const disk = (HB.disk = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* nothing there */ } } });
  const me = Math.random().toString(36).slice(2), json = (t) => { try { const o = JSON.parse(t); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  const dev = disk.get(SAVE + '-device') || (disk.set(SAVE + '-device', me), me), tag = (s) => s.id + ':' + s.acts;

  /* host: { state(), use(state or null), calm(), ask(mine, theirs, keep, take) } */
  HB.Store = class {
    constructor(host) { this.host = host; this.wrote = null; this.ok = true; this.peek = false; this.block = false; this.unread = false; this.seen = null; this.gone = json(disk.get(ENDED)); this.c = { doc: null, ready: false, settled: false, busy: false, want: null, now: false, at: -1e9, heard: 0, fails: 0, timer: 0, far: null };
      addEventListener('storage', (e) => { if (e.key === SAVE || e.key === ENDED || e.key === null) this.peek = true; }); addEventListener('online', () => this.retry()); document.addEventListener('visibilitychange', () => { if (!document.hidden) this.retry(); }); }
    static read(text) { try { const d = JSON.parse(text); HB.Game.load(d); return d; } catch (e) { return null; } }
    first() { // a save we cannot read is put aside, never thrown away
      const t = disk.get(SAVE); if (!t) return null; const d = HB.Store.read(t); if (d) { this.wrote = t; return d; }
      this.unread = true; if (disk.get(SAVE + '-unread') === t || disk.set(SAVE + '-unread', t)) this.wrote = t; else this.block = true; return null;
    }
    save(urgent, force) {
      const s = this.host.state(); if (!s) return; const text = JSON.stringify(Object.assign(s, { at: Date.now() })), there = disk.get(SAVE); this.gone = Object.assign(this.gone, json(disk.get(ENDED)));
      if (!force) { if (this.gone[s.id] !== undefined) { this.peek = true; return; } if (there && there !== this.wrote) { const o = HB.Store.read(there); if (!o) { this.block = true; this.unread = true; } else if (o.id !== s.id || o.acts > s.acts) { this.peek = true; return; } } }
      if (this.block) this.ok = false; else { this.wrote = text; this.ok = disk.set(SAVE, text); } this.c.want = this.wrap(s, text); this.push(urgent);
    }
    wrap(s, text) { return s ? { v: 1, id: s.id, by: me, dev, acts: s.acts, gen: s.gen, at: s.at, save: text || JSON.stringify(s) } : { v: 1, id: '', by: me, dev, acts: 0, gen: 0, at: Date.now(), save: '' }; }
    lost() { return !this.ok && this.c.settled && !this.c.doc; } // nowhere to save at all
    synced() { return disk.get(SAVE + '-synced') || this.seen; } mark(s) { this.seen = tag(s); disk.set(SAVE + '-synced', this.seen); }
    /* The player ended this family, or replaced it on purpose */
    end(s) { const t = disk.get(SAVE); if (t) disk.set(SAVE + '-last', t); this.gone[s.id] = s.acts; const k = Object.keys(this.gone); while (k.length > 12) delete this.gone[k.shift()]; disk.set(ENDED, JSON.stringify(this.gone)); disk.del(SAVE); this.wrote = null; this.c.want = this.wrap(null); this.push(true); }
    back(id) { if (this.gone[id] === undefined) return; delete this.gone[id]; disk.set(ENDED, JSON.stringify(this.gone)); }

    /* ---------- With the account ---------- */
    leaving() { this.push(true); }
    retry() { const c = this.c; if (c.fails) { c.at = -1e9; c.fails = 0; } this.push(); }
    async push(now) {
      const c = this.c; c.now = c.now || !!now; if (!c.ready || !c.doc || c.busy || !c.want || c.far) return;
      const wait = c.now ? 0 : c.at + 25000 * (1 + Math.min(4, c.fails)) - performance.now(); if (wait > 0) { if (!c.timer) c.timer = setTimeout(() => { c.timer = 0; this.push(); }, wait); return; }
      c.busy = true;
      try {
        if (!document.hidden && performance.now() - c.heard > 60000 && c.doc.get) { const q = await c.doc.get(); c.heard = performance.now(); if (q && q.exists) this.hear(q.data()); } // not heard for a while? Ask before writing
        if (c.far || !c.want) { c.busy = false; return; }
        const d = Object.assign(c.want, { ended: Object.assign({}, this.gone) }); c.want = null; c.now = false; c.at = performance.now();
        try { await c.doc.set(d); c.fails = 0; c.heard = performance.now(); if (d.id) this.mark(d); } catch (e) { c.want = c.want || d; throw e; }
      } catch (e) { c.at = performance.now(); c.now = false; if (STOP.test((e && e.code) || '')) c.doc = null; else c.fails++; }
      c.busy = false; if (c.want) this.push();
    }
    old(d) { const s = this.host.state(); return !!s && d.id === s.id && (tag(d) === this.synced() || (d.dev === dev && d.acts <= s.acts)); } // nothing we did not know
    hear(d) { const c = this.c; if (c.ready && (!d || d.by === me || (this.old(d) && !this.over(d)))) return; c.far = { d }; }
    over(d) { const s = this.host.state(); return !!(s && d.ended && d.ended[s.id] >= s.acts); } // ended somewhere else, with nothing new here since
    meet(d) { // compare the copy kept with the account to the one on this device
      const c = this.c, s = this.host.state(), o = d && d.save ? HB.Store.read(d.save) : null; if (d && d.save && !o) { c.far = null; c.doc = null; return; } // made by a newer version than this page: leave it alone
      const late = () => { if (c.far && c.far.d !== d) { c.far.asked = false; return true; } c.far = null; c.ready = true; return false; }; // something newer came while the player was choosing: look again
      const keep = () => { if (late()) return; if (o) this.mark(o); if (s && !(o && tag(o) === tag(s))) { c.want = this.wrap(this.host.state()); this.push(); } }, use = () => { if (late()) return; c.want = null; this.back(o.id); if (!this.block) { this.wrote = JSON.stringify(o); this.ok = disk.set(SAVE, this.wrote); } this.mark(o); this.host.use(o); };
      const dead = o && this.gone[o.id] !== undefined && o.acts <= this.gone[o.id]; if (!s) return o && !dead ? use() : (late(), c.want && this.push(), undefined);
      if (this.over(d || {})) { if (o && !dead) return use(); if (!late()) { this.end(s); c.want = null; this.host.use(null); } return; } if (!o || dead) return keep();
      const seen = this.synced(), mine = seen === tag(s) || s.acts < 3, theirs = seen === tag(o);
      if (o.id === s.id) { if (tag(o) === tag(s) || theirs || (d.dev === dev && o.acts <= s.acts)) return keep(); if (mine) return use(); if (!seen || !seen.startsWith(s.id + ':')) return o.acts > s.acts ? use() : keep(); }
      else { if (mine) return use(); if (theirs || o.acts < 3) return keep(); }
      this.host.ask(s, o, keep, use);
    }
    tick() { // called often; only acts when nothing is going on
      if (!this.host.calm()) return; const c = this.c;
      if (this.peek) { this.peek = false; this.gone = json(disk.get(ENDED)); const t = disk.get(SAVE), s = this.host.state(), o = t && t !== this.wrote ? HB.Store.read(t) : null, ended = s && this.gone[s.id] !== undefined; if (o && (!s || ended || o.id !== s.id || o.acts > s.acts)) { this.wrote = t; c.want = null; this.host.use(o); } else if (ended) { this.wrote = t; c.want = null; this.host.use(null); } }
      if (c.far && !c.far.asked) { c.far.asked = true; this.meet(c.far.d); }
    }
    async link() {
      const c = this.c, cl = root.claude; try {
        if (!cl || !cl.use) return; const [db, user] = await Promise.all([cl.use('db'), cl.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return; const doc = db.doc('data/users/' + id + '/save');
        doc.onSnapshot((q) => { if (q.metadata.fromCache || q.metadata.hasPendingWrites) return; c.settled = true; c.heard = performance.now(); if (!c.ready) c.doc = doc; this.hear(q.exists ? q.data() : null); }, () => { c.settled = true; });
      } catch (e) { /* no account copy: the one on this device still works */ } finally { if (!c.doc) setTimeout(() => { c.settled = true; }, cl ? 8000 : 0); }
    }
    code() { let q = ''; for (const b of new TextEncoder().encode(JSON.stringify(this.host.state()))) q += String.fromCharCode(b); return 'HB1.' + btoa(q); }
    static decode(text) { text = text.replace(/\s+/g, ''); if (!text.startsWith('HB1.')) return null; try { return HB.Store.read(new TextDecoder().decode(Uint8Array.from(atob(text.slice(4)), (ch) => ch.charCodeAt(0)))); } catch (e) { return null; } }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
