import type { Driver } from "../../../scripts/drive"
import { sec } from "./clock__timers.running"

// A timer that ran out rings (Switch draws its hand mark until toggle or reset dismisses it; Jot's ringing mark is a
// bell) beside a paused stopwatch. Nothing runs, so both times hold.
const lines = `[...document.querySelectorAll(".jot-row")].map((r) => ({ name: r.querySelector(".jot-text")?.textContent ?? "", marks: [...r.querySelectorAll("[data-glyph]")].map((g) => g.dataset.glyph + ":" + g.getAttribute("aria-label")), time: r.querySelector("[role=timer]")?.textContent ?? "" }))`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  const read = () => d.eval<{ name: string; marks: string[]; time: string }[]>(lines)
  const a = await read()
  t("Pasta rings (a named ringing mark, no runner) at 0:00", a[0]?.name === "Pasta" && JSON.stringify(a[0].marks) === '["ringing:ringing"]' && a[0].time === "0:00", a[0])
  t("the paused stopwatch: no mark, 23:14", a[1]?.name === "Stopwatch" && a[1].marks.length === 0 && a[1].time === "23:14", a[1])
  await Bun.sleep(1500)
  const b = await read()
  t("nothing runs: both hold", JSON.stringify(a.map((x) => x.time)) === JSON.stringify(b.map((x) => x.time)) && sec(b[1].time) === 1394, b.map((x) => x.time))
  // dismissed (the clock's toggle or reset sends a new state): the mark goes
  await d.eval(`jot.setData([{ id: 3, name: "Pasta", kind: "timer", durationMs: 600000, remainingMs: 600000, running: false, ringing: false }], "clocks")`)
  await Bun.sleep(100)
  const c = await read()
  t("dismissed by a new state: the ringing mark goes, the timer shows its full 10:00", c.length === 1 && c[0].marks.length === 0 && c[0].time === "10:00", c)
}
