// Host themes for the gallery's switcher: the MCP Apps standard variables a host sends in its host context
// (hostContext.styles.variables), as Jot's tokens take them (src/render/web/styles/base.css, docs/THEMING.md).
// Each value is light-dark(light, dark), so one set follows the page's light or dark. The gallery puts a theme's
// variables on the tiles' container (class jot-host), which works Jot's tokens out again there.

export type HostTheme = { id: string; label: string; note: string; vars: Record<string, string> }

/** a color for light and dark (light-dark() takes colors only: a shadow puts it on its color) */
const ld = (light: string, dark: string) => (light === dark ? light : `light-dark(${light}, ${dark})`)

/** Claude Desktop, chat and the Code tab: the variables it really sent (docs/THEMING.md), light and dark. */
const CLAUDE: Record<string, string> = {
  "--color-background-primary": ld("#ffffff", "#30302e"),
  "--color-background-secondary": ld("#f5f4ed", "#262624"),
  "--color-background-tertiary": ld("#faf9f5", "#141413"),
  "--color-background-inverse": ld("#141413", "#faf9f5"),
  "--color-background-info": ld("#d6e4f6", "#253e5f"),
  "--color-background-danger": ld("#f7ecec", "#602a28"),
  "--color-background-success": ld("#e9f1dc", "#1b4614"),
  "--color-background-warning": ld("#f6eedf", "#483a0f"),
  "--color-text-primary": ld("#141413", "#faf9f5"),
  "--color-text-secondary": ld("#3d3d3a", "#c2c0b6"),
  "--color-text-tertiary": ld("#73726c", "#9c9a92"),
  "--color-text-inverse": ld("#ffffff", "#141413"),
  "--color-text-info": ld("#3266ad", "#80aadd"),
  "--color-text-danger": ld("#7f2c28", "#ee8884"),
  "--color-text-success": ld("#265b19", "#7ab948"),
  "--color-text-warning": ld("#5a4815", "#d1a041"),
  "--color-border-primary": ld("rgb(31 30 29 / 0.4)", "rgb(222 220 209 / 0.4)"),
  "--color-border-secondary": ld("rgb(31 30 29 / 0.3)", "rgb(222 220 209 / 0.3)"),
  "--color-border-tertiary": ld("rgb(31 30 29 / 0.15)", "rgb(222 220 209 / 0.15)"),
  "--color-border-info": "#4682d5",
  "--color-border-danger": ld("#a73d39", "#cd5c58"),
  "--color-border-success": ld("#437426", "#599130"),
  "--color-border-warning": ld("#805c1f", "#a87829"),
  "--color-ring-primary": ld("rgb(20 20 19 / 0.7)", "rgb(250 249 245 / 0.7)"),
  // Anthropic Sans comes from Claude at runtime (styles.css.fonts); here, the system's sans stands in
  "--font-sans": '"Anthropic Sans", ui-sans-serif, -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
  "--font-mono": "ui-monospace, monospace",
  "--border-radius-xs": "4px",
  "--border-radius-sm": "6px",
  "--border-radius-md": "8px",
  "--border-radius-lg": "10px",
  "--border-radius-xl": "12px",
  "--border-radius-full": "9999px",
  "--border-width-regular": "0.5px",
  "--shadow-sm": "0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px -1px rgba(0, 0, 0, 0.1)",
  "--shadow-md": "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)",
  "--shadow-lg": "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -4px rgba(0, 0, 0, 0.1)",
}

/** Switch's design system (switch_ui's look.rs, default theme): one background, inks worked out from it at 7:1 and
 *  4.5:1, two lines and the section line between them, the hover wash, the green key and the lamps (each tone's
 *  ground is its lamp at 12% on the background, 18% in dark; its words, the lamp toward the ink to 4.5:1), corners
 *  of 2 to 6 px, no shadows. docs/SWITCH.md says which token takes which. */
const SWITCH: Record<string, string> = {
  "--color-background-primary": ld("#ffffff", "#0d0d0d"),
  "--color-background-secondary": ld("#ebebeb", "#1f1f1f"),
  "--color-background-tertiary": ld("#ffffff", "#0d0d0d"),
  "--color-background-inverse": ld("#0a0a0a", "#ededed"),
  "--color-background-info": ld("#e5effa", "#152334"),
  "--color-background-danger": ld("#fae5e4", "#311210"),
  "--color-background-success": ld("#e4f1ec", "#12241d"),
  "--color-background-warning": ld("#fff7e0", "#392d0b"),
  "--color-text-primary": ld("#0a0a0a", "#ededed"),
  "--color-text-secondary": ld("#585858", "#9c9c9c"),
  "--color-text-tertiary": ld("#767676", "#7d7d7d"),
  "--color-text-inverse": ld("#ffffff", "#0d0d0d"),
  "--color-text-info": ld("#266bbe", "#408be5"),
  "--color-text-danger": ld("#c8281e", "#da5950"),
  "--color-text-success": ld("#1c7b54", "#3a9771"),
  "--color-text-warning": ld("#8e6c05", "#ffc000"),
  "--color-border-primary": ld("#c8c8c8", "#2c2c2c"),
  "--color-border-secondary": ld("#d8d8d8", "#242424"),
  "--color-border-tertiary": ld("#e8e8e8", "#1c1c1c"),
  "--color-border-info": ld("#2a78d6", "#3987e5"),
  "--color-border-danger": "#d42a1f",
  "--color-border-success": ld("#1f8a5e", "#2a8f66"),
  "--color-border-warning": "#ffc000",
  "--color-ring-primary": ld("#1f8a5e", "#2a8f66"),
  "--font-sans": '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif',
  "--font-mono": 'ui-monospace, "SF Mono", Menlo, monospace',
  "--border-radius-xs": "2px",
  "--border-radius-sm": "4px",
  "--border-radius-md": "4px",
  "--border-radius-lg": "6px",
  "--border-radius-xl": "6px",
  "--border-radius-full": "9999px",
  "--border-width-regular": "1px",
  "--shadow-sm": "none",
  "--shadow-md": "none",
  "--shadow-lg": `0 8px 24px -8px ${ld("rgb(0 0 0 / 0.18)", "rgb(0 0 0 / 0.7)")}`,
}

/** A loud one of our own: hard black lines, no corners, offset shadows, candy colors. */
const POSTER: Record<string, string> = {
  "--color-background-primary": ld("#fffdf2", "#16121f"),
  "--color-background-secondary": ld("#fff0a8", "#2b2140"),
  "--color-background-tertiary": ld("#ff9ee5", "#3a0c48"),
  "--color-background-inverse": ld("#111111", "#fff0a8"),
  "--color-background-info": ld("#c9d8ff", "#1b2a66"),
  "--color-background-danger": ld("#ffc2d1", "#5c1027"),
  "--color-background-success": ld("#b8f5cf", "#0d4a2a"),
  "--color-background-warning": ld("#ffe08a", "#5a3d00"),
  "--color-text-primary": ld("#111111", "#fffdf2"),
  "--color-text-secondary": ld("#2b2b2b", "#e4dcf5"),
  "--color-text-tertiary": ld("#4a4a4a", "#c3b6dd"),
  "--color-text-inverse": ld("#ffffff", "#111111"),
  "--color-text-info": ld("#1d3fd6", "#9db4ff"),
  "--color-text-danger": ld("#c0103f", "#ff8fab"),
  "--color-text-success": ld("#086b35", "#6cf0a0"),
  "--color-text-warning": ld("#7a4a00", "#ffd04d"),
  "--color-border-primary": ld("#111111", "#fffdf2"),
  "--color-border-secondary": ld("#111111", "#fffdf2"),
  "--color-border-tertiary": ld("#111111", "#c3b6dd"),
  "--color-border-info": "#2f5bff",
  "--color-border-danger": "#ff2e63",
  "--color-border-success": "#00b35c",
  "--color-border-warning": "#ffb800",
  "--color-ring-primary": "#ff2e63",
  "--font-sans": '"Avenir Next", "Futura", "Trebuchet MS", ui-rounded, system-ui, sans-serif',
  "--font-mono": '"Courier New", ui-monospace, monospace',
  "--border-radius-xs": "0px",
  "--border-radius-sm": "0px",
  "--border-radius-md": "0px",
  "--border-radius-lg": "0px",
  "--border-radius-xl": "0px",
  "--border-radius-full": "9999px",
  "--border-width-regular": "2px",
  "--shadow-sm": `2px 2px 0 ${ld("#111111", "#ff2e63")}`,
  "--shadow-md": `4px 4px 0 ${ld("#111111", "#ff2e63")}`,
  "--shadow-lg": `6px 6px 0 ${ld("#111111", "#ff2e63")}`,
}

export const HOST_THEMES: HostTheme[] = [
  { id: "default", label: "Default", note: "Jot's own look: what a host that sends no variables gets.", vars: {} },
  { id: "claude", label: "Claude", note: "The variables Claude Desktop sends, in chat and the Code tab.", vars: CLAUDE },
  { id: "switch", label: "Switch", note: "Switch's design system: one background, three inks, two lines, the green key.", vars: SWITCH },
  { id: "poster", label: "Poster", note: "A loud one of our own: hard lines, no corners, offset shadows.", vars: POSTER },
]
