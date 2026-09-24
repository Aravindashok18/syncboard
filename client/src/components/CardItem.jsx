import { memo, useState } from "react";

function CardItem({ card, dragging, neighbours, onDragStart, onDragEnd, onMoveColumn, onRename, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(card.title);
  const saved = !card.id.startsWith("tmp-");

  function finish() {
    setEditing(false);
    if (draft.trim() && draft.trim() !== card.title) onRename(card.id, draft.trim());
    else setDraft(card.title);
  }

  if (editing) {
    return (
      <textarea autoFocus className="input resize-none" rows={2} value={draft} aria-label="Edit card title"
        onChange={(e) => setDraft(e.target.value)} onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            finish();
          }
          if (e.key === "Escape") {
            setDraft(card.title);
            setEditing(false);
          }
        }} />
    );
  }

  return (
    <article
      draggable={saved}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/card-id", card.id);
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onDoubleClick={() => saved && setEditing(true)}
      className={`group rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-sm transition ${
        dragging ? "opacity-40" : ""
      } ${card.pending ? "ring-1 ring-indigo-200" : ""} ${saved ? "cursor-grab active:cursor-grabbing" : "opacity-60"}`}
    >
      <p className="whitespace-pre-wrap break-words">{card.title}</p>
      <footer className="mt-2 flex items-center gap-1 text-xs text-slate-500">
        <span className="mr-auto truncate">{card.pending ? "Saving…" : card.updatedBy ? `by ${card.updatedBy}` : ""}</span>
        {saved && (
          <span className="flex gap-1 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100">
            {neighbours.left && (
              <button className="rounded px-1.5 hover:bg-slate-100" onClick={() => onMoveColumn(neighbours.left)} aria-label={`Move to ${neighbours.left.title}`}>←</button>
            )}
            {neighbours.right && (
              <button className="rounded px-1.5 hover:bg-slate-100" onClick={() => onMoveColumn(neighbours.right)} aria-label={`Move to ${neighbours.right.title}`}>→</button>
            )}
            <button className="rounded px-1.5 hover:bg-slate-100" onClick={() => setEditing(true)} aria-label="Edit card">✎</button>
            <button className="rounded px-1.5 hover:bg-red-50 hover:text-red-600" onClick={() => onDelete(card.id)} aria-label="Delete card">✕</button>
          </span>
        )}
      </footer>
    </article>
  );
}

export default memo(CardItem);
