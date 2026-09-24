import { io as connect } from "socket.io-client";

export async function listen(httpServer) {
  await new Promise((resolve) => httpServer.listen(0, resolve));
  return `http://localhost:${httpServer.address().port}`;
}

export async function joinClient(url, boardId, name) {
  const socket = connect(url, { transports: ["websocket"], forceNew: true });
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  const state = await socket.emitWithAck("board:join", { boardId, user: { name } });
  if (!state.ok) throw new Error(state.error);
  return { socket, state };
}

export const nextEvent = (socket, event) => new Promise((resolve) => socket.once(event, resolve));
