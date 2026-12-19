// Printers: a filament cell's Set and a heat cell's Set fire the extension's tool with the row (its args plus the picks).
import type { Driver } from "../../../scripts/drive"

type T = (name: string, ok: boolean, detail?: unknown) => void

/** Mark the first element matching `sel` whose text matches `re` (visible ones first), so d.click can reach it. */
async function tag(d: Driver, sel: string, re: string, name: string) {
  return d.eval<boolean>(`(() => {
    const all = [...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => new RegExp(${JSON.stringify(re)}).test(e.textContent.trim()))
    const el = all.find(e => e.getClientRects().length) ?? all[0]
    document.querySelectorAll("[data-t=${name}]").forEach(e => e.removeAttribute("data-t"))
    if (el) el.setAttribute("data-t", ${JSON.stringify(name)})
    return !!el
  })()`)
}
const openPop = `ui-popover-content:not([hidden])`

export async function pickAndSet(d: Driver, t: T, trigger: string, choice: string, action: string, expect: (e: any) => boolean, label: string, extra?: string) {
  if (!(await tag(d, "ui-popover-trigger button", trigger, "trig"))) return t(label, false, `no trigger ${trigger}`)
  await d.click("[data-t=trig]")
  await Bun.sleep(150)
  if (!(await tag(d, `${openPop} ui-segmented-control-item, ${openPop} [role=option]`, `^${choice}$`, "choice"))) return t(label, false, `no choice ${choice}`)
  await d.click("[data-t=choice]")
  if (extra) await d.click(`${openPop} ${extra}`)
  if (!(await tag(d, `${openPop} button`, "^(Set|Load)$", "set"))) return t(label, false, "no Set")
  const before = (await d.events()).length
  await d.click("[data-t=set]")
  const ev = (await d.events()).slice(before).find((e) => e.action === action)
  t(label, !!ev && expect(ev), ev ? { item: ev.item } : (await d.events()).slice(before))
  await d.key("Escape")
}

export default async function (d: Driver, t: T, { data }: { data: any }) {
  const cell = data.cells[0]
  const printer = cell.args.printer
  await pickAndSet(d, t, `^${cell.title}\\b`, "PETG", "set_filament", (e) => e.item?.args?.printer === printer && e.item?.args?.slot === cell.args.slot && e.item?.type === "PETG" && /^#?1e5ac8$/i.test(e.item?.color), `${cell.title} cell: pick PETG and the 1E5AC8 swatch, Set fires !set_filament with {printer, slot}, type and color`, 'ui-color-picker-swatch-item[value="#1E5AC8"]')
  const noz = data.nozzle[0]
  await pickAndSet(d, t, `^${noz.title}\\b`, "220", "heat", (e) => e.item?.args?.printer === printer && e.item?.key === noz.key && e.item?.set === "220", `${noz.title} cell: pick 220, Set fires !heat with {printer} and ${noz.key}=220`)
  const bed = data.bed[0]
  await pickAndSet(d, t, `^${bed.title}\\b`, "60", "heat", (e) => e.item?.args?.printer === printer && e.item?.key === "bed" && e.item?.set === "60", `Bed cell: pick 60, Set fires !heat with bed=60`)
  if (data.load?.length) {
    const slot = data.slots.at(-1).value
    await pickAndSet(d, t, "^Filament$", slot, "load", (e) => e.item?.args?.printer === printer && e.item?.set === slot, `Filament key: pick ${slot}, Load fires !load with {printer} and slot`)
  }
}
