// The benchmark's results (bench/results/latest.json). A glob import, so the site builds when the file
// doesn't exist yet: then every section says "not measured yet" instead of showing a number.
import { useSyncExternalStore } from "react"

export interface Tok {
  jot?: number
  jsx?: number
  a2ui?: number
  iui?: number
  tree?: number
}
export interface Agg extends Tok {
  vsJsx?: number
  vsA2ui?: number
  vsIui?: number
}
export interface Scenario {
  id: string
  title?: string
  tokens?: { claude?: Tok; o200k?: Tok }
  render?: { ok?: boolean; escapeErrors?: number; behaviors?: { passed: number; total: number }; ms?: number }
}
export interface Results {
  measuredAt?: string
  tokenizers?: { claude?: { label?: string; model?: string }; o200k?: { label?: string } }
  aggregate?: { claude?: Agg; o200k?: Agg }
  scenarios?: Scenario[]
  stress?: { id: string; title?: string; passed: number; total: number; ms?: number; notes?: string; checks?: { name: string; ok: boolean; detail?: string }[] }[]
  a11y?: { component: string; role?: string; keyboard?: boolean; notes?: string }[]
  live?: { id: string; prompt: string; model?: string; outcome: string; retries?: number; attempts?: number; ms?: number }[]
}

/** One tokenizer's count for Switch's original (A2UI) widget vs Jot's; delta = 1 - jot/original, negative when Jot is larger. */
export interface ParityTok {
  original?: number
  jot?: number
  delta?: number
}
export interface ParityWidget {
  id: string
  recreated?: "yes" | "partial" | "no"
  missing?: string[]
  missingText?: string
  tokens?: { claude?: ParityTok; o200k?: ParityTok }
}
/** bench/switch-parity/results.json, read defensively: every field may be absent. */
export interface Parity {
  measuredAt?: string
  summary?: { widgets?: number; recreated?: { yes?: number; partial?: number; no?: number }; tokens?: { all?: { claude?: ParityTok; o200k?: ParityTok } } }
  widgets?: ParityWidget[]
}

// like latest.json, a glob so the site builds when the file isn't there
const foundParity = import.meta.glob<Parity>("../../../bench/switch-parity/results.json", { eager: true, import: "default" })
const parity: Parity | null = (Object.values(foundParity)[0] as Parity | undefined) ?? null
export function getParity(): Parity | null {
  return parity
}

const found = import.meta.glob<Results>("../../../bench/results/latest.json", { eager: true, import: "default" })
let results: Results | null = (Object.values(found)[0] as Results | undefined) ?? null
const listeners = new Set<() => void>()

export function getResults(): Results | null {
  return results
}
/** Tests and previews can swap the results (null = not measured); every page showing them redraws. */
export function setResults(r: Results | null) {
  results = r
  listeners.forEach((fn) => fn())
}
export function subscribeResults(fn: () => void) {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
/** The results, redrawing when a test swaps them. */
export function useResults(): Results | null {
  return useSyncExternalStore(subscribeResults, getResults, getResults)
}

/** The headline: Jot vs hand-written JSX on the Claude tokenizer, if measured. */
export function headline(): { saved: number; jot: number; jsx: number } | null {
  const a = results?.aggregate?.claude
  if (!a || typeof a.vsJsx !== "number" || !(a.vsJsx > 0 && a.vsJsx < 1)) return null
  return { saved: a.vsJsx, jot: a.jot ?? 0, jsx: a.jsx ?? 0 }
}

export function scenario(id: string): Scenario | undefined {
  return results?.scenarios?.find((s) => s.id === id)
}
