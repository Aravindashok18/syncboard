# SyncBoard live demo

https://aravindashok18.github.io/syncboard/

This branch holds only the demo page. The project itself is on the [main branch](https://github.com/Aravindashok18/syncboard).

The page runs the project's React board twice and its server code (`server/src/app.js`, `socket/handlers.js`, `positions.js`) unchanged. A browser can't run Node.js or MongoDB, so `source/stand-ins/` replaces them, along with Socket.IO, with small in-memory versions. The project's nine integration tests also pass on these stand-ins.

## Rebuild

Copy `source/` into a checkout of `main` as `demo/`, run `npm install` in `client/` and `server/`, then:

```bash
bash demo/build.sh dist-demo
```
