import { createFileRoute } from "@tanstack/react-router"
import doc from "../../../docs/INTEGRATE.md?raw"
import { Doc } from "../components/doc"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/integrate")({
  head: () => seo({ title: "Integrate · Jot", path: "/integrate", description: "Use Jot in Claude or another MCP Apps host. Connect the compiler and renderer to your own system. Handle events, approvals and errors." }),
  component: () => <Doc source={doc} file="INTEGRATE.md" levels={[2, 3]} className="page-integrate" />,
})
