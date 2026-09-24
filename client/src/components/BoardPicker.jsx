import { useEffect, useState } from "react";
import { API_URL } from "../lib/config.js";

export default function BoardPicker({ user }) {
  const [boards, setBoards] = useState(null);
  const [name, setName] = useState("");
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch(`${API_URL}/api/boards`)
      .then((r) => r.json())
      .then(setBoards)
      .catch(() => setError("Could not reach the server."));
  }, []);

  async function create(e) {
    e.preventDefault();
    const res = await fetch(`${API_URL}/api/boards`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
    if (!res.ok) return setError((await res.json()).error);
    window.location.hash = `#/b/${(await res.json()).id}`;
  }

  return (
    <div className="mx-auto mt-16 max-w-lg space-y-6 px-4">
      <header>
        <h1 className="text-2xl font-bold">Hi {user.name} 👋</h1>
        <p className="text-sm text-slate-500">Open a board, or start a new one and share its link.</p>
      </header>

      <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl bg-white shadow-sm">
        {boards === null && !error && <li className="p-4 text-sm text-slate-500">Loading…</li>}
        {boards?.length === 0 && <li className="p-4 text-sm text-slate-500">No boards yet.</li>}
        {boards?.map((b) => (
          <li key={b.id}>
            <a href={`#/b/${b.id}`} className="block p-4 font-medium hover:bg-slate-50">{b.name}</a>
          </li>
        ))}
      </ul>

      <form onSubmit={create} className="flex gap-2">
        <input className="input" placeholder="New board name" value={name} onChange={(e) => setName(e.target.value)} aria-label="New board name" />
        <button className="btn-primary shrink-0" disabled={!name.trim()}>Create board</button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
