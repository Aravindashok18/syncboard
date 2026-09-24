// Opens N concurrent board sessions, has every session fire random card moves at
// the same time, then checks that (1) every accepted move reached every other
// session and (2) every session's final board matches the database exactly.
//
//   npm run loadtest                     # 25 sessions x 40 moves
//   SESSIONS=50 MOVES=20 npm run loadtest
import { writeFileSync } from "node:fs";
import { connectDb, disconnectDb } from "../src/db.js";
import { createApp, createBoard } from "../src/app.js";
import Card from "../src/models/Card.js";
import { joinClient, listen } from "../test/helpers.js";

const SESSIONS = Number(process.env.SESSIONS || 25);
const MOVES = Number(process.env.MOVES || 40);
const CARDS = 40;

delete process.env.MONGODB_URI;
await connectDb();
const { httpServer, io } = createApp();
const url = await listen(httpServer);

const board = await createBoard("Load test", { starter: false });
const columns = ["todo", "doing", "review", "done"];
await Card.insertMany(
  Array.from({ length: CARDS }, (_, i) => ({ board: board._id, column: columns[i % 4], title: `Card ${i + 1}`, position: (Math.floor(i / 4) + 1) * 1024 }))
);

const clients = [];
for (let i = 0; i < SESSIONS; i++) {
  const { socket, state } = await joinClient(url, String(board._id), `user-${i + 1}`);
  const cards = new Map(state.cards.map((c) => [c.id, c]));
  const client = { socket, cards, received: new Set(), acked: [], conflicts: 0, errors: 0, latencies: [] };
  const apply = (card) => {
    const mine = cards.get(card.id);
    if (!mine || card.version > mine.version) cards.set(card.id, card);
  };
  socket.on("card:moved", ({ card }) => {
    client.received.add(`${card.id}@${card.version}`);
    apply(card);
  });
  socket.on("column:rebalanced", ({ cards: list }) => list.forEach(apply));
  clients.push(client);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

async function runSession(client) {
  for (let m = 0; m < MOVES; m++) {
    await sleep(5 + Math.random() * 25);
    const card = pick([...client.cards.values()]);
    const toColumn = pick(columns);
    const target = [...client.cards.values()].filter((c) => c.column === toColumn && c.id !== card.id).sort((a, b) => a.position - b.position);
    const idx = Math.floor(Math.random() * (target.length + 1));

    const started = performance.now();
    const ack = await client.socket.emitWithAck("card:move", {
      cardId: card.id, toColumn, beforeId: target[idx - 1]?.id ?? null, afterId: target[idx]?.id ?? null, baseVersion: card.version,
    });
    client.latencies.push(performance.now() - started);

    if (ack.ok) {
      client.acked.push(`${ack.card.id}@${ack.card.version}`);
      client.cards.set(ack.card.id, ack.card);
    } else if (ack.error === "conflict") {
      client.conflicts++;
      if (ack.card) client.cards.set(ack.card.id, ack.card); // roll back to the server's copy
    } else {
      client.errors++;
    }
  }
}

const started = performance.now();
await Promise.all(clients.map(runSession));
const elapsed = performance.now() - started;
await sleep(500); // let the last broadcasts land

// Delivery: every accepted move should be received by every *other* session.
let expected = 0;
let delivered = 0;
clients.forEach((sender, i) => {
  for (const key of sender.acked) {
    clients.forEach((receiver, j) => {
      if (i === j) return;
      expected++;
      if (receiver.received.has(key)) delivered++;
    });
  }
});

// Convergence: each session's final view must equal the database.
const truth = new Map((await Card.find({ board: board._id })).map((c) => [String(c._id), c.toClient()]));
const diverged = clients.filter((c) =>
  [...truth.values()].some((t) => {
    const mine = c.cards.get(t.id);
    return !mine || mine.column !== t.column || mine.position !== t.position || mine.version !== t.version;
  })
).length;

const latencies = clients.flatMap((c) => c.latencies).sort((a, b) => a - b);
const pct = (p) => Math.round(latencies[Math.min(latencies.length - 1, Math.floor((p / 100) * latencies.length))] * 10) / 10;

const results = {
  runAt: new Date().toISOString(),
  sessions: SESSIONS,
  movesAttempted: SESSIONS * MOVES,
  movesAccepted: clients.reduce((n, c) => n + c.acked.length, 0),
  conflictsRejectedAndRolledBack: clients.reduce((n, c) => n + c.conflicts, 0),
  errors: clients.reduce((n, c) => n + c.errors, 0),
  broadcastsExpected: expected,
  broadcastsDelivered: delivered,
  droppedUpdates: expected - delivered,
  sessionsDivergedFromDatabase: diverged,
  ackLatencyMs: { p50: pct(50), p95: pct(95), p99: pct(99) },
  durationMs: Math.round(elapsed),
  note: "Single machine, in-memory MongoDB, websocket transport. Conflicts are expected: they are stale-version moves the server correctly rejected.",
};
console.log(JSON.stringify(results, null, 2));
writeFileSync(new URL("../load-test-results.json", import.meta.url), JSON.stringify(results, null, 2) + "\n");

clients.forEach((c) => c.socket.disconnect());
io.close();
await disconnectDb();
process.exit(results.droppedUpdates === 0 && results.sessionsDivergedFromDatabase === 0 && results.errors === 0 ? 0 : 1);
