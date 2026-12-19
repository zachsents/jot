import type { Driver } from "../../../scripts/drive"

// The vitals page (switch packages/vitals: page.ts, view.ts), shared by macos__vitals, macos__vitals.laptop and
// linux__vitals: a name plate, the machine's picture, and 20-cell meters (Pressure 3) whose lit cells are
// max(1, round(fill × cells)) for any fill above zero; the figure is short() (one decimal under ten) or rounded,
// its unit smaller; a meter whose key is in the reading's `alerting` turns its lit cells red and shows a
// triangle; Battery and Temp show only when the reading has them. Jot: `meter … segments:20 figure: fmt:
// suffix: alert:@alerting.<key> when:@battery`, the picture a `canvas` drawing.
type T = (name: string, ok: boolean, detail?: unknown) => void
type Meter = { name: string; figure: string; unit: string; lit: number; cells: number; alert: boolean; shown: boolean; warn: boolean; ink: string }
export type Want = { name: string; meters: Record<string, [figure: string, unit: string, lit: number, cells?: number]>; fourth?: "Battery" | "Temp" }

const read = `[...document.querySelectorAll(".jot-meter-field")].map((m) => {
  const lit = m.querySelector(".jot-meter-cell[data-lit]")
  return { name: m.querySelector(".jot-meter-label")?.textContent ?? "", figure: m.querySelector(".jot-meter-figure")?.firstChild?.textContent ?? "",
    unit: m.querySelector(".jot-meter-unit")?.textContent ?? "", lit: m.querySelectorAll(".jot-meter-cell[data-lit]").length,
    cells: m.querySelectorAll(".jot-meter-cell").length, alert: m.hasAttribute("data-alert"), shown: !!m.offsetParent,
    warn: getComputedStyle(m.querySelector(".jot-meter-warn")).display !== "none", ink: lit ? getComputedStyle(lit).backgroundColor : "" }
})`

export function vitals(want: Want) {
  return async function (d: Driver, t: T, { data }: { data: any }) {
    const meters = async () => Object.fromEntries((await d.eval<Meter[]>(read)).map((m) => [m.name, m]))
    let m = await meters()
    const plate = await d.eval<string>(`document.querySelector(".jot-badge")?.textContent ?? ""`)
    t(`the plate names the machine: ${want.name}`, plate === want.name, plate)

    // every figure, its unit and lit cells, from the reading as it came
    const bad = Object.entries(want.meters).filter(([k, [fig, unit, lit, cells = 20]]) => !m[k] || m[k].figure !== fig || m[k].unit !== unit || m[k].lit !== lit || m[k].cells !== cells || !m[k].shown)
    t(`figures and lit cells: ${Object.entries(want.meters).map(([k, [f, u, l, c = 20]]) => `${k} ${f}${u} ${l}/${c}`).join(", ")}`, bad.length === 0, bad.map(([k]) => m[k]))
    const shown = ["Battery", "Temp"].filter((k) => m[k]?.shown)
    t(`the fourth meter shows only from the reading: ${want.fourth ?? "none"} (no ${["battery", "temp"].filter((k) => !data[k]).join(" or ")} in it)`, JSON.stringify(shown) === JSON.stringify(want.fourth ? [want.fourth] : []), shown)
    t("no meter alerts while `alerting` is empty", Object.values(m).every((x) => !x.alert && !x.warn), Object.values(m).filter((x) => x.alert))

    // the art: a canvas named for the machine that painted it (many colors), no script errors
    const art = await d.eval<string>(`document.querySelector(".jot-canvas-el")?.getAttribute("aria-label") ?? ""`)
    const px = await d.pixels(".jot-canvas-el")
    const errs = await d.errors()
    t("the machine's picture is drawn (a canvas named for it, painted in dozens of colors where a blank one has one; no errors)", art === want.name && px.colors >= 40 && px.spread >= 300 && errs.length === 0, { art, colors: px.colors, spread: px.spread, errs })

    // the host's next reading: alerts on cpu, disk, pressure and the fourth meter; critical pressure; low disk
    const fourth = want.fourth === "Temp" ? "temp" : "battery"
    await d.eval(`jot.setData({ alerting: ["cpu", "disk", "pressure", "${fourth}"], pressure: "critical", diskFreeGb: 8.4, diskUsedPct: 98.1, swapGb: 12.6, load: 0.04 })`)
    await Bun.sleep(150)
    m = await meters()
    const alerting = Object.values(m).filter((x) => x.alert && x.shown).map((x) => x.name)
    const expect = ["CPU", "Disk free", "Pressure", ...(want.fourth ? [want.fourth] : [])]
    t(`alerting turns those meters' lit cells red with a triangle: ${expect.join(", ")}; the rest stay ink`, JSON.stringify(alerting) === JSON.stringify(expect) && expect.every((k) => m[k].warn && m[k].ink !== m.Memory.ink) && !m.Memory.warn && !m.Load.warn, Object.values(m).map((x) => [x.name, x.alert, x.warn, x.ink]))
    t("critical pressure lights all 3 cells", m.Pressure.lit === 3 && m.Pressure.figure === "", m.Pressure)
    t("8.4 GB free: '8.4' GB, one cell (any fill above zero lights one)", m["Disk free"].figure === "8.4" && m["Disk free"].unit === "GB" && m["Disk free"].lit === 1, m["Disk free"])
    t("short(): swap 12.6 GB reads '13' over 6 GB (full), load 0.04 reads '0.0' with one cell", m.Swap.figure === "13" && m.Swap.lit === 20 && m.Load.figure === "0.0" && m.Load.lit === 1, [m.Swap, m.Load])

    await d.eval(`jot.setData({ pressure: "warn", alerting: [] })`)
    await Bun.sleep(150)
    m = await meters()
    t("warn pressure: 2 of 3 cells, ink (warn is no alert)", m.Pressure.lit === 2 && !m.Pressure.alert, m.Pressure)

    // a reading with the other fourth meter, or without it
    const other = want.fourth === "Battery" ? `{ battery: null, temp: { c: 91, critC: 100 } }` : `{ temp: null, battery: { pct: 12, charging: false, onBattery: true } }`
    await d.eval(`jot.setData(${other})`)
    await Bun.sleep(150)
    m = await meters()
    const now = ["Battery", "Temp"].filter((k) => m[k]?.shown)
    const flip = want.fourth === "Battery" ? "Temp" : "Battery"
    t(`a reading with ${flip.toLowerCase()} and no ${(want.fourth ?? "temp").toLowerCase()}: ${flip} shows (${flip === "Temp" ? "91 °C, 18 cells" : "12 %, 2 cells"}), the other hides`, JSON.stringify(now) === JSON.stringify([flip]) && (flip === "Temp" ? m.Temp.figure === "91" && m.Temp.unit === "°C" && m.Temp.lit === 18 : m.Battery.figure === "12" && m.Battery.lit === 2), now.map((k) => m[k]))
  }
}
