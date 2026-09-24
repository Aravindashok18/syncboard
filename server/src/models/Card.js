import mongoose from "mongoose";

// `position` is a fractional sort key within a column: a card dropped between
// neighbours gets the midpoint, so a move rewrites one document, not the column.
// `version` increments on every write and is the basis for conflict detection.
const cardSchema = new mongoose.Schema(
  {
    board: { type: mongoose.Schema.Types.ObjectId, ref: "Board", required: true },
    column: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    position: { type: Number, required: true },
    version: { type: Number, default: 1 },
    updatedBy: { type: String, default: null },
  },
  { timestamps: true }
);

cardSchema.index({ board: 1, column: 1, position: 1 });

cardSchema.methods.toClient = function () {
  return {
    id: String(this._id),
    column: this.column,
    title: this.title,
    position: this.position,
    version: this.version,
    updatedBy: this.updatedBy,
  };
};

export default mongoose.model("Card", cardSchema);
