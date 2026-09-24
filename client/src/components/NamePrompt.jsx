import { useState } from "react";

export default function NamePrompt({ onSubmit }) {
  const [name, setName] = useState("");
  return (
    <form
      className="mx-auto mt-24 max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSubmit(name);
      }}
    >
      <h1 className="text-xl font-bold">Welcome to SyncBoard</h1>
      <p className="text-sm text-slate-500">Pick a display name so teammates can see who is on the board.</p>
      <input className="input" autoFocus placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Display name" />
      <button className="btn-primary w-full">Continue</button>
    </form>
  );
}
