// Pure helpers for the board's card map (id -> card). Kept separate from the
// hook so ordering and optimistic-position logic can be reasoned about alone.

export const byPosition = (a, b) => a.position - b.position || (a.id < b.id ? -1 : 1);

export function columnCards(cards, column, excludeId) {
  return Object.values(cards)
    .filter((c) => c.column === column && c.id !== excludeId)
    .sort(byPosition);
}

// Same midpoint rule the server uses, so the optimistic drop lands where the
// server will put it in the common (no-conflict) case.
export function optimisticPosition(before, after) {
  if (before && after) return (before.position + after.position) / 2;
  if (before) return before.position + 1024;
  if (after) return after.position - 1024;
  return 1024;
}

// Only accept a server copy that is at least as new as what we hold.
export function mergeCard(cards, incoming) {
  const current = cards[incoming.id];
  if (current && current.version > incoming.version) return cards;
  return { ...cards, [incoming.id]: { ...incoming, pending: false } };
}
