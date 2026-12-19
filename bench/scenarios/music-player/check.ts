import type { Driver } from "../../../scripts/drive"
import type { T } from "../../run"

export default async function (d: Driver, t: T) {
  const st = () => d.state()
  const q = (s: string) => JSON.stringify(s)
  const order = async () => ((await st()).queue ?? []).map((r: any) => r.id).join(",")
  const now = async () => (await st()).track
  const seek = 'input[role=slider][aria-label="Seek"]'
  const volume = 'input[role=slider][aria-label="Volume"]'
  const elapsed = () => d.eval<string>(`[...document.querySelectorAll(".jot-text")].map(e => e.textContent).find(s => /^\\d+:\\d\\d$/.test(s)) ?? ""`)
  const events = async (a: string) => (await d.events()).filter((e) => e.action === a)

  await Bun.sleep(300)
  t("now playing: artwork, title and artist; the rest is up next", (await now()) === "Midnight Drive" && (await st()).artist === "Neon Harbor" && (await d.eval(`document.querySelector("img.jot-image").getAttribute("src")`))?.includes("1470225620780") && (await order()) === "t2,t3,t4,t5")

  await d.click("ui-toggle button")
  await Bun.sleep(2300)
  const s1 = await st()
  t("Play toggles on (aria-pressed), fires !play and the scrub bar moves", s1.playing === true && (await d.eval(`document.querySelector("ui-toggle button").getAttribute("aria-pressed") ?? document.querySelector("ui-toggle").getAttribute("aria-pressed")`)) === "true" && s1.pos > 0 && (await events("play")).at(-1)?.value === true)
  t("the elapsed time follows", ["0:01", "0:02", "0:03"].includes(await elapsed()), await elapsed())
  await d.focus("ui-toggle button")
  await d.key(" ")
  const paused = (await st()).pos
  await Bun.sleep(1200)
  t("Space pauses and the position holds", (await st()).playing === false && (await st()).pos === paused)

  const track = await d.eval<{ x: number; y: number; w: number }>(`(() => { const b = document.querySelector("ui-slider-track").getBoundingClientRect(); return { x: b.left, y: b.top + b.height / 2, w: b.width } })()`)
  await d.drag(seek, { dx: track.x + track.w / 2 - (await d.center(seek)).x, dy: 0 })
  const mid = (await st()).pos
  t("dragging the scrub thumb seeks to the middle", mid > 45 && mid < 55 && ["1:46", "1:47", "1:48"].includes(await elapsed()), `${mid} ${await elapsed()}`)
  await d.focus(seek)
  await d.key("Home")
  t("the scrub thumb is a named slider", (await d.active())?.role === "slider" && (await d.active())?.label === "Seek")
  t("Home on it goes back to the start", (await st()).pos === 0 && (await elapsed()) === "0:00")

  await d.focus(volume)
  await d.key("ArrowLeft")
  await d.key("ArrowLeft")
  await d.frames(2)
  t("arrow keys turn the volume down", (await st()).volume === 68)

  await d.click('button[aria-label="Next"]')
  await Bun.sleep(200)
  t("Next plays the first in the queue and fires !next", (await now()) === "Paper Planes" && (await order()) === "t3,t4,t5" && (await events("next")).length === 1)
  await d.click('button[aria-label="Previous"]')
  await Bun.sleep(200)
  t("Previous at the start goes back and requeues", (await now()) === "Midnight Drive" && (await order()) === "t2,t3,t4,t5")

  await d.drag('jot-item[value="t5"]', 'jot-item[value="t2"]', 16)
  t("dragging reorders the queue and !reorder fires", (await order()).startsWith("t5") && (await events("reorder")).length >= 1, await order())
  await d.focus('jot-item[value="t3"]')
  await d.key(" ")
  await d.key("ArrowUp")
  await d.key(" ")
  await d.frames(2)
  const o = (await order()).split(",")
  t("Space, ArrowUp, Space moves a track up by keyboard and keeps focus", o.indexOf("t3") < o.indexOf("t2") && (await d.active())?.value === "t3", o.join())
  const first = o[0]
  await d.click('button[aria-label="Next"]')
  await Bun.sleep(200)
  t("Next follows the reordered queue", (await st()).queue.every((r: any) => r.id !== first) && (await now()) !== "Midnight Drive")
}
