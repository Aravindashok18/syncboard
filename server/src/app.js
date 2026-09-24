import { createServer } from "node:http";
import express from "express";
import cors from "cors";
import { Server } from "socket.io";
import Board, { DEFAULT_COLUMNS } from "./models/Board.js";
import Card from "./models/Card.js";
import { GAP } from "./positions.js";
import { registerHandlers } from "./socket/handlers.js";

const STARTER_CARDS = [
  ["todo", "Sketch the landing page"],
  ["todo", "Write API docs"],
  ["doing", "Set up CI pipeline"],
  ["review", "Review auth PR"],
  ["done", "Create the repo"],
];

export async function createBoard(name, { starter = true } = {}) {
  const board = await Board.create({ name, columns: DEFAULT_COLUMNS });
  if (starter) {
    await Card.insertMany(
      STARTER_CARDS.map(([column, title], i) => ({ board: board._id, column, title, position: (i + 1) * GAP }))
    );
  }
  return board;
}

export function createApp() {
  const origin = process.env.CLIENT_ORIGIN || "http://localhost:5173";
  const app = express();
  app.use(cors({ origin }));
  app.use(express.json());

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  app.get("/api/boards", async (_req, res, next) => {
    try {
      const boards = await Board.find().sort({ createdAt: -1 }).limit(50).lean();
      res.json(boards.map((b) => ({ id: String(b._id), name: b.name, createdAt: b.createdAt })));
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/boards", async (req, res, next) => {
    try {
      const name = String(req.body?.name || "").trim().slice(0, 80);
      if (!name) return res.status(400).json({ error: "name is required" });
      const board = await createBoard(name);
      res.status(201).json({ id: String(board._id), name: board.name });
    } catch (err) {
      next(err);
    }
  });

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "internal_error" });
  });

  const httpServer = createServer(app);
  const io = new Server(httpServer, { cors: { origin } });
  io.on("connection", (socket) => registerHandlers(io, socket));

  return { app, httpServer, io };
}
