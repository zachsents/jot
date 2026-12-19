// The Integrate page's minimal host (examples/integrate), run for real in headless Chrome: it compiles and
// draws, a !action reaches the agent with its value and state, a ?action asks and goes through when the
// agent says yes, and a broken shader comes back as { block, nodeId, line, message }.
//
//   bun tests/integrate.check.ts     (dev server on :5179; JOT_URL overrides)
import { launchChrome } from "../scripts/chrome"
import { BASE } from "../scripts/drive"
import { check, done } from "./web/assert"

const { cdp, close } = await launchChrome({ width: 900, height: 700 })
try {
  await cdp.send("Page.enable")
  await cdp.send("Runtime.enable")
  await cdp.send("Page.navigate", { url: `${BASE}/examples/integrate/` })
  const drew = await cdp.waitFor(`!!window.jotExample && !!document.querySelector("#widget button")`, 20000)
  check("the host compiles and draws the widget", drew)
  // the shader fails to compile: its error goes to the agent
  const err = await cdp.waitFor(`window.jotExample.sent.some(m => m.block === "shader")`, 20000)
  const e = await cdp.eval<any>(`window.jotExample.sent.find(m => m.block === "shader")`)
  check("a broken block reaches the agent as { block, nodeId, line, message }", err && !!e?.nodeId && e?.line === 4 && /auto/.test(e?.message ?? ""), JSON.stringify(e))
  // + on the number field: a !qty event with the new value and the state
  await cdp.eval(`[...document.querySelectorAll("#widget button")].find(b => /increase|\\+/i.test((b.getAttribute("aria-label") || "") + b.textContent)).click()`)
  const qty = await cdp.waitFor(`window.jotExample.sent.some(m => m.event === "qty")`, 5000)
  const q = await cdp.eval<any>(`window.jotExample.sent.find(m => m.event === "qty")`)
  check("a !action reaches the agent with its value and the state", qty && q?.value === 3 && q?.state?.qty === 3, JSON.stringify(q))
  // Buy: a ?buy request; the stand-in agent says yes
  await cdp.eval(`[...document.querySelectorAll("#widget button")].find(b => /buy/i.test(b.textContent)).click()`)
  const buy = await cdp.waitFor(`window.jotExample.sent.some(m => m.approve === "buy")`, 5000)
  check("a ?action asks the agent first", buy, await cdp.eval(`JSON.stringify(window.jotExample.sent)`))
  const errs = cdp.logs.filter((l: string) => l.startsWith("exception"))
  check("no exceptions", errs.length === 0, errs.join(" | "))
} finally {
  await close()
}
done()
