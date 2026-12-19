// The model component's studio, drawn with three.js: imported only when a model is on the page (model.ts
// loads this module lazily), so a page without one never downloads three.
//
// Switch's look (apps/desktop/src/model3d.rs + model3d.wgsl): the studio's five lights (key, fill, rim, top,
// graze) as soft lobes in an environment that turns with the camera, a paper sweep behind (the box's CSS gradient, in the house
// tokens) with the key light's soft shadow and a contact shadow where the part meets the floor, printed plastic
// with its layer lines, AgX tone mapping at an exposure metered to the material, FOV 35, OrbitControls' damping,
// the camera framing the part's outline from above and to the side. A print file (STL) is Z-up, in mm.
//
// One WebGL context serves every model on the page: each view renders into the shared canvas and copies the
// frame into its own 2D canvas, so a page of models never runs out of contexts. A view renders only when
// something changed (a turn coasting, a zoom, a new look), never while it's offscreen.

import {
  AgXToneMapping,
  BackSide,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  Group,
  LoaderUtils,
  Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  Vector3,
  VSMShadowMap,
  WebGLRenderer,
  type WebGLRenderTarget,
} from "three"
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js"

/** Switch's camera: 35° tall. */
const FOV = 35
/** OrbitControls' damping (per 60 Hz frame). */
const DAMPING = 0.05
/** A turn's remainder (radians) small enough to finish in one frame. */
const TAIL = 1e-3
/** `autorotate`: a turn every 24 s. */
const SPIN = (Math.PI * 2) / 24
/** At most this many of a model's points frame it. */
const FRAMED = 4096
/** Where the camera looks from: above and to the side. */
const SIDE = new Vector3(0.6, 0.8, 0.7).normalize()
const UP = new Vector3(0, 1, 0)

export type Phase = "empty" | "loading" | "ready" | "failed"

export interface ViewState {
  phase: Phase
  /** a model is shown while another is on its way in */
  swapping: boolean
  /** why the last load failed: short (for the box) and in full (for the agent) */
  error?: { short: string; full: string }
  /** the file on screen (its url and the name it came with), when one is */
  shown?: { src: string; name: string }
}

export interface Look {
  color?: string
  material?: string
  layer?: number
}

export interface CameraState {
  theta: number
  phi: number
  distance: number
  target: [number, number, number]
  /** still as framed: it keeps to its box's shape as that changes */
  framed: boolean
  exposure: number
}

// ------------------------------------------------------------------ materials (model3d.rs's `material`)

interface Finish {
  roughness: number
  metalness: number
  /** a print's layer height in mm (0: none) and the layers' relief */
  layer: number
  relief: number
  coat: number
}

const PLAIN: Finish = { roughness: 0.5, metalness: 0, layer: 0, relief: 0, coat: 0 }
const printed = (roughness: number, relief: number): Finish => ({ ...PLAIN, roughness, layer: 0.2, relief })
const metal = (roughness: number): Finish => ({ ...PLAIN, roughness, metalness: 1 })

/** Each material's color and finish: Switch's (the render extension's presets) and Jot's five. */
const MATERIALS: Record<string, [number, Finish]> = {
  // Jot's names
  matte: [0xd9d6cf, printed(0.6, 0.7)],
  silk: [0xb9bcc2, { ...printed(0.26, 0.5), metalness: 0.6 }],
  glossy: [0xd9d6cf, { ...printed(0.18, 0.45), coat: 0.35 }],
  metal: [0xc9ccd0, metal(0.3)],
  resin: [0xd9d6cf, { ...PLAIN, roughness: 0.32 }],
  // Switch's
  pla: [0xd9d6cf, printed(0.6, 0.7)],
  petg: [0x8b8e92, printed(0.2, 0.45)],
  asa: [0x8b8e92, printed(0.66, 0.7)],
  abs: [0x8b8e92, printed(0.66, 0.7)],
  clay: [0xb08a6e, { ...PLAIN, roughness: 0.9 }],
  terracotta: [0xc0643c, { ...PLAIN, roughness: 0.85 }],
  ceramic: [0xefece4, { ...PLAIN, roughness: 0.12, coat: 0.6 }],
  porcelain: [0xefece4, { ...PLAIN, roughness: 0.12, coat: 0.6 }],
  aluminum: [0xc9ccd0, metal(0.3)],
  aluminium: [0xc9ccd0, metal(0.3)],
  steel: [0xb8bbbf, metal(0.24)],
  chrome: [0xe6e8ea, metal(0.04)],
  brass: [0xd1a54a, metal(0.2)],
  copper: [0xd08a5e, metal(0.18)],
  gold: [0xf2c060, metal(0.14)],
  silver: [0xe8e8e6, metal(0.12)],
  rubber: [0x1b1b1c, { ...PLAIN, roughness: 0.85 }],
  wax: [0xefe3c9, { ...PLAIN, roughness: 0.42 }],
  plastic: [0x8b8e92, { ...PLAIN, roughness: 0.32 }],
  gloss: [0xd9d6cf, { ...printed(0.18, 0.45), coat: 0.35 }],
}
/** words that only qualify a material: `pla_matte` is matte PLA, `petg_glossy` glossy */
const QUALIFIERS = ["matte", "silk", "glossy", "gloss", "metal", "resin"]

/** A material by name, Switch's way (`pla_matte`, `PETG`, `silk-pla`): the most specific word it holds. */
export function materialOf(name: string | undefined): [number, Finish] | null {
  const s = (name ?? "").trim().toLowerCase()
  if (!s) return null
  if (MATERIALS[s]) return MATERIALS[s]
  const words = s.split(/[\s_\-/.]+/).filter(Boolean)
  const q = words.find((w) => QUALIFIERS.includes(w))
  const base = words.find((w) => MATERIALS[w] && !QUALIFIERS.includes(w))
  if (q && base && ["pla", "petg", "asa", "abs"].includes(base)) {
    // a print's finish word wins (silk PLA is silk), its color the base's when that's PLA's
    const [hex, fin] = MATERIALS[q === "gloss" ? "glossy" : q]
    return [base === "pla" ? hex : MATERIALS[base][0], fin]
  }
  const hit = q ?? base
  return hit ? MATERIALS[hit] : MATERIALS.pla
}

/** `color:` as a number: hex with or without `#` (3 or 6 digits), else any CSS color three reads. */
export function colorOf(s: string | undefined): Color | null {
  const v = (s ?? "").trim()
  if (!v) return null
  const hex = v.replace(/^#/, "")
  if (/^[0-9a-f]{6}$/i.test(hex)) return new Color(Number.parseInt(hex, 16))
  if (/^[0-9a-f]{3}$/i.test(hex)) return new Color(Number.parseInt(hex.replace(/./g, "$&$&"), 16))
  try {
    const c = new Color()
    let ok = true
    const warn = console.warn
    console.warn = () => (ok = false)
    try {
      c.setStyle(v)
    } finally {
      console.warn = warn
    }
    return ok ? c : null
  } catch {
    return null
  }
}

// ------------------------------------------------------------------ the shared renderer and the studio

interface Shared {
  renderer: WebGLRenderer
  canvas: HTMLCanvasElement
  w: number
  h: number
  envs: { light?: WebGLRenderTarget; dark?: WebGLRenderTarget }
  lost: boolean
}

let shared: Shared | null = null
let users = 0
let dropTimer: ReturnType<typeof setTimeout> | undefined
const views = new Set<ModelView>()
/** contexts made and lost (a check reads it: re-renders must not pile them up) */
export const stats = { contexts: 0, released: 0 }

function studio(): Shared {
  if (shared && !shared.lost) return shared
  const canvas = document.createElement("canvas")
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "high-performance" })
  stats.contexts++
  renderer.setPixelRatio(1)
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = AgXToneMapping
  renderer.outputColorSpace = SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  const s: Shared = { renderer, canvas, w: 0, h: 0, envs: {}, lost: false }
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault()
    s.lost = true
    if (shared === s) shared = null
    // every view draws again on a new context when it next can
    queueMicrotask(() => views.forEach((v) => v.contextLost()))
  })
  shared = s
  return s
}

function hold() {
  users++
  clearTimeout(dropTimer)
}

function letGo() {
  users = Math.max(0, users - 1)
  if (users) return
  clearTimeout(dropTimer)
  // the last model left: the context goes a moment later (a re-render builds its model again first)
  dropTimer = setTimeout(releaseIdle, 1500)
}

/** Let the shared context go now if no model holds it (also a check's way to see that nothing leaks). */
export function releaseIdle() {
  if (users || !shared) return false
  clearTimeout(dropTimer)
  const s = shared
  shared = null
  s.envs.light?.dispose()
  s.envs.dark?.dispose()
  s.renderer.dispose()
  s.renderer.forceContextLoss()
  stats.released++
  return true
}

/** What the shared context holds now (three's counts), for checks: null when there's none. */
export function memory() {
  if (!shared) return null
  const i = shared.renderer.info
  return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? 0, users }
}

/**
 * The studio's lights, as the render extension sets them up (model3d.rs's STUDIO): where each is from the
 * camera (degrees round from it, positive to its right, and up), its half angle (radians), the irradiance it
 * gives faced square on, and its color.
 */
const STUDIO = [
  { azimuth: -17, elevation: 45, half: 0.36, irradiance: 1.9, color: [1, 0.99, 0.97] },
  { azimuth: 88, elevation: 25, half: 0.42, irradiance: 0.6, color: [0.95, 0.97, 1] },
  { azimuth: 193, elevation: 40, half: 0.21, irradiance: 1.4, color: [1, 1, 1] },
  { azimuth: 0, elevation: 85, half: 0.38, irradiance: 0.8, color: [1, 1, 1] },
  { azimuth: -72, elevation: 8, half: 0.14, irradiance: 0.4, color: [1, 0.99, 0.97] },
]

/** A direction in the studio's frame: the camera at +Z, its right at +X. */
function studioDir(azimuth: number, elevation: number) {
  const az = (azimuth * Math.PI) / 180
  const el = (elevation * Math.PI) / 180
  return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
}

/**
 * The studio as an environment: a room whose light runs from the floor's to the sky's (Switch's ambient), and
 * the five lights as spherical Gaussians as wide and as bright as model3d.wgsl's (each lobe's amplitude gives
 * its irradiance faced square on). Prefiltered once per theme; the scene turns it with the camera
 * (`environmentRotation`), as a photographer's lights turn with the camera.
 */
function environment(s: Shared, dark: boolean): Texture {
  const key = dark ? "dark" : "light"
  const have = s.envs[key]
  if (have) return have.texture
  const sky = dark ? 0.16 : 0.34
  const floor = dark ? 0.03 : 0.05
  const axes: Vector3[] = []
  const amps: Vector3[] = []
  const lambdas: number[] = []
  for (const l of STUDIO) {
    const sharp = 1 / (1 - Math.cos(l.half))
    const amp = (l.irradiance * sharp) / (Math.PI * 2) / (1 - Math.exp(-2 * sharp))
    axes.push(studioDir(l.azimuth, l.elevation))
    amps.push(new Vector3(l.color[0] * amp, l.color[1] * amp, l.color[2] * amp))
    lambdas.push(sharp)
  }
  const room = new Mesh(
    new SphereGeometry(50, 64, 32),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: {
        sky: { value: new Color(sky, sky * 1.015, sky * 1.03) },
        floorLight: { value: new Color(floor, floor, floor * 1.04) },
        axes: { value: axes },
        amps: { value: amps },
        lambdas: { value: lambdas },
      },
      vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 sky; uniform vec3 floorLight; uniform vec3 axes[5]; uniform vec3 amps[5]; uniform float lambdas[5];
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = mix(floorLight, sky, 0.5 + 0.5 * d.y);
  for (int i = 0; i < 5; i++) c += amps[i] * exp(lambdas[i] * (dot(d, axes[i]) - 1.0));
  gl_FragColor = vec4(c, 1.0);
}`,
    }),
  )
  const scene = new Scene()
  scene.add(room)
  const pmrem = new PMREMGenerator(s.renderer)
  const rt = pmrem.fromScene(scene, 0, 0.1, 100)
  pmrem.dispose()
  room.geometry.dispose()
  room.material.dispose()
  s.envs[key] = rt
  return rt.texture
}

// ------------------------------------------------------------------ the render loop (one for every view)

let raf = 0
const due = new Set<ModelView>()

function schedule(v: ModelView) {
  due.add(v)
  if (!raf) raf = requestAnimationFrame(frame)
}

function frame(now: number) {
  raf = 0
  const list = [...due]
  due.clear()
  for (const v of list) {
    try {
      if (v.tick(now)) due.add(v)
    } catch (e) {
      console.error("model: draw failed", e)
    }
  }
  if (due.size) raf = requestAnimationFrame(frame)
}

// ------------------------------------------------------------------ loading

class LoadError extends Error {
  constructor(
    readonly short: string,
    readonly full: string,
  ) {
    super(full)
  }
}

/** Fetched files, by URL (a re-render, or values built before, take them from here). */
const bytes = new Map<string, Promise<ArrayBuffer>>()

function fetchBytes(url: string): Promise<ArrayBuffer> {
  const have = bytes.get(url)
  if (have) return have
  const p = (async () => {
    let res: Response
    try {
      res = await fetch(url)
    } catch {
      throw new LoadError("Can't reach the file", `can't fetch "${url}" (the network refused it, or the host doesn't allow it)`)
    }
    if (!res.ok) throw new LoadError(res.status === 404 ? "File not found" : `The file didn't load (HTTP ${res.status})`, `"${url}" answered HTTP ${res.status}${res.status === 404 ? " (not found)" : ""}`)
    const buf = await res.arrayBuffer()
    if (!buf.byteLength) throw new LoadError("The file is empty", `"${url}" is empty`)
    return buf
  })()
  bytes.set(url, p)
  p.catch(() => bytes.delete(url))
  // a few recent files stay
  if (bytes.size > 12) bytes.delete(bytes.keys().next().value!)
  return p
}

export type Format = "stl" | "glb" | "gltf"

/** The format: the URL's `?type=` (Switch's blob routes), its extension, the name's, else the bytes. */
export function formatOf(url: string, name: string | undefined, data?: ArrayBuffer): Format | null {
  if (data && data.byteLength >= 4) {
    const head = new Uint8Array(data, 0, Math.min(data.byteLength, 1024))
    // a GLB by its bytes whatever it's named (Switch's light copy of a USDZ is one)
    if (head[0] === 0x67 && head[1] === 0x6c && head[2] === 0x54 && head[3] === 0x46) return "glb"
  }
  let path = url
  let type = ""
  try {
    const u = new URL(url, "http://x/")
    path = decodeURIComponent(u.pathname)
    type = (u.searchParams.get("type") ?? "").toLowerCase()
  } catch {}
  if (/stl/.test(type)) return "stl"
  if (/gltf-binary|glb/.test(type)) return "glb"
  if (/gltf/.test(type)) return "gltf"
  const ext = (s: string) => s.split(/[?#]/)[0].split(".").pop()?.toLowerCase() ?? ""
  for (const e of [ext(path), ext(name ?? "")]) {
    if (e === "stl") return "stl"
    if (e === "glb") return "glb"
    if (e === "gltf") return "gltf"
  }
  if (!data) return null
  const head = new TextDecoder().decode(new Uint8Array(data, 0, Math.min(data.byteLength, 1024))).trimStart()
  if (head.startsWith("{")) return "gltf"
  if (/^solid\b/i.test(head) && /facet/i.test(head)) return "stl"
  if (data.byteLength >= 84) {
    const n = new DataView(data).getUint32(80, true)
    if (84 + n * 50 === data.byteLength) return "stl"
  }
  return null
}

interface Parsed {
  root: Object3D
  /** a print file (STL): mm, printed, Z-up */
  printed: boolean
  /** millimetres a unit of it */
  units: number
  format: Format
}

const fileName = (url: string, name?: string) => name || decodeURIComponent(url.split(/[?#]/)[0].split("/").pop() || "") || "the file"

async function parse(url: string, name: string | undefined, data: ArrayBuffer): Promise<Parsed> {
  const format = formatOf(url, name, data)
  const file = fileName(url, name)
  if (!format) throw new LoadError("Not a 3D file", `"${file}" isn't an STL, GLB or glTF file`)
  if (format === "stl") {
    let geo: BufferGeometry
    try {
      geo = new STLLoader().parse(data)
    } catch (e) {
      throw new LoadError("Not a readable STL", `"${file}" isn't a readable STL: ${(e as Error).message}`)
    }
    const pos = geo.getAttribute("position")
    if (!pos || pos.count < 3) throw new LoadError("The STL has no triangles", `"${file}" has no triangles`)
    for (let i = 0; i < Math.min(pos.count, 3000); i++) {
      if (!Number.isFinite(pos.getX(i)) || !Number.isFinite(pos.getY(i)) || !Number.isFinite(pos.getZ(i))) throw new LoadError("Not a readable STL", `"${file}" holds coordinates that aren't numbers`)
    }
    // its own colors (a colored binary STL) stay as vertex colors
    const colored = !!geo.getAttribute("color")
    geo.deleteAttribute("normal")
    // creased normals: fillets and holes shade smooth, edges stay sharp (big scans keep their faces flat)
    let shaded = geo
    if (pos.count <= 600_000) {
      try {
        shaded = toCreasedNormals(geo, (32 * Math.PI) / 180)
        if (shaded !== geo) geo.dispose()
      } catch {
        geo.computeVertexNormals()
      }
    } else geo.computeVertexNormals()
    const mesh = new Mesh(shaded, new MeshPhysicalMaterial({ vertexColors: colored }))
    mesh.name = file
    return { root: mesh, printed: true, units: 1, format }
  }
  const loader = new GLTFLoader()
  const base = LoaderUtils.extractUrlBase(new URL(url, location.href).href)
  try {
    const gltf = await loader.parseAsync(format === "gltf" ? new TextDecoder().decode(data) : data, base)
    const root = gltf.scene ?? gltf.scenes?.[0]
    if (!root) throw new Error("it has no scene")
    let meshes = 0
    root.traverse((o) => {
      if ((o as Mesh).isMesh) meshes++
    })
    if (!meshes) throw new Error("it has no meshes")
    return { root, printed: false, units: 1000, format }
  } catch (e) {
    if (e instanceof LoadError) throw e
    const msg = String((e as Error)?.message ?? e)
    throw new LoadError(`Not a readable ${format === "glb" ? "GLB" : "glTF"}`, `"${file}" isn't a readable ${format === "glb" ? "GLB" : "glTF"}: ${msg}`)
  }
}

// ------------------------------------------------------------------ printed layers (model3d.wgsl's beads)

/**
 * A printed part's layers along its print's up: each a rounded bead whose normal sweeps from down to up,
 * a crease between, each layer's own slight tone; faded out once a layer is under a few pixels.
 */
function withLayers(mat: MeshPhysicalMaterial, layer: { height: number; relief: number; floor: number; units: number }) {
  const uniforms = {
    layerHeight: { value: layer.height },
    layerRelief: { value: layer.relief },
    layerFloor: { value: layer.floor },
    layerUnits: { value: layer.units },
  }
  mat.userData.layer = uniforms
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLayerWorld;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvLayerWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;")
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vLayerWorld;
uniform float layerHeight;
uniform float layerRelief;
uniform float layerFloor;
uniform float layerUnits;
float layerHash(float x) { return fract(sin(x * 12.9898 + 4.1414) * 43758.5453); }`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
if (layerHeight > 0.0) {
  vec3 nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
  float zl = (vLayerWorld.y - layerFloor) * layerUnits / max(layerHeight, 1e-4);
  float period = 1.0 / max(fwidth(zl), 1e-5);
  float vis = smoothstep(2.0, 6.0, period);
  float wall = smoothstep(0.08, 0.5, 1.0 - abs(nw.y));
  float index = floor(zl);
  float bead = 2.0 * (zl - index) - 1.0;
  float strength = layerRelief * vis * wall * (0.75 + 0.5 * layerHash(index));
  float tilt = clamp(1.15 * bead * strength, -1.2, 1.2);
  nw = normalize(nw + vec3(0.0, 1.0, 0.0) * tan(tilt) * length(nw.xz));
  normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
  float crease = smoothstep(0.7, 1.0, abs(bead));
  diffuseColor.rgb *= 1.0 + wall * vis * ((layerHash(index * 1.7 + 3.0) - 0.5) * 0.1 - 0.12 * crease);
  roughnessFactor = clamp(roughnessFactor + wall * vis * (layerHash(index * 2.3 + 1.0) - 0.5) * 0.08, 0.045, 1.0);
}`,
      )
  }
  mat.customProgramCacheKey = () => "jot-model-layers"
}

// ------------------------------------------------------------------ framing (model3d.rs's `home`)

function axes() {
  const ahead = SIDE.clone().negate()
  const right = ahead.clone().cross(UP).normalize()
  return { ahead, right, up: right.clone().cross(ahead) }
}

/**
 * Where the camera starts, from SIDE: what it looks at (moved so the model's outline is centred) and how far
 * (as near as holds every point in a frame of `aspect`, with a little room round it).
 */
function home(points: Vector3[], radius: number, aspect: number) {
  const { ahead, right, up } = axes()
  const tall = Math.tan(((FOV / 2) * Math.PI) / 180)
  const target = new Vector3()
  let distance = radius / Math.sin(((FOV / 2) * Math.PI) / 180)
  const v = new Vector3()
  for (let k = 0; k < 4; k++) {
    const eye = target.clone().addScaledVector(SIDE, distance)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of points) {
      v.subVectors(p, eye)
      const z = Math.max(v.dot(ahead), radius * 0.01)
      const x = v.dot(right) / z
      const y = v.dot(up) / z
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
    if (x0 > x1) break
    const ex = Math.max((x1 - x0) / 2, 1e-6)
    const ey = Math.max((y1 - y0) / 2, 1e-6)
    target.addScaledVector(right, ((x0 + x1) / 2) * distance).addScaledVector(up, ((y0 + y1) / 2) * distance)
    distance *= Math.max(ex / (tall * aspect), ey / tall) * 1.12
  }
  const theta = Math.atan2(SIDE.x, SIDE.z)
  const phi = Math.acos(SIDE.y)
  return { theta, phi, distance, target }
}

/**
 * The exposure in stops the render extension's meter would move a model by: the brightness a material of its
 * color should read at (0.09 + 0.74 of its color's), against its pixels' median; nothing within 0.6 stops, at
 * most 1.6 up or 2.6 down (model3d.rs's `metered`).
 */
function metered(luma: number, color: Color) {
  const encode = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)
  const decode = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const shown = 0.2126 * encode(color.r) + 0.7152 * encode(color.g) + 0.0722 * encode(color.b)
  const want = 0.09 + 0.74 * shown
  const raw = Math.min(1.6, Math.max(-2.6, Math.log2(decode(want) / Math.max(decode(luma), 1e-4))))
  return Math.sign(raw) * Math.max(Math.abs(raw) - 0.6, 0)
}

// ------------------------------------------------------------------ disposal

function disposeMaterial(m: Material) {
  for (const v of Object.values(m)) if (v instanceof Texture) v.dispose()
  m.dispose()
}

function disposeTree(root: Object3D) {
  root.traverse((o) => {
    const mesh = o as Mesh
    if (!mesh.isMesh) return
    mesh.geometry?.dispose()
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const m of mats) if (m) disposeMaterial(m)
  })
}

// ------------------------------------------------------------------ a view

interface Model {
  url: string
  name: string
  /** the parsed file, upright and centred under `holder` */
  holder: Group
  parsed: Parsed
  radius: number
  floor: number
  points: Vector3[]
  size: [number, number, number]
  /** each mesh's material as the file made it (a glTF's own look comes back when the asked one goes) */
  own: Map<Mesh, Material | Material[]>
  /** the materials we made for it */
  dressed: Material[]
  oneColor: Color | null
  triangles: number
}

export interface ViewOptions {
  canvas: HTMLCanvasElement
  /** the element the canvas fills: its size is the picture's, its colors the theme's */
  box: HTMLElement
  onState(s: ViewState): void
  /** the canvas holds the last build's frame: kept (scaled) until this view draws */
  keepFrame?: boolean
}

export class ModelView {
  private canvas: HTMLCanvasElement
  private box: HTMLElement
  private ctx2d: CanvasRenderingContext2D | null
  private onState: (s: ViewState) => void
  private scene = new Scene()
  private camera = new PerspectiveCamera(FOV, 4 / 3, 0.1, 1000)
  private key = new DirectionalLight(0xffffff, 0)
  private top = new DirectionalLight(0xffffff, 0)
  private floorMesh: Mesh<PlaneGeometry, ShadowMaterial>
  private model: Model | null = null
  private wanted = ""
  private wantedName = ""
  private wantedUp = ""
  private loading = 0
  private look: Look = {}
  private state: ViewState = { phase: "empty", swapping: false }
  // the camera, as OrbitControls keeps it: round the target, and the turn still to come
  private theta = 0
  private phi = 1
  private distance = 10
  private target = new Vector3()
  private delta = { theta: 0, phi: 0 }
  private framed = true
  private exposure = 1
  private metering = false
  private spinning = false
  private visibleNow = true
  private dirty = true
  private last = 0
  private dark = false
  private themeKey = ""
  private frames = 0
  private size = { w: 0, h: 0, css: { w: 0, h: 0 } }
  private ro: ResizeObserver
  private io: IntersectionObserver
  private held = false
  private disposed = false
  private restored: CameraState | null = null
  /** the canvas shows something (a frame of ours, or the last build's) */
  private painted = false

  constructor(opts: ViewOptions) {
    this.canvas = opts.canvas
    this.box = opts.box
    this.ctx2d = this.canvas.getContext("2d")
    this.onState = opts.onState
    this.painted = !!opts.keepFrame
    this.scene.add(this.key, this.key.target, this.top, this.top.target)
    // the key's shadow, soft (a soft box's penumbra), and the contact shadow from straight above, softer
    // still and spread round the footprint; both are blurred variance maps, small on purpose
    for (const [light, intensity, size, radius] of [[this.key, 0.5, 512, 7], [this.top, 0.6, 128, 5]] as const) {
      light.castShadow = true
      light.shadow.intensity = intensity
      light.shadow.mapSize.set(size, size)
      light.shadow.radius = radius
      light.shadow.blurSamples = 24
      light.shadow.bias = -0.001
    }
    // straight down: its shadow camera needs an up that isn't its view
    this.top.shadow.camera.up.set(0, 0, -1)
    this.top.shadow.autoUpdate = false
    this.floorMesh = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ color: 0x000000, opacity: 1, transparent: true, depthWrite: false }))
    this.floorMesh.rotation.x = -Math.PI / 2
    this.floorMesh.receiveShadow = true
    this.floorMesh.renderOrder = -1
    this.floorMesh.visible = false
    this.scene.add(this.floorMesh)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(this.box)
    // on screen (with a margin) from the start, as far as the window can tell, before the observer's first word
    const at = this.box.getBoundingClientRect()
    if (this.box.isConnected && at.width && at.height) this.visibleNow = at.bottom > -120 && at.top < innerHeight + 120 && at.right > -120 && at.left < innerWidth + 120
    this.io = new IntersectionObserver((es) => this.setVisible(es[es.length - 1]?.isIntersecting ?? true), { rootMargin: "120px" })
    this.io.observe(this.box)
    views.add(this)
    this.readTheme()
    this.resize()
  }

  // ---------------------------------------------------------------- what model.ts asks

  /** Show the model at `src` (empty: none); one already shown stays until the new one is in. */
  show(src: string, opts: { name?: string; up?: string } = {}) {
    const name = opts.name ?? ""
    const up = (opts.up ?? "").toLowerCase()
    if (src === this.wanted && name === this.wantedName && up === this.wantedUp) return
    const reorient = src === this.wanted && up !== this.wantedUp
    this.wanted = src
    this.wantedName = name
    this.wantedUp = up
    const ticket = ++this.loading
    if (!src) {
      this.drop(true)
      this.setState({ phase: "empty", swapping: false })
      return
    }
    this.setState({ phase: this.model ? this.state.phase : "loading", swapping: !!this.model, error: this.model ? this.state.error : undefined })
    void (async () => {
      try {
        const data = await fetchBytes(src)
        if (ticket !== this.loading || this.disposed) return
        const parsed = await parse(src, name || undefined, data)
        if (ticket !== this.loading || this.disposed) {
          disposeTree(parsed.root)
          return
        }
        this.take(src, parsed, reorient)
      } catch (e) {
        if (ticket !== this.loading || this.disposed) return
        const err = e instanceof LoadError ? e : new LoadError("Can't show this model", String((e as Error)?.message ?? e))
        // a model already shown stays; the box says the new one failed
        this.setState({ phase: this.model ? "ready" : "failed", swapping: false, error: { short: err.short, full: err.full } })
      }
    })()
  }

  setLook(look: Look) {
    const same = look.color === this.look.color && look.material === this.look.material && look.layer === this.look.layer
    this.look = { ...look }
    if (same || !this.model) return
    this.dress(this.model)
    this.meterSoon()
    this.request()
  }

  /** Turn by radians (theta round, phi up and down), coasting as OrbitControls' damping does. */
  turn(dTheta: number, dPhi: number) {
    if (!this.model) return
    this.delta.theta += dTheta
    this.delta.phi += dPhi
    this.framed = false
    this.request()
  }

  /** Move the camera nearer (f < 1) or farther (f > 1). */
  zoom(f: number) {
    if (!this.model || !Number.isFinite(f) || f <= 0) return
    const r = this.model.radius
    this.distance = Math.min(r * 30, Math.max(r * 0.3, this.distance * f))
    this.framed = false
    this.request()
  }

  /** Back to the camera it started with, framed to its box. */
  reset() {
    if (!this.model) return
    this.delta = { theta: 0, phi: 0 }
    this.framed = true
    this.frame()
    this.request()
  }

  /** `autorotate`: a slow turn while nobody touches it. */
  spin(on: boolean) {
    if (on === this.spinning) return
    this.spinning = on
    this.last = 0
    this.request()
  }

  /** Re-read the theme (the paper's tone, how much light the room gives). */
  theme() {
    if (this.readTheme()) this.request()
  }

  cameraState(): CameraState | null {
    if (!this.model) return this.restored
    return { theta: this.theta, phi: this.phi, distance: this.distance, target: this.target.toArray() as [number, number, number], framed: this.framed, exposure: this.exposure }
  }

  /** A re-render's camera: where the last one left it (applied when its model is in). */
  restore(c: CameraState | null) {
    this.restored = c
  }

  info() {
    const m = this.model
    const mats: { color: string; roughness: number; metalness: number; layer: number }[] = []
    let meshes = 0
    m?.holder.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      meshes++
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const s = mat as MeshStandardMaterial
        mats.push({ color: s.color ? `#${s.color.getHexString()}` : "", roughness: s.roughness, metalness: s.metalness, layer: (mat.userData.layer?.layerHeight.value as number) ?? 0 })
      }
    })
    return {
      phase: this.state.phase,
      swapping: this.state.swapping,
      error: this.state.error?.full,
      src: m?.url ?? "",
      format: m?.parsed.format ?? null,
      meshes,
      triangles: m?.triangles ?? 0,
      size: m?.size ?? null,
      materials: mats,
      camera: { theta: this.theta, phi: this.phi, distance: this.distance, target: this.target.toArray() },
      /** what's left of a turn, still coasting in */
      turning: { theta: this.delta.theta, phi: this.delta.phi },
      framed: this.framed,
      exposure: this.exposure,
      frames: this.frames,
      spinning: this.spinning,
      visible: this.visibleNow,
      dark: this.dark,
      pixels: { w: this.size.w, h: this.size.h },
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.loading++
    views.delete(this)
    due.delete(this)
    this.ro.disconnect()
    this.io.disconnect()
    this.drop()
    this.floorMesh.geometry.dispose()
    this.floorMesh.material.dispose()
    this.key.dispose()
    this.top.dispose()
    if (this.held) {
      this.held = false
      letGo()
    }
  }

  // ---------------------------------------------------------------- the model

  private take(url: string, parsed: Parsed, reorient: boolean) {
    const holder = new Group()
    const upright = new Group()
    // up:z turns a Z-up file Y-up (a print file's default); up:y leaves it
    const zUp = this.wantedUp ? this.wantedUp === "z" : parsed.printed
    if (zUp) upright.rotation.x = -Math.PI / 2
    upright.add(parsed.root)
    holder.add(upright)
    holder.updateMatrixWorld(true)
    const box = new Box3().setFromObject(holder, true)
    if (box.isEmpty()) {
      disposeTree(parsed.root)
      this.setState({ phase: this.model ? "ready" : "failed", swapping: false, error: { short: "Nothing to draw", full: `"${fileName(url, this.wantedName)}" has nothing to draw` } })
      return
    }
    const center = box.getCenter(new Vector3())
    const sizeV = box.getSize(new Vector3())
    const old = this.model
    // a model swapped in for one shown sits where it did (a part rebuilt keeps its place); one of another
    // size or place is framed anew
    const radius = Math.max(sizeV.length() / 2, 1e-6)
    const like = old && !reorient && radius < old.radius * 1.6 && radius > old.radius / 1.6 && center.distanceTo(old.holder.userData.center as Vector3) < old.radius * 0.5
    const middle = like ? (old!.holder.userData.center as Vector3).clone() : center
    upright.position.sub(middle)
    holder.userData.center = middle
    holder.updateMatrixWorld(true)
    const floor = box.min.y - middle.y
    let triangles = 0
    const points: Vector3[] = []
    const own = new Map<Mesh, Material | Material[]>()
    let total = 0
    holder.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      own.set(mesh, mesh.material)
      mesh.castShadow = true
      const pos = mesh.geometry.getAttribute("position")
      total += pos?.count ?? 0
      triangles += mesh.geometry.index ? mesh.geometry.index.count / 3 : (pos?.count ?? 0) / 3
    })
    const step = Math.max(1, Math.floor(total / FRAMED))
    let k = 0
    const p = new Vector3()
    holder.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const pos = mesh.geometry.getAttribute("position")
      if (!pos) return
      for (let i = 0; i < pos.count; i++, k++) if (k % step === 0) points.push(p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).clone())
    })
    const model: Model = {
      url,
      name: this.wantedName,
      holder,
      parsed,
      radius,
      floor,
      points,
      size: [sizeV.x, sizeV.y, sizeV.z],
      own,
      dressed: [],
      oneColor: null,
      triangles: Math.round(triangles),
    }
    if (old) {
      this.scene.remove(old.holder)
      this.disposeModel(old)
    }
    this.model = model
    this.scene.add(holder)
    this.dress(model)
    this.placeFloor(model)
    if (!this.held) {
      this.held = true
      hold()
    }
    if (!like) {
      // a re-render's camera stays where the last build left it; anything else starts framed
      const c = this.restored
      this.restored = null
      if (c && Number.isFinite(c.distance) && c.distance > 0) {
        this.theta = c.theta
        this.phi = c.phi
        this.distance = c.distance
        this.target.fromArray(c.target)
        this.framed = c.framed
        this.exposure = c.exposure > 0 ? c.exposure : 1
        if (this.framed) this.frame()
      } else {
        this.framed = true
        this.delta = { theta: 0, phi: 0 }
        this.frame()
        this.exposure = 1
      }
      // metered from its first frame (a model swapped in keeps the exposure, so a rebuild never flickers)
      this.meterSoon()
    }
    this.setState({ phase: "ready", swapping: false })
    this.dirty = true
    this.request()
  }

  /** The materials the look asks for (model3d.rs's `dress`): a print file in printed PLA unless asked
   *  otherwise; a glTF in its own unless a material or a color is asked for. */
  private dress(m: Model) {
    for (const d of m.dressed) disposeMaterial(d)
    m.dressed = []
    const asked = materialOf(this.look.material)
    const color = colorOf(this.look.color)
    if (!m.parsed.printed && !asked && !color) {
      for (const [mesh, mat] of m.own) mesh.material = mat
      m.oneColor = null
      return
    }
    const [hex, finish0] = asked ?? MATERIALS.pla
    const finish = { ...finish0 }
    if (this.look.layer !== undefined && Number.isFinite(this.look.layer)) finish.layer = Math.max(0, this.look.layer)
    if (!m.parsed.printed && this.look.layer === undefined) finish.layer = 0
    const tint = color ?? new Color(hex)
    let one: Color | null = tint
    for (const [mesh, ownMat] of m.own) {
      const src = (Array.isArray(ownMat) ? ownMat[0] : ownMat) as MeshStandardMaterial
      const hasMap = !!src?.map
      const hasVertex = !!mesh.geometry.getAttribute("color") && !!src?.vertexColors
      const colored = hasMap || hasVertex || (!m.parsed.printed && !!src?.color)
      const mat = new MeshPhysicalMaterial({
        roughness: finish.roughness,
        metalness: finish.metalness,
        clearcoat: finish.coat,
        clearcoatRoughness: 0.06,
        side: src?.side ?? 0,
      })
      if (color || !colored) mat.color.copy(tint)
      else {
        if (src?.color) mat.color.copy(src.color)
        if (hasMap) mat.map = src.map
        mat.vertexColors = hasVertex
        one = null
      }
      if (finish.layer > 0) withLayers(mat, { height: finish.layer, relief: finish.relief, floor: m.floor, units: m.parsed.units })
      mesh.material = mat
      m.dressed.push(mat)
    }
    m.oneColor = one
  }

  private placeFloor(m: Model) {
    const r = m.radius
    this.floorMesh.visible = true
    this.floorMesh.position.set(0, m.floor - r * 0.0015, 0)
    this.floorMesh.scale.set(r * 12, r * 12, 1)
    // the contact shadow: from straight above, once per model
    this.top.position.set(0, m.floor + r * 3, 0)
    this.top.target.position.set(0, m.floor, 0)
    const cam = this.top.shadow.camera
    cam.left = cam.bottom = -r * 1.6
    cam.right = cam.top = r * 1.6
    cam.near = r * 0.5
    cam.far = r * 3.5
    cam.updateProjectionMatrix()
    this.top.shadow.needsUpdate = true
    // the key's box holds the model and reaches past the whole floor (a floor beyond its far plane would
    // read as shadowed: a line across the paper)
    const kc = this.key.shadow.camera
    kc.left = kc.bottom = -r * 1.3
    kc.right = kc.top = r * 1.3
    kc.near = r * 0.2
    kc.far = r * 24
    kc.updateProjectionMatrix()
  }

  private disposeModel(m: Model) {
    for (const d of m.dressed) disposeMaterial(d)
    // its own materials and geometry (the dressed ones are gone already)
    for (const [mesh, mat] of m.own) mesh.material = mat
    disposeTree(m.holder)
  }

  /** The model goes (its GPU buffers and materials too); `clear` wipes its last frame off the canvas. */
  private drop(clear = false) {
    const m = this.model
    if (m) {
      this.model = null
      this.scene.remove(m.holder)
      this.disposeModel(m)
      this.floorMesh.visible = false
    }
    if (clear && this.painted) {
      this.ctx2d?.clearRect(0, 0, this.canvas.width, this.canvas.height)
      this.painted = false
    }
  }

  private frame() {
    const m = this.model
    if (!m) return
    const aspect = this.size.css.w && this.size.css.h ? this.size.css.w / this.size.css.h : 4 / 3
    const hm = home(m.points, m.radius, aspect)
    this.theta = hm.theta
    this.phi = hm.phi
    this.distance = hm.distance
    this.target.copy(hm.target)
  }

  // ---------------------------------------------------------------- drawing

  private setState(s: ViewState) {
    const m = this.model
    if (m) s.shown = { src: m.url, name: m.name }
    const same = s.phase === this.state.phase && s.swapping === this.state.swapping && s.error?.full === this.state.error?.full && s.shown?.src === this.state.shown?.src && s.shown?.name === this.state.shown?.name
    this.state = s
    if (!same) this.onState(s)
  }

  private setVisible(v: boolean) {
    if (v === this.visibleNow) return
    this.visibleNow = v
    this.last = 0
    if (v) this.request()
  }

  contextLost() {
    // the contact shadow is drawn once per model: again on the new context
    this.top.shadow.needsUpdate = true
    this.dirty = true
    this.request()
  }

  private resize() {
    const b = this.box.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(1, Math.round(b.width * dpr))
    const h = Math.max(1, Math.round(b.height * dpr))
    if (w === this.size.w && h === this.size.h) return
    this.size = { w, h, css: { w: b.width, h: b.height } }
    if (this.canvas.width !== w || this.canvas.height !== h) {
      // a canvas resized is cleared: the frame on it goes back in, scaled, until the next draw
      let keep: HTMLCanvasElement | null = null
      if (this.painted && this.canvas.width > 1 && this.canvas.height > 1) {
        keep = document.createElement("canvas")
        keep.width = this.canvas.width
        keep.height = this.canvas.height
        keep.getContext("2d")?.drawImage(this.canvas, 0, 0)
      }
      this.canvas.width = w
      this.canvas.height = h
      if (keep) this.ctx2d?.drawImage(keep, 0, 0, w, h)
    }
    if (this.framed) this.frame()
    this.dirty = true
    this.request()
  }

  /** The theme from the box's text color (light text: a dark theme). Whether it changed. */
  private readTheme() {
    const fg = getComputedStyle(this.box).color
    if (fg === this.themeKey) return false
    this.themeKey = fg
    const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(fg)
    const lum = m ? (0.2126 * +m[1] + 0.7152 * +m[2] + 0.0722 * +m[3]) / 255 : 0
    const dark = lum > 0.5
    if (dark === this.dark) return false
    this.dark = dark
    this.key.shadow.intensity = dark ? 0.55 : 0.5
    return true
  }

  private request() {
    this.dirty = true
    if (this.disposed) return
    schedule(this)
  }

  private meterSoon() {
    this.metering = true
  }

  /** One frame: coast the turn, spin, draw if anything moved. Whether it wants another frame. */
  tick(now: number): boolean {
    if (this.disposed || !this.model) return false
    if (!this.visibleNow) return false
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60
    this.last = now
    let moving = false
    if (this.spinning) {
      this.theta -= SPIN * dt
      moving = true
    }
    // OrbitControls' damping, by time (a 120 Hz screen coasts as a 60 Hz one does); the last of a turn, too small
    // to see, goes in at once, so a key's 15° lands on 15°
    if (this.delta.theta || this.delta.phi) {
      const k = 1 - (1 - DAMPING) ** (dt * 60)
      const last = Math.abs(this.delta.theta) < TAIL && Math.abs(this.delta.phi) < TAIL
      const dTheta = last ? this.delta.theta : this.delta.theta * k
      const dPhi = last ? this.delta.phi : this.delta.phi * k
      const phi = Math.min(Math.PI - 0.02, Math.max(0.02, this.phi + dPhi))
      this.theta += dTheta
      // against the top or the bottom, the rest of a turn up or down goes
      this.delta.phi = phi === this.phi + dPhi ? this.delta.phi - dPhi : 0
      this.delta.theta -= dTheta
      this.phi = phi
      if (last) this.delta = { theta: 0, phi: 0 }
      moving = true
    }
    if (moving || this.dirty) this.draw()
    if (!moving) this.last = 0
    return moving
  }

  private draw() {
    const m = this.model
    if (!m || !this.ctx2d || this.disposed) return
    this.dirty = false
    this.readTheme()
    let s: Shared
    try {
      s = studio()
    } catch (e) {
      this.setState({ phase: "failed", swapping: false, error: { short: "This browser can't draw 3D", full: `WebGL isn't available here: ${(e as Error).message}` } })
      return
    }
    const { w, h } = this.size
    if (s.w < w || s.h < h) {
      s.w = Math.max(s.w, w)
      s.h = Math.max(s.h, h)
      s.renderer.setSize(s.w, s.h, false)
    }
    // the camera, round its target
    const eye = new Vector3(Math.sin(this.phi) * Math.sin(this.theta), Math.cos(this.phi), Math.sin(this.phi) * Math.cos(this.theta)).multiplyScalar(this.distance)
    this.camera.position.copy(this.target).add(eye)
    this.camera.up.copy(UP)
    this.camera.lookAt(this.target)
    this.camera.aspect = w / h
    this.camera.near = m.radius / 100
    this.camera.far = this.distance + m.radius * 60
    this.camera.updateProjectionMatrix()
    // the studio turns with the camera: the environment, and the key light that casts the shadow
    this.scene.environment = environment(s, this.dark)
    this.scene.environmentRotation.set(0, this.theta, 0)
    const keyDir = studioDir(STUDIO[0].azimuth, STUDIO[0].elevation).applyAxisAngle(UP, this.theta)
    this.key.position.copy(keyDir).multiplyScalar(m.radius * 3.5)
    this.key.target.position.set(0, 0, 0)
    this.key.updateMatrixWorld()
    this.key.target.updateMatrixWorld()
    const r = s.renderer
    r.setViewport(0, 0, w, h)
    r.setScissor(0, 0, w, h)
    r.setScissorTest(true)
    r.toneMappingExposure = this.exposure
    r.render(this.scene, this.camera)
    this.frames++
    if (this.metering) {
      this.metering = false
      // metered from this frame: drawn again at once at the exposure it asks for (only that one is shown)
      if (this.meter(s, w, h)) {
        r.toneMappingExposure = this.exposure
        r.render(this.scene, this.camera)
        this.frames++
      }
    }
    // the frame into this view's own canvas (the shared one's bottom-left corner holds it)
    this.ctx2d.clearRect(0, 0, w, h)
    this.ctx2d.drawImage(s.canvas, 0, s.h - h, w, h, 0, 0, w, h)
    this.painted = true
  }

  /**
   * A one-colored part's exposure from its pixels' median brightness, read from the frame just drawn (a glTF
   * in its own look isn't metered). Whether the exposure moved.
   */
  private meter(s: Shared, w: number, h: number): boolean {
    const m = this.model
    if (!m || !m.oneColor) return false
    const gl = s.renderer.getContext()
    const data = new Uint8Array(w * h * 4)
    try {
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
    } catch {
      return false
    }
    // the part's pixels are the opaque ones (the paper is the box's, behind); every third is plenty
    const lumas: number[] = []
    for (let i = 0; i < data.length; i += 12) if (data[i + 3] === 255) lumas.push((data[i] * 54 + data[i + 1] * 183 + data[i + 2] * 19) >> 8)
    if (lumas.length <= 64) return false
    lumas.sort((a, b) => a - b)
    const luma = lumas[lumas.length >> 1] / 255
    // what the exposure was when these pixels were drawn: the meter moves it from there
    const ev = metered(luma, m.oneColor) + Math.log2(this.exposure)
    const next = 2 ** Math.max(-2.6, Math.min(1.6, ev))
    if (Math.abs(Math.log2(next / this.exposure)) < 0.05) return false
    this.exposure = next
    return true
  }
}

export function createView(opts: ViewOptions) {
  return new ModelView(opts)
}
