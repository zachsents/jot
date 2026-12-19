import type { Driver } from "../../../scripts/drive"

// Switch's Line (house/lines.rs): a ringing mark, the runner while it runs, the label, and the time at the end:
// left − (now − asOf) down, elapsed + (now − asOf) up, while running, as m:ss or h:mm:ss; paused it holds. No
// presses (the clock's tools are the agent's). Jot: `mark ringing:^ringing running:^running` and
// `timer left:^remainingMs elapsed:^elapsedMs asof:@asOf running:^running` over `col @clocks`.
const lines = `[...document.querySelectorAll(".jot-row")].map((r) => ({ name: r.querySelector(".jot-text")?.textContent ?? "", marks: [...r.querySelectorAll("[data-glyph]")].map((g) => g.dataset.glyph), time: r.querySelector("[role=timer]")?.textContent ?? "", words: r.querySelector("[role=timer]")?.getAttribute("aria-label") ?? "" }))`
export const sec = (s: string) => s.split(":").reduce((a, b) => a * 60 + Number(b), 0)

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { data: any }) {
  const read = () => d.eval<{ name: string; marks: string[]; time: string; words: string }[]>(lines)
  let l = await read()
  t("three lines: Pasta, Stopwatch, Laundry", l.map((x) => x.name).join() === "Pasta,Stopwatch,Laundry", l)
  t("the running timer and stopwatch carry the runner; the paused timer no mark", JSON.stringify(l.map((x) => x.marks)) === '[["running"],["running"],[]]', l.map((x) => x.marks))

  // the payload's asOf is hours old: the timer has run out (never below 0:00), the stopwatch ran on (Switch draws the same)
  const now = await d.eval<number>("Date.now()")
  const up = Math.floor((data.clocks[1].elapsedMs + now - data.asOf) / 1000)
  t("times run from /asOf: Pasta at 0:00 (its 4:12 ran out since), the stopwatch at elapsed + (now − asOf)", l[0].time === "0:00" && Math.abs(sec(l[1].time) - up) <= 2, { pasta: l[0].time, stopwatch: l[1].time, expected: up })
  t("the paused timer holds at its remainingMs (33:00)", l[2].time === "33:00", l[2].time)

  // a fresh state: asOf 10 s ago
  await d.eval("jot.setData(Date.now() - 10000, 'asOf')")
  await Bun.sleep(150)
  const a = await read()
  t("from an asOf 10 s ago: Pasta 4:02 (252 s − 10), the stopwatch 23:24 (1394 s + 10), Laundry 33:00", Math.abs(sec(a[0].time) - 242) <= 1 && Math.abs(sec(a[1].time) - 1404) <= 1 && a[2].time === "33:00", a.map((x) => x.time))
  await Bun.sleep(2100)
  const b = await read()
  t("2 s later Pasta counted down 2 s and the stopwatch up 2 s", Math.abs(sec(a[0].time) - sec(b[0].time) - 2) <= 1 && Math.abs(sec(b[1].time) - sec(a[1].time) - 2) <= 1, { before: a.map((x) => x.time), after: b.map((x) => x.time) })
  t("the paused timer held (33:00)", b[2].time === "33:00", b[2].time)
  t("each time is a timer that says itself in words (left / elapsed)", /left$/.test(b[0].words) && /elapsed$/.test(b[1].words), b.map((x) => x.words))

  // the host pauses Pasta (a new state from the clock): it holds and its runner goes
  await d.eval(`jot.setData({ asOf: Date.now(), clocks: ${JSON.stringify(data.clocks)}.map((c) => c.id === 3 ? { ...c, running: false, remainingMs: 180000 } : c) })`)
  await Bun.sleep(1300)
  l = await read()
  t("paused by the host: Pasta holds at 3:00 and loses its runner", l[0].time === "3:00" && l[0].marks.length === 0, l[0])
}
