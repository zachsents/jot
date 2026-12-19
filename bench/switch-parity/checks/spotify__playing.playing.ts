import type { Driver } from "../../../scripts/drive"

// Playing's keys call the extension's tools back / toggle / next with {}; in Jot they fire !previous !toggle !next with the row.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const ev = async (a: string) => (await d.events()).filter((e) => e.action === a)
  for (const [label, action] of [["Back", "previous"], ["Pause", "toggle"], ["Next", "next"]]) {
    await d.click(`button[aria-label="${label}"]`)
    const e = (await ev(action)).at(-1)
    t(`${label} fires !${action} with the playing row`, e?.kind === "after" && (e?.item as any)?.title === "Teardrop", e)
  }
  const pct = await d.eval<number>(`(() => { const p = document.querySelector("ui-progress"); return Number(p?.getAttribute("value") ?? p?.value ?? NaN) })()`)
  t("the progress rule sits at at/length (95000/330000), not ticking", Math.abs(pct - 95000 / 330000) < 0.01 || Math.abs(pct - 28.8) < 0.5, pct)
}
