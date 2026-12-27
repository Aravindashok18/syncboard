// Stand-in for node:http. Nothing listens on a port: the address is only a name that clients in this page look up.
import { servers } from "./socket.io.js";
let next = 5090;
export function createServer() {
  const server = {
    listen(_port, done) { server.port = next++; servers.set(`http://localhost:${server.port}`, server.io); done?.(); return server; },
    address: () => ({ port: server.port }),
    close(done) { servers.delete(`http://localhost:${server.port}`); done?.(); },
  };
  return server;
}
