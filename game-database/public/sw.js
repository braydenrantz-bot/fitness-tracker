// Newest page first; the stored copy only when there is no connection.
const C='gamedb-1',F=['/','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
const keep=r=>r.ok&&!r.redirected&&r.type==='basic';
addEventListener('install',e=>{skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.all(F.map(f=>fetch(f).then(r=>keep(r)&&c.put(f,r)).catch(()=>{})))))});
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!F.includes(u.pathname))return;
 e.respondWith(fetch(e.request).then(r=>{if(keep(r)){const c=r.clone();e.waitUntil(caches.open(C).then(s=>s.put(u.pathname,c)))}return r}).catch(async()=>await caches.match(u.pathname)||Response.error()))});
