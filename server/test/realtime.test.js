import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { connectDb, disconnectDb } from "../src/db.js";
import { createApp, createBoard } from "../src/app.js";
import Card from "../src/models/Card.js";
import { joinClient, listen, nextEvent } from "./helpers.js";

delete process.env.MONGODB_URI;

let url, httpServer, io, board, alice, bob;

before(async () => {
  await connectDb();
  ({ httpServer, io } = createApp());
  url = await listen(httpServer);
});

after(async () => {
  alice?.socket.disconnect();
  bob?.socket.disconnect();
  io.close();
  await disconnectDb();
});

beforeEach(async () => {
  alice?.socket.disconnect();
  bob?.socket.disconnect();
  board = await createBoard("Test board");
  alice = await joinClient(url, String(board._id), "Alice");
  bob = await joinClient(url, String(board._id), "Bob");
});

const cardsIn = (cards, column) => cards.filter((c) => c.column === column).sort((a, b) => a.position - b.position);

describe("joining", () => {
  test("returns the board, its cards, and broadcasts presence", async () => {
    assert.equal(alice.state.board.columns.length, 4);
    assert.equal(alice.state.cards.length, 5);
    const carol = joinClient(url, String(board._id), "Carol");
    const users = await nextEvent(alice.socket, "presence");
    assert.deepEqual(users.map((u) => u.name).sort(), ["Alice", "Bob", "Carol"]);
    (await carol).socket.disconnect();
  });

  test("rejects unknown boards", async () => {
    const res = await alice.socket.emitWithAck("board:join", { boardId: "000000000000000000000000" });
    assert.equal(res.error, "board_not_found");
  });
});

describe("moves", () => {
  test("a move is acked to the mover and broadcast to everyone else", async () => {
    const [first, second] = cardsIn(alice.state.cards, "todo");
    const [doing] = cardsIn(alice.state.cards, "doing");
    const broadcast = nextEvent(bob.socket, "card:moved");

    // Drop the first "To do" card at the top of "In progress".
    const ack = await alice.socket.emitWithAck("card:move", {
      cardId: first.id, toColumn: "doing", beforeId: null, afterId: doing.id, baseVersion: first.version, opId: "op1",
    });
    assert.equal(ack.ok, true);
    assert.equal(ack.card.version, first.version + 1);
    assert.ok(ack.card.position < doing.position);

    const { card } = await broadcast;
    assert.deepEqual(card, ack.card);
    assert.ok(second);
  });

  test("dropping between two cards lands between them", async () => {
    const cards = alice.state.cards;
    const [a, b] = cardsIn(cards, "todo");
    const [moving] = cardsIn(cards, "done");
    const ack = await alice.socket.emitWithAck("card:move", {
      cardId: moving.id, toColumn: "todo", beforeId: a.id, afterId: b.id, baseVersion: moving.version,
    });
    assert.ok(ack.card.position > a.position && ack.card.position < b.position);
  });

  test("concurrent moves of the same card: first wins, second gets a conflict with current state", async () => {
    const [card] = cardsIn(alice.state.cards, "todo");
    const [a, b] = await Promise.all([
      alice.socket.emitWithAck("card:move", { cardId: card.id, toColumn: "doing", baseVersion: card.version, opId: "a" }),
      bob.socket.emitWithAck("card:move", { cardId: card.id, toColumn: "done", baseVersion: card.version, opId: "b" }),
    ]);
    const [winner, loser] = a.ok ? [a, b] : [b, a];
    assert.equal(winner.ok, true);
    assert.equal(loser.error, "conflict");
    assert.deepEqual(loser.card, winner.card);
    const stored = await Card.findById(card.id);
    assert.equal(stored.column, winner.card.column);
  });

  test("moving a deleted card reports it as deleted", async () => {
    const [card] = cardsIn(alice.state.cards, "todo");
    await bob.socket.emitWithAck("card:delete", { cardId: card.id });
    const ack = await alice.socket.emitWithAck("card:move", { cardId: card.id, toColumn: "done", baseVersion: card.version });
    assert.equal(ack.deleted, true);
  });

  test("repeated inserts into the same gap trigger a column rebalance", async () => {
    const [a, b] = cardsIn(alice.state.cards, "todo");
    const moving = cardsIn(alice.state.cards, "done")[0];
    let version = moving.version;
    let rebalanced = null;
    alice.socket.on("column:rebalanced", (e) => (rebalanced = e));
    // Bounce the card between a and a's current lower neighbour until the gap collapses.
    for (let i = 0; i < 60 && !rebalanced; i++) {
      const ack = await alice.socket.emitWithAck("card:move", {
        cardId: moving.id, toColumn: "todo", beforeId: a.id, afterId: i % 2 ? b.id : null, baseVersion: version,
      });
      version = ack.card.version;
      if (i % 2 === 0) {
        // Put something new directly under `a` so the next insert has to split a smaller gap.
        const other = await alice.socket.emitWithAck("card:create", { column: "review", title: `filler ${i}` });
        await alice.socket.emitWithAck("card:move", { cardId: other.card.id, toColumn: "todo", beforeId: a.id, afterId: moving.id, baseVersion: other.card.version });
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    assert.ok(rebalanced, "expected a rebalance event");
    const positions = rebalanced.cards.map((c) => c.position);
    assert.deepEqual(positions, positions.map((_, i) => (i + 1) * 1024));
  });
});

describe("create, update, delete", () => {
  test("are broadcast to other clients", async () => {
    const created = nextEvent(bob.socket, "card:created");
    const res = await alice.socket.emitWithAck("card:create", { column: "todo", title: "  New card  ", clientId: "tmp-1" });
    assert.equal(res.clientId, "tmp-1");
    assert.equal((await created).card.title, "New card");

    const updated = nextEvent(bob.socket, "card:updated");
    const upd = await alice.socket.emitWithAck("card:update", { cardId: res.card.id, title: "Renamed", baseVersion: res.card.version });
    assert.equal((await updated).card.title, "Renamed");

    const stale = await bob.socket.emitWithAck("card:update", { cardId: res.card.id, title: "Stale", baseVersion: res.card.version });
    assert.equal(stale.error, "conflict");
    assert.equal(stale.card.title, "Renamed");

    const deleted = nextEvent(bob.socket, "card:deleted");
    await alice.socket.emitWithAck("card:delete", { cardId: upd.card.id });
    assert.equal((await deleted).cardId, res.card.id);
  });

  test("validates input", async () => {
    assert.equal((await alice.socket.emitWithAck("card:create", { column: "nope", title: "x" })).error, "invalid_column");
    assert.equal((await alice.socket.emitWithAck("card:create", { column: "todo", title: "   " })).error, "title_required");
    assert.equal((await alice.socket.emitWithAck("card:move", { cardId: "bad" })).error, "invalid_card");
  });
});
