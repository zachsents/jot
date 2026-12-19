// The color scheme: system, light or dark, kept in localStorage and put on <html data-theme> before the first
// paint (Preferences writes it from the saved value). The renderer's tokens key on data-theme, so the site and
// every widget switch together. Not createColorScheme: that one writes data-color-scheme.
import { createLocalStorage, createPreference } from "@ui-sdk/core"

export const THEMES = ["system", "light", "dark"] as const
export type Theme = (typeof THEMES)[number]

export const theme = createPreference({
  values: THEMES,
  defaultValue: "system",
  attribute: "data-theme",
  global: true,
  storage: createLocalStorage("jot.theme"),
})
