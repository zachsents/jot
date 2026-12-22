// What Vega-Lite itself draws for a battery of specs and for every chart in this repository, to hold the native
// crate's reading of them against (blocks/tests/chart.rs): each mark's place, series and figure, read back off
// the drawing through its scales.
//
//   TZ=America/New_York bun scripts/charts.ts      writes blocks/tests/charts.json
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { parse, View } from "vega"
import { compile } from "vega-lite"

const root = join(import.meta.dir, "..")
if (Intl.DateTimeFormat().resolvedOptions().timeZone !== "America/New_York") throw new Error("run it with TZ=America/New_York")

type Json = Record<string, any>
interface Case { name: string; spec: Json; rows?: Json[]; from?: string }

const sales = ["Jan", "Feb", "Mar", "Apr"].flatMap((month, i) =>
  ["West", "East", "North"].map((region, j) => ({ month, i, region, total: 40 + i * 13 - j * 7 + ((i * j) % 3) * 5, cost: 20 + i * 4 + j, done: i !== 2 })),
)
const visits = Array.from({ length: 40 }, (_, i) => ({ at: `2026-0${1 + Math.floor(i / 14)}-${String(1 + (i % 14) * 2).padStart(2, "0")}T${String((i * 5) % 24).padStart(2, "0")}:30:00`, n: (i * 7) % 11, kind: i % 3 ? "web" : "app" }))
const sizes = Array.from({ length: 60 }, (_, i) => ({ v: ((i * 37) % 101) / 4 + ((i * 13) % 47), w: (i * 17) % 23, g: i % 2 ? "a" : "b" }))

const x = (field: string, more: Json = {}) => ({ field, type: "nominal", ...more })
const q = (field: string, more: Json = {}) => ({ field, type: "quantitative", ...more })
const t = (field: string, more: Json = {}) => ({ field, type: "temporal", ...more })
const sum = (field: string, more: Json = {}) => q(field, { aggregate: "sum", ...more })

const battery: Case[] = [
  { name: "sum by name", rows: sales, spec: { mark: "bar", encoding: { x: x("month"), y: sum("total") } } },
  { name: "in the data's order", rows: sales, spec: { mark: "bar", encoding: { x: x("month", { sort: null }), y: sum("total") } } },
  { name: "in an order given", rows: sales, spec: { mark: "bar", encoding: { x: x("month", { sort: ["Mar", "Jan"] }), y: sum("total") } } },
  { name: "down", rows: sales, spec: { mark: "bar", encoding: { x: x("month", { sort: "descending" }), y: sum("total") } } },
  { name: "most first", rows: sales, spec: { mark: "bar", encoding: { y: x("month", { sort: "-x" }), x: sum("total") } } },
  { name: "by another's mean", rows: sales, spec: { mark: "bar", encoding: { x: x("month", { sort: { field: "cost", op: "mean", order: "descending" } }), y: q("cost", { aggregate: "mean" }) } } },
  { name: "a scale's domain", rows: sales, spec: { mark: "bar", encoding: { x: x("month", { scale: { domain: ["Jan", "Feb", "Mar", "Apr"] } }), y: sum("total") } } },
  { name: "stacked", rows: sales, spec: { mark: "bar", encoding: { x: x("month", { sort: null }), y: q("total"), color: x("region") } } },
  { name: "stacked, most first", rows: sales, spec: { mark: "bar", encoding: { x: x("month", { sort: "-y" }), y: q("total"), color: x("region") } } },
  { name: "shares", rows: sales, spec: { mark: "bar", encoding: { x: x("month"), y: sum("total", { stack: "normalize" }), color: x("region") } } },
  { name: "side by side", rows: sales, spec: { mark: "bar", encoding: { x: x("month"), xOffset: x("region"), y: q("total"), color: x("region") } } },
  { name: "a color for each", rows: sales, spec: { mark: "bar", encoding: { x: x("region"), y: sum("total"), color: x("region", { legend: null }) } } },
  { name: "counted", rows: sizes, spec: { mark: "bar", encoding: { x: x("g"), y: { aggregate: "count" } } } },
  ...["mean", "median", "min", "max", "stdev", "variancep", "q1", "q3", "distinct"].map((op) => ({ name: op, rows: sizes, spec: { mark: "bar", encoding: { x: x("g"), y: q("v", { aggregate: op }) } } })),
  { name: "by month", rows: visits, spec: { mark: "bar", encoding: { x: t("at", { timeUnit: "yearmonth" }), y: sum("n") } } },
  { name: "by month, a name", rows: visits, spec: { mark: "bar", encoding: { x: { field: "at", type: "ordinal", timeUnit: "month" }, y: sum("n") } } },
  { name: "by weekday", rows: visits, spec: { mark: "bar", encoding: { x: { field: "at", type: "ordinal", timeUnit: "day" }, y: sum("n") } } },
  { name: "by hour", rows: visits, spec: { mark: "bar", encoding: { x: { field: "at", type: "ordinal", timeUnit: "hours" }, y: { aggregate: "count" } } } },
  { name: "by quarter", rows: visits, spec: { mark: "bar", encoding: { x: { field: "at", type: "ordinal", timeUnit: "yearquarter" }, y: sum("n") } } },
  { name: "by week", rows: visits, spec: { mark: "line", encoding: { x: t("at", { timeUnit: "yearweek" }), y: sum("n") } } },
  { name: "by day, stacked", rows: visits, spec: { mark: "area", encoding: { x: t("at", { timeUnit: "yearmonth" }), y: sum("n"), color: x("kind") } } },
  { name: "how it spreads", rows: sizes, spec: { mark: "bar", encoding: { x: q("v", { bin: true }), y: { aggregate: "count" } } } },
  { name: "bins of a width", rows: sizes, spec: { mark: "bar", encoding: { x: q("v", { bin: { step: 7 } }), y: { aggregate: "count" } } } },
  { name: "a mean by bin", rows: sizes, spec: { mark: "bar", encoding: { x: q("v", { bin: { maxbins: 6 } }), y: q("w", { aggregate: "mean" }) } } },
  { name: "bins by series", rows: sizes, spec: { mark: "bar", encoding: { x: q("v", { bin: { maxbins: 20 } }), y: { aggregate: "count" }, color: x("g") } } },
  { name: "a line", rows: sales, spec: { mark: "line", encoding: { x: q("i"), y: sum("total") } } },
  { name: "lines", rows: sales, spec: { mark: "line", encoding: { x: x("month", { sort: null }), y: q("total"), color: x("region") } } },
  { name: "lines in time", rows: visits, spec: { mark: "line", encoding: { x: t("at"), y: q("n") } } },
  { name: "areas over one another", rows: sales, spec: { mark: "area", encoding: { x: q("i"), y: q("total", { stack: null }), color: x("region") } } },
  { name: "points", rows: sizes, spec: { mark: "point", encoding: { x: q("v"), y: q("w"), color: x("g") } } },
  { name: "circles by size", rows: sizes, spec: { mark: "circle", encoding: { x: q("v"), y: q("w"), size: q("w") } } },
  { name: "a donut", rows: sales, spec: { mark: { type: "arc", innerRadius: 50 }, encoding: { theta: sum("total"), color: x("region") } } },
  { name: "kept and worked out", rows: sales, spec: { transform: [{ filter: "datum.month != 'Feb' && datum.total > 30" }, { calculate: "datum.total - datum.cost", as: "left" }], mark: "bar", encoding: { x: x("month"), y: sum("left") } } },
  { name: "kept by tests", rows: sales, spec: { transform: [{ filter: { and: [{ field: "region", oneOf: ["West", "East"] }, { not: { field: "total", lt: 40 } }, { field: "i", range: [0, 2] }] } }], mark: "bar", encoding: { x: x("month"), y: sum("total") } } },
  { name: "folded", rows: sales, spec: { transform: [{ fold: ["total", "cost"], as: ["what", "much"] }], mark: "line", encoding: { x: q("i"), y: q("much", { aggregate: "mean" }), color: x("what") } } },
  { name: "a running total", rows: sales, spec: { transform: [{ filter: "datum.region == 'West'" }, { window: [{ op: "sum", field: "total", as: "so_far" }], sort: [{ field: "i" }] }], mark: "line", encoding: { x: q("i"), y: q("so_far") } } },
  { name: "a moving mean", rows: sales, spec: { transform: [{ window: [{ op: "mean", field: "total", as: "around" }], frame: [-1, 1], groupby: ["region"], sort: [{ field: "i" }] }], mark: "line", encoding: { x: q("i"), y: q("around"), color: x("region") } } },
  { name: "ranked", rows: sales, spec: { transform: [{ aggregate: [{ op: "sum", field: "total", as: "all" }], groupby: ["month"] }, { window: [{ op: "rank", as: "rank" }], sort: [{ field: "all", order: "descending" }] }, { filter: "datum.rank <= 2" }], mark: "bar", encoding: { x: q("all"), y: x("month", { sort: "-x" }) } } },
  { name: "a share of the whole", rows: sales, spec: { transform: [{ joinaggregate: [{ op: "sum", field: "total", as: "whole" }] }, { calculate: "datum.total / datum.whole", as: "share" }], mark: "bar", encoding: { x: x("region"), y: sum("share", { axis: { format: ".0%" } }) } } },
  { name: "pivoted", rows: sales, spec: { transform: [{ pivot: "region", value: "total", groupby: ["month"] }], mark: "bar", encoding: { x: x("month"), y: q("East") } } },
  { name: "binned before", rows: sizes, spec: { transform: [{ bin: { maxbins: 8 }, field: "v", as: ["lo", "hi"] }, { aggregate: [{ op: "count", as: "n" }], groupby: ["lo", "hi"] }], mark: "bar", encoding: { x: q("lo", { bin: "binned" }), x2: { field: "hi" }, y: q("n") } } },
  { name: "one unit then another", rows: visits, spec: { transform: [{ timeUnit: "yearmonth", field: "at", as: "m" }], mark: "bar", encoding: { x: { field: "m", type: "ordinal" }, y: sum("n") } } },
  { name: "without types", rows: sales, spec: { mark: "bar", encoding: { x: { field: "month" }, y: { field: "total", aggregate: "mean" } } } },
]

/** The vega-lite fences of a file: a Jot source, or one with sources in it. */
const fences = (file: string): Json[] =>
  [...readFileSync(join(root, file), "utf8").replaceAll("\\n", "\n").replaceAll('\\"', '"').replaceAll("\\`", "`").matchAll(/```vega-lite\n([\s\S]*?)```/g)].flatMap((m) => {
    try {
      const spec = JSON.parse(m[1])
      return spec.mark || spec.layer ? [spec] : []
    } catch {
      return []
    }
  })

// The repository's own charts. Most are filled by a tool or a logic block, so their rows are made up here.
const steps = (n: number, f: (i: number) => Json) => Array.from({ length: n }, (_, i) => f(i))
const ROWS: Record<string, Json[]> = {
  "bench/results/live/complex.jot": steps(10, (i) => ({ t: i * 10, alt: i * i, stage: i < 5 ? "S1" : "S2" })),
  "bench/results/live/broken.json": steps(4, (i) => ({ m: `m${i}`, v: i + 1 })),
  "bench/scenarios/analytics/widget.jot": [...steps(6, (i) => ({ month: `2026-0${i + 1}`, revenue: 9000 + i * 700, kind: "Actual" })), ...steps(3, (i) => ({ month: `2026-0${i + 7}`, revenue: 13500 + i * 800, kind: "Forecast" }))],
  "bench/openai-parity/jot/clt.jot": steps(20, (i) => ({ a: i * 0.7, b: (i + 1) * 0.7, p: 1 / (1 + Math.abs(i - 9)) })),
  "bench/switch-parity/jot/brain__view.page.jot": steps(9, (i) => ({ x: i % 3, y: Math.floor(i / 3), z: (i - 4) / 50 })),
  "src/examples/print.ui": steps(12, (i) => ({ min: Math.floor(i / 2), c: 40 + i * 3, sensor: i % 2 ? "Bed" : "Nozzle" })),
  "skills/jot/SKILL.md": steps(3, (i) => ({ month: ["Jan", "Feb", "Mar"][i], total: i + 3 })),
  "bench/stress/escapes-all.ts": steps(5, (i) => ({ x: i, y: i * i })),
  "compiler/tests/golden/cases.jsonl": steps(8, (i) => ({ t: i, energy: ((i * 5) % 8) / 8, level: i % 2 ? "hot" : "calm" })),
}
const met = new Set<string>()
const own: Case[] = Object.entries(ROWS).flatMap(([from, rows]) =>
  fences(from).flatMap((spec) => {
    const key = JSON.stringify(spec)
    if (met.has(key)) return []
    met.add(key)
    return [{ name: `${from} ${met.size}`, from, spec, rows }]
  }),
)

const round = (v: number) => Number(v.toPrecision(9))

/** The marks as drawn, through the scales back to what they say. */
async function drawn({ spec, rows }: Case) {
  const full = { width: 600, height: 300, ...spec, data: { values: rows }, config: { invalid: "break-paths-filter-domains" } }
  const view = new View(parse(compile(full as any, { logger: { level: () => 0, error() {}, warn() {}, info() {}, debug() {} } as any }).spec), { renderer: "none" })
  await view.runAsync()
  const scale = (n: string) => {
    try {
      return (view as any).scale(n)
    } catch {
      return undefined
    }
  }
  const [sx, sy, sc] = [scale("x"), scale("y"), scale("color")]
  const named = (s: any, at: number) => {
    const d: any[] = s.domain()
    const mid = (v: any) => s(v) + (s.bandwidth?.() ?? 0) / 2
    return d.reduce((a, b) => (Math.abs(mid(b) - at) < Math.abs(mid(a) - at) ? b : a))
  }
  const plain = (v: any) => (v instanceof Date ? v.getTime() : v)
  // Vega's bands turn back too, but to a list
  const measures = (s: any) => !!s?.invert && !s.bandwidth && !s.step
  const place = (s: any, at: number) => (measures(s) ? round(Number(s.invert(at))) : plain(named(s, at)))
  const series = (c: string) => (sc ? (sc.domain().find((d: any) => sc(d) === c) ?? null) : null)
  const marks: any[] = []
  const walk = (n: any) => {
    if (n.marktype && n.role === "mark") {
      for (const i of n.items) {
        if (i.items) continue
        const group = i.mark.group ?? {}
        if (n.marktype === "rect") {
          const across = !measures(sy) || (measures(sx) && !i.height)
          const [s, a, b, other, at] = across ? [sx, i.x, i.x + i.width, sy, i.y + i.height / 2] : [sy, i.y + i.height, i.y, sx, i.x + i.width / 2]
          marks.push([place(other, at), series(i.fill), round(Number(s.invert(b)) - Number(s.invert(a)))])
        } else if (n.marktype === "arc") marks.push([series(i.fill), null, round(Math.abs(i.endAngle - i.startAngle) / (2 * Math.PI))])
        else if (n.marktype === "symbol") marks.push([place(sx, i.x), series(i.stroke === "transparent" ? i.fill : i.stroke), round(Number(sy.invert(i.y)))])
        else if (n.marktype === "line") marks.push([place(sx, i.x), series(i.stroke), round(Number(sy.invert(i.y)))])
        else if (n.marktype === "area") marks.push([place(sx, i.x), series(i.fill), round(Number(sy.invert(i.y)) - Number(sy.invert(i.y2 ?? i.y + (i.height ?? 0))))])
      }
    }
    for (const i of n.items ?? []) walk(i)
  }
  walk((view as any).scenegraph().root)
  const dom = [sx, sy].find((s) => s && !measures(s))
  return { places: dom?.domain().map(plain), marks }
}

const out = []
for (const c of [...battery, ...own]) {
  // the points on a line are marks too, which say nothing it doesn't
  out.push({ ...c, ...(c.from ? {} : await drawn(c)) })
}
writeFileSync(join(root, "blocks/tests/charts.json"), `[\n${out.map((c) => JSON.stringify(c)).join(",\n")}\n]\n`)
console.log(`${battery.length} specs, ${own.length} of the repository's`)
