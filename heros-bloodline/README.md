# Hero's Bloodline

A dice game about one family. Every life is one road trip fought with the family dice. When a hero dies or goes home, they carve a side of those dice, and a child carries on. Ten places to free, fifty generations, one guest at the door, two endings. Five to eight hours.

Open `index.html` in a browser. There is no build step and nothing to install.

## Files

| File | What is in it |
| --- | --- |
| `js/data.js` | Every name, sentence and number: places, creatures, traits, lessons, gear, events, story |
| `js/game.js` | The rules. Never touches the page. The whole game is one plain object, `s`, dice included, so a reload never changes what happens next. Balance is in `HB.K` |
| `js/faces.js`, `js/beasts.js`, `js/scenes.js` | Pictures, as SVG text: people (looks are inherited), creatures, places |
| `js/audio.js` | All sounds and music, made on the fly |
| `js/ui.js` | Every screen, redrawn from `s` after each action |
| `js/store.js` | Saving: this device, the account where there is one, and save codes |
| `js/main.js` | What each press does, story moments, settings, keys |
| `js/install.js`, `sw.js`, `manifest.json` | Installing it as an app and playing offline |

## As an app

Served over HTTPS, the game installs from the browser (Settings, "Install the game") and then works offline. `sw.js` keeps a copy of every file listed in it, so **add new files to that list**. A change shows on the second load after it goes live.

## Tests

```
node --test "heros-bloodline/test/*.test.js"   # rules, and the real page if Playwright is installed
node heros-bloodline/test/bot.js 1,2 -v        # a bot plays whole families and prints the pace
```

To retune the game, change `HB.K` in `game.js` or the numbers in `data.js` and run the bot.
