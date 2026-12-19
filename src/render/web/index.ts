// The web backend: the core plus every component, behavior and escape module (each registers itself).
import "./components/layout"
import "./components/controls"
import "./components/overlays-base"
import "./escapes/components"
import "./traits/group"
import "./traits/base"
import "./families"

export { WebRenderer, type AgentEvent, type EscapeError, type EscapeState, type FeedFrame, type RendererHooks, type WidgetMeta } from "./core/renderer"
export { registeredComponents, registeredPropWrappers, registeredTraits } from "./core/registry"
