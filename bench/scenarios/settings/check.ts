import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

export default async function (d: Driver, t: T) {
  const q = JSON.stringify
  const st = () => d.state()
  const ev = async (action: string) => (await d.events()).filter((e) => e.action === action)
  const named = (role: string, name: string) =>
    `(() => [...jot.root().querySelectorAll('[role=${role}]')].find(e => (e.getAttribute("aria-label") || (e.getAttribute("aria-labelledby") || "").split(" ").map(i => document.getElementById(i)?.textContent ?? "").join(" ") || e.closest("label")?.textContent || "").includes(${q(name)})))()`
  const mark = async (role: string, name: string, id: string) => d.eval(`(() => { const e = ${named(role, name)}; if (e) e.id = ${q(id)}; return !!e })()`)
  const hold = () =>
    d.eval(`(() => { const h = jot.renderer.hooks; window.__approve ??= h.approve; h.approve = (e) => { jot.events.push(e); return new Promise(r => (window.__release = r)) } })()`)
  const release = (ok: boolean) => d.eval(`(() => { window.__release(${ok}); jot.renderer.hooks.approve = window.__approve })()`)

  const found = await Promise.all([
    mark("switch", "Weekly digest", "sw-digest"),
    mark("switch", "Mentions", "sw-mentions"),
    mark("switch", "Product news", "sw-news"),
    mark("combobox", "Language", "sel-lang"),
    mark("radiogroup", "Theme", "seg-theme"),
    mark("slider", "Text size", "sl-scale"),
  ])
  t("every control has its role and accessible name (3 switches, combobox, radiogroup, slider)", found.every(Boolean), JSON.stringify(found))

  await d.click("#sw-news")
  await d.focus("#sw-digest")
  await d.key(" ")
  let s = await st()
  t("switches: a click turns one on, Space turns another off", s.news === true && s.digest === false, JSON.stringify(s))

  await d.focus("#sel-lang")
  await d.key("Enter")
  const open = await d.eval<boolean>(`!!jot.root().querySelector('[role=listbox]') && jot.root().querySelector('#sel-lang').getAttribute('aria-expanded') === 'true'`)
  await d.key("ArrowDown")
  await d.key("Enter")
  await d.frames(3)
  s = await st()
  t("select: Enter opens the listbox, ArrowDown + Enter picks Français", open && s.lang === "Français", `${open} ${s.lang}`)
  t("select: focus returns to its trigger", (await d.active())?.role === "combobox")

  await d.click("#seg-theme [role=radio]:nth-of-type(3)")
  const viaClick = (await st()).theme
  await d.key("ArrowLeft")
  s = await st()
  t("segmented: a click picks dark, ArrowLeft moves to light", viaClick === "dark" && s.theme === "light", `${viaClick} ${s.theme}`)

  await d.focus("#sl-scale")
  await d.key("ArrowRight")
  await d.key("ArrowRight")
  const stepped = (await st()).scale
  await d.key("End")
  s = await st()
  const shown = await d.eval<string>(`jot.root().querySelector('.jot-slider-value').textContent`)
  t("slider: arrows step by 10, End jumps to 140, the value shows with its unit", stepped === 120 && s.scale === 140 && shown === "140%", `${stepped} ${s.scale} ${shown}`)

  const saveBtn = await d.eval<boolean>(`(() => { const b = [...jot.root().querySelectorAll('button')].find(b => b.textContent.trim() === 'Save'); if (b) b.id = 'btn-save'; return !!b })()`)
  await d.eval(`(() => { for (const [id, txt] of [['btn-reset', 'Reset'], ['btn-restore', 'Restore'], ['btn-delete', 'Delete']]) { const b = [...jot.root().querySelectorAll('button')].find(b => b.textContent.trim() === txt); if (b) b.id = id } })()`)
  await d.click("#btn-save")
  const save = (await ev("save")).at(-1)
  t("Save reports !save with every setting", saveBtn && save?.kind === "after" && save.state.lang === "Français" && save.state.scale === 140 && save.state.news === true, JSON.stringify(save?.state))

  await d.click("#sw-mentions")
  await d.focus("#sl-scale")
  await d.key("Home")
  const dirty = await st()
  await d.focus("#btn-reset")
  await d.key("Enter")
  await d.frames(4)
  s = await st()
  t("Reset (keyboard) reverts unsaved changes to the last save", dirty.mentions === false && dirty.scale === 80 && s.mentions === true && s.scale === 140 && s.lang === "Français" && (await ev("reset")).length === 1, JSON.stringify({ dirty, s }))

  await hold()
  await d.click("#btn-restore")
  await d.frames(3)
  const pending = await d.eval<boolean>(`document.querySelector('#btn-restore').hasAttribute('data-pending')`)
  const asked = (await ev("restore")).at(-1)
  s = await st()
  t("?restore waits: the request goes out, the button is pending, nothing changes yet", pending && asked?.kind === "before" && s.lang === "Français" && s.scale === 140, `${pending} ${asked?.kind} ${s.lang}`)
  await release(false)
  await d.frames(4)
  s = await st()
  t("?restore refused: settings are untouched", s.lang === "Français" && s.scale === 140 && s.news === true && !(await d.eval<boolean>(`document.querySelector('#btn-restore').hasAttribute('data-pending')`)), JSON.stringify(s))
  await d.eval("jot.setApprove(true)")
  await d.focus("#btn-restore")
  await d.key(" ")
  await d.frames(6)
  s = await st()
  t("?restore approved (Space): every setting goes back to how it shipped", s.digest === true && s.mentions === true && s.news === false && s.lang === "English" && s.theme === "system" && s.scale === 100, JSON.stringify(s))

  await d.eval("jot.setApprove(false)")
  await d.click("#btn-delete")
  await d.frames(3)
  const del = await ev("delete_account")
  t("?delete_account asks for approval and stops at a refusal", del.length === 1 && del[0].kind === "before" && !(await d.events()).some((e) => e.kind === "after" && e.action === "delete_account"), JSON.stringify(del.map((e) => e.kind)))
  await d.eval("jot.setApprove(true)")
}
