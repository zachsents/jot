// House parts (Tabs, local: Today = the Title with its needs-you hand, a List of Checks over /todo calling
// todo_toggle {id}, an Entry calling todo_add {list: move-in, label}, a Slot with a conflict, a Field with an alert, a
// running Line counting `left` down from `asOf`; Photos = a strip and a slider Gallery; Board = a Grid of three Widgets).
// Check and Entry are the tool's: the ring never flips on its own (the data says done), the entry clears only when the
// call succeeds, and both show a failure under them.
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  const ev = <X = any>(js: string) => d.eval<X>(js)
  const last = async (a: string) => (await d.events()).filter((e) => e.kind === "after" && e.action === a).at(-1)
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const row = (i: number) => `document.querySelectorAll('[data-type="checkbox"]')[${i}]`
  const checks = () => ev<any[]>(`[...document.querySelectorAll('[data-type="checkbox"]')].map(w => ({ checked: w.querySelector("ui-checkbox")?.getAttribute("aria-checked") === "true", pending: w.hasAttribute("data-pending"), error: w.querySelector(".jot-field-error:not([hidden])")?.textContent ?? "" }))`)
  try {
    // the widgets on the Board ask their host for app/name and input
    await ev(`(window.widgets = [], jot.setWidget((el, req) => { window.widgets.push(req); el.textContent = req.app + "/" + req.name; return () => {} }), 1)`)
    await d.render(source, { data })
    await Bun.sleep(300)

    const title = await ev(`(() => { const m = document.querySelector(".jot-mark"), h = document.querySelector(".jot-title"); return { glyphs: [...m.querySelectorAll(".jot-glyph")].map(g => g.dataset.glyph).join(), before: m.getBoundingClientRect().right <= h.getBoundingClientRect().left, text: h.textContent } })()`)
    t("Title: the needs-you hand before 'Move-in checklist'", title.glyphs === "needs" && title.before && title.text === "Move-in checklist", title)
    const labels = await ev<string[]>(`[...document.querySelectorAll('[data-type="checkbox"]')].map(w => w.innerText.replace(/\\s+/g, " ").trim())`)
    let c = await checks()
    t("Checks: a line per /todo row, label and detail, done from data", same(labels, ["Book movers Sat 9 AM", "Transfer internet", "Change address USPS"]) && same(c.map((x) => x.checked), [true, false, false]), { labels, c })

    // the ring calls todo_toggle {id}; it stays as the data says while the call runs and after it returns
    await ev(`(jot.setTool(() => new Promise(r => setTimeout(() => r({ ok: true }), 700))), 1)`)
    await ev(`${row(1)}.querySelector("ui-checkbox").click()`)
    const tog = await last("todo_toggle")
    t("Check: the ring calls todo_toggle with {id} (t2)", same(tog?.args, { id: "t2" }), tog?.args)
    c = await checks()
    t("Check: pending while the call runs, still not done (authoritative)", c[1].pending && !c[1].checked, c[1])
    await d.waitFor(`!${row(1)}.hasAttribute("data-pending")`, 3000)
    c = await checks()
    t("Check: the call returned but the data didn't change: still not done", !c[1].checked && !c[1].error, c[1])
    await ev(`jot.setData(${JSON.stringify({ todo: data.todo.map((r: any) => (r.id === "t2" ? { ...r, done: true } : r)) })})`)
    await d.waitFor(`${row(1)}.querySelector("ui-checkbox").getAttribute("aria-checked") === "true"`, 3000)
    t("Check: the data says done: the ring fills", (await checks())[1].checked)
    await ev(`(jot.setTool(() => { throw new Error("Couldn't reach the list") }), 1)`)
    await ev(`${row(2)}.querySelector("ui-checkbox").click()`)
    await d.waitFor(`!!${row(2)}.querySelector(".jot-field-error:not([hidden])")`, 3000)
    c = await checks()
    t("Check: a failed call shows its error under the line, not done", c[2].error === "Couldn't reach the list" && !c[2].checked && !c[2].pending, c[2])

    // the entry: Enter calls todo_add {list, label}; a failure keeps the words, a success clears them
    await d.click(`input[placeholder="Add a step"]`)
    await d.type("Measure couch")
    await d.key("Enter")
    let add = await last("todo_add")
    await d.waitFor(`!!document.querySelector('.jot-input-entry .jot-field-error:not([hidden])')`, 3000)
    const left = await ev<any>(`(() => { const i = document.querySelector('input[placeholder="Add a step"]'); return { value: i.value, error: i.closest(".jot-input-entry")?.querySelector(".jot-field-error:not([hidden])")?.textContent ?? "" } })()`)
    t("Entry: Enter calls todo_add with {list: move-in, label}", same(add?.args, { list: "move-in", label: "Measure couch" }), add?.args)
    t("Entry: a failed call keeps the words and says why", left.value === "Measure couch" && left.error === "Couldn't reach the list", left)
    await ev(`(jot.setTool(() => new Promise(r => setTimeout(() => r({ ok: true }), 400))), 1)`)
    await d.focus(`input[placeholder="Add a step"]`)
    await d.key("Enter")
    const busy = await ev<boolean>(`document.querySelector('input[placeholder="Add a step"]').closest("[data-pending]") !== null`)
    await d.waitFor(`document.querySelector('input[placeholder="Add a step"]').value === ""`, 3000)
    add = await last("todo_add")
    t("Entry: pending while it runs, cleared when the call succeeds", busy && (await ev(`document.querySelector('input[placeholder="Add a step"]').value`)) === "" && same(add?.args, { list: "move-in", label: "Measure couch" }), { busy })

    // Slot, Field, Line
    const lines = await ev(`(() => { const rows = [...document.querySelectorAll(".jot-row")].filter(r => r.querySelector(".jot-mark")); const m = (r) => [...r.querySelectorAll(".jot-glyph")].map(g => g.dataset.glyph).join(); const slot = rows.find(r => /Keys handover/.test(r.textContent)), line = rows.find(r => /Movers ETA/.test(r.textContent)); return { slot: slot && [slot.innerText.replace(/\\s+/g, " ").trim(), m(slot)], line: line && [line.innerText.replace(/\\s+/g, " ").trim(), m(line)] } })()`)
    t("Slot: 2:00 PM, the conflict mark, Keys handover", same(lines.slot, ["2:00 PM Keys handover", "conflict"]), lines.slot)
    const field = await ev(`(() => { const r = document.querySelector(".jot-kv-row"); return { k: r.querySelector(".jot-kv-label").textContent, v: r.querySelector(".jot-kv-text").textContent, alert: r.hasAttribute("data-alert") && !!r.querySelector(".jot-kv-alert svg") } })()`)
    t("Field: Deposit $1,800, alerting (marked, inked)", same(field, { k: "Deposit", v: "$1,800", alert: true }), field)
    t("Line: the runner, Movers ETA, and its time past asOf + left stays at 0:00", same(lines.line, ["Movers ETA 0:00", "running"]), lines.line)
    // the same Line as of now counts down from 25:00
    await d.render(source.replace(/asof:\d+/, `asof:${Date.now()}`), { data })
    const t0 = await ev<string>(`document.querySelector(".jot-timer").textContent`)
    await Bun.sleep(2200)
    const t1 = await ev<string>(`document.querySelector(".jot-timer").textContent`)
    t("Line: running from asOf, it counts left down (25:00, then less)", /^2[45]:\d\d$/.test(t0) && t1 < t0 && /^24:5\d$/.test(t1), { t0, t1 })

    // Photos: the strip and the slider (one at a time, its count, arrows step)
    await d.click(`[role="tab"]:nth-of-type(2), ui-tabs-tab:nth-of-type(2) [role="tab"]`)
    await Bun.sleep(300)
    const g = await ev(`[...document.querySelectorAll(".jot-gallery")].map(x => ({ mode: x.dataset.mode, items: x.querySelectorAll("img").length, count: x.querySelector(".jot-gallery-count")?.textContent ?? null, shown: !!x.offsetParent }))`)
    t("Photos: a strip of the 3 photos and a slider over the 8 layers (1 / 8)", same(g.map((x: any) => [x.mode, x.items, x.shown]), [["strip", 3, true], ["slider", 8, true]]) && g[1].count === "1 / 8", g)
    await d.focus(`.jot-gallery[data-mode="slider"] .jot-gallery-lane`)
    await d.key("ArrowRight")
    const count = await ev<string>(`document.querySelector(".jot-gallery-count").textContent`)
    t("Photos: an arrow steps the slider (2 / 8)", count === "2 / 8", count)

    // Board: a Grid of three Widgets, each asked of the host with its app, name and input
    await d.click(`[role="tab"]:nth-of-type(3), ui-tabs-tab:nth-of-type(3) [role="tab"]`)
    await Bun.sleep(300)
    const asked = await ev<any[]>(`window.widgets.map(w => [w.app, w.name, w.input])`)
    const uniq = [...new Map(asked.map((w) => [JSON.stringify(w), w])).values()]
    t("Board: three widgets asked of the host (printers/printer-p1p, spotify/playing, browser/preview with {url, every})", same(uniq, [["printers", "printer-p1p", {}], ["spotify", "playing", {}], ["browser", "preview", { url: "https://example.com", every: "30m" }]]), asked)
    t("no escape errors", (await d.errors()).length === 0, await d.errors())
  } finally {
    await ev(`(jot.setTool(null), jot.setWidget(null), 1)`)
  }
}
