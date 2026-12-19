import type { Driver } from "../../../scripts/drive"
import { sec } from "./clock__timers.running"

// No clocks: Switch's List draws nothing (no empty state). The first clock the host sends draws its line, live.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const shown = await d.eval<{ rows: number; text: string }>(`({ rows: document.querySelectorAll(".jot-row").length, text: jot.root().innerText.trim() })`)
  t("no clocks: nothing drawn", shown.rows === 0 && shown.text === "", shown)
  t("and nothing reported as broken", (await d.errors()).length === 0, await d.errors())
  await d.eval(`jot.setData({ asOf: Date.now(), clocks: [{ id: 1, name: "Tea", kind: "timer", durationMs: 180000, remainingMs: 180000, running: true, ringing: false, endsAt: null }] })`)
  await Bun.sleep(1200)
  const l = await d.eval<{ name: string; mark: string; time: string }[]>(`[...document.querySelectorAll(".jot-row")].map((r) => ({ name: r.querySelector(".jot-text")?.textContent ?? "", mark: r.querySelector("[data-glyph]")?.dataset.glyph ?? "", time: r.querySelector("[role=timer]")?.textContent ?? "" }))`)
  t("a clock started by the host draws its line: runner, Tea, counting down from 3:00", l.length === 1 && l[0].name === "Tea" && l[0].mark === "running" && sec(l[0].time) < 180 && sec(l[0].time) >= 177, l)
}
