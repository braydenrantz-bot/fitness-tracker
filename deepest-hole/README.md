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
| `js/main.js` | The loop, controls, saving, intro and endings |

## Tests

```
node --test "deepest-hole/test/*.test.js"   # rules, and the real page if Playwright is installed
node deepest-hole/test/bot.js 1,2 -v        # a bot plays whole games and prints the pace
node deepest-hole/test/peek.js 3 7          # prints layer 3 of seed 7 as text
```

To retune the game, change the numbers in `data.js` and run the bot. If you change how the ground is built, raise `GEN_VERSION`: old saves then keep their progress and get fresh ground.
