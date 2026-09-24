import { useRef, useState } from "react";
import CardItem from "./CardItem.jsx";

// Index at which a drop at `clientY` would land, from the midpoints of the
// column's rendered cards (the dragged card itself is skipped).
function dropIndex(listEl, clientY, draggingId) {
  const els = [...listEl.querySelectorAll("[data-card-id]")].filter((el) => el.dataset.cardId !== draggingId);
  const i = els.findIndex((el) => {
    const r = el.getBoundingClientRect();
    return clientY < r.top + r.height / 2;
  });
  return i === -1 ? els.length : i;
}

export default function Column({ column, cards, neighbours, draggingId, setDraggingId, onMove, onAdd, onRename, onDelete }) {
  const listRef = useRef(null);
  const [indicator, setIndicator] = useState(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const visible = cards.filter((c) => c.id !== draggingId);

  function onDragOver(e) {
    if (!draggingId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setIndicator(dropIndex(listRef.current, e.clientY, draggingId));
  }

  function onDrop(e) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/card-id") || draggingId;
    if (id) onMove(id, column.id, dropIndex(listRef.current, e.clientY, id));
    setIndicator(null);
    setDraggingId(null);
  }

  function submit(e) {
    e.preventDefault();
    if (title.trim()) onAdd(column.id, title.trim());
    setTitle("");
    setAdding(false);
  }

  return (
    <section
      className="flex w-72 shrink-0 flex-col rounded-xl bg-slate-200/70"
      onDragOver={onDragOver}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setIndicator(null)}
      onDrop={onDrop}
      aria-label={column.title}
    >
      <h2 className="flex items-center justify-between px-3 pb-2 pt-3 text-sm font-semibold text-slate-700">
        {column.title}
        <span className="rounded-full bg-white px-2 text-xs text-slate-500">{cards.length}</span>
      </h2>

      <ol ref={listRef} className="flex min-h-16 flex-1 flex-col gap-2 px-2 pb-2">
        {cards.map((card) => {
          const index = visible.indexOf(card);
          return (
            <li key={card.id} className="relative" data-card-id={card.id}>
              {indicator === index && card.id !== draggingId && <DropLine />}
              <CardItem
                card={card}
                dragging={card.id === draggingId}
                neighbours={neighbours}
                onDragStart={() => setDraggingId(card.id)}
                onDragEnd={() => {
                  setDraggingId(null);
                  setIndicator(null);
                }}
                onMoveColumn={(col) => onMove(card.id, col.id, 0)}
                onRename={onRename}
                onDelete={onDelete}
              />
            </li>
          );
        })}
        {indicator === visible.length && <DropLine />}
      </ol>

      {adding ? (
        <form onSubmit={submit} className="space-y-2 p-2">
          <textarea autoFocus className="input resize-none" rows={2} value={title} placeholder="Card title"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) submit(e);
              if (e.key === "Escape") setAdding(false);
            }} aria-label="New card title" />
          <div className="flex gap-2">
            <button className="btn-primary">Add</button>
            <button type="button" className="btn-ghost" onClick={() => setAdding(false)}>Cancel</button>
          </div>
        </form>
      ) : (
        <button className="btn-ghost m-2 justify-start" onClick={() => setAdding(true)}>+ Add a card</button>
      )}
    </section>
  );
}

const DropLine = () => <div className="pointer-events-none absolute -top-1.5 left-0 right-0 h-1 rounded bg-indigo-500" />;
