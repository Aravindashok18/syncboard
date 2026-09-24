import { useState } from "react";
import { useBoard } from "../lib/useBoard.js";
import { columnCards } from "../lib/boardState.js";
import Column from "./Column.jsx";

const STATUS = {
  live: ["bg-emerald-500", "Live"],
  connecting: ["bg-amber-400", "Connecting…"],
  reconnecting: ["bg-amber-400", "Reconnecting…"],
};

export default function BoardView({ boardId, user }) {
  const { status, board, cards, presence, toasts, moveCard, addCard, renameCard, deleteCard } = useBoard(boardId, user);
  const [draggingId, setDraggingId] = useState(null);

  if (status === "board_not_found") {
    return <p className="mt-24 text-center text-slate-500">Board not found. <a className="text-indigo-600" href="#/">All boards</a></p>;
  }

  const [dot, label] = STATUS[status] || ["bg-red-500", status];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-white px-4 py-3">
        <a href="#/" className="text-sm text-slate-500 hover:text-slate-900">← Boards</a>
        <h1 className="text-lg font-bold">{board?.name || "…"}</h1>
        <span className="flex items-center gap-1.5 text-xs text-slate-500" role="status">
          <span className={`h-2 w-2 rounded-full ${dot}`} /> {label}
        </span>
        <ul className="ml-auto flex -space-x-2" aria-label="People on this board">
          {presence.map((p) => (
            <li key={p.id} title={p.name} className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white" style={{ background: p.color }}>
              {p.name.slice(0, 2).toUpperCase()}
            </li>
          ))}
        </ul>
      </header>

      <main className="flex flex-1 gap-4 overflow-x-auto p-4">
        {board?.columns.map((col, i) => (
          <Column
            key={col.id}
            column={col}
            cards={columnCards(cards, col.id)}
            neighbours={{ left: board.columns[i - 1], right: board.columns[i + 1] }}
            draggingId={draggingId}
            setDraggingId={setDraggingId}
            onMove={moveCard}
            onAdd={addCard}
            onRename={renameCard}
            onDelete={deleteCard}
          />
        ))}
      </main>

      <div className="pointer-events-none fixed bottom-4 right-4 space-y-2" aria-live="polite">
        {toasts.map((t) => (
          <p key={t.id} className="max-w-xs rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">{t.text}</p>
        ))}
      </div>
    </div>
  );
}
