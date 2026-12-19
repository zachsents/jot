import { createFileRoute } from "@tanstack/react-router"
import doc from "../../../docs/INTEGRATE.md?raw"
import { Doc } from "../components/doc"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/integrate")({
  head: () => seo({ title: "Integrate · Jot", path: "/integrate", description: "Use Jot in Claude and other MCP Apps hosts, or support it in a system of your own: the compiler, the renderer, events, approvals and the error loop." }),
  component: () => <Doc source={doc} file="INTEGRATE.md" levels={[2, 3]} className="page-integrate" />,
})
