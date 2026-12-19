import { createFileRoute } from "@tanstack/react-router"
import { Why } from "../components/why"
import { useReady } from "../lib/ready"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/why")({
  head: () => seo({ title: "Why Jot", path: "/why" }),
  component: WhyPage,
})

function WhyPage() {
  useReady()
  return (
    <div className="page page-read">
      <Why standalone />
    </div>
  )
}
