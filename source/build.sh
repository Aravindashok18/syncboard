#!/usr/bin/env bash
# Builds the demo page. Copy this folder into a checkout of main as demo/, run `npm install` in client/ and server/, then: bash demo/build.sh <output folder>
set -e
cd "$(dirname "$0")/.."
OUT=${1:-dist-demo}; mkdir -p "$OUT"
node demo/bundle.mjs demo/page.jsx "$OUT/page.js"
node demo/bundle.mjs demo/load-worker.js "$OUT/load-test.js"
client/node_modules/.bin/tailwindcss -c demo/tailwind.config.js -i demo/page.css -o "$OUT/style.css" --minify 2>/dev/null
cp demo/index.html client/public/favicon.svg "$OUT/"; touch "$OUT/.nojekyll"
