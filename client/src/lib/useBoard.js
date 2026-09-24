import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { columnCards, mergeCard, optimisticPosition } from "./boardState.js";
import { API_URL } from "./config.js";

let opCounter = 0;

export function useBoard(boardId, user) {
  const [status, setStatus] = useState("connecting");
  const [board, setBoard] = useState(null);
  const [cards, setCards] = useState({});
  const [presence, setPresence] = useState([]);
  const [toasts, setToasts] = useState([]);
  const socketRef = useRef(null);
  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  const toast = useCallback((text) => {
    const id = ++opCounter;
    setToasts((t) => [...t, { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  useEffect(() => {
    const socket = io(API_URL, { transports: ["websocket"] });
    socketRef.current = socket;

    // (Re)join on every connect so a dropped connection resyncs from the server.
    socket.on("connect", async () => {
      const res = await socket.emitWithAck("board:join", { boardId, user });
      if (!res.ok) return setStatus(res.error);
      setBoard(res.board);
      setCards(Object.fromEntries(res.cards.map((c) => [c.id, c])));
      setStatus("live");
    });
    socket.on("disconnect", () => setStatus("reconnecting"));
    socket.on("presence", setPresence);
    socket.on("card:created", ({ card }) => setCards((cs) => mergeCard(cs, card)));
    socket.on("card:moved", ({ card }) => setCards((cs) => mergeCard(cs, card)));
    socket.on("card:updated", ({ card }) => setCards((cs) => mergeCard(cs, card)));
    socket.on("column:rebalanced", ({ cards: list }) => setCards((cs) => list.reduce(mergeCard, cs)));
    socket.on("card:deleted", ({ cardId }) =>
      setCards((cs) => {
        const next = { ...cs };
        delete next[cardId];
        return next;
      })
    );

    return () => socket.disconnect();
  }, [boardId, user]);

  // Server rejected a write: put the card back to the server's copy.
  const rollback = useCallback(
    (res, card, verb) => {
      setCards((cs) => {
        const next = { ...cs };
        if (res.deleted || !res.card) delete next[card.id];
        else next[card.id] = { ...res.card, pending: false };
        return next;
      });
      if (res.error === "conflict") {
        toast(res.deleted ? `"${card.title}" was deleted by someone else.` : `"${card.title}" was ${verb} by someone else first, so your change was undone.`);
      } else {
        toast(`Couldn't save: ${res.error}`);
      }
    },
    [toast]
  );

  // Optimistic move: render the drop immediately, then reconcile with the ack.
  const moveCard = useCallback(
    async (cardId, toColumn, index) => {
      const card = cardsRef.current[cardId];
      if (!card) return;
      const target = columnCards(cardsRef.current, toColumn, cardId);
      const before = target[index - 1] || null;
      const after = target[index] || null;
      if (card.column === toColumn && (before?.position ?? -Infinity) < card.position && card.position < (after?.position ?? Infinity)) {
        return; // dropped where it already is
      }

      setCards((cs) => ({ ...cs, [cardId]: { ...card, column: toColumn, position: optimisticPosition(before, after), pending: true } }));
      const res = await socketRef.current.emitWithAck("card:move", {
        cardId,
        toColumn,
        beforeId: before?.id ?? null,
        afterId: after?.id ?? null,
        baseVersion: card.version,
        opId: `op-${++opCounter}`,
      });
      if (res.ok) setCards((cs) => mergeCard(cs, res.card));
      else rollback(res, card, "moved");
    },
    [rollback]
  );

  const addCard = useCallback(
    async (column, title) => {
      const clientId = `tmp-${++opCounter}`;
      const last = columnCards(cardsRef.current, column).at(-1);
      setCards((cs) => ({ ...cs, [clientId]: { id: clientId, column, title, position: optimisticPosition(last, null), version: 0, pending: true } }));
      const res = await socketRef.current.emitWithAck("card:create", { column, title, clientId });
      setCards((cs) => {
        const next = { ...cs };
        delete next[clientId];
        return res.ok ? mergeCard(next, res.card) : next;
      });
      if (!res.ok) toast(`Couldn't add card: ${res.error}`);
    },
    [toast]
  );

  const renameCard = useCallback(
    async (cardId, title) => {
      const card = cardsRef.current[cardId];
      if (!card || card.title === title) return;
      setCards((cs) => ({ ...cs, [cardId]: { ...card, title, pending: true } }));
      const res = await socketRef.current.emitWithAck("card:update", { cardId, title, baseVersion: card.version });
      if (res.ok) setCards((cs) => mergeCard(cs, res.card));
      else rollback(res, card, "edited");
    },
    [rollback]
  );

  const deleteCard = useCallback(async (cardId) => {
    const card = cardsRef.current[cardId];
    setCards((cs) => {
      const next = { ...cs };
      delete next[cardId];
      return next;
    });
    const res = await socketRef.current.emitWithAck("card:delete", { cardId });
    if (!res.ok && card) setCards((cs) => ({ ...cs, [cardId]: card }));
  }, []);

  return { status, board, cards, presence, toasts, moveCard, addCard, renameCard, deleteCard };
}
