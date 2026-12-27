// Bundles the project's own code with the stand-ins. Usage: node bundle.mjs <entry> <outfile> [node|browser] [real]
import { createRequire } from 'node:module';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.dirname(here);
const { build } = createRequire(path.join(root, 'client/package.json'))('esbuild');
const [entry, outfile, platform = 'browser', real] = process.argv.slice(2);
const S = (f) => path.join(here, 'stand-ins', f);
const db = { mongoose: S('mongoose.js') };
const net = { 'socket.io': S('socket.io.js'), 'socket.io-client': S('socket.io-client.js'), express: S('express.js'), cors: S('cors.js'), 'node:http': S('http.js'), 'node:fs': S('fs.js') };
const alias = real ? db : { ...db, ...net };
await build({
  entryPoints: [entry], outfile, bundle: true, platform, format: 'esm', target: 'es2022', jsx: 'automatic', minify: platform === 'browser', legalComments: 'none', logLevel: 'warning',
  absWorkingDir: root, nodePaths: [path.join(root, 'server/node_modules'), path.join(root, 'client/node_modules')],
  external: platform === 'node' ? ['node:test', 'node:assert/strict'] : [],
  banner: platform === 'node' ? { js: "import { createRequire as __r } from 'node:module'; const require = __r(import.meta.url);" } : {},
  define: platform === 'browser' ? { 'import.meta.env.VITE_API_URL': '""', 'import.meta.url': '"https://demo.invalid/scripts/load-test.js"', 'process.env.NODE_ENV': '"production"', 'process.env.CLIENT_ORIGIN': '""' } : {},
  plugins: [{ name: 'stand-ins', setup(b) {
    b.onResolve({ filter: /^[^./]/ }, (a) => (alias[a.path] ? { path: alias[a.path] } : undefined));
    b.onResolve({ filter: /\/db\.js$/ }, () => ({ path: S('db.js') }));
  } }],
});
