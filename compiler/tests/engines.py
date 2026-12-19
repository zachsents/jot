"""The compiler's .wasm runs in engines other than a browser's: wasmtime and wasm3 (CI runs this).

    pip install wasmtime pywasm3 && python3 compiler/tests/engines.py src/lang/jot.wasm
"""

import json
import struct
import sys

SOURCE = 'card "Hi"\n  slider #n 1..10 =3 "Count"\n  button "Go" !go\n'
OPTS = '{"final": true}'


def check(name, out):
    c = json.loads(out)
    card = c["ir"]["nodes"][0]
    assert card["type"] == "card", out[:200]
    assert c["ir"]["state"]["n"]["default"] == 3, out[:200]
    assert c["report"]["diagnostics"] == [], out[:200]
    print(f"{name}: compiled {len(out)} bytes of IR")


def run(name, alloc, free, compile_, read, write):
    src, opts = SOURCE.encode(), OPTS.encode()
    ps, po = alloc(len(src)), alloc(len(opts))
    write(ps, src)
    write(po, opts)
    r = compile_(ps, len(src), po, len(opts))
    (n,) = struct.unpack("<I", read(r, 4))
    out = read(r + 4, n).decode()
    free(r, 4 + n)
    free(ps, len(src))
    free(po, len(opts))
    check(name, out)


def wasmtime_run(wasm):
    import wasmtime

    store = wasmtime.Store()
    inst = wasmtime.Instance(store, wasmtime.Module(store.engine, wasm), [])
    ex = inst.exports(store)
    mem = ex["memory"]

    def read(p, n):
        return bytes(mem.read(store, p, p + n))

    def write(p, b):
        mem.write(store, b, p)

    run("wasmtime", lambda n: ex["jot_alloc"](store, n), lambda p, n: ex["jot_free"](store, p, n),
        lambda *a: ex["jot_compile"](store, *a), read, write)


def wasm3_run(wasm):
    import wasm3

    env = wasm3.Environment()
    rt = env.new_runtime(1 << 20)
    rt.load(env.parse_module(wasm))
    f = rt.find_function

    def read(p, n):
        return bytes(rt.get_memory(0)[p:p + n])

    def write(p, b):
        rt.get_memory(0)[p:p + len(b)] = b

    run("wasm3", f("jot_alloc"), f("jot_free"), f("jot_compile"), read, write)


if __name__ == "__main__":
    wasm = open(sys.argv[1], "rb").read()
    wasmtime_run(wasm)
    wasm3_run(wasm)
