import "dotenv/config";
import { connectDb } from "./db.js";
import { createApp, createBoard } from "./app.js";
import Board from "./models/Board.js";

const port = process.env.PORT || 5090;

await connectDb();
if (!(await Board.estimatedDocumentCount())) await createBoard("Sprint board");

const { httpServer } = createApp();
httpServer.listen(port, () => console.log(`SyncBoard API on http://localhost:${port}`));
