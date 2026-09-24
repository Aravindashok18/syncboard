import mongoose from "mongoose";

const boardSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    columns: [
      {
        _id: false,
        id: { type: String, required: true },
        title: { type: String, required: true },
      },
    ],
  },
  { timestamps: true }
);

export const DEFAULT_COLUMNS = [
  { id: "todo", title: "To do" },
  { id: "doing", title: "In progress" },
  { id: "review", title: "Review" },
  { id: "done", title: "Done" },
];

export default mongoose.model("Board", boardSchema);
