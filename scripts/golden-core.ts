// The compile-and-hash half of the golden corpus (scripts/golden.ts), kept free of the corpus's sources so a
// worker thread loads only the compiler: normalize, fnv32, what a case compiles to, the hash of each prefix.
import { compile, toWire } from "../src/lang/compile"
import { toA2UI } from "../src/lang/a2ui"
import { callBytes } from "../src/lang/wasm"

export type Opts = { data?: Record<string, unknown[]>; final?: boolean }
export interface Case {
  name: string
  source: string
  opts: Opts
}

/** Messages that quote a JSON parse error differ by JS engine: keep what precedes the engine's words. */
export const normalize = (json: string) => json.replace(/"message":"(json: |data @[A-Za-z0-9_\-.]*: )(?:[^"\\]|\\.)*"/g, '"message":"$1*"')

const enc = new TextEncoder()
const hex = (h: number) => (h >>> 0).toString(16).padStart(8, "0")

function fnvBytes(s: string): string {
  let h = 0x811c9dc5
  for (const b of enc.encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0
  return hex(h)
}

/** FNV-1a 32 of the UTF-8 bytes, 8 hex digits. The ASCII text a compile writes is hashed without encoding it. */
export function fnv32(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    if (c >= 0x80) return fnvBytes(s)
    h = Math.imul(h ^ c, 0x01000193)
  }
  return hex(h)
}

/** What a case compiles to: the compile JSON (normalized), toWire's JSON and toA2UI's JSON. */
export const outputs = (c: Case) => {
  const compiled = compile(c.source, c.opts)
  return [normalize(JSON.stringify(compiled)), JSON.stringify(toWire(compiled.ir)), JSON.stringify(toA2UI(compiled.ir))]
}

const dec = new TextDecoder()
const HEAD = enc.encode('{"ir":')
const TAIL = enc.encode(',"host":[]}')
const QUOTED_ERROR = [Buffer.from('"message":"json: '), Buffer.from('"message":"data @')]

/**
 * What normalize(JSON.stringify(compile(...))) hashes to, from the compiler's own JSON bytes; undefined when
 * those bytes are not in the shape this relies on (an error, or host data left to put back into the IR).
 */
function quickHash(raw: Uint8Array): string | undefined {
  const n = raw.length - TAIL.length
  if (n < HEAD.length) return undefined
  for (let i = 0; i < HEAD.length; i++) if (raw[i] !== HEAD[i]) return undefined
  for (let i = 0; i < TAIL.length; i++) if (raw[n + i] !== TAIL[i]) return undefined
  const buf = Buffer.from(raw.buffer, raw.byteOffset, n)
  if (QUOTED_ERROR.some((q) => buf.includes(q))) return fnv32(normalize(dec.decode(buf) + "}"))
  let h = 0x811c9dc5
  for (let i = 0; i < n; i++) h = Math.imul(h ^ raw[i], 0x01000193)
  return hex(Math.imul(h ^ 0x7d, 0x01000193)) // the closing brace
}

/**
 * The hashes (8 hex digits each) of the prefixes of from+1 … to code points of a source: of
 * normalize(JSON.stringify(compile(prefix, opts))), always.
 *
 * With `known` (the hashes the corpus holds for that range) a prefix is first hashed from the compiler's own
 * text, which writes exactly what JSON.stringify would when no host data is left to put back (the "host" list is
 * empty): that skips parsing and writing the whole IR again. If that hash is the known one it stands; if not,
 * the prefix is hashed the long way and that is the answer, so a difference is never reported on the short way's word.
 */
export function prefixHashes(c: Case, from = 0, to?: number, known?: string): string {
  const cps = Array.from(c.source)
  to ??= cps.length
  const args = JSON.stringify({ final: !!c.opts.final, dataKeys: Object.keys(c.opts.data ?? {}) })
  let h = ""
  let p = cps.slice(0, from).join("")
  for (let i = from; i < to; i++) {
    p += cps[i]
    if (known) {
      const quick = callBytes("jot_compile", p, args, quickHash)
      if (quick !== undefined && quick === known.slice((i - from) * 8, (i - from) * 8 + 8)) {
        h += quick
        continue
      }
    }
    h += fnv32(normalize(JSON.stringify(compile(p, c.opts))))
  }
  return h
}
