import { defineConfig } from "vite"

export default defineConfig({
  build: {
    rollupOptions: { input: { main: "index.html", harness: "harness.html" } },
    target: "es2022",
    chunkSizeWarningLimit: 2000,
  },
  worker: { format: "es" },
  server: { host: "127.0.0.1", port: 5179, proxy: { "/api": process.env.JOT_API ?? "http://127.0.0.1:4797" } },
})
