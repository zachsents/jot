// The harness and the examples (harness.html, examples/*): the dev server the checks and the bench drive.
// The site is its own app, in site/ (TanStack Start). The dev server also answers /media/* from site/public/media,
// as the site does, so a gallery block that loads a demo file (`model src:"/media/bracket.stl"`) finds it here too.
import { existsSync, readFileSync } from "node:fs"
import { join, normalize } from "node:path"
import { defineConfig, type Plugin } from "vite"

const MEDIA = join(import.meta.dirname, "site/public/media")
const TYPES: Record<string, string> = { stl: "model/stl", glb: "model/gltf-binary", gltf: "model/gltf+json", bin: "application/octet-stream" }

function siteMedia(): Plugin {
  return {
    name: "site-media",
    configureServer(server) {
      server.middlewares.use("/media", (req, res, next) => {
        const file = normalize(join(MEDIA, decodeURIComponent((req.url ?? "/").split("?")[0])))
        if (!file.startsWith(MEDIA + "/") || !existsSync(file)) return next()
        res.setHeader("Content-Type", TYPES[file.split(".").pop() ?? ""] ?? "application/octet-stream")
        res.end(readFileSync(file))
      })
    },
  }
}

export default defineConfig({
  plugins: [siteMedia()],
  build: {
    rollupOptions: { input: { harness: "harness.html" } },
    target: "es2022",
    chunkSizeWarningLimit: 2000,
  },
  worker: { format: "es" },
  server: { host: "127.0.0.1", port: 5179, proxy: { "/api": process.env.JOT_API ?? "http://127.0.0.1:4797" } },
})
