#!/bin/sh
# Builds what `npx jot-mcp` runs: the view and preview pages (single files) and the node bin.
set -e
cd "$(dirname "$0")/.."
rm -rf mcp/dist
JOT_ENTRY=view npx vite build -c mcp/vite.config.ts --logLevel warn
JOT_ENTRY=preview npx vite build -c mcp/vite.config.ts --logLevel warn
mv mcp/dist/mcp/*.html mcp/dist/ && rmdir mcp/dist/mcp
bun build server/cli.ts --target=node --format=esm --minify-syntax --banner "#!/usr/bin/env node" --outfile mcp/dist/jot.mjs
chmod +x mcp/dist/jot.mjs
cp docs/SPEC.md mcp/dist/SPEC.md
ls -la mcp/dist
