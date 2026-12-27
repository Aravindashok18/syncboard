// The demo opens its board directly, so the two REST routes in app.js are registered here but never called.
const express = () => { const app = {}; for (const m of ["use", "get", "post"]) app[m] = () => app; return app; };
express.json = () => () => {};
export default express;
