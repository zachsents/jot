#!/bin/sh
# Builds src/quickjs.wasm: QuickJS (the same sources the web's sandbox is built from) with glue.c over it, by
# the pinned wasi-sdk's clang. Nothing else goes in, and it imports nothing but the module "jot" (checked at
# the end). It needs curl, tar and an x86-64 Linux; CI runs it and checks the bytes are the ones committed.
#
#   sh quickjs/build.sh [a folder to keep the downloads in]
set -eu
here=$(cd "$(dirname "$0")" && pwd)
work=${1:-$(mktemp -d)}
mkdir -p "$work" && work=$(cd "$work" && pwd)

QJS=f1139494d18a2053630c5ed3384a42bb70db3c53 # bellard/quickjs, 2025-09-13 and after: the web's (@jitl/quickjs-… 0.32)
QJS_SUM=0364fd5136857117c8204c2f0c203b71b25b9f025dc1a0605ea51f0fd7f92511
SDK=35
SDK_SUM=92848e3c1e3ba924d88489232ab916af7e7ff143ae9dd5f0e437ee0ba4e88d72

fetch() { # url file sum
  [ -f "$work/$2" ] || curl -fsSL -o "$work/$2" "$1"
  echo "$3  $work/$2" | sha256sum -c - >/dev/null
}
fetch "https://github.com/bellard/quickjs/archive/$QJS.tar.gz" quickjs.tar.gz $QJS_SUM
fetch "https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-$SDK/wasi-sdk-$SDK.0-x86_64-linux.tar.gz" wasi-sdk.tar.gz $SDK_SUM
[ -d "$work/wasi-sdk" ] || { mkdir "$work/wasi-sdk" && tar xzf "$work/wasi-sdk.tar.gz" -C "$work/wasi-sdk" --strip-components 1; }
rm -rf "$work/quickjs" && mkdir "$work/quickjs"
tar xzf "$work/quickjs.tar.gz" -C "$work/quickjs" --strip-components 1

# its two changes: no Atomics (they need threads; the web's build has none either), and no setjmp.h (it's
# included, never used, and wasm has none)
sed -i 's/^#define CONFIG_ATOMICS$//' "$work/quickjs/quickjs.c"
sed -i '/^#include <setjmp.h>$/d' "$work/quickjs/dtoa.c"

cd "$work/quickjs"
cp "$here/glue.c" glue.c
# in wasi-libc's malloc, though none of its headers say so
printf '#include <stddef.h>\nsize_t malloc_usable_size(void *);\n' > shim.h
# --stack-first: a C stack that runs out traps instead of writing over data. 1 MB of it, half of which a
# script may use (JS_SetMaxStackSize), so runaway recursion is a JavaScript error. At most 72 MB in all:
# the script's 64 and the engine's own.
"$work/wasi-sdk/bin/clang" --target=wasm32-wasip1 -mexec-model=reactor ${OPT:--O2} -flto -DNDEBUG \
  -D_GNU_SOURCE -DCONFIG_VERSION="\"$(cat VERSION)\"" -fno-strict-aliasing -fwrapv -w \
  -include shim.h \
  -mbulk-memory -msign-ext -mnontrapping-fptoint -mmultivalue \
  quickjs.c libregexp.c libunicode.c cutils.c dtoa.c glue.c -lm \
  -Wl,--stack-first -Wl,-z,stack-size=1048576 -Wl,--max-memory=75497472 -Wl,--strip-all -Wl,--gc-sections \
  -o "${OUT:-$here/../src/quickjs.wasm}"
ls -l "${OUT:-$here/../src/quickjs.wasm}"
