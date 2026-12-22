// The live family's `feed`: a live picture. Frames polled from the host's tool, Switch's way (its picture route,
// `POST /widgets/{app}/{tool}?as=picture&have=<at>`: `have` names the frame it holds, an unchanged frame costs
// nothing, a frame older than ten seconds is no picture, errors draw white on black, one call at a time every
// `every` ms, never under 250), or a stream `src:` (MJPEG in an <img>, a still reloaded every `every:` ms, HLS in a
// <video> where the browser plays it, WebRTC by WHEP). It asks only while the page shows and the picture is on
// screen, as the iPhone's asks only while its scene is active. Children lie on the picture (Switch's camera
// layout): the first on a plate at the top left, the rest in a band along its foot. `interactive` sends presses,
// wheel scrolls and keys to its `!action` in the picture's pixels, as Switch's browser tab page does
// (bench/switch-parity/originals/browser__tab.json).

import "./feed.css"
import type { IRNode } from "../../../lang/ir"
import { evalValue, isExpr } from "../../../lang/eval"
import { registerComponent, type Ctx } from "../core/registry"
import { truthy, type FeedFrame, type WebRenderer } from "../core/renderer"
import { componentReporter } from "../escapes/components"
import { h, partClass } from "../components/dom"

/** A frame older than this is no longer live: the picture shows nothing rather than it (Switch's LIVE_MS). */
const LIVE_MS = 10_000
const EVERY_MS = 1000
const LEAST_MS = 250
/** After an input the picture is asked for again this soon, and keeps that pace for FAST_FOR_MS (the tab page's). */
const FAST_MS = 500
const FAST_FOR_MS = 5000
/** A call that hasn't answered by now has failed (the next one may go). */
const CALL_MS = 20_000
/** A stream that failed is opened again after this long. */
const RETRY_MS = 5000
/** Letters typed within this long of the first one not yet sent go with it; wheel turns go together this often. */
const TYPE_MS = 120
const WHEEL_MS = 100

export const NO_SOURCE = "No picture source"
export const NO_HLS = "HLS needs a browser that plays it natively"

const live = (at: number) => Date.now() - at <= LIVE_MS

/** When a frame was taken: `at` as ms since epoch, or an ISO date; anything else (a hash) is now, as Switch reads it. */
function timeOf(at: unknown): number {
  if (typeof at === "number" && Number.isFinite(at) && at > 0) return at
  if (typeof at === "string" && at.trim()) {
    const n = Number(at)
    if (Number.isFinite(n) && n > 0) return n
    const d = Date.parse(at)
    if (Number.isFinite(d)) return d
  }
  return Date.now()
}

const said = (e: unknown) => {
  const m = e instanceof Error ? e.message : typeof e === "string" ? e : ""
  return m.trim() || "Didn't go through"
}

function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("The picture didn't come")), ms)
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    )
  })
}

/** A url loaded again, never from a cache (data: and blob: urls are what they are). */
function fresh(src: string) {
  if (/^(data|blob):/i.test(src)) return src
  try {
    const u = new URL(src, location.href)
    u.searchParams.set("_", String(Date.now()))
    return u.href
  } catch {
    return src
  }
}

// ------------------------------------------------------------------ the last frames

/**
 * Each source's last frame (its tool and args), in memory only, as Switch keeps them: a feed drawn again within ten
 * seconds (a rebuilt line, a widget opened again) paints it at once, then the live one as it comes. The blob is kept,
 * never an object URL: each picture on show makes its own and lets it go with the picture.
 */
interface Held {
  blob?: Blob
  url?: string
  at: number
  tag?: string
  width?: number
  height?: number
}
const held = new Map<string, Held>()

function keep(key: string, f: Held | null) {
  held.delete(key)
  if (!f) return
  held.set(key, f)
  for (const [k, v] of held) if (held.size > 16 || !live(v.at)) held.delete(k)
}

function heldFrame(key: string) {
  const f = held.get(key)
  if (f && !live(f.at)) {
    held.delete(key)
    return undefined
  }
  return f
}

// ------------------------------------------------------------------ the picture on show

type Pic = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
/** The space a tool's pictures are measured in (the browser tab's page size), when it isn't the picture's own pixels. */
type Coords = { width?: number; height?: number }

/**
 * The picture on show: one element (an <img>, a <video>, or a <canvas> holding a paused stream's last frame), swapped
 * only once the next one has its frame, so nothing flickers. An object URL is let go the moment its picture is.
 */
class Surface {
  private cur?: { el: Pic; url?: string; owned: boolean; coords?: Coords }
  private gen = 0
  constructor(
    private box: HTMLElement,
    private changed: () => void,
  ) {}

  get el() {
    return this.cur?.el
  }

  /** Show an image once it's decoded; false when it didn't decode or a newer one came first. */
  async image(url: string, owned: boolean, coords?: Coords): Promise<boolean> {
    const my = ++this.gen
    const img = h("img", "jot-feed-img")
    img.alt = ""
    img.draggable = false
    img.decoding = "async"
    img.src = url
    try {
      await img.decode()
    } catch {
      if (owned) URL.revokeObjectURL(url)
      return false
    }
    if (my !== this.gen) {
      if (owned) URL.revokeObjectURL(url)
      return false
    }
    this.put(img, url, owned, coords)
    return true
  }

  /** Put a picture that has its frame on show, in place of the last one. */
  put(el: Pic, url?: string, owned = false, coords?: Coords) {
    const old = this.cur
    this.cur = { el, url, owned, coords }
    if (old?.el === el) return
    if (old && old.el.parentNode === this.box) old.el.replaceWith(el)
    else this.box.append(el)
    if (old) Surface.release(old)
    this.changed()
  }

  /** Hold what shows now as a still (a stream about to pause), so its last frame stays while it's away. */
  freeze() {
    const s = this.cur
    if (!s || s.el instanceof HTMLCanvasElement) return
    const w = s.el instanceof HTMLVideoElement ? s.el.videoWidth : s.el.naturalWidth
    const ht = s.el instanceof HTMLVideoElement ? s.el.videoHeight : s.el.naturalHeight
    if (!w || !ht) return this.clear()
    const c = h("canvas", "jot-feed-still")
    c.width = w
    c.height = ht
    try {
      c.getContext("2d")?.drawImage(s.el, 0, 0)
    } catch {
      return this.clear()
    }
    this.put(c, undefined, false, s.coords)
  }

  /** No picture. */
  clear() {
    this.gen++
    const old = this.cur
    if (!old) return
    this.cur = undefined
    old.el.remove()
    Surface.release(old)
    this.changed()
  }

  /** Its own pixels and the space a press is measured in, or null while there's no picture. */
  size(): { nw: number; nh: number; cw: number; ch: number } | null {
    const s = this.cur
    if (!s) return null
    const el = s.el
    const nw = el instanceof HTMLImageElement ? el.naturalWidth : el instanceof HTMLVideoElement ? el.videoWidth : el.width
    const nh = el instanceof HTMLImageElement ? el.naturalHeight : el instanceof HTMLVideoElement ? el.videoHeight : el.height
    if (!nw || !nh) return null
    const cw = Number(s.coords?.width)
    const ch = Number(s.coords?.height)
    return { nw, nh, cw: cw > 0 ? cw : nw, ch: ch > 0 ? ch : nh }
  }

  private static release(s: { el: Pic; url?: string; owned: boolean }) {
    const el = s.el
    if (el instanceof HTMLImageElement) el.removeAttribute("src") // ends an MJPEG stream
    else if (el instanceof HTMLVideoElement) {
      el.pause()
      el.srcObject = null
      el.removeAttribute("src")
      el.load()
    }
    if (s.owned && s.url) URL.revokeObjectURL(s.url)
  }
}

/**
 * A point on screen in a picture's own space, through its box (`object-fit` cover, contain, fill, none, scale-down;
 * centered): null outside the picture. `scale` is screen pixels per unit of that space.
 */
export function toPicture(el: Element, size: { nw: number; nh: number; cw: number; ch: number }, clientX: number, clientY: number) {
  const b = el.getBoundingClientRect()
  if (!b.width || !b.height) return null
  const { nw, nh, cw, ch } = size
  const fit = getComputedStyle(el).objectFit
  let sx = b.width / nw
  let sy = b.height / nh
  if (fit === "cover") sx = sy = Math.max(sx, sy)
  else if (fit === "contain") sx = sy = Math.min(sx, sy)
  else if (fit === "none") sx = sy = 1
  else if (fit === "scale-down") sx = sy = Math.min(1, sx, sy)
  const left = b.left + (b.width - nw * sx) / 2
  const top = b.top + (b.height - nh * sy) / 2
  const px = (clientX - left) / sx
  const py = (clientY - top) / sy
  if (px < 0 || py < 0 || px >= nw || py >= nh) return null
  return { x: Math.floor((px * cw) / nw), y: Math.floor((py * ch) / nh), scale: (sx * nw) / cw }
}

// ------------------------------------------------------------------ what feeds it

interface Env {
  r: WebRenderer
  n: IRNode
  ctx: Ctx
  surface: Surface
  every(): number
  args(): Record<string, unknown>
  /** `host`: the tool answered with an error (nothing held, a camera offline): drawn on the picture, as Switch
   * does, but not the widget's fault, so not reported to the agent as a broken block */
  fail(message: string, host?: boolean): void
  ok(): void
  /** the page shows and the picture is on screen */
  on(): boolean
}

interface Driver {
  pause(): void
  resume(): void
  stop(): void
  /** an input went out: ask again soon */
  poke?(): void
  /** the data changed (its args may have) */
  update?(): void
  /** what the tool's last answer said besides its frame (a browser view's `session`): it goes with every input */
  extras?(): Record<string, unknown>
}

/** The parts of a picture's answer that are the frame itself; anything else (scalars only) rides along with inputs. */
const FRAME_KEYS = new Set(["blob", "url", "at", "width", "height"])
function extrasOf(got: object): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(got)) if (!FRAME_KEYS.has(k) && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")) out[k] = v
  return out
}

/**
 * Frames from the host's tool (`r.hooks.picture`, Switch's picture route): one call at a time, `every` ms after the
 * last one ended; `have` names the frame it holds, so an unchanged one comes back as nothing; a frame older than ten
 * seconds, or none, is no picture; an error shows in the picture's place until a call goes through again.
 */
function toolFeed(env: Env, tool: string): Driver {
  const { r, n, surface } = env
  let timer: ReturnType<typeof setTimeout> | undefined
  let due = 0
  let flying = false
  let stopped = false
  let started = 0
  let fastUntil = 0
  let soon = false
  let answered = 0
  let key = ""
  let have: string | undefined
  let frameAt = 0
  let extras: Record<string, unknown> = {}
  let stale: ReturnType<typeof setTimeout> | undefined
  const keyOf = (args: Record<string, unknown>) => `${tool}\n${JSON.stringify(args)}`
  const cadence = () => (Date.now() < fastUntil ? Math.min(env.every(), FAST_MS) : env.every())
  const schedule = (ms: number) => {
    clearTimeout(timer)
    due = Date.now() + ms
    timer = setTimeout(tick, Math.max(0, ms))
  }
  const arm = (at: number) => {
    clearTimeout(stale)
    stale = setTimeout(() => frameAt && !live(frameAt) && drop(), Math.max(0, at + LIVE_MS - Date.now()) + 5)
  }
  const drop = () => {
    clearTimeout(stale)
    frameAt = 0
    have = undefined
    keep(key, null)
    surface.clear()
  }
  // a new source (another tool or other args): its own last frame if it's still live, else nothing yet
  const enter = (k: string) => {
    key = k
    clearTimeout(stale)
    frameAt = 0
    have = undefined
    const f = heldFrame(k)
    if (!f || (!f.blob && !f.url)) return surface.clear()
    frameAt = f.at
    have = f.tag
    arm(f.at)
    void surface.image(f.blob ? URL.createObjectURL(f.blob) : f.url!, !!f.blob, f)
  }
  async function tick() {
    timer = undefined
    if (stopped || flying || !env.on()) return
    flying = true
    started = Date.now()
    answered = 0
    try {
      await once()
    } catch (e) {
      env.fail(said(e))
    } finally {
      flying = false
    }
    if (stopped || !env.on()) return
    // `every` counts from the host's answer: decoding the frame it sent doesn't stretch the cadence
    const since = answered ? Date.now() - answered : 0
    schedule(soon ? 0 : Math.max(0, cadence() - since))
    soon = false
  }
  async function once() {
    const args = env.args()
    const k = keyOf(args)
    if (k !== key) enter(k)
    let p: Promise<FeedFrame | null> | null | undefined
    try {
      p = r.hooks.picture?.({ tool, args, node: n.key, ...(have !== undefined ? { have } : {}) })
    } catch (e) {
      return env.fail(said(e), true)
    }
    if (!p) return env.fail(NO_SOURCE)
    let got: FeedFrame | null | undefined
    try {
      got = await within(Promise.resolve(p), CALL_MS)
    } catch (e) {
      answered = Date.now()
      if (!stopped && key === k) env.fail(said(e), true)
      return
    }
    answered = Date.now()
    if (stopped || key !== k) return
    // nothing changed since `have`: the frame it holds, while it's live
    if (got === null || got === undefined || typeof got !== "object") {
      env.ok()
      if (frameAt && !live(frameAt)) drop()
      return
    }
    extras = extrasOf(got)
    const at = timeOf(got.at)
    const tag = got.at === undefined || got.at === null || got.at === "" ? undefined : String(got.at)
    const blob = typeof Blob !== "undefined" && got.blob instanceof Blob && got.blob.size > 0 ? got.blob : undefined
    const url = !blob && typeof got.url === "string" && got.url.trim() ? got.url.trim() : undefined
    if ((!blob && !url) || !live(at)) {
      env.ok()
      return drop()
    }
    const shown = await surface.image(blob ? URL.createObjectURL(blob) : url!, !!blob, got)
    if (stopped || key !== k) return
    env.ok()
    // a picture that doesn't decode is none (Switch's)
    if (!shown) return drop()
    frameAt = at
    have = tag
    arm(at)
    keep(k, { blob, url, at, tag, width: got.width, height: got.height })
  }
  enter(keyOf(env.args()))
  schedule(0)
  return {
    extras: () => extras,
    pause() {
      clearTimeout(timer)
      timer = undefined
    },
    resume() {
      if (!stopped && !flying && !timer) schedule(Math.max(0, started + cadence() - Date.now()))
    },
    stop() {
      stopped = true
      clearTimeout(timer)
      clearTimeout(stale)
    },
    poke() {
      fastUntil = Date.now() + FAST_FOR_MS
      if (stopped || flying || !env.on()) return
      if (!timer || due - Date.now() > FAST_MS) schedule(FAST_MS)
    },
    update() {
      if (stopped) return
      const k = keyOf(env.args())
      if (k === key) return
      enter(k)
      if (flying) soon = true
      else if (env.on()) schedule(0)
    },
  }
}

/** An MJPEG stream (`multipart/x-mixed-replace`): an <img> plays it. A stream that fails says so and is opened again. */
function mjpegFeed(env: Env, src: string): Driver {
  const { surface } = env
  let pending: HTMLImageElement | null = null
  let retry: ReturnType<typeof setTimeout> | undefined
  let opens = 0
  let stopped = false
  let playing = false
  const end = (img: HTMLImageElement | null) => {
    if (!img) return
    img.onload = img.onerror = null
    img.removeAttribute("src")
  }
  const open = () => {
    clearTimeout(retry)
    end(pending)
    if (stopped || !env.on()) return
    const img = h("img", "jot-feed-img")
    img.alt = ""
    img.draggable = false
    // its first frame: it takes the last one's place
    img.onload = () => {
      if (img !== pending) return
      pending = null
      img.onload = img.onerror = null
      playing = true
      surface.put(img)
      env.ok()
    }
    img.onerror = () => {
      if (img !== pending) return
      pending = null
      end(img)
      env.fail("The stream didn't load")
      retry = setTimeout(open, RETRY_MS)
    }
    pending = img
    // opened again (after an error, or back on screen): never the image cache's copy of the last connection
    img.src = opens++ ? fresh(src) : src
  }
  open()
  return {
    pause() {
      clearTimeout(retry)
      end(pending)
      pending = null
      if (playing) surface.freeze()
      playing = false
    },
    resume() {
      if (!playing && !pending) open()
    },
    stop() {
      stopped = true
      clearTimeout(retry)
      end(pending)
    },
  }
}

/** A still reloaded every `every` ms, one load at a time, never from a cache; the last one stays until the next decodes. */
function stillFeed(env: Env, src: string): Driver {
  const { surface } = env
  let timer: ReturnType<typeof setTimeout> | undefined
  let flying = false
  let stopped = false
  let started = 0
  const tick = async () => {
    timer = undefined
    if (stopped || flying || !env.on()) return
    flying = true
    started = Date.now()
    const ok = await surface.image(fresh(src), false)
    flying = false
    if (stopped) return
    if (ok) env.ok()
    else env.fail("The picture didn't load")
    if (env.on()) timer = setTimeout(tick, env.every())
  }
  void tick()
  return {
    pause() {
      clearTimeout(timer)
      timer = undefined
    },
    resume() {
      if (!stopped && !flying && !timer) timer = setTimeout(tick, Math.max(0, started + env.every() - Date.now()))
    },
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}

function mediaElement() {
  const v = h("video", "jot-feed-video")
  v.muted = true
  v.defaultMuted = true
  v.playsInline = true
  v.autoplay = true
  v.setAttribute("muted", "")
  v.setAttribute("playsinline", "")
  v.disablePictureInPicture = true
  return v
}

/**
 * HLS (`.m3u8`) in a <video> where the browser plays it natively; elsewhere it says so (no hls.js). A stream that
 * fails says so and is loaded again.
 */
function hlsFeed(env: Env, src: string): Driver {
  const { surface } = env
  const v = mediaElement()
  let stopped = false
  let retry: ReturnType<typeof setTimeout> | undefined
  if (!v.canPlayType("application/vnd.apple.mpegurl")) {
    env.fail(NO_HLS)
    return { pause() {}, resume() {}, stop() {} }
  }
  const load = (again: boolean) => {
    v.src = again ? fresh(src) : src
    void v.play().catch(() => {})
  }
  v.addEventListener("loadeddata", () => {
    if (stopped) return
    surface.put(v)
    env.ok()
  })
  v.addEventListener("error", () => {
    if (stopped) return
    env.fail("The stream didn't play")
    clearTimeout(retry)
    retry = setTimeout(() => !stopped && env.on() && load(true), RETRY_MS)
  })
  load(false)
  return {
    pause() {
      v.pause()
    },
    resume() {
      if (stopped) return
      // one that failed while away is loaded again
      if (v.error) load(true)
      else void v.play().catch(() => {})
    },
    stop() {
      stopped = true
      clearTimeout(retry)
      if (surface.el !== v) {
        v.removeAttribute("src")
        v.load()
      }
    },
  }
}

/**
 * WebRTC by WHEP: a receive-only offer POSTed as `application/sdp`, the answer set, the video into a <video>; the
 * session's resource is DELETEd when it ends. A connection that fails says so and is made again.
 */
function whepFeed(env: Env, src: string): Driver {
  const { surface } = env
  let stopped = false
  let pc: RTCPeerConnection | null = null
  let resource: string | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  const close = () => {
    pc?.close()
    pc = null
    if (resource) void fetch(resource, { method: "DELETE" }).catch(() => {})
    resource = undefined
  }
  const again = (message: string) => {
    if (stopped) return
    close()
    env.fail(message)
    clearTimeout(retry)
    retry = setTimeout(() => void connect(), RETRY_MS)
  }
  async function connect() {
    if (stopped) return
    if (typeof RTCPeerConnection === "undefined") return env.fail("WebRTC isn't available here")
    const conn = new RTCPeerConnection()
    pc = conn
    const v = mediaElement()
    v.addEventListener("loadeddata", () => {
      if (stopped || pc !== conn) return
      surface.put(v)
      env.ok()
    })
    conn.addTransceiver("video", { direction: "recvonly" })
    conn.ontrack = (e) => {
      v.srcObject = e.streams[0] ?? new MediaStream([e.track])
      void v.play().catch(() => {})
    }
    conn.onconnectionstatechange = () => {
      if (pc === conn && conn.connectionState === "failed") again("The WebRTC connection failed")
    }
    try {
      await conn.setLocalDescription(await conn.createOffer())
      // a WHEP server takes the offer whole: wait for the candidates (briefly)
      await new Promise<void>((done) => {
        if (conn.iceGatheringState === "complete") return done()
        const t = setTimeout(done, 1500)
        conn.addEventListener("icegatheringstatechange", () => conn.iceGatheringState === "complete" && (clearTimeout(t), done()))
      })
      if (pc !== conn) return
      const base = new URL(src, location.href)
      const res = await fetch(base.href, { method: "POST", headers: { "Content-Type": "application/sdp", Accept: "application/sdp" }, body: conn.localDescription?.sdp ?? "" })
      if (pc !== conn) return
      const where = res.headers.get("Location")
      if (where) resource = new URL(where, base).href
      if (!res.ok) return again(`The WHEP server answered ${res.status}`)
      await conn.setRemoteDescription({ type: "answer", sdp: await res.text() })
    } catch (e) {
      if (pc === conn) again(`The WebRTC stream didn't start: ${said(e)}`)
    }
  }
  void connect()
  return {
    pause() {
      const v = surface.el
      if (v instanceof HTMLVideoElement) v.pause()
    },
    resume() {
      const v = surface.el
      if (v instanceof HTMLVideoElement) void v.play().catch(() => {})
    },
    stop() {
      stopped = true
      clearTimeout(retry)
      close()
    },
  }
}

type Kind = "mjpeg" | "still" | "hls" | "whep"

/** The stream a `src:` is: `kind:` says, else its url (a playlist, a WHEP endpoint, an MJPEG stream, a still). */
export function kindOf(kind: string, src: string, every: boolean): Kind {
  const k = kind.trim().toLowerCase()
  if (k === "mjpeg" || k === "mjpg") return "mjpeg"
  if (k === "still" || k === "image" || k === "jpeg" || k === "jpg") return "still"
  if (k === "hls" || k === "m3u8") return "hls"
  if (k === "whep" || k === "webrtc") return "whep"
  const path = src.split(/[?#]/)[0].toLowerCase()
  if (path.endsWith(".m3u8")) return "hls"
  if (/\/whep(\/|$)/.test(path) || path.endsWith(".whep")) return "whep"
  if (/\.mjpe?g$/.test(path) || /mjpe?g|multipart|video\.cgi|faststream/.test(path)) return "mjpeg"
  if (every || /\.(jpe?g|png|webp|gif|avif|bmp)$/.test(path) || /snapshot|still|image\.cgi/.test(path)) return "still"
  return "mjpeg"
}

// ------------------------------------------------------------------ input (interactive)

/** Keys the view takes as keys (the rest of what's typed goes as text); Ctrl and Cmd combinations stay the browser's. */
const KEYS = new Set(["Enter", "Backspace", "Delete", "Escape", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"])

type Input = { kind: "click"; x: number; y: number } | { kind: "scroll"; x: number; y: number; dx: number; dy: number } | { kind: "type"; text: string } | { kind: "key"; key: string; keys: string }

/**
 * Presses, wheel turns and keys on the picture, sent as Switch's browser tab page sends them to `browser_input`: a
 * press `{kind:"click", x, y}` in the picture's space (through its cover/contain box), a wheel `{kind:"scroll", x, y,
 * dx, dy}` (gathered every WHEEL_MS), typing `{kind:"type", text}` (letters that come together go as one),
 * a key `{kind:"key", key}` (`keys` too: the tab page's name for it). Tab goes to the view once it's engaged (a press
 * on it, or Enter) and Escape lets it go, so the keyboard can always leave.
 */
function inputs(pic: HTMLElement, root: HTMLElement, surface: Surface, send: (i: Input) => void) {
  let engaged = false
  let text = ""
  let typing: ReturnType<typeof setTimeout> | undefined
  let wheel: { x: number; y: number; dx: number; dy: number } | null = null
  let wheeling: ReturnType<typeof setTimeout> | undefined
  const engage = (on: boolean) => {
    engaged = on
    root.toggleAttribute("data-engaged", on)
  }
  const flushText = () => {
    clearTimeout(typing)
    typing = undefined
    if (!text) return
    const t = text
    text = ""
    send({ kind: "type", text: t })
  }
  const flushWheel = () => {
    clearTimeout(wheeling)
    wheeling = undefined
    if (!wheel) return
    const dx = Math.round(wheel.dx)
    const dy = Math.round(wheel.dy)
    // turns too small to round to a pixel wait for more
    if (!dx && !dy) return
    const { x, y } = wheel
    wheel = null
    send({ kind: "scroll", x, y, dx, dy })
  }
  /** What's waiting goes first, so the page hears things in the order they happened. */
  const out = (i: Input) => {
    if (i.kind !== "type") flushText()
    if (i.kind !== "scroll") flushWheel()
    send(i)
  }
  const at = (e: MouseEvent) => {
    const size = surface.size()
    const el = surface.el
    return size && el ? toPicture(el, size, e.clientX, e.clientY) : null
  }
  pic.addEventListener("click", (e) => {
    pic.focus({ preventScroll: true })
    engage(true)
    const p = at(e)
    if (p) out({ kind: "click", x: p.x, y: p.y })
  })
  pic.addEventListener(
    "wheel",
    (e) => {
      const p = at(e)
      if (!p) return
      e.preventDefault()
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? pic.clientHeight || 400 : 1
      // a new turn: what was typed before it goes first
      if (!wheel) flushText()
      wheel ??= { x: p.x, y: p.y, dx: 0, dy: 0 }
      wheel.x = p.x
      wheel.y = p.y
      wheel.dx += (e.deltaX * unit) / p.scale
      wheel.dy += (e.deltaY * unit) / p.scale
      wheeling ??= setTimeout(flushWheel, WHEEL_MS)
    },
    { passive: false },
  )
  pic.addEventListener("keydown", (e) => {
    if (e.isComposing || e.target !== pic) return
    const k = e.key
    if (KEYS.has(k)) {
      if (e.metaKey || e.ctrlKey) return
      if (k === "Tab" && !engaged) return
      e.preventDefault()
      if (k === "Escape") {
        // the first Escape lets the view go (and reaches the page); the next is the widget's too
        if (engaged) e.stopPropagation()
        engage(false)
      } else if (k === "Enter") engage(true)
      const name = `${e.altKey ? "alt+" : ""}${e.shiftKey ? "shift+" : ""}${k}`
      out({ kind: "key", key: name, keys: name })
      return
    }
    // one character (a letter, a space, an Option/AltGr one): text
    if ([...k].length === 1 && !e.metaKey && !(e.ctrlKey && !e.altKey)) {
      e.preventDefault()
      flushWheel()
      text += k
      // at most TYPE_MS after its first letter, with whatever came since (a steady typist still sees it land)
      if (text.length >= 64) flushText()
      else typing ??= setTimeout(flushText, TYPE_MS)
    }
  })
  pic.addEventListener("paste", (e) => {
    const t = e.clipboardData?.getData("text/plain")
    if (!t) return
    e.preventDefault()
    flushWheel()
    text += t
    flushText()
  })
  pic.addEventListener("blur", () => {
    flushText()
    engage(false)
  })
  return () => {
    clearTimeout(typing)
    clearTimeout(wheeling)
  }
}

// ------------------------------------------------------------------ the component

/** Where a feed's children go: the plate (its first, or its name) and the band (the rest); `sync` shows what's there. */
const overlays = new WeakMap<HTMLElement, { plate: HTMLElement; band: HTMLElement; sync(kids: IRNode[]): void }>()

registerComponent("feed", {
  build({ n, ctx, r, cleanups }) {
    const el = h("div", "jot-feed")
    const pic = h("div", `jot-feed-picture ${partClass(n, "picture")}`)
    const err = h("div", `jot-feed-error ${partClass(n, "error")}`)
    const plate = h("div", `jot-feed-plate ${partClass(n, "plate")}`)
    const band = h("div", `jot-feed-band ${partClass(n, "band")}`)
    const name = h("span", "jot-feed-name")
    err.hidden = plate.hidden = band.hidden = true
    r.own(plate, name)
    el.append(pic, err, plate, band)
    // with no children, its name (`feed "Kitchen"`) is the plate
    let kids: IRNode[] = []
    const sync = () => {
      const t = kids.length ? "" : r.label(n, ctx, "")
      if (name.textContent !== t) name.textContent = t
      name.hidden = !t
      // a `spacer` first leaves the plate bare
      plate.hidden = kids.length ? kids[0].type === "spacer" : !t
      band.hidden = kids.length < 2
    }
    overlays.set(el, {
      plate,
      band,
      sync(k) {
        kids = k
        sync()
      },
    })
    if (n.text) r.watch(name, sync)

    const scope = () => r.scope(ctx)
    const interactive = truthy(r.prop(n, ctx, "interactive"))
    // Switch's Feed says `ratio` (A2UI read straight); `aspect:` is the token (the core writes it)
    const ratio = Number(r.prop(n, ctx, "ratio"))
    if (n.style.base.aspect === undefined && ratio > 0) el.style.aspectRatio = String(ratio)
    const label = () => {
      const l = r.prop(n, ctx, "label")
      return String(l ?? r.label(n, ctx, "")).trim()
    }

    let error: string | undefined
    const describe = () => {
      const base = label() || "Live view"
      if (interactive) pic.setAttribute("aria-label", `${base}, press to interact${error ? `: ${error}` : ""}`)
      else pic.setAttribute("aria-label", error ? `${base}: ${error}` : surface.el ? base : `${base}, no picture`)
    }
    const surface = new Surface(pic, () => {
      el.toggleAttribute("data-live", !!surface.el)
      describe()
    })
    const show = (m: string | undefined) => {
      error = m
      err.textContent = m ?? ""
      err.hidden = !m
      // (not data-error: the core writes that, with data-failed, when an input's call fails)
      el.toggleAttribute("data-fault", !!m)
      describe()
    }
    // its errors go to the agent like a failed block (not while the line is still being written) and draw on it
    const rep = n.partial ? null : componentReporter(r, n, ctx, cleanups, show)
    let failed: string | undefined
    const fail = (m: string, host = false) => {
      failed = m
      // the tool's own answer (nothing held, a camera offline) draws on the picture; only the widget's faults report
      if (rep && !host) rep.fail(m)
      else {
        rep?.clear()
        show(m)
      }
    }
    const ok = () => {
      if (failed === undefined) return
      failed = undefined
      rep?.clear()
      show(undefined)
    }
    cleanups.push(() => surface.clear())

    if (interactive) {
      pic.tabIndex = 0
      pic.setAttribute("role", "application")
      pic.setAttribute("aria-roledescription", "live view")
      pic.setAttribute("aria-description", "Presses, scrolls and typing go to the view. After a press or Enter, Tab does too, until Escape.")
    } else pic.setAttribute("role", "img")
    describe()

    let driver: Driver | null = null
    if (interactive) {
      cleanups.push(
        inputs(pic, el, surface, (input) => {
          // with what the picture's answer said besides its frame (a browser view's session), as the tab page sends it
          void r.fire(n, ctx, input, undefined, { ...(driver?.extras?.() ?? {}), ...input })
          driver?.poke?.()
        }),
      )
    }

    const every = () => {
      const v = Number(evalValue(n.props.every, scope()))
      return Math.max(LEAST_MS, Number.isFinite(v) && v > 0 ? v : EVERY_MS)
    }
    // `feed @camera tool:camera` reads its args from its value when it has no `args:`
    const args = () => {
      if (n.props.args === undefined && n.value) {
        const v = evalValue(n.value, scope())
        if (v && typeof v === "object" && !Array.isArray(v)) return { ...(v as Record<string, unknown>) }
      }
      return r.argsOf(n, ctx) ?? {}
    }
    const plan = () => {
      const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "")
      // the tool: `tool:`, else Switch's `action` (a Feed's tool), unless the action is where its input goes
      const tool = str(r.prop(n, ctx, "tool")) || (interactive ? "" : str(r.prop(n, ctx, "action")))
      if (tool) return { mode: "tool" as const, tool }
      const value = n.value ? evalValue(n.value, scope()) : undefined
      const src = str(r.prop(n, ctx, "src")) || str(r.prop(n, ctx, "url")) || (typeof value === "string" ? value.trim() : "")
      if (src && !/^\s*javascript:/i.test(src)) return { mode: kindOf(str(r.prop(n, ctx, "kind")), src, n.props.every !== undefined), src }
      return { mode: "none" as const }
    }

    const env: Env = { r, n, ctx, surface, every, args, fail, ok, on: () => page && seen }
    let page = document.visibilityState !== "hidden"
    let seen = true
    let planKey = ""
    let missing: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      driver?.stop()
      driver = null
      surface.clear()
    }
    const start = () => {
      const p = plan()
      const k = JSON.stringify(p)
      if (k === planKey) return driver?.update?.()
      planKey = k
      stop()
      clearTimeout(missing)
      ok()
      if (p.mode === "tool") driver = toolFeed(env, p.tool)
      else if (p.mode === "mjpeg") driver = mjpegFeed(env, p.src)
      else if (p.mode === "still") driver = stillFeed(env, p.src)
      else if (p.mode === "hls") driver = hlsFeed(env, p.src)
      else if (p.mode === "whep") driver = whepFeed(env, p.src)
      else {
        // nothing to show: said at once when the line spells nothing out, after a moment when its value may yet come
        const bound = [n.props.tool, n.props.src, n.props.action, n.value].some((v) => isExpr(v))
        missing = setTimeout(() => fail(`the feed has no tool: or src: (give it tool:camera, or src:"https://…/stream.mjpg")${bound ? "; its value is empty" : ""}`), bound ? 2500 : 0)
      }
      if (driver && !env.on()) driver.pause()
    }
    const gate = () => {
      if (!driver) return
      if (env.on()) driver.resume()
      else driver.pause()
    }

    // a line still being written may be half a tool's name: it starts once the line has settled
    let settled = !n.partial
    const settle = settled
      ? undefined
      : setTimeout(() => {
          settled = true
          if (el.isConnected) start()
        }, 700)
    cleanups.push(() => {
      clearTimeout(settle)
      clearTimeout(missing)
      stop()
    })
    r.whenConnected(
      el,
      () => {
        const onVisible = () => {
          page = document.visibilityState !== "hidden"
          gate()
        }
        document.addEventListener("visibilitychange", onVisible)
        let io: IntersectionObserver | undefined
        if (typeof IntersectionObserver !== "undefined") {
          // on screen once the observer says so (its first word comes with the next frame), so one drawn out of view
          // never asks at all
          seen = false
          io = new IntersectionObserver(
            (es) => {
              seen = es[es.length - 1]?.isIntersecting ?? seen
              gate()
            },
            { rootMargin: "120px" },
          )
          io.observe(el)
        }
        r.watch(el, () => settled && start(), cleanups)
        return () => {
          document.removeEventListener("visibilitychange", onVisible)
          io?.disconnect()
        }
      },
      cleanups,
    )
    return { el }
  },

  // children lie on the picture: the first on the plate at the top left, the rest in the band along its foot
  reconcile({ entry, n, ctx, r }) {
    const o = overlays.get(entry.el)
    if (!o) return
    const kids = n.children.filter((c) => c.type !== "data" && c.type !== "def")
    r.reconcile(o.plate, kids.slice(0, 1), ctx)
    r.reconcile(o.band, kids.slice(1), ctx)
    o.sync(kids)
  },
})
