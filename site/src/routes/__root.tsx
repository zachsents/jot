// The document every page shares: head, the theme before first paint, header, footer.
/// <reference types="vite/client" />
import { HeadContent, Outlet, Scripts, createRootRoute, useLocation, useRouter } from "@tanstack/react-router"
import { Preferences } from "@ui-sdk/react/preferences"
import { useEffect, type ReactNode } from "react"
import { Header } from "../components/header"
import { ExtLink } from "../components/ui"
import { NotFound } from "../components/not-found"
import { REPO } from "../lib/format"
import { seo } from "../lib/seo"
import { theme } from "../lib/theme"
import { installHooks } from "../lib/hooks"
import layerCss from "@ui-sdk/core/layer.css?url"
import baseCss from "../../../src/render/web/styles/base.css?url"
import appCss from "../styles/app.css?url"

export const Route = createRootRoute({
  head: () => {
    const s = seo({ title: "Jot: a UI language for agents", path: "/" })
    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        { name: "color-scheme", content: "light dark" },
        ...s.meta,
      ],
      links: [
        { rel: "stylesheet", href: layerCss },
        { rel: "stylesheet", href: baseCss },
        { rel: "stylesheet", href: appCss },
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      ],
    }
  },
  shellComponent: Document,
  component: Shell,
  notFoundComponent: NotFound,
})

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        {/* two of a name: HeadContent would keep one */}
        <meta name="theme-color" content="#f4f4f1" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#0e0e10" media="(prefers-color-scheme: dark)" />
      </head>
      <body>
        <Preferences preferences={[theme]}>{children}</Preferences>
        <Scripts />
      </body>
    </html>
  )
}

function Shell() {
  const router = useRouter()
  const { pathname } = useLocation()
  useEffect(() => {
    // links from before the site had paths (#/bench, #/spec?h=…) land on the page they meant
    if (location.hash.startsWith("#/")) router.history.replace(location.hash.slice(1))
    installHooks(router)
  }, [router])
  useEffect(() => {
    // the renderer's widgets redraw what they computed from the theme's colors
    return theme.subscribe(() => dispatchEvent(new Event("jot-theme")))
  }, [])
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1} data-route={pathname === "/" ? "home" : pathname.slice(1)}>
        <Outlet />
      </main>
      <footer className="foot">
        <span>Jot uses the MIT license.</span>
        <ExtLink href={REPO}>GitHub</ExtLink>
        <ExtLink href="https://ui-sdk.dev">UI SDK</ExtLink>
        <ExtLink href="https://a2ui.org">A2UI</ExtLink>
      </footer>
    </>
  )
}
