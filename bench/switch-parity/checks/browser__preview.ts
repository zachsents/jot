// Browser preview: the picture is the press target and opens the page (Switch: a borderless Button whose child is
// the Image, functionCall openUrl with /url); the envelope (title, size, refresh, the Refresh setting) is `meta`.
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { data: any }) {
  const a = await d.eval<any>(`(() => { const a = document.querySelector("a.jot-link"); return a && { href: a.getAttribute("href"), target: a.target, img: !!a.querySelector("img"), alt: a.querySelector("img")?.alt, tabs: document.querySelectorAll("a, button, [tabindex='0']").length } })()`)
  t("the picture itself is the link, to /url in a new tab", a?.href === data.url && a?.target === "_blank" && a?.img, a)
  t("one press target, named by the page's title", a?.tabs === 1 && a?.alt === data.title, a)
  const m = await d.eval<any>(`window.jot.metas.at(-1)`)
  t("the host hears the envelope: title, wide 1.6, 2x2 to 4x3, grows, refresh on browser.preview", m?.title === "Web page" && m.aspect === "wide" && m.ratio === 1.6 && m.min === "2x2" && m.size === "4x3" && m.grows && m.refresh?.[0] === "browser.preview", m)
  t("the Refresh setting is a placement setting (5m, 30m, 60m; 30m to start)", JSON.stringify(m?.settings?.[0]) === JSON.stringify({ id: "every", type: "select", label: "Refresh", options: ["5m", "30m", "60m"], value: "30m" }), m?.settings)
}
