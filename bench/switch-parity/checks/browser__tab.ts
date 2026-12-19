import type { Driver } from "../../../scripts/drive"

// Switch's tab page (the McpApp in originals/browser__tab.json, as captured): it polls browser_view every 2 s ({}
// until it knows a session, then {session}), every 500 ms for 5 s after an input; shows the tab's frame on black,
// or the view's error in its place ("Nothing held"); and sends a press {session, kind:"click", x, y}, a wheel
// {session, kind:"scroll", x, y, dy}, typing {session, kind:"type", text} and Enter / Backspace / Tab / Escape
// {session, kind:"key", keys} to browser_input, in the page's own pixels, "Input failed" when one fails. Jot:
// `feed tool:browser_view args:@input every:2000 interactive !browser_input`, the envelope in `meta`.
const FRAME = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800"><rect width="1280" height="800" fill="#eee"/><rect width="1280" height="64" fill="#1f2937"/></svg>')}`
const frame = (extra = "") => `() => Promise.resolve({ url: ${JSON.stringify(FRAME)}, width: 1280, height: 800${extra} })`

export default async function (d: Driver, t: (name: string, ok: boolean, detail?: unknown) => void, { source, data }: { source: string; data: any }) {
  const inputs = async () => (await d.events()).filter((e) => e.action === "browser_input")
  const box = () => d.eval<{ x: number; y: number; w: number; h: number }>(`(() => { const b = jot.root().querySelector(".jot-feed-picture").getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height } })()`)
  // a picture route that notes what it's asked
  await d.eval(`(() => { window.asked = []; window.answer = () => Promise.reject(new Error("Nothing held")); jot.setPicture((req) => { window.asked.push({ tool: req.tool, args: req.args, at: Date.now() }); return window.answer(req) }) })()`)
  try {
    await d.render(source, { data })
    await d.waitFor("window.asked.length > 0", 3000)
    await Bun.sleep(100)
    const first = await d.eval<any>("window.asked[0]")
    t("it asks the picture route for browser_view with {} (the input names no session)", first?.tool === "browser_view" && JSON.stringify(first.args) === "{}", first)
    // (a frame the feed kept from the last ten seconds may still be in place, hidden while the source fails)
    const none = await d.eval<any>(`(() => { const f = jot.root().querySelector(".jot-feed"); const e = f.querySelector(".jot-feed-error"); const p = f.querySelector(".jot-feed-picture > *"); return { text: e.hidden ? "" : e.textContent, picture: !!p && getComputedStyle(p).visibility !== "hidden" } })()`)
    t("nothing held: the view's words on black in the picture's place (Nothing held), no picture", none.text === "Nothing held" && !none.picture, none)
    await d.waitFor("window.asked.length >= 3", 7000)
    const gaps = await d.eval<number[]>("window.asked.slice(0, 3).map((a, i, l) => (i ? a.at - l[i - 1].at : 0)).slice(1)")
    t("it asks again every 2 s, held or not", gaps.length === 2 && gaps.every((g) => g >= 1800 && g <= 2500), gaps)
    const a11y = await d.eval<any>(`(() => { const p = jot.root().querySelector(".jot-feed-picture"); return { role: p.getAttribute("role"), tab: p.tabIndex, name: p.getAttribute("aria-label") } })()`)
    t("the picture is one focusable application you press to drive", a11y.role === "application" && a11y.tab === 0 && /press to interact/.test(a11y.name ?? ""), a11y)

    // a session in the widget's input: the view is asked for it, its frame shows
    await d.eval(`(() => { window.answer = ${frame()}; jot.setData({ session: "s1" }, "input") })()`)
    await d.waitFor(`!!jot.root().querySelector(".jot-feed[data-live]")`, 4000)
    const asked = await d.eval<any>("window.asked.at(-1)")
    t("with a session in the input it asks for {session}, and the tab's frame shows", JSON.stringify(asked?.args) === '{"session":"s1"}' && (await d.exists(".jot-feed[data-live] .jot-feed-picture img")), asked)

    const b = await box()
    const n0 = await d.eval<number>("window.asked.length")
    await d.clickAt(b.x, b.y)
    await Bun.sleep(60)
    const click = (await inputs()).at(-1)?.args
    t("a press sends {session, kind:click, x, y} in the page's pixels (its middle: 640, 400)", click?.session === "s1" && click.kind === "click" && Math.abs(click.x - 640) <= 2 && Math.abs(click.y - 400) <= 2, click)
    await Bun.sleep(1600)
    const fast = (await d.eval<number>("window.asked.length")) - n0
    t("after an input the frames come every 500 ms (the page's pace for 5 s)", fast >= 2, fast)

    // the page's dy is the event's deltaY over its scale (screen px per page px); at 2x, CDP's 120 arrives as 60
    await d.eval(`window.turned = 0; document.addEventListener("wheel", (e) => { window.turned += e.deltaY }, { capture: true, passive: true })`)
    await d.cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: b.x, y: b.y, deltaX: 0, deltaY: 120 })
    await Bun.sleep(250)
    const scroll = (await inputs()).filter((e) => e.args?.kind === "scroll").at(-1)?.args
    const dy = (await d.eval<number>("window.turned")) / (b.w / 1280)
    t("a wheel turn sends {session, kind:scroll, x, y, dy}, dy in the page's pixels (deltaY / scale)", scroll?.session === "s1" && Math.abs(scroll.x - 640) <= 2 && Math.abs(scroll.y - 400) <= 2 && dy > 0 && Math.abs(scroll.dy - dy) <= 1, { scroll, dy })

    await d.type("hi")
    await Bun.sleep(250)
    const typed = (await inputs()).filter((e) => e.args?.kind === "type").at(-1)?.args
    t("typing sends {session, kind:type, text}", typed?.session === "s1" && typed.text === "hi", typed)
    const named: string[] = []
    for (const k of ["Enter", "Backspace", "Tab", "Escape"]) {
      await d.key(k)
      await Bun.sleep(40)
      const e = (await inputs()).at(-1)?.args
      if (e?.session === "s1" && e.kind === "key" && e.keys === k) named.push(k)
    }
    t("Enter, Backspace, Tab and Escape send {session, kind:key, keys}", named.join() === "Enter,Backspace,Tab,Escape", named)

    await d.eval(`jot.setTool((ev) => { if (ev.action === "browser_input") throw new Error("Input failed") })`)
    await d.clickAt(b.x, b.y)
    await Bun.sleep(100)
    const failed = await d.eval<any>(`(() => { const f = jot.root().querySelector(".jot-feed"); return { failed: f.hasAttribute("data-failed"), error: f.dataset.error, note: getComputedStyle(f, "::before").content } })()`)
    t("an input that fails says so on the tab (Input failed)", failed.failed && failed.error === "Input failed" && /Input failed/.test(failed.note), failed)
    await d.eval("jot.setTool(null)")

    const m = await d.eval<any>("jot.metas.at(-1)")
    t("the host hears the envelope: Tab, wide 1.6, min 2x2, preferred 6x4, grows, no refresh", m?.title === "Tab" && m.aspect === "wide" && m.ratio === 1.6 && m.min === "2x2" && m.size === "6x4" && m.grows === true && !m.refresh, m)

    // the payload's own state: no session in the input, a tab held (the view answers the newest one, and names it)
    await d.eval(`window.answer = ${frame(', session: "s9"')}`)
    await d.render(source, { data })
    await d.waitFor(`!!jot.root().querySelector(".jot-feed[data-live]")`, 4000)
    const c = await box()
    await d.clickAt(c.x, c.y)
    await Bun.sleep(60)
    const learned = (await inputs()).at(-1)?.args
    t("with no session in the input, a press carries the session the view answered with (the feed learns it from the answer, as the page does)", learned?.session === "s9", learned)
  } finally {
    await d.eval("jot.setPicture(null); jot.setTool(null)")
  }
}
