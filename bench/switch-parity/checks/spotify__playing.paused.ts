import type { Driver } from "../../../scripts/drive"
import { calls, keys, meta, rule } from "./spotify__playing.playing"

// Paused, Switch's Playing is one quiet line: the title and a Play key (toggle, with {}). No art, no rule.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { data: any }) {
  const row = data.now[0]
  const view = await d.eval<any>(`(() => { const img = jot.root().querySelector("img.jot-image"); return { art: !!img && !img.closest(".jot-off"), text: jot.root().innerText.trim() } })()`)
  t("paused: one quiet line, the title and a Play key (no art, back or next, no rule)", JSON.stringify(await keys(d)) === '["Play"]' && !view.art && view.text === "Teardrop" && (await rule(d)) === null, { keys: await keys(d), ...view })
  await calls(d, t, [["Play", "toggle"]])
  // the host says it plays again (asOf now): art, three keys, the rule moving from 95 s
  await d.eval(`jot.setData([{ ...${JSON.stringify(row)}, playing: true, asOf: Date.now() }], "now")`)
  await Bun.sleep(1200)
  const r = (await rule(d)) ?? NaN
  t("playing again: three keys and the rule moving on from 28.8%", JSON.stringify(await keys(d)) === '["Back","Pause","Next"]' && r > 28.8 && r < 29.5, { keys: await keys(d), rule: r })
  await meta(d, t)
}
