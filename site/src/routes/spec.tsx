import { createFileRoute } from "@tanstack/react-router"
import spec from "../../../docs/SPEC.md?raw"
import { Doc } from "../components/doc"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/spec")({
  head: () => seo({ title: "Spec · Jot", path: "/spec", description: "Use the Jot language reference to write widgets. It covers elements, traits, state, events, data, escapes and streaming." }),
  component: () => <Doc source={spec} file="SPEC.md" />,
})
