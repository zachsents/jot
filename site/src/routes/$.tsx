// Any path without a page. The build writes it to 404.html, which the host serves for those paths.
import { createFileRoute } from "@tanstack/react-router"
import { NotFound } from "../components/not-found"

export const Route = createFileRoute("/$")({
  head: () => ({ meta: [{ title: "Not found · Jot" }, { name: "robots", content: "noindex" }] }),
  component: NotFound,
})
