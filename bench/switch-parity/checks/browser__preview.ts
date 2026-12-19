// Browser preview: pressing opens the page (Switch: functionCall openUrl with /url).
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { data: any }) {
  const a = await d.eval<{ href: string; target: string } | null>(`(() => { const a = document.querySelector("a.jot-link"); return a && { href: a.getAttribute("href"), target: a.target } })()`)
  t("the title links to /url in a new tab", a?.href === data.top[0].url && a?.target === "_blank", a)
  const imgInLink = await d.eval<boolean>(`!!document.querySelector("a.jot-link img, button img")`)
  t("the picture itself is the press target (Switch: Button with an Image child)", imgInLink, "image and link are siblings: Jot's link/button take no children")
}
