// Printers (one template, five payloads): the camera asks the picture route for this printer's frames; the plate is the
// printer's line (mark, name, detail, note, alert from data); every filament slot and heater is a Pick whose Set calls
// the extension's tool with {...args, ...picks} (ev.args), pending until the host answers, failed when it throws.
import type { Driver } from "../../../scripts/drive"

type T = (name: string, ok: boolean, detail?: unknown) => void

const OPEN = "ui-popover-content.jot-pick-popup:popover-open"
const FRAME = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="#333"/></svg>`)}`

export default async function (d: Driver, t: T, { source, data }: { source: string; data: any }) {
  const ev = <X = any>(js: string) => d.eval<X>(js)
  const q = (s: string) => JSON.stringify(s)
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const { line, heat, camera } = data
  // the band holds the slots' keys, then the heaters'
  const cells: any[] = [...line.cells, ...heat.cells]
  const key = async (i: number) => {
    await ev(`(() => { document.querySelectorAll("[data-t=key]").forEach(e => e.removeAttribute("data-t")); document.querySelectorAll(".jot-feed-band .jot-pick")[${i}]?.querySelector(".jot-pick-key")?.setAttribute("data-t", "key") })()`)
    return "[data-t=key]"
  }
  const isOpen = () => ev<boolean>(`!!document.querySelector(${q(OPEN)})`)
  const last = async (action: string) => (await d.events()).filter((e) => e.kind === "after" && e.action === action).at(-1)
  const pickAt = (i: number) => `document.querySelectorAll(".jot-feed-band .jot-pick")[${i}]`

  try {
    // the camera: its frames come from the picture route, asked with the camera tool and this printer's args
    await ev(`(window.asked = [], jot.setPicture((req) => { window.asked.push(req); return Promise.resolve({ url: ${q(FRAME)} }) }), 1)`)
    await d.render(source, { data })
    const asked = (await d.waitFor("window.asked.length > 0", 6000)) ? await ev("window.asked[0]") : null
    t(`feed: asks the picture route for camera ${JSON.stringify(camera)}`, asked?.tool === "camera" && same(asked.args, camera), asked)
    t("feed: the frame it gets is drawn", await d.waitFor(`!!document.querySelector(".jot-feed[data-live]")`, 5000))

    // the plate: the printer's line, every piece from data
    const plate = await ev(`(() => { const p = document.querySelector(".jot-feed-plate"); return { label: p.querySelector(".jot-status-label")?.textContent, detail: p.querySelector(".jot-status-detail")?.textContent, marks: [...p.querySelectorAll(".jot-glyph")].map(g => g.dataset.glyph), alert: !!p.querySelector(".jot-status[data-alert]"), note: p.querySelector(".jot-status-note")?.textContent ?? "" } })()`)
    t(`plate: ${line.label} · ${line.detail}`, plate.label === line.label && plate.detail === line.detail, plate)
    t(`plate: mark ${line.mark || "none"}, alert ${line.alert}`, same(plate.marks, line.mark ? [line.mark] : []) && plate.alert === line.alert, plate)
    if (line.note) t("plate: the note under the detail on hover", plate.note === line.note, plate.note)

    // the band: a key per slot and heater, in order; strong, press and readings as data says
    const drawn = await ev<any[]>(`[...document.querySelectorAll(".jot-feed-band .jot-pick")].map(p => ({ text: [p.querySelector(".jot-pick-title")?.textContent, p.querySelector(".jot-pick-label")?.textContent].filter(Boolean).join(" "), mode: p.dataset.mode, strong: !!p.querySelector(".jot-pick-key[data-strong]"), press: p.classList.contains("jot-pick-press") }))`)
    const want = cells.map((c) => ({ text: [c.title, c.label].filter(Boolean).join(" "), mode: c.groups && !c.groups.length ? "static" : "pop", strong: !!c.strong, press: !!c.press }))
    t(`band: ${cells.length} keys (slots, then heaters), strong / press / reading from data`, same(drawn, want), { drawn, want })

    // a slot: type and swatch, Set calls set_filament with the slot's args and the picks; pending until the host answers
    const slot = line.cells[0]
    await d.click(await key(0))
    await d.click(`${OPEN} ui-radio[value="PETG"]`)
    await d.click(`${OPEN} ui-radio[value="1E5AC8"]`)
    await ev(`(jot.setTool(() => new Promise(r => setTimeout(() => r({ ok: true }), 900))), 1)`)
    await d.click(`${OPEN} .jot-pick-set`)
    const fil = await last("set_filament")
    t(`${slot.title}: Set calls set_filament with {...args, type, color}`, same(fil?.args, { ...slot.args, type: "PETG", color: "1E5AC8" }), fil?.args)
    const pend = await ev(`(() => { const p = ${pickAt(0)}; const s = document.querySelector(${q(`${OPEN} .jot-pick-set`)}); return { pending: p.hasAttribute("data-pending"), busy: s?.getAttribute("aria-busy") } })()`)
    t(`${slot.title}: pending while the call runs (the pick :pending, Set busy)`, pend.pending && pend.busy === "true", pend)
    t(`${slot.title}: closes when the extension takes it`, (await d.waitFor(`!document.querySelector(${q(OPEN)})`, 4000)) && !(await ev(`${pickAt(0)}.hasAttribute("data-pending")`)))

    // a heater: its choices and its action from data; a failed call shows inline and marks the pick :failed
    const hi = heat.cells.findIndex((c: any) => c.groups?.length && !c.press)
    const h = heat.cells[hi]
    const hk = h.groups[0].key
    const hv = h.groups[0].choices.find((c: string) => c !== h.current[hk])
    await ev(`(jot.setTool(() => new Promise((_, no) => setTimeout(() => no(new Error("${line.label} is busy: try again")), 300))), 1)`)
    await d.click(await key(line.cells.length + hi))
    await d.click(`${OPEN} ui-radio[value="${hv}"]`)
    await d.click(`${OPEN} .jot-pick-set`)
    const he = await last(h.action)
    t(`${h.title}: Set calls ${h.action} (named by data) with {...args, ${hk}: "${hv}"}`, same(he?.args, { ...h.args, [hk]: hv }), he?.args)
    await d.waitFor(`!!document.querySelector(${q(`${OPEN} .jot-pick-error:not([hidden])`)})`, 3000)
    const err = await ev(`(() => { const e = document.querySelector(${q(`${OPEN} .jot-pick-error`)}); return { text: e?.textContent, role: e?.getAttribute("role"), failed: ${pickAt(line.cells.length + hi)}.hasAttribute("data-failed") } })()`)
    t(`${h.title}: a failed call shows its error inline and the pick is :failed, choices still open`, err.text === `${line.label} is busy: try again` && err.role === "alert" && err.failed && (await isOpen()), err)
    await ev(`(jot.setTool(() => ({ ok: true })), 1)`)
    await d.click(`${OPEN} .jot-pick-set`)
    t(`${h.title}: a retry that goes through closes it and clears :failed`, (await d.waitFor(`!document.querySelector(${q(OPEN)})`, 3000)) && !(await ev(`${pickAt(line.cells.length + hi)}.hasAttribute("data-failed")`)))

    // the next heater writes its own key (each row's own groups)
    const bi = heat.cells.findIndex((c: any, i: number) => i > hi && c.groups?.length && !c.press)
    if (bi >= 0) {
      const b = heat.cells[bi]
      const bk = b.groups[0].key
      const bv = b.groups[0].choices.find((c: string) => c !== b.current[bk])
      await d.click(await key(line.cells.length + bi))
      await d.click(`${OPEN} ui-radio[value="${bv}"]`)
      await d.click(`${OPEN} .jot-pick-set`)
      const be = await last(b.action)
      t(`${b.title}: its own group, Set calls ${b.action} with {...args, ${bk}: "${bv}"}`, same(be?.args, { ...b.args, [bk]: bv }), be?.args)
      await d.waitFor(`!document.querySelector(${q(OPEN)})`, 3000)
    }

    // a press key (an action, outlined): its choices, then its action
    const pi = heat.cells.findIndex((c: any) => c.press && c.groups?.length)
    if (pi >= 0) {
      const p = heat.cells[pi]
      const pk = p.groups[0].key
      const pv = p.groups[0].choices.at(-1)
      await d.click(await key(line.cells.length + pi))
      await d.click(`${OPEN} ui-radio[value="${pv}"]`)
      await d.click(`${OPEN} .jot-pick-set`)
      const pe = await last(p.action)
      t(`${p.label} (press key): Set calls ${p.action} with {...args, ${pk}: "${pv}"}`, same(pe?.args, { ...p.args, [pk]: pv }), pe?.args)
      await d.waitFor(`!document.querySelector(${q(OPEN)})`, 3000)
    }

    // a heater with no choices is a reading: no key to press, nothing opens
    const ri = heat.cells.findIndex((c: any) => c.groups && !c.groups.length)
    if (ri >= 0) {
      const before = (await d.events()).length
      await d.click(await key(line.cells.length + ri))
      const r = await ev(`(() => { const k = ${pickAt(line.cells.length + ri)}.querySelector(".jot-pick-key"); return { tag: k.localName, tab: k.tabIndex } })()`)
      t(`${heat.cells[ri].title}: no choices, a reading (not a button, opens nothing, calls nothing)`, r.tag !== "button" && r.tab < 0 && !(await isOpen()) && (await d.events()).length === before, r)
    }
  } finally {
    await ev(`(jot.setTool(null), jot.setPicture(null), 1)`)
  }
}
