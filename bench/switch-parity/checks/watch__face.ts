import type { Driver } from "../../../scripts/drive"

// Switch: an McpApp page drawing the Casio face in SVG, its hands moving each second. Jot: the canvas draw API, the
// face on the still layer, the hands on a 4 Hz frame.
export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void) {
  await Bun.sleep(1500)
  const sample = () => d.eval<string>(`(() => { const c = document.querySelector(".jot-root canvas"); if (!c) return ""; const x = document.createElement("canvas"); x.width = 64; x.height = 64; x.getContext("2d").drawImage(c, 0, 0, 64, 64); return x.toDataURL() })()`)
  const a = await sample()
  t("the face draws (a canvas with pixels)", a.length > 2000, a.length)
  await Bun.sleep(1300)
  const b = await sample()
  t("its hands move (the frame changes within a second or so)", !!a && !!b && a !== b)
  t("no escape errors", (await d.errors()).length === 0, await d.errors())
}
