import { createRouter } from "@tanstack/react-router"
import { setReady } from "./lib/ready"
import { routeTree } from "./routeTree.gen"

export function getRouter() {
  const router = createRouter({ routeTree, scrollRestoration: true, defaultPreload: "intent" })
  // a page says it's drawn again once the next one is
  router.subscribe("onBeforeNavigate", (e) => {
    if (e.pathChanged) setReady(false)
  })
  return router
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
