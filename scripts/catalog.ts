// The Jot A2UI catalog (site/public/catalog/v1.json, served at the catalogId the wire IR names): every component
// with its A2UI name, state kind, parts and doc, every behavior, and the superset fields any component may carry.
// Run: bun scripts/catalog.ts
import { mkdirSync, writeFileSync } from "node:fs"
import { COMPONENTS, TRAITS } from "../src/lang/vocab"
import { a2uiName, BASIC_CATALOG, JOT_CATALOG } from "../src/lang/a2ui"

const root = new URL("..", import.meta.url).pathname
const components: Record<string, unknown> = {}
for (const [type, d] of Object.entries(COMPONENTS).sort(([a], [b]) => a.localeCompare(b))) {
  const name = a2uiName(type)
  const seen = components[name] as { jot: string; also?: string[] } | undefined
  if (seen) {
    ;(seen.also ??= []).push(type)
    continue
  }
  components[name] = {
    jot: type,
    doc: d.doc,
    ...(d.basic ? { basic: true } : {}),
    ...(d.state ? { state: d.state } : {}),
    ...(d.parts?.length ? { parts: d.parts } : {}),
    ...(d.escape?.length ? { escape: d.escape } : {}),
    ...(d.collection ? { collection: true } : {}),
    ...(d.sdk ? { uiSdk: d.sdk } : {}),
  }
}
const behaviors: Record<string, unknown> = {}
for (const [name, t] of Object.entries(TRAITS).sort(([a], [b]) => a.localeCompare(b)))
  behaviors[name] = { doc: t.doc, kind: t.kind ?? "element", uiSdk: t.sdk, platforms: t.platforms }

const catalog = {
  catalogId: JOT_CATALOG,
  extends: BASIC_CATALOG,
  doc: "Jot's A2UI v1.0 catalog: a superset of the basic catalog. Clients that don't know a field ignore it. Spec: https://github.com/zachsents/jot/blob/main/docs/IR.md",
  fields: {
    traits: "behaviors on the component, by name (see behaviors)",
    events: "[{ name, approve? }]: an action fired after a change; approve: true makes it a before hook that waits for the agent",
    style: "tokens, and tokens per state under \":state\" keys",
    parts: "{ part: { placement?, ...tokens } } for addressed parts",
    lang: "an escaped block's language (wgsl, js, vega-lite, css, html, json)",
    code: "an escaped block's source",
  },
  functions: { math: "{ op: + - * /, a, b }", concat: "{ values: [...] }", formatString: "A2UI basic" },
  components,
  behaviors,
}
mkdirSync(`${root}site/public/catalog`, { recursive: true })
writeFileSync(`${root}site/public/catalog/v1.json`, JSON.stringify(catalog, null, 1) + "\n")
console.log(`${Object.keys(components).length} components, ${Object.keys(behaviors).length} behaviors`)
