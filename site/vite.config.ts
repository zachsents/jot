// The Jot site: TanStack Start, every route prerendered to static HTML at build (site/dist/client), the
// compiler and renderer imported from the repo as libraries. The /api functions are Vercel's (api/*.js).
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import react from "@vitejs/plugin-react"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"

const repo = fileURLToPath(new URL("..", import.meta.url))

export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: 3000,
    // the routes import the compiler, renderer, examples, docs and bench results from the repo
    fs: { allow: [repo] },
    proxy: { "/api": process.env.JOT_API ?? "http://127.0.0.1:4797" },
  },
  build: { target: "es2022", chunkSizeWarningLimit: 2000 },
  worker: { format: "es" },
  plugins: [
    tanstackStart({
      prerender: { enabled: true, crawlLinks: true, failOnError: true },
      // the host serves 404.html for a path with no page; the catch-all route ($.tsx) draws it
      pages: [{ path: "/404", prerender: { enabled: true, outputPath: "/404.html" }, sitemap: { exclude: true } }],
      sitemap: { enabled: true, host: "https://jotui.sents.dev" },
    }),
    react(),
  ],
})
