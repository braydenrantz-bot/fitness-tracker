# Game database

A private, installable stats page and issue tracker for my games.

- `public/`: the page, icons, manifest and offline worker
- `netlify/functions/api.mjs`: saves games and issues in Netlify Blobs, and reads the Daily Circuit leaderboard live
- `npm install && npm test`: runs the real page and server code against a local database (needs Playwright)

Deploy: `npx netlify-cli deploy --prod --no-build --dir public --functions netlify/functions --site game-database-116459`

The app has no login of its own. Keep the Netlify project private, or anyone could read and change the data.
The game and issue records are stored only on Netlify, not in this repository.
