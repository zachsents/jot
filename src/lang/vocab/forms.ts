// Forms: every text, number, choice, date, color, file and image control, and the field that labels,
// describes and validates one. Each is a @ui-sdk/web element (named in `sdk`); the prototype's controls
// (input checkbox switch slider select segmented rating toggle) are drawn by components/controls.ts and
// get their full entries here.

import type { ComponentDef } from "./core"
import { defineComponents } from "./core"

type P = NonNullable<ComponentDef["platforms"]>

/** web is always the UI SDK element; gpui is ui-sdk-gpui's port of it; SwiftUI is what it maps to. */
const on = (sdk: string, swiftui: P["swiftui"], gpui?: P["gpui"]): P => ({
  web: ["native", `@ui-sdk/web ui-${sdk}`],
  ...(gpui ? { gpui } : {}),
  swiftui,
})

defineComponents("forms", {
  // ---------------------------------------------------------------- the prototype's controls, described
  input: {
    sdk: "input",
    a2ui: "TextField",
    basic: true,
    state: "string",
    parts: ["icon"],
    platforms: on("input", ["native", "TextField; `kind:email` sets .keyboardType(.emailAddress) and .textContentType(.emailAddress)"]),
    doc: "a one-line text field; `kind:email|url|tel|search`, `placeholder:`, `icon:`, `required` (validated inside a `field`); Enter fires its events: `input #email kind:email placeholder:\"you@example.com\" required`",
  },
  checkbox: {
    sdk: "checkbox",
    a2ui: "CheckBox",
    basic: true,
    state: "boolean",
    parts: ["indicator"],
    platforms: on("checkbox", ["degraded", "Toggle(.checkbox) on macOS; iOS has no checkbox style, so a Toggle with a checkmark button style"]),
    doc: "a checkbox with its label and an optional description; `^field` binds it to a row: `checkbox #terms \"I agree to the terms\" \"Required to continue\"`",
  },
  switch: {
    sdk: "switch",
    state: "boolean",
    parts: ["thumb"],
    platforms: on("switch", ["native", "Toggle (the switch style)"]),
    doc: "an on/off switch beside its label: `switch #wifi \"Wi-Fi\" =on`",
  },
  slider: {
    sdk: "slider",
    a2ui: "Slider",
    basic: true,
    state: "number",
    parts: ["track", "thumb", "value"],
    platforms: on("slider", ["native", "Slider(value:in:step:)"]),
    doc: "a slider over a range with its value shown; `step:` `unit:`: `slider #nights 1..14 =5 \"Nights\"`",
  },
  select: {
    sdk: "select",
    state: "string",
    parts: ["trigger", "popup", "item"],
    platforms: on("select", ["native", "Picker(.menu)"]),
    doc: "a select from options, children `item`s or a bound `@collection`; `multiple`, `placeholder:`, `> popup :above`: `select #room \"Room\" single | double | suite`",
  },
  segmented: {
    sdk: "segmented-control",
    state: "string",
    parts: ["item", "indicator"],
    platforms: on("segmented-control", ["native", "Picker(.segmented)"]),
    doc: "a segmented control; tone names as options draw swatches: `segmented #sort price | rating | distance`",
  },
  rating: {
    sdk: "rating",
    state: "number",
    parts: ["star"],
    platforms: on("rating", ["degraded", "no rating control: an HStack of star Buttons with .accessibilityAdjustableAction"]),
    doc: "stars; `max:` (5), `readonly`, or a value expression to show one: `rating #stars =4`",
  },
  toggle: {
    sdk: "toggle",
    state: "boolean",
    platforms: on("toggle", ["native", "Toggle(.button)"]),
    doc: "a button that stays pressed; `icon:` for an icon-only one: `toggle #pin \"Pin\" icon:star`",
  },

  // ---------------------------------------------------------------- text
  textarea: {
    sdk: "textarea",
    a2ui: "TextField",
    basic: true,
    state: "string",
    platforms: on("textarea", ["native", "TextField(axis: .vertical) grows with its text (TextEditor when `rows:` is fixed)"]),
    doc: "multi-line text that grows as you type (auto-resize); `placeholder:`, `rows:`, `max:` adds a character count, `required`; Cmd/Ctrl+Enter fires its events: `textarea #bio \"Bio\" placeholder:\"A line about you\" max:280`",
  },
  password: {
    sdk: "password-input",
    a2ui: "TextField",
    basic: true,
    state: "string",
    parts: ["toggle"],
    platforms: on("password-input", ["degraded", "SecureField; the show/hide toggle swaps it for a TextField (SwiftUI has no reveal state on SecureField)"]),
    doc: "a password field with a show/hide toggle; `new` asks password managers for a new password, `required`, `min:` a minimum length; Enter fires its events: `password #pw \"Password\" new required`",
  },
  number: {
    sdk: "number-input",
    state: "number",
    parts: ["decrement", "increment", "scrub"],
    platforms: on("number-input", ["degraded", "TextField(value:format:) beside a Stepper; no scrub gesture (a DragGesture on the label can add one)"]),
    doc: "a number field with − and + buttons, arrow keys and a drag-to-scrub label; a range clamps it, `step:`, `unit:`: `number #qty \"Quantity\" 0..99 =1 step:1`",
  },
  otp: {
    sdk: "otp-input",
    state: "string",
    parts: ["slot"],
    platforms: on("otp-input", ["degraded", "no OTP control: one TextField with .textContentType(.oneTimeCode) drawn as boxes; autofill from Messages still works"]),
    doc: "a one-time code in boxes; `length:` (6), `letters` or `alphanumeric`; filling every box fires its events: `otp #code length:6 !verify`",
  },
  tokens: {
    sdk: "token-input",
    state: "order",
    parts: ["token"],
    platforms: on("token-input", ["degraded", "no token field on iOS (macOS has NSTokenField via NSViewRepresentable): chips in a flow layout before a TextField"]),
    doc: "tag entry: type and press Enter or a comma to add a tag, Backspace or × removes one; its value is a list; options are the starting tags: `tokens #tags \"Tags\" design | research`",
  },

  // ---------------------------------------------------------------- files, color, images
  file: {
    sdk: "file-input",
    parts: ["dropzone", "trigger", "list", "item"],
    platforms: on("file-input", ["degraded", "fileImporter(isPresented:allowedContentTypes:) behind a button, and dropDestination on iPad and Mac; iPhone has no drop zone"]),
    doc: "files from a drop zone, a paste or the picker, listed with remove buttons; `accept:\"image/*,.pdf\"`, `multiple`, `max:` files, `size:` max bytes; its value is a list of { name size type }: `file #docs \"Attachments\" accept:\".pdf,image/*\" multiple`",
  },
  color: {
    sdk: "color-picker",
    state: "string",
    parts: ["area", "hue", "swatch", "input"],
    platforms: on("color-picker", ["degraded", "ColorPicker opens the system color panel; no inline area, hue slider or preset row"]),
    doc: "a color picker: a saturation/brightness area, a hue slider, a hex input and presets (options, else a house palette); its value is hex: `color #brand \"Brand\" =\"#3a63f0\"`",
  },
  cropper: {
    sdk: "image-cropper",
    parts: ["viewport", "selection", "handle", "zoom"],
    platforms: on("image-cropper", ["degraded", "no cropper view: the image under a draggable, resizable overlay built from gestures; keyboard nudging needs focusable() + onKeyPress"]),
    doc: "crop an image: drag or arrow-key the selection, resize from its handles, zoom, rotate and flip; `src:`, `aspect:1`, `circle`, `frame` (pan the image under a fixed frame); its value is the crop { x y width height rotation flipX flipY }: `cropper #crop src:\"https://…/photo.jpg\" aspect:1 circle`",
  },

  // ---------------------------------------------------------------- labelling and grouping
  field: {
    sdk: "field",
    parts: ["label", "description", "error"],
    platforms: on("field", ["degraded", "LabeledContent in a Form, with the message as a Text below; no native constraint validation, so `required`/`kind:email` checks run in Swift"]),
    doc: "labels, describes and validates the control inside it: errors show after a submit attempt or when you leave a filled field, from the browser's checks (`required`, `kind:email`) or from `error:\"…\"` / `error:#id`; a `?submit`/`!submit` button waits until every field is valid: `field \"Email\" \"We never share it\"` with `input #email kind:email required` inside",
  },
  fieldset: {
    sdk: "field-set",
    a2ui: "FieldSet",
    parts: ["legend", "description"],
    platforms: on("field-set", ["native", "Form Section with a header and footer"]),
    doc: "groups fields under a legend and an optional description; `disabled:` disables every control in it: `fieldset \"Shipping\" \"Where we send your order\"` with `field`s inside",
  },
  label: {
    sdk: "label",
    platforms: on("label", ["native", "Text, or the title of a LabeledContent"]),
    doc: "a form label; `for:#id` names that control and a press on it reaches it: `label \"Plan\" for:#plan`",
  },

  // ---------------------------------------------------------------- choices
  radio: {
    sdk: "radio-group",
    a2ui: "ChoicePicker",
    basic: true,
    state: "string",
    parts: ["radio", "indicator"],
    platforms: on("radio-group", ["degraded", "Picker(.radioGroup) on macOS; iOS has no radio style, so Picker(.inline) in a Form"]),
    doc: "one of several options, arrows move and check; options, or children `item \"Label\" \"description\" value:x`; `row` lays them out in a line: `radio #size \"Size\" s | m | l`",
  },
  checks: {
    sdk: "checkbox-group",
    a2ui: "ChoicePicker",
    basic: true,
    state: "order",
    parts: ["checkbox", "indicator"],
    platforms: on("checkbox-group", ["degraded", "a ForEach of Toggle(.checkbox) on macOS, of checkmark rows on iOS"]),
    doc: "several of several options; its value is the list checked, in option order; `=a` or `=\"a,b\"` checks some at first, `row` lays them out in a line: `checks #days mon | tue | wed`",
  },
  toggles: {
    sdk: "toggle-group",
    state: "order",
    parts: ["item"],
    platforms: on("toggle-group", ["degraded", "an HStack of Toggle(.button)s sharing one value; no single tab stop or arrow keys"]),
    doc: "a row of toggle buttons with one tab stop; an option that names an icon draws it (named by its tooltip); one pressed (its value) or `multiple` (a list): `toggles #fmt bold | italic | underline multiple`",
  },

  // ---------------------------------------------------------------- dates and times
  date: {
    sdk: "date-picker",
    a2ui: "DateTimeInput",
    basic: true,
    state: "string",
    parts: ["input", "trigger", "popup", "day"],
    platforms: on("date-picker", ["native", "DatePicker(.compact); `range` has no native control, so two compact pickers"]),
    doc: "type a date or pick it from a calendar popup; `min:` `max:` (ISO dates), `range` for a start and end (a list), `> popup :above`; its value is an ISO date: `date #due \"Due\" =2026-12-24`",
  },
  dateinput: {
    sdk: "date-input",
    a2ui: "DateInput",
    state: "string",
    parts: ["segment"],
    platforms: on("date-input", ["degraded", "DatePicker(.field) on macOS; iOS has no segmented typing, so DatePicker(.compact)"]),
    doc: "a date typed one segment at a time in the locale's order; `time` (or `granularity:minute`) adds the time; its value is ISO: `dateinput #birthday \"Birthday\"`",
  },
  time: {
    sdk: "time-input",
    a2ui: "TimeInput",
    state: "string",
    parts: ["segment"],
    platforms: on("time-input", ["native", "DatePicker(displayedComponents: .hourAndMinute)"]),
    doc: "a time typed one segment at a time on the locale's clock; `cycle:24`, `seconds`; its value is 24-hour `HH:MM`: `time #at \"Starts at\" =09:30`",
  },
  calendar: {
    sdk: "calendar",
    state: "string",
    parts: ["day", "heading"],
    platforms: on("calendar", ["degraded", "DatePicker(.graphical) for one date, MultiDatePicker for `mode:multiple`; a range has no native control (custom grid)"]),
    doc: "a month grid; `mode:range` (a [start, end] list) or `mode:multiple` (a list), `months:2`, `min:` `max:`: `calendar #stay mode:range months:2`",
  },
})
