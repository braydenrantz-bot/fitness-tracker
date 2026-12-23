/* Saving. One copy on this device, and one with the account where the page has one.
   The same family can be open in two tabs or on two devices, so every save carries how many moves were made,
   and a page that is behind never writes over one that is ahead. */
(function (root) {
  'use strict';
  const HB = root.HB, SAVE = 'heros-bloodline-save-v1', STOP = /permission|unauth|invalid|not_found|precondition/;
  const disk = (HB.disk = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) { /* nothing there */ } } });
  const me = Math.random().toString(36).slice(2);

  /* host: { state(), use(state), calm(), ask(mine, theirs, keep, take) } */
  HB.Store = class {
    constructor(host) { this.host = host; this.wrote = null; this.ok = true; this.peek = false; this.wiped = 0; this.seenKey = null; this.c = { doc: null, ready: false, settled: false, busy: false, want: null, now: false, at: -1e9, heard: 0, fails: 0, timer: 0, far: null }; addEventListener('storage', (e) => { if (e.key === SAVE) this.peek = true; }); }
    static read(text) { try { const d = typeof text === 'string' ? JSON.parse(text) : text; HB.Game.load(d); return d; } catch (e) { return null; } }
    ahead(d) { const s = this.host.state(); return !s || d.acts > s.acts; }
    first() { const t = disk.get(SAVE); if (!t) return null; this.wrote = t; const d = HB.Store.read(t); if (!d) disk.set(SAVE + '-unread', t); return d; } // a save we cannot read is put aside, never thrown away
    save(urgent, force) {
      const s = this.host.state(); if (!s) return; const there = disk.get(SAVE);
      if (there && there !== this.wrote && !force) { const o = HB.Store.read(there); if (o && (o.id !== s.id || o.acts > s.acts)) { this.peek = true; return; } }
      s.at = Date.now(); this.wrote = JSON.stringify(s); this.ok = disk.set(SAVE, this.wrote); this.c.want = this.wrote; this.push(urgent);
    }
    lost() { return !this.ok && this.c.settled && !this.c.doc; } // nowhere to save at all
    synced() { return this.seenKey || disk.get(SAVE + '-synced'); } mark(id, acts) { this.seenKey = id + ':' + acts; disk.set(SAVE + '-synced', this.seenKey); }
    leaving() { this.push(true); }
    async push(now) {
      const c = this.c; c.now = c.now || !!now; if (!c.ready || !c.doc || c.busy || !c.want || c.far) return;
      const wait = c.fails || !c.now ? c.at + 25000 * (1 + c.fails) - performance.now() : 0; if (wait > 0) { if (!c.timer) c.timer = setTimeout(() => { c.timer = 0; this.push(); }, Math.min(wait, 150000)); return; }
      c.busy = true;
      try {
        if (!document.hidden && performance.now() - c.heard > 60000 && c.doc.get) { const q = await c.doc.get(); c.heard = performance.now(); if (q && q.exists) this.hear(q.data()); } // not heard for a while? Ask before writing
        if (c.far) { c.busy = false; return; }
        const text = c.want, d = JSON.parse(text); c.want = null; c.now = false; c.at = performance.now();
        try { await c.doc.set({ v: 1, id: d.id, by: me, acts: d.acts, gen: d.gen, at: d.at, save: text }); c.fails = 0; c.heard = performance.now(); this.mark(d.id, d.acts); } catch (e) { c.want = c.want || text; throw e; }
      } catch (e) { c.at = performance.now(); if (STOP.test((e && e.code) || '') || ++c.fails > 5) c.doc = null; }
      c.busy = false; if (c.want) this.push();
    }
    hear(d) { const c = this.c, s = this.host.state(); if (c.ready && (!d || d.by === me || (s && d.id === s.id && !(d.acts > s.acts)))) return; c.far = { d }; }
    meet(d) { // compare the copy kept with the account to the one on this device
      const c = this.c, s = this.host.state(), o = d && typeof d.save === 'string' ? HB.Store.read(d.save) : null, seen = this.synced();
      const keep = () => { c.far = null; c.ready = true; if (o && s && o.id === s.id && o.acts === s.acts) this.mark(o.id, o.acts); else if (s) { c.want = JSON.stringify(s); this.push(); } }, use = () => { c.far = null; c.ready = true; c.want = null; this.wiped = 0; this.wrote = JSON.stringify(o); this.ok = disk.set(SAVE, this.wrote); this.mark(o.id, o.acts); this.host.use(o); };
      if (d && !o) { c.far = null; c.doc = null; return; } // made by a newer version than this page: leave it alone
      if (!o || this.wiped) return s ? keep() : ((c.far = null), (c.ready = true)); if (!s) return use();
      if (o.id === s.id) return o.acts > s.acts ? (seen === s.id + ':' + s.acts || !seen || s.acts < 3 ? use() : this.host.ask(s, o, keep, use)) : keep();
      if (seen === s.id + ':' + s.acts || s.acts < 3) return use(); if (o.acts < 3) return keep(); this.host.ask(s, o, keep, use);
    }
    tick() { // called often; only acts when nothing is going on
      if (!this.host.calm()) return; const c = this.c;
      if (this.peek) { this.peek = false; const t = disk.get(SAVE); if (t && t !== this.wrote) { const o = HB.Store.read(t), s = this.host.state(); if (o && (!s || o.id !== s.id || o.acts > s.acts)) { this.wrote = t; this.host.use(o); } } }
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
