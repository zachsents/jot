// Builds the MCP view and the local preview page as single self-contained HTML files (no network:
// MCP Apps hosts sandbox the view). Run once per entry: JOT_ENTRY=view|preview.
import { defineConfig, type Plugin } from "vite"
import { resolve } from "node:path"

const entry = process.env.JOT_ENTRY ?? "view"
const root = resolve(import.meta.dirname, "..")

/** Workers become inline blobs, and the page's script and CSS go inside the HTML. */
function singleFile(): Plugin {
  return {
    name: "jot-single-file",
    enforce: "pre",
    transform(code, id) {
      if (!/\.ts$/.test(id) || !code.includes("?worker\"")) return
      return code.replaceAll('?worker"', '?worker&inline"')
    },
    generateBundle: { order: "post", handler(_, bundle) {
      const html = Object.values(bundle).find((b) => b.type === "asset" && b.fileName.endsWith(".html"))
      if (!html || html.type !== "asset") return
      let out = String(html.source)
      for (const [name, b] of Object.entries(bundle)) {
        if (b.type === "chunk" && b.isEntry) {
          const code = b.code.replace(/<\/script/gi, "<\\/script")
          out = out.replace(new RegExp(`<script[^>]*src="[^"]*${b.fileName.split("/").pop()}"[^>]*></script>`), () => `<script type="module">${code}</script>`)
          delete bundle[name]
        } else if (b.type === "asset" && b.fileName.endsWith(".css")) {
          out = out.replace(new RegExp(`<link[^>]*href="[^"]*${b.fileName.split("/").pop()}"[^>]*>`), () => `<style>${String(b.source)}</style>`)
          delete bundle[name]
        }
      }
      html.source = out
    } },
  }
}

export default defineConfig({
  root,
  base: "./",
  publicDir: false,
  plugins: [singleFile()],
  worker: { format: "es" },
  build: {
    outDir: resolve(root, "mcp/dist"),
    emptyOutDir: false,
    target: "es2022",
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 5000,
    modulePreload: false,
    rollupOptions: {
      input: resolve(root, `mcp/${entry}.html`),
      output: { codeSplitting: false } as any,
    },
  },
})
