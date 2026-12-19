// Screenshot a page in headless Chrome: bun scripts/shot.ts <url> <out.png> [width] [height] [dark|light] [waitExpr]
import { writeFileSync } from "node:fs"
import { launchChrome } from "./chrome"

const [url, out, w = "1280", h = "900", scheme = "light", wait = ""] = process.argv.slice(2)
const { cdp, close } = await launchChrome({ width: Number(w), height: Number(h) })
try {
  await cdp.send("Page.enable")
  await cdp.send("Runtime.enable")
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: scheme }] })
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: Number(w), height: Number(h), deviceScaleFactor: 2, mobile: Number(w) < 600 })
  await cdp.send("Page.navigate", { url })
  await cdp.waitFor("document.readyState === 'complete'")
  if (wait) await cdp.waitFor(wait, 20000)
  await Bun.sleep(1500)
  const r = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false })
  writeFileSync(out, Buffer.from(r.data, "base64"))
  if (cdp.logs.length) console.log(cdp.logs.slice(0, 20).join("\n"))
} finally {
  await close()
}
