// The app's own database, plus a live read of the Daily Circuit leaderboard.
// The Netlify project must stay private: that is what keeps strangers out.
import { getStore } from '@netlify/blobs';

const FEED = process.env.DAILY_FEED || 'https://daily-circuit-04be79.netlify.app/.netlify/functions/lb';
const PATH = /^(games|issues)\/[a-z0-9-]{1,60}$/;
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const feed = async (q) => { const r = await fetch(`${FEED}?${q}`, { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw new Error(`feed ${r.status}`); return r.json(); };

/** Racers per day. Everyone seen is remembered, so totals survive old boards going away. */
async function racers(store) {
  const old = (await store.get('live/daily', { type: 'json' })) || { ids: [], days: {}, at: 0 };
  let now = old;
  if (Date.now() - old.at > 60000) {
    try {
      const days = Array.from({ length: 10 }, (_, i) => new Date(Date.now() - (i - 1) * 864e5).toISOString().slice(0, 10));
      const boards = await Promise.all(days.map((d) => feed(`day=${d}`)));
      const list = await feed('tracks=1').catch(() => ({})); const tracks = (Array.isArray(list) ? list : list.tracks || list.rows || []).slice(0, 30);
      const extra = await Promise.all(tracks.map((t) => feed(`track=${encodeURIComponent(t.id)}`).catch(() => ({}))));
      const ids = new Set(old.ids); for (const b of [...boards, ...extra]) for (const r of b.rows || []) if (r.id) ids.add(String(r.id));
      now = { ids: [...ids], days: { ...old.days }, at: Date.now() };
      boards.forEach((b, i) => { const n = new Set((b.rows || []).map((r) => r.id)).size; if (n) now.days[days[i]] = Math.max(n, now.days[days[i]] || 0); });
      await store.setJSON('live/daily', now);
    } catch { return { total: old.ids.length, days: old.days, at: old.at, stale: true }; }
  }
  return { total: now.ids.length, days: now.days, at: now.at };
}

export default async (req) => {
  const store = getStore({ name: 'gamedb', consistency: 'strong' });
  if (req.method === 'GET') {
    const [catalog, { blobs }, daily] = await Promise.all([store.get('catalog/main', { type: 'json' }), store.list(), racers(store)]);
    const out = { catalog, games: {}, issues: {}, daily };
    await Promise.all(blobs.filter((b) => PATH.test(b.key)).map(async ({ key }) => { const [c, id] = key.split('/'); const v = await store.get(key, { type: 'json' }); if (v) out[c][id] = v; }));
    return reply(out);
  }
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  if (req.headers.get('origin') !== new URL(req.url).origin || !/^application\/json/.test(req.headers.get('content-type') || '')) return reply({ error: 'origin' }, 403);
  const text = await req.text(); if (text.length > 20000) return reply({ error: 'too big' }, 413);
  let m; try { m = JSON.parse(text); } catch { return reply({ error: 'json' }, 400); }
  if (!PATH.test(m?.path || '') || !['set', 'update', 'delete'].includes(m.op)) return reply({ error: 'request' }, 400);
  if (m.op === 'delete') { await store.delete(m.path); return reply({ ok: true }); }
  if (!m.data || typeof m.data !== 'object' || Array.isArray(m.data)) return reply({ error: 'data' }, 400);
  const was = m.op === 'update' ? await store.get(m.path, { type: 'json' }) : {};
  if (!was) return reply({ error: 'missing' }, 404);
  await store.setJSON(m.path, { ...was, ...m.data }); return reply({ ok: true });
};
export const config = { path: '/api/data' };
