#!/bin/sh
# The hosted site's functions (Vercel's api/): bundled from server/hosted so their relative imports resolve
# in Node's ESM loader; npm packages stay as imports and Vercel traces them from node_modules.
set -e
cd "$(dirname "$0")/.."
rm -f api/*.js
bun build server/hosted/health.ts server/hosted/generate.ts server/hosted/count.ts --outdir api --target node --format esm --packages external
