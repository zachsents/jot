# The Jot compiler

Jot source in, the widget IR out ([docs/IR.md](../docs/IR.md)), with a report of what every subtree uses and how
each platform draws it, and the IR as A2UI messages. Written once, in Rust, and used three ways:

- **Rust** (gpui): this crate, `jot`.
- **wasm** (the web, node, bun): `src/lang/jot.wasm`, built from this crate with no std and no bindings
  generator, so the same file loads in browsers, bun/node, wasmtime and wasm3. `src/lang/compile.ts` loads it.
- **C** (Swift, anything that links C): the same exports from the `cdylib`/`staticlib`, declared in
  [include/jot.h](include/jot.h).

```rust
let c = jot::compile(source, &jot::Options { final_: true, data: None });
c.ir;                          // the IR, a jot::Value (JSON with JavaScript's key order and numbers)
c.report;                      // subtrees, platforms, diagnostics, constructs
c.to_json();                   // {"ir": …, "report": …}, the same bytes the TypeScript compiler wrote
jot::to_wire(&c.ir);           // the IR as an agent would write it
jot::to_a2ui(&c.ir, None);     // [{"version": "1.0", "createSurface": …}]
```

`compile` never fails: what it can't read comes back in `report.diagnostics` as `{line, level, message}`.
While a document streams, call it with each prefix (`final_: false`): every prefix compiles, and the last
line is partial until the source ends or `final_` says it's whole.

The vocabulary is `src/lang/vocab/vocab.json`, the one source the TypeScript side reads too: `build.rs` turns
it into static tables at build time.

## The C ABI

Everything crosses as UTF-8 JSON. A result is `[u32 little-endian length][JSON]`; free it with
`jot_free(ptr, 4 + length)`.

| Export | |
|---|---|
| `jot_alloc(len) → ptr`, `jot_free(ptr, len)` | buffers for input, and freeing results |
| `jot_compile(src, len, opts, len) → result` | opts: `{"final": true, "data": {"rows": […]}}` |
| `jot_to_wire(ir, len) → result` | |
| `jot_to_surface(ir, len, opts, len) → result` | opts: `{"surfaceId": "jot"}` |
| `jot_to_a2ui(ir, len, opts, len) → result` | |
| `jot_version() → result` | |

A host that keeps its rows to itself (the JS loader does) passes `"dataKeys": ["rows"]` instead of `"data"`:
the IR holds `null` for them and the result's `"host"` lists the names still to fill in.

## Build and test

There's no Rust on the machines that deploy Jot: CI ([.github/workflows/compiler.yml](../.github/workflows/compiler.yml))
runs the tests, builds the `.wasm` with the pinned toolchain and checks it's byte for byte the committed
`src/lang/jot.wasm` (and that `src/lang/jot-wasm.ts`, which inlines it, matches).

```sh
cargo test --release                                                   # unit tests and the golden corpus
cargo build --release --target wasm32v1-none --no-default-features     # target/wasm32v1-none/release/jot.wasm
```

The golden corpus (`tests/golden`) is the reference TypeScript compiler's output for every Jot source in the
repo (examples, gallery, scenarios, the parity sets, recorded model output, stress and adversarial inputs, 400
seeded mutations, the docs' and the vocabulary's own snippets) and the hash of every streamed prefix of a
representative set. A deliberate change to the IR rewrites it: `bun scripts/golden.ts write`.
