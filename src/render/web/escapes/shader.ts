// `shader`: a WGSL fragment shader with uniforms bound to time, the pointer and the widget's numeric state.

export interface ShaderHandle {
  setState(state: Record<string, unknown>): void
  destroy(): void
}

const RESERVED = new Set(["res", "mouse", "time"])
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/

/**
 * The uniform struct's extra members: every numeric or boolean state value, plus every `u.name` the
 * WGSL reads. A shader often streams in before the sliders it binds (`shader` sits above `slider #speed`),
 * so the struct can't wait for the state to be declared: a name the body reads is a member from the start,
 * and its value flows in from the store as soon as the state exists (0 until then).
 */
export function uniformFields(state: Record<string, { kind: string }>, source = ""): string[] {
  const out: string[] = []
  const add = (id: string) => {
    if (IDENT.test(id) && !RESERVED.has(id) && !out.includes(id)) out.push(id)
  }
  for (const [id, e] of Object.entries(state)) if (e.kind === "number" || e.kind === "boolean") add(id)
  const body = source.replace(/\/\/[^\n]*/g, "")
  for (const m of body.matchAll(/(?<![A-Za-z0-9_.])u\s*\.\s*([A-Za-z_][A-Za-z0-9_]*)/g)) add(m[1])
  return out
}

/** Byte layout of struct U, by WGSL's uniform rules: vec2f aligns to 8, f32 to 4, size rounds to 16. */
export function uniformLayout(fields: string[]) {
  const offsets: Record<string, number> = { res: 0, mouse: 8, time: 16 }
  fields.forEach((f, i) => (offsets[f] = 20 + i * 4))
  const size = Math.ceil((20 + fields.length * 4) / 16) * 16
  return { offsets, size }
}

export function buildWGSL(user: string, fields: string[]): { code: string; prelude: number } {
  const struct = [
    "struct U {",
    "  res: vec2f,",
    "  mouse: vec2f,",
    "  time: f32,",
    ...fields.map((f) => `  ${f}: f32,`),
    "}",
  ]
  const prelude = [
    ...struct,
    "@group(0) @binding(0) var<uniform> u: U;",
    "fn centered(uv: vec2f) -> vec2f { return (uv - 0.5) * vec2f(u.res.x / u.res.y, 1.0) * 2.0; }",
    "fn palette(t: f32) -> vec3f { return vec3f(0.5) + vec3f(0.5) * cos(6.28318 * (vec3f(1.0) * t + vec3f(0.0, 0.33, 0.67))); }",
    "@vertex fn sh_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {",
    "  let p = array<vec2f, 3>(vec2f(-1.0, -3.0), vec2f(3.0, 1.0), vec2f(-1.0, 1.0));",
    "  return vec4f(p[i], 0.0, 1.0);",
    "}",
    "@fragment fn sh_fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {",
    "  return frag(vec2f(pos.x / u.res.x, 1.0 - pos.y / u.res.y));",
    "}",
  ]
  return { code: prelude.join("\n") + "\n" + user, prelude: prelude.length }
}

let devicePromise: Promise<GPUDevice | null> | null = null
function getDevice(): Promise<GPUDevice | null> {
  if (!devicePromise) {
    devicePromise = (async () => {
      if (!("gpu" in navigator) || !navigator.gpu) return null
      try {
        const adapter = await navigator.gpu.requestAdapter()
        if (!adapter) return null
        return await adapter.requestDevice()
      } catch {
        return null
      }
    })()
  }
  return devicePromise
}

export function mountShader(
  host: HTMLElement,
  source: string,
  stateDefs: Record<string, { kind: string }>,
  values: () => Record<string, unknown>,
  onStatus: (s: { ok: boolean; message?: string; backend: string; line?: number }) => void,
): ShaderHandle {
  const canvas = document.createElement("canvas")
  canvas.className = "jot-shader-canvas"
  host.append(canvas)
  const fields = uniformFields(stateDefs, source)
  const mouse = { x: 0.5, y: 0.5 }
  let raf = 0
  let destroyed = false
  let visible = true
  const io = new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting)
  })
  io.observe(host)
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    mouse.x = (e.clientX - r.left) / r.width
    mouse.y = 1 - (e.clientY - r.top) / r.height
  }
  host.addEventListener("pointermove", onMove)

  ;(async () => {
    const device = await getDevice()
    if (destroyed) return
    if (!device) {
      host.classList.add("jot-shader-fallback")
      onStatus({ ok: false, backend: "none", message: "WebGPU isn't available in this browser, so this is a still poster instead of the shader." })
      return
    }
    const ctx = canvas.getContext("webgpu")
    if (!ctx) {
      onStatus({ ok: false, backend: "none", message: "Couldn't get a WebGPU canvas context." })
      return
    }
    const format = navigator.gpu.getPreferredCanvasFormat()
    ctx.configure({ device, format, alphaMode: "premultiplied" })
    const { code, prelude } = buildWGSL(source, fields)
    // compile errors come back with the line in the user's fence (the prelude is subtracted)
    const at = (lineNum: number) => Math.max(1, lineNum - prelude)
    device.pushErrorScope("validation")
    const module = device.createShaderModule({ code })
    const info = await module.getCompilationInfo()
    const errors = info.messages.filter((m) => m.type === "error")
    if (errors.length) {
      await device.popErrorScope()
      if (destroyed) return
      const inPrelude = errors.every((m) => m.lineNum > 0 && m.lineNum <= prelude)
      onStatus({
        ok: false,
        backend: "webgpu",
        line: inPrelude ? undefined : at(errors.find((m) => m.lineNum > prelude)?.lineNum ?? errors[0].lineNum),
        message: errors
          .slice(0, 4)
          .map((m) => (m.lineNum > prelude ? `line ${at(m.lineNum)}: ${m.message}` : m.message))
          .join("; "),
      })
      return
    }
    let pipeline: GPURenderPipeline
    try {
      pipeline = await device.createRenderPipelineAsync({
        layout: "auto",
        vertex: { module, entryPoint: "sh_vs" },
        fragment: { module, entryPoint: "sh_fs", targets: [{ format }] },
        primitive: { topology: "triangle-list" },
      })
    } catch (e) {
      await device.popErrorScope()
      if (!destroyed) onStatus({ ok: false, backend: "webgpu", message: `pipeline: ${(e as Error).message}` })
      return
    }
    const err = await device.popErrorScope()
    if (destroyed) return
    if (err) {
      onStatus({ ok: false, backend: "webgpu", message: `pipeline: ${err.message}` })
      return
    }
    const { offsets, size } = uniformLayout(fields)
    const ubuf = device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
    const bind = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubuf } }] })
    const data = new Float32Array(size / 4)
    const t0 = performance.now()
    let first = true
    const frame = () => {
      if (destroyed) return
      raf = requestAnimationFrame(frame)
      if (!visible) return
      const dpr = Math.min(2, devicePixelRatio || 1)
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr))
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      // the first frame runs in an error scope: a draw-time validation error is this block's error too
      const checking = first
      if (checking) device.pushErrorScope("validation")
      const live = values()
      data[offsets.res / 4] = w
      data[offsets.res / 4 + 1] = h
      data[offsets.mouse / 4] = mouse.x
      data[offsets.mouse / 4 + 1] = mouse.y
      data[offsets.time / 4] = (performance.now() - t0) / 1000
      for (const f of fields) {
        const v = live[f]
        data[offsets[f] / 4] = typeof v === "boolean" ? (v ? 1 : 0) : Number(v) || 0
      }
      device.queue.writeBuffer(ubuf, 0, data)
      const enc = device.createCommandEncoder()
      const pass = enc.beginRenderPass({
        colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      })
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, bind)
      pass.draw(3)
      pass.end()
      device.queue.submit([enc.finish()])
      if (checking) {
        first = false
        device.popErrorScope().then((e) => {
          if (destroyed) return
          if (e) {
            destroyed = true
            cancelAnimationFrame(raf)
            onStatus({ ok: false, backend: "webgpu", message: `draw: ${e.message}` })
          } else void probe()
        })
      }
    }
    // A shader that compiles but paints one flat color (often black: a NaN, a zero alpha, a constant) is
    // broken too. Draw it small off screen twice, a second apart, and look at the pixels.
    const probe = async () => {
      const S = 64
      const tex = device.createTexture({ size: [S, S], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC })
      const buf = device.createBuffer({ size: S * S * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
      // its own uniforms with res = the probe's size, so uv spans the whole block (with the canvas's res,
      // the 64px target would only see the top-left corner, which is often a dark vignette)
      const pbuf = device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
      const pbind = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: pbuf } }] })
      const sample = async () => {
        const pdata = data.slice()
        pdata[offsets.res / 4] = S
        pdata[offsets.res / 4 + 1] = S
        device.queue.writeBuffer(pbuf, 0, pdata)
        const enc = device.createCommandEncoder()
        const pass = enc.beginRenderPass({ colorAttachments: [{ view: tex.createView(), loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 0 } }] })
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, pbind)
        pass.draw(3)
        pass.end()
        enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: S * 4 }, [S, S])
        device.queue.submit([enc.finish()])
        await buf.mapAsync(GPUMapMode.READ)
        const px = new Uint8Array(buf.getMappedRange().slice(0))
        buf.unmap()
        let lo = [255, 255, 255, 255]
        let hi = [0, 0, 0, 0]
        for (let i = 0; i < px.length; i += 4)
          for (let c = 0; c < 4; c++) {
            if (px[i + c] < lo[c]) lo[c] = px[i + c]
            if (px[i + c] > hi[c]) hi[c] = px[i + c]
          }
        const spread = Math.max(...hi.map((h, c) => h - lo[c]))
        const bgra = format.startsWith("bgra")
        const [r, g, b] = bgra ? [px[2], px[1], px[0]] : [px[0], px[1], px[2]]
        return { flat: spread <= 3, r, g, b, a: px[3] }
      }
      try {
        await new Promise((res) => setTimeout(res, 350))
        if (destroyed) return
        const a = await sample()
        if (!a.flat) return onStatus({ ok: true, backend: "webgpu" })
        await new Promise((res) => setTimeout(res, 1000))
        if (destroyed) return
        const b = await sample()
        if (!b.flat) return onStatus({ ok: true, backend: "webgpu" })
        const what = b.a === 0 ? "nothing (alpha 0 on every pixel)" : b.r + b.g + b.b === 0 ? "solid black on every pixel" : `one flat color, rgb(${b.r}, ${b.g}, ${b.b}), on every pixel`
        destroyed = true
        cancelAnimationFrame(raf)
        onStatus({ ok: false, backend: "webgpu", message: `the shader runs but draws ${what}, a second apart: frag's result doesn't depend on uv or u.time (check for NaN from a divide by zero or sqrt/pow of a negative, and that alpha is 1.0)` })
      } catch {
        onStatus({ ok: true, backend: "webgpu" })
      } finally {
        tex.destroy()
        buf.destroy()
        pbuf.destroy()
      }
    }
    frame()
  })()

  return {
    setState() {
      // values are read live from the store every frame
    },
    destroy() {
      destroyed = true
      cancelAnimationFrame(raf)
      io.disconnect()
      host.removeEventListener("pointermove", onMove)
    },
  }
}
