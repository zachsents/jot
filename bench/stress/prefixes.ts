// Partial-stream rendering asserted at EVERY token prefix (o200k token boundaries) of every scenario,
// example and gallery block, on one live renderer, as a model would stream it:
//  - compiling and rendering never throws, and no console error appears;
//  - every node on a line that has fully arrived already matches the finished document's node for that
//    line (type, text, value, #id, options, range, props, +traits, events): a streamed line never changes
//    once complete (its `> part` styling may still arrive on later lines, so parts aren't compared);
//  - the last prefix draws exactly what a fresh render of the whole document draws.
import { Tiktoken } from "js-tiktoken/lite"
import o200k from "js-tiktoken/ranks/o200k_base"
import type { Driver } from "../../scripts/drive"
import type { T } from "../run"
import { exampleSources, galleryBlocks, scenarioSources } from "./_util"
export const id = "prefixes"
export const title = "Streaming: correct render at every token prefix"

const enc = new Tiktoken(o200k)

export async function run(d: Driver, t: T) {
  const sources = [...scenarioSources(), ...exampleSources(), ...galleryBlocks()]
  let totalPrefixes = 0
  let failures = 0
  for (const s of sources) {
    const toks = enc.encode(s.source).map((x) => enc.decode([x]))
    const cuts: number[] = []
    let at = 0
    for (const tok of toks) cuts.push((at += tok.length))
    const r = await d.eval<{ n: number; bad: string[]; finalSame: boolean; threw: string | null }>(`(() => {
      const src = ${JSON.stringify(s.source)}, cuts = ${JSON.stringify(cuts)}, data = ${JSON.stringify((s as any).data ?? {})}
      const sum = (n) => JSON.stringify([n.type, n.text, n.value, n.id, n.options, n.range, n.props, n.traits, n.events, n.bind])
      const index = (nodes, m = new Map()) => { for (const n of nodes) { m.set(n.key, n); index(n.children, m) } return m }
      const full = index(jot.compile(src, { data }).ir.nodes)
      const bad = []
      let threw = null
      jot.render("", { data })
      for (const c of cuts) {
        const p = src.slice(0, c)
        try {
          const ir = jot.compile(p, { data }).ir
          jot.render(p, { data, keep: true })
          const lastLine = p.split("\\n").length - 1
          for (const [k, n] of index(ir.nodes)) {
            if (n.line > lastLine || n.partial) continue
            const f = full.get(k)
            if (!f) { bad.push(c + ": " + k + " missing from the final IR"); continue }
            if (sum(n) !== sum(f)) bad.push(c + ": line " + n.line + " " + n.type + " differs from final")
          }
        } catch (e) { threw = c + ": " + e.message; break }
      }
      const streamed = jot.root().innerText
      jot.render(src, { data })
      const fresh = jot.root().innerText
      return { n: cuts.length, bad: bad.slice(0, 5), finalSame: streamed === fresh, threw }
    })()`)
    totalPrefixes += r.n
    const ok = !r.threw && !r.bad.length && r.finalSame
    if (!ok) failures++
    if (!ok) t(`${s.name}: ${r.n} prefixes`, false, r.threw ?? (r.bad.length ? r.bad.join("; ") : "the last prefix drew something else than a fresh render"))
  }
  t(`${sources.length} documents, ${totalPrefixes} token prefixes, all render and stay consistent`, failures === 0, `${failures} documents failed`)
  t("no console errors while streaming", d.logs().length === 0, d.logs().slice(0, 3).join(" | "))
}
