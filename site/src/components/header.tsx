// The site's header: the wordmark, the pages, the theme menu and GitHub.
import { usePreference } from "@ui-sdk/react/preferences"
import { Link, useLocation } from "@tanstack/react-router"
import { Menu, MenuContent, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@ui-sdk/react/menu"
import { NavigationMenu, NavigationMenuItem, NavigationMenuLink, NavigationMenuList } from "@ui-sdk/react/navigation-menu"
import { REPO } from "../lib/format"
import { theme, THEMES, type Theme } from "../lib/theme"
import { Btn, Icon, IconBtn } from "./ui"

export const PAGES = [
  { to: "/", label: "Overview" },
  { to: "/gallery", label: "Gallery" },
  { to: "/bench", label: "Bench" },
  { to: "/model", label: "Model" },
  { to: "/integrate", label: "Integrate" },
  { to: "/spec", label: "Spec" },
] as const

const THEME_ICON: Record<Theme, string> = { system: "monitor", light: "sun", dark: "moon" }
const THEME_LABEL: Record<Theme, string> = { system: "System", light: "Light", dark: "Dark" }

function ThemeMenu() {
  const { value } = usePreference(theme)
  const label = value === "system" ? "Theme: follows the system" : `Theme: ${value}`
  return (
    <Menu>
      <IconBtn label={label} icon={THEME_ICON[value]} as={<MenuTrigger render={<Btn icon aria-label={label} />} />} />
      <MenuContent className="jot-popup theme-menu" align="end" sideOffset={6}>
        <MenuRadioGroup value={value} onValueChange={(v) => theme.set(v as Theme)}>
          {THEMES.map((t) => (
            <MenuRadioItem key={t} value={t} className="menu-item">
              <Icon name={THEME_ICON[t]} size={15} />
              <span>{THEME_LABEL[t]}</span>
              <MenuItemIndicator className="menu-check">
                <Icon name="check" size={14} />
              </MenuItemIndicator>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  )
}

export function Header() {
  const { pathname } = useLocation()
  // /why is the overview's text on its own
  const current = (to: string) => (to === "/" ? pathname === "/" || pathname === "/why" : pathname === to || pathname.startsWith(`${to}/`))
  return (
    <header className="top">
      <Link className="brand" to="/" aria-label="Jot, home">
        <span className="wordmark" aria-hidden="true">
          jot<span className="wordmark-caret" />
        </span>
        <span className="tagline">you jot, it renders</span>
      </Link>
      <NavigationMenu className="nav" aria-label="Site">
        <NavigationMenuList className="nav-list">
          {PAGES.map((p) => (
            <NavigationMenuItem key={p.to} className="nav-item">
              <NavigationMenuLink className="nav-a" current={current(p.to)} render={<Link to={p.to} />}>
                {p.label}
              </NavigationMenuLink>
            </NavigationMenuItem>
          ))}
        </NavigationMenuList>
      </NavigationMenu>
      <div className="top-actions">
        <ThemeMenu />
        <IconBtn icon="github" label="Jot on GitHub" href={REPO} />
      </div>
    </header>
  )
}
