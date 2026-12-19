// The harness and the examples (harness.html, examples/*): the dev server the checks and the bench drive.
// The site is its own app, in site/ (TanStack Start).
import { defineConfig } from "vite"

export default defineConfig({
  build: {
    rollupOptions: { input: { harness: "harness.html" } },
    target: "es2022",
    chunkSizeWarningLimit: 2000,
  },
  worker: { format: "es" },
  server: { host: "127.0.0.1", port: 5179, proxy: { "/api": process.env.JOT_API ?? "http://127.0.0.1:4797" } },
})
