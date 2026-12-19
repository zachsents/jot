// The content vocabulary, rendered for real in headless Chrome: inline Markdown in text (and that it can't inject
// markup), list items, `fmt:` on text, stat, slider and charts, slider `prefix:`/`suffix:`/`ticks:`, `copy:` on a
// button, `strike` after `:checked`, read-only `+spans` with a `mark:`, and `{#id}` in an html fence.
// Run: bun tests/web/content.check.ts (JOT_URL picks the server).
import { Driver } from "../../scripts/drive"
import { check, done } from "./assert"

const d = await Driver.open({ width: 900, height: 900 })
const q = (s: string) => JSON.stringify(s)
const ev = <T = any>(js: string) => d.eval<T>(js)
const text = (sel: string) => ev<string | null>(`document.querySelector(${q(sel)})?.textContent ?? null`)
const html = (sel: string) => ev<string | null>(`document.querySelector(${q(sel)})?.innerHTML ?? null`)
const css = (sel: string, prop: string) => ev<string>(`getComputedStyle(document.querySelector(${q(sel)})).getPropertyValue(${q(prop)})`)
const set = async (id: string, v: unknown) => {
  await ev(`jot.renderer.setState(${q(id)}, ${JSON.stringify(v)})`)
  await d.frames(2)
}

try {
  // ------------------------------------------------------------------ 1. inline Markdown
  await d.render(`col w:[600px]\n  text "Opens ~~Tuesday~~ ==Thursday==: **bold** *em* \`code\` [spec](https://jotui.sents.dev/spec) [x](javascript:alert(1))"\n  "- **Warmer:** Portland"\n  "2. Knead"\n  text "a == b, 3 * 4 * 5, snake_case"\n  text "<img src=x onerror=alert(1)> **<b>not bold</b>**"\n  text "Sold **{#n}** of {#t}" #n =3`, { final: true })
  const first = ".jot-col > .jot-text:nth-child(1)"
  check("md: strong, em, del, mark, code", (await ev<string[]>(`[...document.querySelector(${q(first)}).children].map(e => e.tagName.toLowerCase())`)).join(",") === "del,mark,strong,em,code,a,span", await html(first))
  check("md: the text reads without its marks", (await text(first))?.startsWith("Opens Tuesday Thursday: bold em code spec x"), await text(first))
  check("md: a link opens in a new tab", (await ev<string>(`document.querySelector(${q(first + " a")}).getAttribute("href")`)) === "https://jotui.sents.dev/spec" && (await ev<string>(`document.querySelector(${q(first + " a")}).target`)) === "_blank")
  check("md: a javascript: link is not a link", (await ev<number>(`document.querySelectorAll(${q(first + " a")}).length`)) === 1)
  check("md: struck text is struck", (await css(first + " del", "text-decoration-line")) === "line-through")
  check("md: a `- ` string is a bullet item", (await ev<string>(`document.querySelector(".jot-col > .jot-text:nth-child(2)").dataset.marker`)) === "•" && (await text(".jot-col > .jot-text:nth-child(2)")) === "Warmer: Portland")
  check("md: a bullet has a hanging indent", parseFloat(await css(".jot-col > .jot-text:nth-child(2)", "padding-left")) > 8)
  check("md: a `2. ` string is a numbered item", (await ev<string>(`document.querySelector(".jot-col > .jot-text:nth-child(3)").dataset.marker`)) === "2." && (await text(".jot-col > .jot-text:nth-child(3)")) === "Knead")
  check("md: ordinary text stays plain (one text node)", (await ev<number>(`document.querySelector(".jot-col > .jot-text:nth-child(4)").childNodes.length`)) === 1 && (await text(".jot-col > .jot-text:nth-child(4)")) === "a == b, 3 * 4 * 5, snake_case")
  check("md: markup in a string is text, never HTML", (await ev<number>(`document.querySelectorAll(".jot-col img, .jot-col b").length`)) === 0 && (await text(".jot-col > .jot-text:nth-child(5)")) === "<img src=x onerror=alert(1)> <b>not bold</b>")
  check("md: an interpolated value inside a mark", (await html(".jot-col > .jot-text:nth-child(6) strong")) === "3")
  await set("t", "**10**")
  check("md: an interpolated value's own marks stay literal", (await text(".jot-col > .jot-text:nth-child(6)")) === "Sold 3 of **10**", await text(".jot-col > .jot-text:nth-child(6)"))
  await set("n", 7)
  check("md: live: the value inside the mark updates", (await html(".jot-col > .jot-text:nth-child(6) strong")) === "7")

  // ------------------------------------------------------------------ 2. fmt:
  await d.render(`col w:[600px]\n  text "{#a} raised" fmt:usd\n  text "Run {#run} in {#s}" fmt:_,mmss\n  stat "Share" #p fmt:pct\n  stat "Big" #big fmt:compact prefix:"~"\n  text "Day {#doy}" fmt:date\n  text "At {#h}" fmt:time\n  slider #a 0..5000 =1234.5 step:0.5 prefix:"$" fmt:2 ticks:0,2500,5000 "Budget"\n  slider #n2 1..100 =5 suffix:" people" ticks:4\n  slider #r 0..12 =6 suffix:"%" ticks:0,6,12\n  number #run =8\n  number #s =1540\n  number #p =0.42\n  number #big =12400\n  number #doy =172\n  number #h =18.5`, { final: true })
  const t = (i: number) => text(`.jot-col > :nth-child(${i})`)
  check("fmt:usd on a text's value", (await t(1)) === "$1,234.50 raised", await t(1))
  check("fmt:_,mmss: one format per value, `_` skips", (await t(2)) === "Run 8 in 25:40", await t(2))
  check("fmt:pct on a stat", (await text(".jot-col > :nth-child(3) .jot-stat-value")) === "42%")
  check("fmt:compact + prefix: on a stat", (await text(".jot-col > :nth-child(4) .jot-stat-value")) === "~12.4K")
  check("fmt:date (a day of the year)", (await t(5)) === "Day June 21", await t(5))
  check("fmt:time (hours of the day)", (await t(6)) === "At 6:30 PM", await t(6))
  check("slider: prefix and fmt on its value", (await text(".jot-col > :nth-child(7) .jot-slider-value")) === "$1,234.50")
  check("slider: the thumb's aria-valuetext is the shown value", (await ev<string>(`document.querySelector(".jot-col > :nth-child(7) ui-slider-thumb").getAttribute("aria-valuetext")`)) === "$1,234.50")
  check("slider: ticks:0,2500,5000 labels those values", JSON.stringify(await ev<string[]>(`[...document.querySelectorAll(".jot-col > :nth-child(7) .jot-slider-tick")].map(e => e.textContent)`)) === JSON.stringify(["$0.00", "$2,500.00", "$5,000.00"]))
  const tk = await ev<{ l: number; m: number; r: number; tl: number; tr: number }>(`(() => { const ts = [...document.querySelectorAll(".jot-col > :nth-child(7) .jot-slider-tick")].map(e => e.getBoundingClientRect()); const tr = document.querySelector(".jot-col > :nth-child(7) ui-slider-track").getBoundingClientRect(); return { l: ts[0].left, m: ts[1].left + ts[1].width / 2, r: ts[2].right, tl: tr.left, tr: tr.right } })()`)
  check("slider: ticks sit under their values, the end ones inside", Math.abs(tk.l - tk.tl) < 2 && Math.abs(tk.r - tk.tr) < 2 && Math.abs(tk.m - (tk.tl + tk.tr) / 2) < 3, JSON.stringify(tk))
  check("slider: suffix: and ticks:4 (evenly, no suffix on ticks)", (await text(".jot-col > :nth-child(8) .jot-slider-value")) === "5 people" && JSON.stringify(await ev<string[]>(`[...document.querySelectorAll(".jot-col > :nth-child(8) .jot-slider-tick")].map(e => e.textContent)`)) === JSON.stringify(["1", "34", "67", "100"]))
  check("slider: a glued suffix labels the ticks too", JSON.stringify(await ev<string[]>(`[...document.querySelectorAll(".jot-col > :nth-child(9) .jot-slider-tick")].map(e => e.textContent)`)) === JSON.stringify(["0%", "6%", "12%"]))
  await d.render(`kv\n  item "Tax" #tax fmt:usd\n  item "Rate" "{#tax}" prefix:"~" fmt:int\nnumber #tax =8.78`, { final: true })
  check("kv: an item's value takes fmt: and prefix:", JSON.stringify(await ev<string[]>(`[...document.querySelectorAll(".jot-kv-text")].map(e => e.textContent)`)) === JSON.stringify(["$8.78", "~9"]), JSON.stringify(await ev(`[...document.querySelectorAll(".jot-kv-text")].map(e => e.textContent)`)))
  await d.render(`col w:[600px]\n  text "{#a} raised" fmt:usd\n  heading "1. The menu"\n  number #a =5`, { final: true })
  check("a heading that starts `1. ` is not a list item", !(await ev<boolean>(`document.querySelector(".jot-heading").classList.contains("jot-md-item")`)) && (await text(".jot-heading")) === "1. The menu")
  await set("a", 20)
  check("fmt: live, and whole dollars drop the cents", (await t(1)) === "$20 raised")

  // ------------------------------------------------------------------ 3. copy:
  await ev(`(() => { window.__copied = []; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (s) => { __copied.push(s); return Promise.resolve() } } }) })()`)
  await d.render(`col w:[400px]\n  number #n =12\n  button "Copy" copy:"{#n} eggs, {#who}" !copied\n  button "List" copy:#list\n  data @x\n    \`\`\`json\n    []\n    \`\`\``, { final: true })
  await set("who", "Ana")
  await set("list", ["flour", "eggs"])
  await d.click(".jot-col > :nth-child(2)")
  await d.frames(3)
  check("copy: puts the string, with its {#id}s read, on the clipboard", (await ev<string[]>("__copied"))[0] === "12 eggs, Ana", JSON.stringify(await ev("__copied")))
  check("copy: the button still fires its action", (await d.events()).some((e) => e.action === "copied"))
  check("copy: the button shows it's done", await ev<boolean>(`document.querySelector(".jot-col > :nth-child(2)").hasAttribute("data-copied")`))
  await d.click(".jot-col > :nth-child(3)")
  await d.frames(3)
  check("copy:#list copies a list one per line", (await ev<string[]>("__copied"))[1] === "flour\neggs", JSON.stringify(await ev("__copied")))

  // ------------------------------------------------------------------ 4. strike after :checked
  await d.render(`col w:[400px]\n  checkbox #qa "QA pass" :checked strike\n  checks #packed Passport | Charger =Passport :checked strike tone:muted`, { final: true })
  const deco = (sel: string) => css(sel, "text-decoration-line")
  check("strike: an unchecked checkbox isn't struck", (await deco(".jot-checkbox-field")) === "none")
  await d.click(".jot-checkbox-field ui-checkbox")
  await d.frames(2)
  check("strike: a checked checkbox is struck", (await deco(".jot-checkbox-field")) === "line-through")
  check("strike: on checks, only the checked option is struck", (await deco(".jot-checks-group .jot-choice:nth-child(1)")) === "line-through" && (await deco(".jot-checks-group .jot-choice:nth-child(2)")) === "none")
  check("strike: the group itself isn't struck", (await deco(".jot-checks-group")) === "none")

  // ------------------------------------------------------------------ 5. read-only spans with a mark
  await d.render(`card w:[600px]\n  col @day +spans SF | London min:0 max:24 readonly mark:#hour fmt:time label:"Awake"\nslider #hour 0..24 =6\ndata @day\n  \`\`\`json\n  [{"track":"SF","start":7,"end":23},{"track":"London","start":0,"end":15,"tone":"positive"}]\n  \`\`\``, { final: true })
  check("spans readonly: no focus stops", (await ev<number>(`document.querySelectorAll(".jot-span[tabindex]").length`)) === 0 && (await ev<number>(`document.querySelectorAll(".jot-span").length`)) === 2)
  check("spans readonly: list semantics", (await ev<string>(`document.querySelector(".jot-span").getAttribute("role")`)) === "listitem")
  check("spans: a row's tone colors it", (await ev<string>(`document.querySelectorAll(".jot-span")[1].dataset.tone`)) === "positive")
  check("spans: fmt:time on its times", (await text(".jot-span .jot-span-time")) === "7 AM–11 PM", await text(".jot-span .jot-span-time"))
  const mk = async () => ev<{ x: number; l: number; w: number }>(`(() => { const m = document.querySelector(".jot-spans-mark").getBoundingClientRect(); const t = document.querySelector(".jot-spans-track").getBoundingClientRect(); return { x: m.left + m.width / 2, l: t.left, w: t.width } })()`)
  let m = await mk()
  check("spans mark: a line at the value", Math.abs((m.x - m.l) / m.w - 0.25) < 0.02, JSON.stringify(m))
  await set("hour", 18)
  m = await mk()
  check("spans mark: live", Math.abs((m.x - m.l) / m.w - 0.75) < 0.02, JSON.stringify(m))
  const before = JSON.stringify(await d.state())
  await d.drag(".jot-spans-track", { dx: 60, dy: 0 })
  check("spans readonly: a drag draws nothing", JSON.stringify(await d.state()) === before)

  // ------------------------------------------------------------------ 6. {#id} in an html fence
  await d.render('slider #deg 0..360 =60\n```html\n<svg width="40" height="40"><line id="hand" y2="-10" transform="rotate({#deg})"/></svg><p id="who">{#name}</p>\n```', { final: true })
  check("html {#id}: reads state", (await ev<string>(`document.querySelector("#hand").getAttribute("transform")`)) === "rotate(60)")
  await set("deg", 1234.5)
  check("html {#id}: live, a number as written", (await ev<string>(`document.querySelector("#hand").getAttribute("transform")`)) === "rotate(1234.5)")
  await set("name", `<img src=x onerror="window.__pwned=1">`)
  check("html {#id}: a value is escaped, never markup", (await ev<number>(`document.querySelectorAll(".jot-html img").length`)) === 0 && (await text("#who")) === `<img src=x onerror="window.__pwned=1">` && !(await ev<boolean>("!!window.__pwned")))
  check("html {#id}: no error reported", (await d.errors()).length === 0, JSON.stringify(await d.errors()))

  // ------------------------------------------------------------------ 7. charts: highlight, labels, fmt
  await d.render(`lines @runs x:run y:s highlight:#run labels fmt:mmss h:[200px]\nsegmented #run =3 1 | 2 | 3\ndata @runs\n  \`\`\`json\n  [{"run":1,"s":1690},{"run":2,"s":1650},{"run":3,"s":1540}]\n  \`\`\``, { final: true })
  await d.waitFor(`document.querySelector(".jot-dchart")?.dataset.state === "ok"`, 8000)
  const labels = () => ev<string[]>(`[...document.querySelectorAll(".jot-dchart svg text")].map(t => t.textContent)`)
  const ls = await labels()
  check("chart labels: each value, in mm:ss", ["28:10", "27:30", "25:40"].every((s) => ls.includes(s)), JSON.stringify(ls))
  check("chart fmt: the axis in mm:ss", ls.some((s) => /^\d\d:\d0$/.test(s) && !["28:10", "27:30", "25:40"].includes(s)), JSON.stringify(ls))
  check("chart: whole-number x ticks on whole numbers", !ls.some((s) => /^\d\.\d$/.test(s)), JSON.stringify(ls))
  // the ring is the one hollow point (stroke 2.5); where it is says which run it circles
  const ring = () => ev<string[]>(`[...document.querySelectorAll(".jot-dchart svg path")].filter(p => p.getAttribute("stroke-width") === "2.5").map(p => p.getAttribute("transform"))`)
  const r0 = await ring()
  await set("run", 2)
  await Bun.sleep(400)
  await d.waitFor(`document.querySelector(".jot-dchart")?.dataset.state === "ok"`, 8000)
  await d.frames(4)
  const r1 = await ring()
  check("chart highlight: one ring", r0.length === 1, JSON.stringify(r0))
  check("chart highlight: it moves as #run changes", r1.length === 1 && r1[0] !== r0[0], JSON.stringify([r0, r1]))
} finally {
  await d.close()
}
done()
