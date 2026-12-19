#!/bin/sh
# Builds the compiler's .wasm into src/lang/jot.wasm the way CI does, so the bytes are the same wherever it's
# built: the pinned toolchain (rust-toolchain.toml), the committed Cargo.lock, and no machine paths inside (a
# dependency's source path is remapped). Then `bun scripts/wasm.ts` writes src/lang/jot-wasm.ts, which inlines it.
set -e
cd "$(dirname "$0")"
RUSTFLAGS="--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}/registry/src=/registry" \
  cargo build --locked --release --target wasm32v1-none --no-default-features
cp target/wasm32v1-none/release/jot.wasm ../src/lang/jot.wasm
ls -l ../src/lang/jot.wasm
