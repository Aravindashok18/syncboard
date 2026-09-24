import Card from "./models/Card.js";

const GAP = 1024;
const MIN_GAP = 1e-6;

const inColumn = (card, boardId, column) => card && String(card.board) === String(boardId) && card.column === column;

// Picks a sort key for a card dropped into `column` between `beforeId` (the card
// that should end up above it) and `afterId` (below it). Neighbours that have
// since moved away are ignored and the nearest valid slot is used instead.
export async function positionBetween(boardId, column, movingId, beforeId, afterId) {
  const [before, after] = await Promise.all([
    beforeId ? Card.findById(beforeId).lean() : null,
    afterId ? Card.findById(afterId).lean() : null,
  ]);
  const others = { board: boardId, column, _id: { $ne: movingId } };

  let lo = inColumn(before, boardId, column) ? before.position : null;
  let hi = inColumn(after, boardId, column) ? after.position : null;

  if (lo !== null && hi !== null && lo >= hi) hi = null;
  if (lo !== null && hi === null) {
    const next = await Card.findOne({ ...others, position: { $gt: lo } }).sort({ position: 1 }).lean();
    hi = next?.position ?? null;
  } else if (lo === null && hi !== null) {
    const prev = await Card.findOne({ ...others, position: { $lt: hi } }).sort({ position: -1 }).lean();
    lo = prev?.position ?? null;
  }

  if (lo === null && hi === null) {
    const last = await Card.findOne(others).sort({ position: -1 }).lean();
    return { position: last ? last.position + GAP : GAP, needsRebalance: false };
  }
  if (lo === null) return { position: hi - GAP, needsRebalance: false };
  if (hi === null) return { position: lo + GAP, needsRebalance: false };
  return { position: (lo + hi) / 2, needsRebalance: hi - lo < MIN_GAP };
}

// Re-spaces a column's keys evenly once repeated midpoint inserts squeeze them together.
export async function rebalanceColumn(boardId, column) {
  const cards = await Card.find({ board: boardId, column }).sort({ position: 1, _id: 1 });
  await Card.bulkWrite(
    cards.map((c, i) => ({
      updateOne: { filter: { _id: c._id }, update: { $set: { position: (i + 1) * GAP }, $inc: { version: 1 } } },
    }))
  );
  return Card.find({ board: boardId, column }).sort({ position: 1 });
}

export { GAP };
