import mongoose from "mongoose";

let memoryServer = null;

// Uses MONGODB_URI when set; otherwise starts an in-memory mongod so the
// project runs with nothing but `npm install`.
export async function connectDb() {
  let uri = process.env.MONGODB_URI;
  if (!uri) {
    const { MongoMemoryServer } = await import("mongodb-memory-server");
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri("syncboard");
    console.log("MONGODB_URI not set: using in-memory MongoDB");
  }
  await mongoose.connect(uri);
}

export async function disconnectDb() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
  memoryServer = null;
}
