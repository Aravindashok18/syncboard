// Opens the project's React board twice, both connected to one copy of its server running in this page.
import { createRoot } from "react-dom/client";
import BoardView from "../client/src/components/BoardView.jsx";
import { createApp, createBoard } from "../server/src/app.js";

const $ = (id) => document.getElementById(id);
const PEOPLE = [{ id: "priya", name: "Priya" }, { id: "arjun", name: "Arjun" }];

let delay = 200;
globalThis.DEMO_DELAY = () => (delay / 2) * (0.8 + Math.random() * 0.4); // each message crosses twice: there and back
$("delay").oninput = (e) => { delay = Number(e.target.value); $("delay-out").textContent = `${delay} ms`; };

const { io } = createApp();
const board = await createBoard("Sprint board");
const column = (id) => board.columns.find((c) => c.id === id)?.title ?? id;

// The server's answers, newest first.
const log = $("log");
function note(kind, text) {
  log.querySelector(".quiet")?.remove();
  const li = document.createElement("li");
  li.className = kind;
  li.textContent = text;
  log.prepend(li);
  while (log.children.length > 5) log.lastChild.remove();
}
io.onHandled = ({ user, event, data, result }) => {
  if (!user || event === "board:join") return;
  const who = user.name, card = result.card, name = card ? `“${card.title}”` : "the card";
  if (result.ok) {
    if (event === "card:move") note("saved", `${who} moved ${name} to ${column(card.column)}. Saved as version ${card.version}.`);
    if (event === "card:create") note("saved", `${who} added ${name} to ${column(card.column)}. Saved as version ${card.version}.`);
    if (event === "card:update") note("saved", `${who} renamed a card to ${name}. Saved as version ${card.version}.`);
    if (event === "card:delete") note("saved", `${who} deleted a card.`);
  } else if (result.error === "conflict") {
    note("refused", result.deleted ? `${who}’s change was refused because the card had been deleted.` : `${who}’s change to ${name} was refused. It was based on version ${data.baseVersion}, and the card is now version ${card.version}.`);
  } else note("refused", `${who}’s change was refused: ${result.error.replaceAll("_", " ")}.`);
};

for (const user of PEOPLE) createRoot($(user.id)).render(<BoardView boardId={String(board._id)} user={user} />);

// Both people press an arrow on the same card at the same moment, one right and one left where the card allows it.
const arrows = (person, id) => [...$(person.id).querySelectorAll(`[data-card-id="${id}"] button[aria-label^="Move to"]`)];
$("clash").onclick = () => {
  const ids = [...$("priya").querySelectorAll("[data-card-id]")].map((el) => el.dataset.cardId);
  const ready = ids.map((id) => PEOPLE.map((p) => arrows(p, id))).filter(([a, b]) => a.length && b.length);
  const [first, second] = ready.find(([a, b]) => a.length === 2 && b.length === 2) ?? ready[0] ?? [];
  if (!first) return note("refused", "Add a card first, then try again.");
  first.at(-1).click();
  second[0].click();
  $("clash").disabled = true;
  setTimeout(() => { $("clash").disabled = false; }, delay * 1.5 + 300);
};
$("clash").disabled = false;

const nf = new Intl.NumberFormat("en-IN");
$("load").onclick = () => {
  $("load").disabled = true;
  $("load-status").textContent = "Running…";
  const worker = new Worker(new URL("./load-test.js", document.baseURI), { type: "module" });
  const done = (text) => { worker.terminate(); $("load").disabled = false; $("load-status").textContent = text; };
  worker.onmessage = ({ data: r }) => {
    const cells = [nf.format(r.movesAttempted), nf.format(r.movesAccepted), nf.format(r.conflictsRejectedAndRolledBack), `${nf.format(r.broadcastsDelivered)} of ${nf.format(r.broadcastsExpected)}`, nf.format(r.droppedUpdates), nf.format(r.sessionsDivergedFromDatabase)];
    $("here").replaceChildren($("here").firstElementChild, ...cells.map((t) => Object.assign(document.createElement("td"), { textContent: t })));
    done(`Finished in ${(r.durationMs / 1000).toFixed(1)} seconds.`);
  };
  worker.onerror = () => done("The test could not start in this browser.");
};
