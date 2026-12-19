import type { Driver } from "../../../scripts/drive"

// Switch's Playing (house/playing.rs): playing, the art, title and who by, keys Back / Pause / Next that call the
// extension's tools previous / toggle / next with {} (pending while the call is out, its error shown on failure),
// and a rule along the foot at (at + now − asOf) / length, moving every second. Jot: two rows on `^playing`
// (`when:` / `unless:`), `button … args:"" !toggle`, `progress at:^at of:^length asof:^asOf running:^playing`.
type T = (name: string, ok: boolean, detail?: unknown) => void

/** the visible keys' names */
export const keys = (d: Driver) => d.eval<string[]>(`[...jot.root().querySelectorAll("button[aria-label]")].filter((b) => !b.closest(".jot-off")).map((b) => b.getAttribute("aria-label"))`)
/** the live rule's value (0..100), or null while it's hidden */
export const rule = (d: Driver) => d.eval<number | null>(`(() => { const p = jot.root().querySelector("ui-progress"); return !p || p.closest(".jot-off") ? null : Number(p.getAttribute("value")) })()`)

/** The host's meta: title, wide, hidden while empty, reloaded on the four playing events. */
export async function meta(d: Driver, t: T) {
  const m = await d.eval<any>("jot.metas.at(-1)")
  t("the host hears the envelope: Playing, wide, empty:hide, refresh on spotify.playing/started/paused/seeked", m?.title === "Playing" && m.aspect === "wide" && m.empty === "hide" && JSON.stringify(m.refresh) === '["spotify.playing","spotify.started","spotify.paused","spotify.seeked"]', m)
}

/** Each key calls its tool with an empty body. */
export async function calls(d: Driver, t: T, pairs: [string, string][]) {
  for (const [label, action] of pairs) {
    await d.click(`button[aria-label="${label}"]`)
    const e = (await d.events()).filter((x) => x.action === action).at(-1)
    t(`${label} calls ${action} with {} (a tool call, as Switch's key)`, e?.kind === "after" && JSON.stringify(e.args) === "{}", e && { kind: e.kind, action: e.action, args: e.args })
  }
}

export default async function (d: Driver, t: T, { data }: { data: any }) {
  const row = data.now[0]
  const view = await d.eval<any>(`(() => { const img = jot.root().querySelector("img.jot-image"); return { art: !!img && !img.closest(".jot-off") && (img.dataset.failed || img.getAttribute("src")), text: jot.root().innerText } })()`)
  t("playing: the art, the title and who by", view.art === row.art && /Teardrop/.test(view.text) && /Massive Attack/.test(view.text), view)
  t("keys Back, Pause, Next (the paused line's Play is hidden)", JSON.stringify(await keys(d)) === '["Back","Pause","Next"]', await keys(d))
  t("the rule runs from asOf: the payload's asOf is hours old, so it's at the end (Switch's along clamps the same)", (await rule(d)) === 100, await rule(d))

  // a fresh state: 5 s since asOf
  await d.eval(`jot.setData([{ ...${JSON.stringify(row)}, asOf: Date.now() - 5000 }], "now")`)
  await Bun.sleep(100)
  const a = (await rule(d)) ?? NaN
  t("from an asOf 5 s ago it sits at (95 s + 5 s) / 330 s = 30.3%", Math.abs(a - 30.3) < 0.4, a)
  await Bun.sleep(2100)
  const b = (await rule(d)) ?? NaN
  t("and moves on while it plays (2 s later: +0.6%)", b - a > 0.3 && b - a < 1, { a, b })

  await calls(d, t, [["Back", "previous"], ["Pause", "toggle"], ["Next", "next"]])

  // pending while the tool runs (one call at a time), then cleared
  await d.eval(`jot.setTool(() => new Promise((ok) => { window.settle = ok }))`)
  const before = (await d.events()).filter((x) => x.action === "toggle").length
  await d.click(`button[aria-label="Pause"]`)
  const pend = await d.eval<any>(`(() => { const b = jot.root().querySelector('button[aria-label="Pause"]'); const p = b.closest("[data-pending]"); return { pending: !!p, busy: p?.getAttribute("aria-busy") } })()`)
  await d.click(`button[aria-label="Pause"]`)
  const sent = (await d.events()).filter((x) => x.action === "toggle").length - before
  t("while toggle runs the key is pending (busy) and a second press sends nothing", pend.pending && pend.busy === "true" && sent === 1, { ...pend, sent })
  await d.eval(`window.settle({ playing: false })`)
  await Bun.sleep(50)
  t("once it settles the key is free again", !(await d.eval<boolean>(`!!jot.root().querySelector('button[aria-label="Pause"]').closest("[data-pending]")`)))

  // failed: the error stays on the key
  await d.eval(`jot.setTool(() => { throw new Error("No active device") })`)
  await d.click(`button[aria-label="Next"]`)
  await Bun.sleep(50)
  const f = await d.eval<any>(`(() => { const p = jot.root().querySelector('button[aria-label="Next"]').closest("[data-failed]"); return p && p.dataset.error })()`)
  t("a failed call marks the key failed, with the tool's error", f === "No active device", f)
  await d.eval("jot.setTool(null)")

  // the host says it paused: one quiet line with the Play key, no rule
  await d.eval(`jot.setData([{ ...${JSON.stringify(row)}, playing: false }], "now")`)
  await Bun.sleep(100)
  t("paused by the host: one quiet line with a Play key, no rule", JSON.stringify(await keys(d)) === '["Play"]' && (await rule(d)) === null, { keys: await keys(d), rule: await rule(d) })
  await meta(d, t)
}
