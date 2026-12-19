import type { Driver } from "../../../scripts/drive"

// No presses in Switch's Line; the behavior is the live time: a running timer counts down, a stopwatch up,
// a paused one holds. Jot has no timer vocabulary: the recreation ticks with a logic block (every 1000 ms).
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  await d.eval("jot.settled(8000, 600)")
  const read = async () => ((await d.state()).clocks ?? []).map((c: any) => c.time)
  const a = await read()
  await Bun.sleep(2200)
  const b = await read()
  const sec = (s: string) => s.split(":").reduce((x, y) => x * 60 + Number(y), 0)
  t("Pasta (running timer) counts down", sec(b[0]) < sec(a[0]), [a[0], b[0]])
  t("Stopwatch (running) counts up", sec(b[1]) > sec(a[1]), [a[1], b[1]])
  t("Laundry (paused) holds", a[2] === b[2] && a[2] === "33:00", [a[2], b[2]])
}
