# Emberpot

A third-person maze game for the browser, for up to 4 players in a room. Drop pots of hot coals, get out of the glowing lanes, be the last one standing, or play together against creatures.

## Put it online (your own Cloudflare account)

You need Node.js 22 or newer. In this folder:

```
npm install
npx wrangler login
npm run deploy
```

Wrangler prints the address, for example `https://emberpot.<your-name>.workers.dev`. Do not redeploy while people are playing: it restarts the rooms.

## Run it on your own computer

`npm install`, then `npm run dev`, then open http://localhost:8787. With the game running, `npm test` in a second terminal plays a full match over all three kinds of link.

## When a network blocks WebSockets

The game switches by itself: WebSocket first, then one long web answer ("stream"), then short repeated requests ("poll"). Players on different links share the same room. To try one yourself, add `?link=stream` or `?link=poll` to the address.

## Files

| File | What it does |
| --- | --- |
| `public/sim.js` | The rules. Runs in the room online and in the browser for solo. Speeds, fuse time and so on are in `CFG` |
| `public/game.js` | Input, camera, menus, sound |
| `public/world.js` | All 3D models and effects |
| `public/net.js`, `server/web.mjs` | The link and its two backups |
| `server/room.mjs`, `server/worker.mjs` | Rooms, seats, host settings, the list of open rooms |

Raise `VER` in `public/sim.js` when you change rules or messages, so that old open tabs are told to reload. three.js is included under the MIT licence; the Lilita One and Outfit fonts under the SIL Open Font License.

## Second game: Hushmarket

Lives at `/hush/` on the same address. Up to 4 players hide among 44 villagers; each secretly hunts another by outfit, and computer hunters can fill empty seats. It has its own rules (`public/hush/sim.js`), town and crowd (`public/hush/world.js`) and player side (`public/hush/game.js`). The rooms, the public list and the backup links are shared: `server/hush.mjs` holds what differs. The server never tells a browser which villager is a player.
