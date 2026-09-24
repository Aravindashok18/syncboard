import mongoose from "mongoose";
import Board from "../models/Board.js";
import Card from "../models/Card.js";
import { positionBetween, rebalanceColumn } from "../positions.js";

const COLORS = ["#2563eb", "#db2777", "#059669", "#d97706", "#7c3aed", "#dc2626", "#0891b2", "#4d7c0f"];
const room = (boardId) => `board:${boardId}`;
const isId = (v) => typeof v === "string" && mongoose.isValidObjectId(v);
const cleanTitle = (t) => (typeof t === "string" ? t.trim().slice(0, 200) : "");

async function presence(io, boardId) {
  const sockets = await io.in(room(boardId)).fetchSockets();
  const users = new Map();
  for (const s of sockets) if (s.data.user) users.set(s.data.user.id, s.data.user);
  io.to(room(boardId)).emit("presence", [...users.values()]);
}

// Wraps a handler so every event gets exactly one ack, even on unexpected errors.
const handle = (fn) => async (payload, ack = () => {}) => {
  try {
    ack(await fn(payload || {}));
  } catch (err) {
    console.error(err);
    ack({ ok: false, error: "server_error" });
  }
};

export function registerHandlers(io, socket) {
  const boardId = () => socket.data.boardId;
  const who = () => socket.data.user?.name || "someone";

  socket.on(
    "board:join",
    handle(async ({ boardId: id, user }) => {
      if (!isId(id)) return { ok: false, error: "invalid_board" };
      const board = await Board.findById(id).lean();
      if (!board) return { ok: false, error: "board_not_found" };

      if (socket.data.boardId) socket.leave(room(socket.data.boardId));
      socket.data.boardId = id;
      const name = String(user?.name || "Guest").slice(0, 40);
      socket.data.user = { id: String(user?.id || socket.id).slice(0, 64), name, color: COLORS[Math.abs(hash(name)) % COLORS.length] };
      socket.join(room(id));
      presence(io, id);

      const cards = await Card.find({ board: id }).sort({ position: 1 });
      return {
        ok: true,
        board: { id: String(board._id), name: board.name, columns: board.columns },
        cards: cards.map((c) => c.toClient()),
        me: socket.data.user,
      };
    })
  );

  socket.on(
    "card:create",
    handle(async ({ column, title, clientId }) => {
      const board = boardId() && (await Board.findById(boardId()).lean());
      if (!board) return { ok: false, error: "not_joined" };
      if (!board.columns.some((c) => c.id === column)) return { ok: false, error: "invalid_column" };
      const text = cleanTitle(title);
      if (!text) return { ok: false, error: "title_required" };

      const { position } = await positionBetween(board._id, column, null, null, null);
      const card = await Card.create({ board: board._id, column, title: text, position, updatedBy: who() });
      socket.to(room(boardId())).emit("card:created", { card: card.toClient() });
      return { ok: true, card: card.toClient(), clientId };
    })
  );

  // Move with optimistic concurrency: the write only lands if the card is still
  // at `baseVersion`. Otherwise the client gets the current card to roll back to.
  socket.on(
    "card:move",
    handle(async ({ cardId, toColumn, beforeId, afterId, baseVersion, opId }) => {
      if (!boardId()) return { ok: false, error: "not_joined" };
      if (!isId(cardId)) return { ok: false, error: "invalid_card" };
      const board = await Board.findById(boardId()).lean();
      if (!board.columns.some((c) => c.id === toColumn)) return { ok: false, error: "invalid_column" };

      const { position, needsRebalance } = await positionBetween(
        board._id,
        toColumn,
        cardId,
        isId(beforeId) ? beforeId : null,
        isId(afterId) ? afterId : null
      );
      const card = await Card.findOneAndUpdate(
        { _id: cardId, board: board._id, version: baseVersion },
        { $set: { column: toColumn, position, updatedBy: who() }, $inc: { version: 1 } },
        { new: true }
      );

      if (!card) {
        const current = await Card.findOne({ _id: cardId, board: board._id });
        return { ok: false, error: "conflict", opId, card: current ? current.toClient() : null, deleted: !current };
      }

      socket.to(room(boardId())).emit("card:moved", { card: card.toClient() });
      if (needsRebalance) {
        const cards = (await rebalanceColumn(board._id, toColumn)).map((c) => c.toClient());
        io.to(room(boardId())).emit("column:rebalanced", { column: toColumn, cards });
        return { ok: true, opId, card: cards.find((c) => c.id === cardId) };
      }
      return { ok: true, opId, card: card.toClient() };
    })
  );

  socket.on(
    "card:update",
    handle(async ({ cardId, title, baseVersion }) => {
      if (!boardId() || !isId(cardId)) return { ok: false, error: "invalid_card" };
      const text = cleanTitle(title);
      if (!text) return { ok: false, error: "title_required" };
      const card = await Card.findOneAndUpdate(
        { _id: cardId, board: boardId(), version: baseVersion },
        { $set: { title: text, updatedBy: who() }, $inc: { version: 1 } },
        { new: true }
      );
      if (!card) {
        const current = await Card.findOne({ _id: cardId, board: boardId() });
        return { ok: false, error: "conflict", card: current ? current.toClient() : null, deleted: !current };
      }
      socket.to(room(boardId())).emit("card:updated", { card: card.toClient() });
      return { ok: true, card: card.toClient() };
    })
  );

  socket.on(
    "card:delete",
    handle(async ({ cardId }) => {
      if (!boardId() || !isId(cardId)) return { ok: false, error: "invalid_card" };
      const result = await Card.deleteOne({ _id: cardId, board: boardId() });
      if (result.deletedCount) socket.to(room(boardId())).emit("card:deleted", { cardId });
      return { ok: true };
    })
  );

  socket.on("disconnect", () => {
    if (socket.data.boardId) presence(io, socket.data.boardId);
  });
}

function hash(s) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return h;
}
