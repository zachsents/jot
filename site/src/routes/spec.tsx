import { createFileRoute } from "@tanstack/react-router"
import spec from "../../../docs/SPEC.md?raw"
import { Doc } from "../components/doc"
import { seo } from "../lib/seo"

export const Route = createFileRoute("/spec")({
  head: () => seo({ title: "Spec · Jot", path: "/spec", description: "The Jot language: elements, traits, state, events, data, escapes, streaming. Everything an agent needs to write it." }),
  component: () => <Doc source={spec} file="SPEC.md" />,
})
