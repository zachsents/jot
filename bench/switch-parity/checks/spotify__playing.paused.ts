import type { Driver } from "../../../scripts/drive"
import playing from "./spotify__playing.playing"

// Paused, Switch draws one quiet line (title + a Play key). The Jot template can't switch on ^playing.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, ctx: any) {
  const labels = await d.eval<string[]>(`[...document.querySelectorAll("button[aria-label]")].map(b => b.getAttribute("aria-label"))`)
  t("paused: one quiet line with a Play key (no art, back or next)", labels.length === 1 && labels[0] === "Play", labels)
  await playing(d, t)
}
