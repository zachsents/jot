// AI usage (a List over /services: a Column of the house Title and a List over each service's accounts, each a house
// Row (label, mark, detail, alert) holding a List over its charts: a Row head (window, % used, when it resets) over an
// AreaChart with suffix %, max 100, a limit rule at 100, 64 px tall). usage.ts `troubleOf`: an account at a limit is
// marked warn with "Limited until …" and alert; one unavailable is marked stop and has no charts.
import type { Driver } from "../../../scripts/drive"

const READ = `(() => {
  const status = (s) => ({ label: s.querySelector(".jot-status-label")?.textContent ?? "",
    detail: s.querySelector(".jot-status-line .jot-status-detail")?.textContent ?? "", end: s.querySelector(".jot-status-line .jot-status-end")?.textContent ?? "",
    alert: s.classList.contains("jot-status-alerting"), marks: [...s.querySelector(".jot-status-line .jot-status-mark").querySelectorAll(".jot-glyph")].map(g => g.dataset.glyph).join() })
  const accounts = [...document.querySelectorAll(".jot-status")].filter(s => !s.parentElement.closest(".jot-status-cells"))
  return {
    titles: [...document.querySelectorAll(".jot-title")].map(e => e.textContent),
    accounts: accounts.map(a => ({ ...status(a), windows: [...a.querySelectorAll(".jot-status-cells .jot-status")].map(status),
      charts: [...a.querySelectorAll(".jot-status-cells .jot-dchart-area")].map(c => ({ state: c.dataset.state, label: c.getAttribute("aria-label"), h: Math.round(c.querySelector(".jot-dchart-host").getBoundingClientRect().height) })) })),
    // each account sits under its own service's title
    under: accounts.map(a => { let t = null; for (const h of document.querySelectorAll(".jot-title")) if (h.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) t = h.textContent; return t }),
  }
})()`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  await d.waitFor(`[...document.querySelectorAll(".jot-dchart-area")].every(c => c.dataset.state === "ok")`, 8000)
  let u = await d.eval<any>(READ)
  const accounts = data.services.flatMap((s: any) => s.accounts.map((a: any) => ({ ...a, service: s.label })))
  t("a Title per service, in order", JSON.stringify(u.titles) === JSON.stringify(data.services.map((s: any) => s.label)), u.titles)
  t("an account Row per account, under its service's title", JSON.stringify(u.accounts.map((a: any) => [a.label, u.under[u.accounts.indexOf(a)]])) === JSON.stringify(accounts.map((a: any) => [a.label, a.service])), u.accounts.map((a: any) => a.label))
  t("no trouble: no marks, no detail, no alert", u.accounts.every((a: any) => !a.marks && !a.detail && !a.alert), u.accounts.map((a: any) => [a.marks, a.detail, a.alert]))
  const heads = u.accounts.map((a: any) => a.windows.map((w: any) => [w.label, w.detail, w.end]))
  t("each account holds its windows: a head with the window, % used and when it resets", JSON.stringify(heads) === JSON.stringify(accounts.map((a: any) => a.charts.map((c: any) => [c.label, c.detail, c.values.join(", ")]))), heads)
  const charts = u.accounts.flatMap((a: any) => a.charts)
  t("an area per window (7), each drawn with its 100% limit rule, 64 px tall", charts.length === 7 && charts.every((c: any) => c.state === "ok" && /limit 100%/.test(c.label) && c.h === 64), charts)

  // usage.ts troubleOf: the first account at its limit, the second unavailable (no charts)
  const services = structuredClone(data.services)
  services[0].accounts[0] = { ...services[0].accounts[0], mark: "warn", detail: "Limited until Sun, 11:00 PM", alert: true }
  services[0].accounts[1] = { ...services[0].accounts[1], mark: "stop", detail: "Unavailable", alert: true, charts: [] }
  await d.eval(`jot.setData(${JSON.stringify({ services })})`)
  await d.waitFor(`[...document.querySelectorAll(".jot-status-mark .jot-glyph")].length === 2`, 4000)
  u = await d.eval<any>(READ)
  const [a0, a1, a2] = u.accounts
  t("at a limit: the warn mark, the detail said and inked (alert)", a0.marks === "warn" && a0.detail === "Limited until Sun, 11:00 PM" && a0.alert && a0.charts.length === 1, a0)
  t("unavailable: the stop mark, 'Unavailable', no windows under it", a1.marks === "stop" && a1.detail === "Unavailable" && a1.alert && a1.windows.length === 0 && a1.charts.length === 0, a1)
  t("the other accounts stay as they were", !a2.marks && !a2.alert && a2.charts.length === 1, a2)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
