// Stand-in for the Socket.IO client. Messages are copied as JSON and arrive in order after a short delay, as over a WebSocket.
import { servers } from "./socket.io.js";
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const wire = () => { const queue = []; return (fn) => { queue.push(fn); setTimeout(() => queue.shift()(), globalThis.DEMO_DELAY?.() ?? 0); }; };

export function io(url) {
  const handlers = new Map(), up = wire(), down = wire();
  const fire = (event, ...args) => [...(handlers.get(event) ?? [])].forEach((fn) => fn(...args));
  let remote = null;
  const socket = {
    connected: false,
    on(event, fn) { handlers.set(event, [...(handlers.get(event) ?? []), fn]); return socket; },
    off(event, fn) { handlers.set(event, (handlers.get(event) ?? []).filter((f) => f !== fn)); return socket; },
    once(event, fn) { const one = (...a) => { socket.off(event, one); fn(...a); }; return socket.on(event, one); },
    emit(event, data, ack = () => {}) {
      const sent = copy(data);
      up(() => remote?.receive(event, sent, (result) => { const reply = copy(result); down(() => ack(reply)); }));
      return socket;
    },
    emitWithAck: (event, data) => new Promise((resolve) => socket.emit(event, data, resolve)),
    disconnect() { socket.connected = false; const was = remote; remote = null; was?.close(); return socket; },
  };
  up(() => {
    remote = servers.get(url || "").accept((event, data) => { const msg = copy(data); down(() => socket.connected && fire(event, msg)); });
    down(() => { socket.id = remote?.id; socket.connected = true; fire("connect"); });
  });
  return socket;
}
