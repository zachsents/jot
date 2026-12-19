// The site's own controls: UI SDK parts (React) dressed in the renderer's classes (jot-btn, jot-tooltip,
// jot-popup, jot-input), so a button on the site and a button in a widget are the same button.
import { Button, type ButtonProps } from "@ui-sdk/react/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip"
import type { ComponentProps, ReactElement, ReactNode } from "react"
import { ICON_PATHS } from "../../../src/render/web/icons"

// Site-only icons, in the renderer set's geometry (24px grid, 1.75 stroke, round caps).
const SITE_ICONS: Record<string, string> = {
  monitor: "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 21h8M12 17v4",
  "arrow-right": "M5 12h14M13 6l6 6-6 6",
  "panel-open": "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM15 3v18M10 9l-3 3 3 3",
  "panel-close": "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM15 3v18M7 9l3 3-3 3",
  alert: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 8v4M12 16h.01",
  wrench: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  inbox: "M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z",
  layers: "m12 2 10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  chart: "M3 3v18h18M7 16v-4M12 16V8M17 16v-7",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  home: "m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10",
}

export const hasIcon = (name: string) => name in SITE_ICONS || name in ICON_PATHS

/** An icon from the renderer's set (or the site's few extras), drawn the same way the renderer draws it. */
export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  const d = SITE_ICONS[name] ?? ICON_PATHS[name] ?? ICON_PATHS.sparkle
  return (
    <svg className={className ? `jot-icon ${className}` : "jot-icon"} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

type Variant = "solid" | "soft" | "ghost" | "outline"
type BtnOwn = { className?: string; variant?: Variant; tone?: "accent" | "danger" | "positive"; size?: "sm" | "lg"; icon?: boolean }

/** A button (or, with `render`, a link) in the renderer's button style. */
export function Btn({ variant, tone, size, icon, className, ...props }: Omit<ButtonProps, "className"> & BtnOwn) {
  return (
    <Button
      {...props}
      className={["jot-btn", icon && "jot-btn-icon", className].filter(Boolean).join(" ")}
      data-variant={variant}
      data-tone={tone}
      data-size={size}
    />
  )
}

/** An icon-only button. Every one gets a tooltip, which also names it. `as` swaps the button for another
 *  trigger (a menu's), which then takes the button style from the caller. */
export function IconBtn({ label, icon, iconSize, href, as, ...props }: Omit<ButtonProps, "children" | "className"> & Omit<BtnOwn, "icon"> & { label: string; icon: string; iconSize?: number; href?: string; as?: ReactElement }) {
  const size = iconSize ?? (props.size === "sm" ? 14 : 16)
  const trigger = as ?? <Btn {...props} icon aria-label={label} render={href ? <a href={href} target="_blank" rel="noopener noreferrer" /> : props.render} />
  return (
    <Tooltip type="label">
      <TooltipTrigger render={trigger}>
        <Icon name={icon} size={size} />
      </TooltipTrigger>
      <TooltipContent className="jot-tooltip">
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

/** A link off the site: always a new tab. */
export function ExtLink({ href, children, ...props }: ComponentProps<"a"> & { href: string; children: ReactNode }) {
  return (
    <a {...props} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}
