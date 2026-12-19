// Northwind orders: each row's label opens its order page (Switch: the whole Row opens `url` in the browser).
import type { Driver } from "../../../scripts/drive"

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { data }: { data: any }) {
  const links = await d.eval<{ href: string; target: string; text: string }[]>(`[...document.querySelectorAll("a.jot-link")].map(a => ({ href: a.getAttribute("href"), target: a.target, text: a.textContent.trim() }))`)
  const want = data.rows.map((r: any) => ({ href: r.url, text: r.label }))
  t("every order line links to its url, opening a new tab", links.length === want.length && want.every((w: any, i: number) => links[i]?.href === w.href && links[i]?.text === w.text && links[i]?.target === "_blank"), links)
}
