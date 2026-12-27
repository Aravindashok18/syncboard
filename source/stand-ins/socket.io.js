// Stand-in for the Socket.IO server: same calls, but clients are in this page instead of across a network.
let ids = 0;
export const servers = new Map(); // url -> Server
class ServerSocket {
  constructor(io, send) { this.io = io; this.send = send; this.id = `s${++ids}`; this.data = {}; this.rooms = new Set([this.id]); this.handlers = new Map(); }
  on(event, fn) { this.handlers.set(event, fn); return this; }
  join(room) { this.rooms.add(room); }
  leave(room) { this.rooms.delete(room); }
  emit(event, data) { this.send(event, data); }
  to(room) { return { emit: (event, data) => this.io.broadcast(room, event, data, this) }; }
  receive(event, data, ack) {
    this.handlers.get(event)?.(data, (result) => { this.io.onHandled?.({ user: this.data.user, event, data, result }); ack(result); });
  }
  close() { if (this.io.all.delete(this)) this.handlers.get("disconnect")?.("transport close"); }
}
export class Server {
  constructor(httpServer) { this.all = new Set(); this.listeners = []; httpServer.io = this; servers.set("", this); }
  on(event, fn) { if (event === "connection") this.listeners.push(fn); return this; }
  broadcast(room, event, data, except) { for (const s of this.all) if (s !== except && s.rooms.has(room)) s.emit(event, data); }
  to(room) { return { emit: (event, data) => this.broadcast(room, event, data) }; }
  in(room) { return { fetchSockets: async () => [...this.all].filter((s) => s.rooms.has(room)) }; }
  accept(send) { const s = new ServerSocket(this, send); this.all.add(s); this.listeners.forEach((fn) => fn(s)); return s; }
  close() { this.all.clear(); }
}
