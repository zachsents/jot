import { defineConfig } from "vite"

export default defineConfig({
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2000,
  },
  worker: { format: "es" },
  server: { host: "127.0.0.1", port: 5179, proxy: { "/api": "http://127.0.0.1:4795" } },
})
