/* Hero's Bloodline: installing it as an app, and playing without a signal.
   Does nothing inside claude.ai, where a page can't be installed. */
(() => {
  const HB = globalThis.HB, nav = navigator, alone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches && !document.fullscreenElement || nav.standalone === true;
  const apple = /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  let framed = true; try { framed = self !== top; } catch (e) { /* another site's frame */ }
  const off = framed || !!window.claude; let ask = null;
  HB.install = {
    alone,
    /* 'ask': the browser can do it now. 'apple': the player has to do it. '': not possible, or done. */
    way: () => off || alone() ? '' : ask ? 'ask' : apple ? 'apple' : '',
    async go() { const a = ask; ask = null; if (!a) return; a.prompt(); await a.userChoice; },
  };
  if (off) return;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; });
  addEventListener('appinstalled', () => { ask = null; });
  if (alone() && nav.storage && nav.storage.persist) nav.storage.persist().catch(() => {}); // ask the browser never to clear the save
  if (!('serviceWorker' in nav)) return;
  addEventListener('load', async () => {
    try {
      await nav.serviceWorker.register('sw.js'); const reg = await nav.serviceWorker.ready, css = document.querySelector('link[href*="fonts.googleapis"]');
      reg.active.postMessage({ check: true, fonts: css && css.href });
    } catch (e) { /* plays fine without it */ }
  });
})();
