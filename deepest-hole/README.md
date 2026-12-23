# Deepest Hole

A digging game. Pip dives, digs, carries ore home before the lamp runs out, buys better gear and goes deeper. Ten layers, 1,000 metres, two endings. About six to eight hours to the bottom.

Open `index.html` in a browser. There is no build step and nothing to install.

## Files

| File | What is in it |
| --- | --- |
| `js/data.js` | Every name, sentence and number: layers, ores, upgrades, relics, pages, orders, badges |
| `js/world.js` | Builds the ground from a seed. A save only stores what changed |
| `js/game.js` | The rules. Never touches the page; it reports what happened through `game.events` |
| `js/paint.js`, `js/scene.js`, `js/render.js` | Drawing: terrain, characters and garden, camera and light |
| `js/title.js`, `js/art.js` | The title picture, icons, relics and neighbours |
| `js/audio.js` | All sounds and music, made on the fly |
| `js/ui.js` | Gauges, garden panel, dialogs, story captions |
| `js/install.js`, `sw.js`, `manifest.json` | Installing it as an app and playing offline |
| `js/main.js` | The loop, controls, saving, intro and endings |

## As an app

Served over HTTPS, the game installs from the browser (Settings, "Install the game") and then works offline. `sw.js` keeps a copy of every file listed in it, so **add new files to that list**. A change shows on the second load after it goes live: the first load fetches it in the background. While developing, tick "Bypass for network" in the browser's service worker tools.

## Tests

```
node --test "deepest-hole/test/*.test.js"   # rules, and the real page if Playwright is installed
node deepest-hole/test/bot.js 1,2 -v        # a bot plays whole games and prints the pace
node deepest-hole/test/peek.js 3 7          # prints layer 3 of seed 7 as text
```

To retune the game, change the numbers in `data.js` and run the bot. If you change how the ground is built, raise `GEN_VERSION`: old saves then keep their progress and get fresh ground.
