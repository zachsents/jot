# Host theming

An MCP Apps host tells its views how it looks: `theme` (`light` or `dark`) and `styles` in the host context, in its `ui/initialize` reply and again in `ui/notifications/host-context-changed` whenever it changes ([the spec](https://github.com/modelcontextprotocol/ext-apps), [Claude's guide](https://claude.com/docs/connectors/building/mcp-apps/transparent-theming)). `styles.variables` are standard CSS variables (`--color-background-*`, `--color-text-*`, `--color-border-*`, `--color-ring-*`, `--font-*`, `--border-radius-*`, `--border-width-*`, `--shadow-*`); `styles.css.fonts` is `@font-face` CSS.

Jot widgets take the host's look from them, and keep Jot's own wherever a host gives none.

## How it works

- **The view** (`src/mcp/view.ts`) applies the host context on connect and on every change: `applyDocumentTheme(theme)` (sets `<html data-theme>` and `color-scheme`), `applyHostStyleVariables(variables)` (puts them on `:root`) and `applyHostFonts(fonts)`. Its page is transparent with `<meta name="color-scheme" content="light dark">`, so it sits on the chat's own background.
- **The tokens** (`src/render/web/styles/base.css`): each house token is defined as the host's variable with today's value as the fallback, in light and in dark, for example `--fg: var(--color-text-primary, #18181a)`. Components only ever use the house tokens, so none of them changed. With no host variables, every token is exactly what it was.
- **Anywhere else**: put the variables on an element with class `jot-host` and the tokens are worked out again there, for everything inside it. The gallery's host theme switcher ([jotui.sents.dev/gallery](https://jotui.sents.dev/gallery), `site/src/lib/host-themes.ts`) does this.
- **For the record**, the view reports what its host sent to the app-only tool `view_context`, which prints it to the server's stderr (`jot host context {…}`) and appends it to `$JOT_CONTEXT_LOG` when that's set.

## Which token takes which variable

| Jot token | Host variable | Notes |
|---|---|---|
| `--sans`, `--mono` | `--font-sans`, `--font-mono` | |
| `--bg` | `--color-background-tertiary` | the page behind cards (the MCP view itself stays transparent) |
| `--surface`, `--surface-2` | `--color-background-primary`, `--color-background-secondary` | |
| `--surface-3` | `--color-background-secondary` 6% toward `--color-text-primary` | no standard name for a stronger inset |
| `--line`, `--line-strong` | `--color-border-tertiary`, `--color-border-secondary` | |
| `--line-w` (new) | `--border-width-regular` | hairlines in base.css |
| `--fg`, `--fg-2`, `--fg-3` | `--color-text-primary`, `-secondary`, `-tertiary` | |
| `--c-<tone>` | `--color-border-<status>` | the mark: rings, meters, dots |
| `--c-<tone>-soft` | `--color-background-<status>` | |
| `--c-<tone>-ink` | `--color-text-<status>` | |
| `--c-<tone>-line` | `--color-border-<status>` 45% into `--color-background-<status>` | |
| `--c-<tone>-fill`, `-fill-ink` | `--color-text-<status>`, `--color-text-inverse` | a solid fill that carries text |
| tones → status | accent and info → `info`, positive → `success`, warning → `warning`, danger → `danger` | |
| `--c-neutral*` | `--color-text-secondary`, `--color-background-secondary`, `--color-text-primary`, `--color-border-secondary`; fill `--color-background-inverse` on `--color-text-inverse` | |
| `--c-muted*` | `--color-text-tertiary`, `--color-background-secondary`, `--color-border-tertiary`; fill `--color-text-tertiary` on `--color-text-inverse` | |
| `--btn-grad-a`, `--btn-grad-b` | `--color-background-primary`, a step toward `--color-text-primary` | |
| `--focus` | `--color-ring-primary` | |
| `--shadow-sm`, `--shadow-md`, `--shadow-lg` | the same names | a host's shadows replace Jot's as they are |
| corners in base.css | `--border-radius-xs` … `-xl`, `-full` | each keeps today's px as its fallback (2 to 5 px → xs, 6 to 7 → sm, 8 to 9 → md, 10 → lg, the card's 14 → xl) |

Not taken: the `--font-text-*` and `--font-heading-*` sizes and the `--font-weight-*` (Jot's type scale is its own), and the `-ghost` and `-disabled` colors. The component families' own stylesheets (`src/render/web/families/*.css`) still have fixed corners and 1px borders; they can take `var(--border-radius-*, <px>)` and `var(--line-w)` the same way.

## What each host sends

Recorded with `view_context` on a Mac mini, December 2026. The full record is [host-context/claude-desktop.json](host-context/claude-desktop.json).

**Claude Desktop, chat and the Code tab** (Claude 19.39161.4; `hostInfo` `{ name: "Claude", version: "1.0.0" }`). Both send the same thing, and light and dark send the same thing too, except `theme`:

- `theme`: `light` or `dark`, following the app's appearance. When it changes, `host-context-changed` carries only `{ theme }`: the variables don't need to change, because every color is written as `light-dark(light, dark)` and follows the document's `color-scheme`.
- `styles.variables`: all 76 standard variables, every one filled:
  - colors (40): `--color-background-*`, `--color-text-*` and `--color-border-*`, each in `primary secondary tertiary inverse ghost info danger success warning disabled`, and `--color-ring-*` in `primary secondary inverse info danger success warning`. Neutral greys: in light, backgrounds `#ffffff`, `#f3f3f3`, `#f9f9f9` and text `#151515`, `#383838`, `#6b6b6b`; in dark, backgrounds `#303030`, `#262626`, `#151515` and text `#f9f9f9`, `#c2c2c2`, `#a4a4a4`. Borders are the text color at 40%, 30% and 15%. Rings are 70% (neutral) and 50% (status).
  - `--font-sans`: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` (the system's sans, not Anthropic Sans); `--font-mono`: `"anthropic-mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace`.
  - `--font-weight-*` (400, 500, 600, 700); `--font-text-*-size` xs to lg (12, 14, 15, 18.75 px) and `--font-heading-*-size` xs to 3xl (12 to 33.75 px), each with a line height.
  - `--border-radius-*`: xs 4, sm 6, md 8, lg 10, xl 12, full 9999 px. `--border-width-regular`: 0.5px.
  - `--shadow-hairline`, `--shadow-sm`, `--shadow-md`, `--shadow-lg`: black at 5 to 10%, the same in both schemes.
- `styles.css.fonts`: 12 `@font-face` rules for `anthropic-sans` (weights 400 to 700, roman and italic) from `https://assets.claude.ai` (the view's CSP allows `https:`). No variable names that family, so it only matters to a view that asks for it.
- Also: `displayMode: "inline"`, `availableDisplayModes: ["inline", "fullscreen"]`, `platform: "desktop"`, `deviceCapabilities: { touch: false, hover: true }`, `safeAreaInsets` all 0, `locale`, `timeZone`, `userAgent`, `toolInfo` (the tool call it draws), and `openai/modelContext: null`.
- Not sent: `containerDimensions`.

Screenshots of the same widget (`card` with badges, a progress bar, a slider, a switch, an input and two buttons):

| | Light | Dark |
|---|---|---|
| Chat | ![Claude Desktop chat, light](media/mcp/theme-claude-chat-light.png) | ![Claude Desktop chat, dark](media/mcp/theme-claude-chat-dark.png) |
| Code tab | ![Claude Desktop Code tab, light](media/mcp/theme-claude-code-light.png) | ![Claude Desktop Code tab, dark](media/mcp/theme-claude-code-dark.png) |

**Switch** (the desktop app's McpApp host, `apps/desktop/src/widgets/page.rs`): `theme`, `displayMode`, `availableDisplayModes`, `locale`, `timeZone`, `platform: "web"` and `containerDimensions`; no `styles`. So a Jot view in Switch's web host has Jot's own look in Switch's light or dark until Switch sends its variables; [SWITCH.md](SWITCH.md) says which of Switch's design system each one is.

A host that sends nothing gets Jot's own look, light or dark from the system.
