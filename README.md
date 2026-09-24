# SyncBoard

A real-time collaborative Kanban board. When one person drags a card, everyone
else on the board sees it move straight away over WebSockets.

**Stack:** React (Vite) + Tailwind CSS, Socket.IO, Node.js/Express, MongoDB
(Mongoose), GitHub Actions.

## How it works

**Live sync.** Each board is a Socket.IO room. Every write (create, move,
rename, delete) goes to the server as an acknowledged event. The server
persists it and broadcasts the result to everyone else in the room. The header
shows who is on the board (presence) and the connection state. When a client
reconnects, it rejoins and reloads the board from the server, so it can't
drift after a network blip.

**Ordering without rewriting the column.** Each card has a fractional
`position`. A card dropped between two neighbours gets the midpoint, so a move
updates one document instead of renumbering the whole column. If repeated
inserts squeeze a gap below `1e-6`, the server re-spaces that column and
broadcasts the new positions (`column:rebalanced`).

**Optimistic updates with server reconciliation.** The client applies a move
the moment the card is dropped, marks it as pending, and then:

- **accepted:** swaps in the server's copy (authoritative position and
  version).
- **conflict:** every card has a `version`, and the server only applies a
  write if the version the client started from is still current
  (`findOneAndUpdate({ _id, version: baseVersion })`). If someone else changed
  the card first, the ack carries the server's current copy. The client rolls
  back to it and shows a toast explaining why. Cards deleted mid-drag are
  removed the same way.

Incoming broadcasts are only applied if their version is at least as new as
the local copy, so late or duplicated messages can't move a card backwards.

## Project layout

```
server/                 Express + Socket.IO API
  src/socket/handlers.js  board:join, card:create / move / update / delete
  src/positions.js        fractional positions + column rebalancing
  test/                   node:test + socket.io-client integration tests
  scripts/load-test.js    concurrent-session load test
client/                 React + Tailwind board (native HTML5 drag and drop)
  src/lib/useBoard.js     socket wiring, optimistic updates, rollback
.github/workflows/ci.yml  lint → test → load test → build → deploy
```

## Running locally

```bash
cd server && npm install && npm run dev      # http://localhost:5090
cd client && npm install && npm run dev      # http://localhost:5173
```

If `MONGODB_URI` is unset, the server uses an in-memory MongoDB and creates a
starter board. Open the board in two browser windows to watch cards sync.
Cards can be dragged, moved with the ← / → buttons, and renamed by
double-clicking.

## Tests

```bash
cd server
npm test          # joins, presence, moves, concurrent-move conflicts, rebalancing, validation
npm run loadtest  # 25 concurrent sessions (SESSIONS / MOVES env vars to change)
```

The load test opens 25 WebSocket sessions on one board. Each session fires 40
random moves at the same time as all the others. It then checks that every
accepted move was delivered to every other session and that every session's
final board matches the database. The latest run is in
[`server/load-test-results.json`](server/load-test-results.json):

| Sessions | Moves attempted | Accepted | Conflicts (rolled back) | Broadcasts delivered | Dropped | Diverged sessions |
|---|---|---|---|---|---|---|
| 25 | 1,000 | 947 | 53 | 22,728 / 22,728 | 0 | 0 |

Ack latency was p50 1.5 ms and p95 3.7 ms. That run was on a single machine
against in-memory MongoDB, so network latency isn't included. The conflicts are
expected: they are moves made from a stale version, which the server correctly
refused.

## CI/CD

Every push and pull request runs [`ci.yml`](.github/workflows/ci.yml):

1. **Server:** `npm ci`, ESLint, the integration tests and the 25-session load
   test (the job fails if any update is dropped).
2. **Client:** `npm ci`, ESLint and a production build.
3. **Deploy (main only, after both pass):** calls the Render deploy hook
   for the API and the Vercel deploy hook for the client.

To enable deploys, add the repository secrets `RENDER_DEPLOY_HOOK_URL` and
`VERCEL_DEPLOY_HOOK_URL`, and the variable `VITE_API_URL` (the API's public
URL). `render.yaml` defines the API service. Its auto-deploy is off so that
only commits that pass CI get deployed.
