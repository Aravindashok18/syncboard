import { useEffect, useState } from "react";
import BoardView from "./components/BoardView.jsx";
import BoardPicker from "./components/BoardPicker.jsx";
import NamePrompt from "./components/NamePrompt.jsx";
import { getUser, saveUser } from "./lib/identity.js";

// Minimal hash routing: #/b/<boardId> opens a board, anything else shows the picker.
const boardFromHash = () => window.location.hash.match(/^#\/b\/([a-f0-9]{24})$/)?.[1] || null;

export default function App() {
  const [user, setUser] = useState(getUser);
  const [boardId, setBoardId] = useState(boardFromHash);

  useEffect(() => {
    const onHash = () => setBoardId(boardFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  if (!user) return <NamePrompt onSubmit={(name) => setUser(saveUser(name))} />;
  if (!boardId) return <BoardPicker user={user} />;
  return <BoardView key={boardId} boardId={boardId} user={user} />;
}
