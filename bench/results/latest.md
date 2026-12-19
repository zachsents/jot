# Jot benchmark results

Measured 2026-12-19T10:40:22.062Z. Tokenizers: Claude tokenizer (claude-sonnet-5.5, Messages API usage.input_tokens) (primary), o200k_base (tiktoken) (cross-check).

The JSX/MDX baselines are hand-written (idiomatic React with a headless component library), so they're a fair guess at what a model writes, not a measurement of one. The A2UI column is the same widget as the A2UI v1.0 JSON Jot compiles to, which is what an agent writes for Switch today. The Intelligent UI column is OpenAI's ChatGPT format (Markdown + JSX primitives + JS), reconstructed from their article; bench/iui/FORMAT.md marks every rule as stated or guessed, and guesses lean toward fewer tokens. Host data is passed to every form the same way and never counted.

## Aggregate

| Tokenizer | Jot | JSX | Intelligent UI | A2UI JSON | Tree IR JSON | saved vs JSX | saved vs Intelligent UI | saved vs A2UI |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Claude | 7497 | 25703 | 9548 | 20210 | 17412 | **71%** | **21%** | **63%** |
| o200k | 5411 | 16841 | 6724 | 13187 | 10912 | **68%** | **20%** | **59%** |

## Scenarios

| Scenario | Jot | JSX | IUI | A2UI | vs JSX | vs IUI | vs A2UI | o200k Jot/JSX/IUI/A2UI | renders clean | behaviors |
|---|---:|---:|---:|---:|---:|---:|---:|---|---|---|
| App settings | 509 | 1686 | 638 | 1541 | 70% | 20% | 67% | 365/1115/451/998 | yes | 12/12 |
| Music player | 826 | 1714 | 874 | 1886 | 52% | 5% | 56% | 603/1145/614/1240 | yes | 13/13 |
| Team calendar | 281 | 1088 | 422 | 1032 | 74% | 33% | 73% | 215/725/322/686 | yes | 12/12 |
| Chat thread | 313 | 1087 | 391 | 951 | 71% | 20% | 67% | 227/682/279/615 | yes | 14/14 |
| Sign-up form | 436 | 1903 | 528 | 1126 | 77% | 17% | 61% | 308/1205/373/722 | yes | 13/13 |
| Product card | 382 | 1560 | 435 | 1108 | 76% | 12% | 66% | 272/1064/318/731 | yes | 14/14 |
| Checkout | 660 | 2310 | 818 | 2163 | 71% | 19% | 69% | 474/1527/567/1417 | yes | 11/11 |
| Todo list | 407 | 1686 | 494 | 1062 | 76% | 18% | 62% | 305/1062/363/695 | yes | 13/13 |
| Sales dashboard | 213 | 1541 | 461 | 705 | 86% | 54% | 70% | 155/989/333/466 | yes | 11/11 |
| Kanban board | 486 | 1542 | 424 | 1511 | 68% | -15% | 68% | 347/1011/307/967 | yes | 13/13 |
| File browser | 749 | 1739 | 763 | 1540 | 57% | 2% | 51% | 531/1126/523/997 | yes | 16/16 |
| Pricing plans | 475 | 1118 | 503 | 1691 | 58% | 6% | 72% | 339/726/350/1109 | yes | 12/12 |
| Onboarding stepper | 343 | 2731 | 674 | 1060 | 87% | 49% | 68% | 236/1850/475/660 | yes | 9/9 |
| Growth model | 1187 | 2116 | 1785 | 1891 | 44% | 34% | 37% | 869/1445/1212/1270 | yes | 11/11 |
| Orders table | 230 | 1882 | 338 | 943 | 88% | 32% | 76% | 165/1169/237/614 | yes | 14/14 |

## Stress tests

| Test | Passed | Time | Notes |
|---|---|---:|---|
| Adversarial and malformed input fails gracefully | 13/13 | 23.0s |  |
| Deeply nested tree (120 levels) | 5/5 | 1.3s |  |
| All escape hatches in one widget | 12/12 | 5.1s |  |
| Streaming: correct render at every token prefix | 2/2 | 7.1s |  |
| Every group behavior on one 200-row list | 45/45 | 17.2s | 11 group traits plus +hold and +announce on the rows, and a second list on the same board. With +multiselect stacked, Space selects (it doesn't pick up), so Space-carry reorder is driven on the second list and the big list reorders with Alt+Arrow and the pointer. |
| Large @data collections (2k list, 20k virtual list, 10k table) | 8/8 | 1.9s |  |
| Every gallery block on one screen | 6/6 | 3.5s |  |
| Live parts at scale: 60 status lines, 24 timers, 8 feeds at 4 fps, 3 models | 13/13 | 6.4s | The picture route is a stand-in that draws a new 160×90 JPEG for every call, so every poll is a frame to decode, show and revoke. Models load the site's demo files (/media). |

## Accessibility

164 of 164 pass: axe-core 4.14.1 (wcag2a, wcag2aa, wcag21a, wcag21aa) on every scenario and gallery block in light and dark, and a keyboard-only Tab sweep on each scenario (gallery blocks aren't swept).

| Component | Pass | Role | Keyboard | Notes |
|---|---|---|---|---|
| scenario/analytics | yes | gridcell, graphics-symbol, row, graphics-object, columnheader, rowgroup +5 | yes | light: clean; dark: clean; keyboard: 2 stops for 74 interactive |
| scenario/calendar | yes | gridcell, row, columnheader, button, spinbutton, listitem +8 | yes | light: clean; dark: clean; keyboard: 4 stops for 45 interactive |
| scenario/chat | yes | menuitem, button, listitem, list, textbox | yes | light: clean; dark: clean; keyboard: 11 stops for 11 interactive |
| scenario/checkout | yes | textbox, button, listitem, group, radio, radiogroup +1 | yes | light: clean; dark: clean; keyboard: 12 stops for 18 interactive |
| scenario/dashboard | yes | graphics-object, graphics-symbol, listitem, radio, img, graphics-document +2 | yes | light: clean; dark: clean; keyboard: 2 stops for 4 interactive |
| scenario/data-table | yes | gridcell, row, checkbox, columnheader, rowgroup, textbox +2 | yes | light: clean; dark: clean; keyboard: 3 stops for 60 interactive |
| scenario/file-browser | yes | treeitem, button, toolbar, dialog, textbox, tree +2 | yes | light: clean; dark: clean; keyboard: 2 stops for 10 interactive |
| scenario/kanban | yes | option, listbox, textbox | yes | light: clean; dark: clean; keyboard: 4 stops for 8 interactive |
| scenario/music-player | yes | option, button, group, slider, tooltip, listbox | yes | light: clean; dark: clean; keyboard: 6 stops for 9 interactive |
| scenario/onboarding | yes | group, button, listitem, option, checkbox, radio +6 | yes | light: clean; dark: clean; keyboard: 5 stops for 5 interactive |
| scenario/pricing | yes | button, region, switch | yes | light: clean; dark: clean; keyboard: 7 stops for 7 interactive |
| scenario/product-card | yes | option, radio, button, img, radiogroup, combobox +2 | yes | light: clean; dark: clean; keyboard: 5 stops for 9 interactive |
| scenario/settings | yes | option, button, switch, radio, combobox, radiogroup +2 | yes | light: clean; dark: clean; keyboard: 10 stops for 12 interactive |
| scenario/signup | yes | textbox, radio, button, tooltip, meter, radiogroup +1 | yes | light: clean; dark: clean; keyboard: 7 stops for 9 interactive |
| scenario/todo | yes | listitem, checkbox, radio, button, textbox, tooltip +2 | yes | light: clean; dark: clean; keyboard: 9 stops for 11 interactive |
| gallery/canvas/canvas-gauge | yes | img, group, slider | not swept | light: clean; dark: clean |
| gallery/canvas/canvas-clock | yes | img | not swept | light: clean; dark: clean |
| gallery/canvas/canvas-orbits | yes | img | not swept | light: clean; dark: clean |
| gallery/content/text | yes | link | not swept | light: clean; dark: clean |
| gallery/content/fmt | yes | group, slider, button | not swept | light: clean; dark: clean |
| gallery/content/html | yes | group, slider | not swept | light: clean; dark: clean |
| gallery/content/markdown | yes | checkbox, link, button, tooltip | not swept | light: clean; dark: clean |
| gallery/content/markdown-data | yes | link | not swept | light: clean; dark: clean |
| gallery/content/diff | yes | listitem, button, list | not swept | light: clean; dark: clean |
| gallery/content/diff-code | yes | listitem, list, button | not swept | light: clean; dark: clean |
| gallery/data/table | yes | gridcell, checkbox, row, columnheader, rowgroup, textbox +1 | not swept | light: clean; dark: clean |
| gallery/data/column | yes | gridcell, row, columnheader, rowgroup, grid | not swept | light: clean; dark: clean |
| gallery/data/bars | yes | graphics-object, graphics-symbol, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/lines | yes | graphics-object, graphics-symbol, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/area | yes | graphics-object, graphics-symbol, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/scatter | yes | graphics-symbol, graphics-object, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/donut | yes | graphics-symbol, graphics-object, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/histogram | yes | graphics-symbol, graphics-object, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/sparkline | yes | graphics-object, graphics-symbol, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/heatmap | yes | graphics-symbol, graphics-object, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/video | yes |  | not swept | light: clean; dark: clean |
| gallery/data/audio | yes | group, button, tooltip, slider | not swept | light: clean; dark: clean |
| gallery/data/empty | yes | status, button | not swept | light: clean; dark: clean |
| gallery/data/avatars | yes | group | not swept | light: clean; dark: clean |
| gallery/data/kv | yes |  | not swept | light: clean; dark: clean |
| gallery/data/lines-highlight | yes | graphics-symbol, radio, graphics-object, img, graphics-document, radiogroup | not swept | light: clean; dark: clean |
| gallery/data/kv-rows | yes |  | not swept | light: clean; dark: clean |
| gallery/data/lines-wide | yes | graphics-symbol, graphics-object, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/bars-horizontal | yes | graphics-object, graphics-symbol, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/data/area-cap | yes | graphics-symbol, graphics-object, img, graphics-document | not swept | light: clean; dark: clean |
| gallery/element-traits/dismissable | yes | button | not swept | light: clean; dark: clean |
| gallery/element-traits/trap | yes | button, dialog, textbox | not swept | light: clean; dark: clean |
| gallery/element-traits/float | yes | button, textbox | not swept | light: clean; dark: clean |
| gallery/element-traits/movable | yes |  | not swept | light: clean; dark: clean |
| gallery/element-traits/resizable | yes | button | not swept | light: clean; dark: clean |
| gallery/element-traits/hold | yes | button | not swept | light: clean; dark: clean |
| gallery/element-traits/repeat | yes | button, tooltip | not swept | light: clean; dark: clean |
| gallery/element-traits/pad | yes | slider | not swept | light: clean; dark: clean |
| gallery/element-traits/pan | yes |  | not swept | light: clean; dark: clean |
| gallery/element-traits/connect | yes |  | not swept | light: clean; dark: clean |
| gallery/element-traits/spans | yes | group, button | not swept | light: clean; dark: clean |
| gallery/element-traits/preview | yes | radio, radiogroup, button | not swept | light: clean; dark: clean |
| gallery/element-traits/drag | yes |  | not swept | light: clean; dark: clean |
| gallery/element-traits/fling | yes | button | not swept | light: clean; dark: clean |
| gallery/element-traits/shortcut | yes | textbox, button | not swept | light: clean; dark: clean |
| gallery/element-traits/history | yes | textbox | not swept | light: clean; dark: clean |
| gallery/element-traits/undo | yes | radio, switch, group, slider, radiogroup | not swept | light: clean; dark: clean |
| gallery/element-traits/persist | yes | radio, switch, radiogroup | not swept | light: clean; dark: clean |
| gallery/element-traits/announce | yes | button | not swept | light: clean; dark: clean |
| gallery/element-traits/findable | yes | button | not swept | light: clean; dark: clean |
| gallery/element-traits/collapse | yes | button | not swept | light: clean; dark: clean |
| gallery/element-traits/avoidkeyboard | yes | textbox, button, tooltip | not swept | light: clean; dark: clean |
| gallery/element-traits/spans-readonly | yes | listitem, list, group, slider | not swept | light: clean; dark: clean |
| gallery/forms/field | yes | textbox, button, tooltip | not swept | light: clean; dark: clean |
| gallery/forms/fieldset | yes | textbox | not swept | light: clean; dark: clean |
| gallery/forms/label | yes | switch | not swept | light: clean; dark: clean |
| gallery/forms/textarea | yes | textbox | not swept | light: clean; dark: clean |
| gallery/forms/password | yes | textbox, button, tooltip | not swept | light: clean; dark: clean |
| gallery/forms/number | yes | button, group, textbox | not swept | light: clean; dark: clean |
| gallery/forms/otp | yes | textbox | not swept | light: clean; dark: clean |
| gallery/forms/tokens | yes | textbox | not swept | light: clean; dark: clean |
| gallery/forms/file | yes | button, list | not swept | light: clean; dark: clean |
| gallery/forms/color | yes | option, slider, group, img, textbox, listbox | not swept | light: clean; dark: clean |
| gallery/forms/cropper | yes | slider, button, group | not swept | light: clean; dark: clean |
| gallery/forms/radio | yes | radio, radiogroup | not swept | light: clean; dark: clean |
| gallery/forms/radio-2 | yes | radio, radiogroup | not swept | light: clean; dark: clean |
| gallery/forms/checks | yes | checkbox, group | not swept | light: clean; dark: clean |
| gallery/forms/toggles | yes | button, tooltip, group | not swept | light: clean; dark: clean |
| gallery/forms/date | yes | gridcell, row, columnheader, button, rowgroup, textbox +2 | not swept | light: clean; dark: clean |
| gallery/forms/date-2 | yes | gridcell, row, columnheader, rowgroup, button, textbox +2 | not swept | light: clean; dark: clean |
| gallery/forms/dateinput | yes | spinbutton, group | not swept | light: clean; dark: clean |
| gallery/forms/time | yes | spinbutton, group | not swept | light: clean; dark: clean |
| gallery/forms/calendar | yes | gridcell, row, columnheader, rowgroup, button, grid +2 | not swept | light: clean; dark: clean |
| gallery/forms/slider-ticks | yes | group, slider | not swept | light: clean; dark: clean |
| gallery/forms/checks-strike | yes | checkbox, group | not swept | light: clean; dark: clean |
| gallery/forms/color-swatches | yes | option, group, listbox, img, textbox | not swept | light: clean; dark: clean |
| gallery/forms/focus | yes | button, textbox | not swept | light: clean; dark: clean |
| gallery/forms/href | yes | button, heading, tooltip | not swept | light: clean; dark: clean |
| gallery/group-traits/roving | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/typeahead | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/sortable | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/select | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/multiselect | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/grid | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/spatial | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/transfer | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/lasso | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/virtual | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/stick | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/wheel | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/swipe | yes | button, group, listitem, list | not swept | light: clean; dark: clean |
| gallery/group-traits/editable | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/recover | yes | listitem, button, tooltip, list | not swept | light: clean; dark: clean |
| gallery/group-traits/autoscroll | yes | option, listbox | not swept | light: clean; dark: clean |
| gallery/group-traits/all | yes | gridcell, button, row, grid | not swept | light: clean; dark: clean |
| gallery/lists/combobox | yes | option, group, combobox, button, status, listbox | not swept | light: clean; dark: clean |
| gallery/lists/combobox multiple | yes | option, button, toolbar, group, combobox, status +1 | not swept | light: clean; dark: clean |
| gallery/lists/autocomplete | yes | option, combobox, listbox | not swept | light: clean; dark: clean |
| gallery/lists/listbox | yes | option, group, listbox | not swept | light: clean; dark: clean |
| gallery/lists/command | yes | option, group, combobox, status, listbox | not swept | light: clean; dark: clean |
| gallery/lists/tree | yes | treeitem, tree, group | not swept | light: clean; dark: clean |
| gallery/lists/tree +sortable | yes | treeitem, group, tree | not swept | light: clean; dark: clean |
| gallery/lists/mention | yes | status, textbox, listbox | not swept | light: clean; dark: clean |
| gallery/lists/waterfall | yes | row, rowheader, gridcell, columnheader, treegrid | not swept | light: clean; dark: clean |
| gallery/lists/pagination | yes | listitem, button, navigation, list | not swept | light: clean; dark: clean |
| gallery/lists/timeline | yes | listitem, list | not swept | light: clean; dark: clean |
| gallery/lists/stepper | yes | button, group, listitem, textbox, radio, list +1 | not swept | light: clean; dark: clean |
| gallery/live/status | yes | img, timer, tooltip, link | not swept | light: clean; dark: clean |
| gallery/live/status-cells | yes | img, tooltip, timer | not swept | light: clean; dark: clean |
| gallery/live/mark | yes | img, tooltip | not swept | light: clean; dark: clean |
| gallery/live/timer | yes | timer | not swept | light: clean; dark: clean |
| gallery/live/progress-live | yes | timer, progressbar | not swept | light: clean; dark: clean |
| gallery/live/meter-segments | yes | img, meter | not swept | light: clean; dark: clean |
| gallery/live/feed | yes | img | not swept | light: clean; dark: clean |
| gallery/live/feed-resin | yes | img | not swept | light: clean; dark: clean |
| gallery/live/feed-interactive | yes | application | not swept | light: clean; dark: clean |
| gallery/live/feed-still | yes | img | not swept | light: clean; dark: clean |
| gallery/live/model | yes | img, status | not swept | light: clean; dark: clean |
| gallery/live/model-glb | yes | img, status | not swept | light: clean; dark: clean |
| gallery/live/model-finish | yes | img, status | not swept | light: clean; dark: clean |
| gallery/live/model-gltf | yes | img, status | not swept | light: clean; dark: clean |
| gallery/live/model-live | yes | group, slider, radio, img, status, checkbox +1 | not swept | light: clean; dark: clean |
| gallery/live/model-error | yes | img, status | not swept | light: clean; dark: clean |
| gallery/live/pick | yes | button | not swept | light: clean; dark: clean |
| gallery/live/pick-data | yes | button | not swept | light: clean; dark: clean |
| gallery/live/pick-inline | yes | button, tooltip | not swept | light: clean; dark: clean |
| gallery/live/swatch | yes | img, tooltip, listitem, list | not swept | light: clean; dark: clean |
| gallery/live/gallery | yes | button, group, slider | not swept | light: clean; dark: clean |
| gallery/live/widget | yes | group | not swept | light: clean; dark: clean |
| gallery/live/grid | yes |  | not swept | light: clean; dark: clean |
| gallery/live/slider-rows | yes | group, slider | not swept | light: clean; dark: clean |
| gallery/live/segmented-data | yes | radio, radiogroup | not swept | light: clean; dark: clean |
| gallery/live/icon-data | yes |  | not swept | light: clean; dark: clean |
| gallery/live/meta | yes | link | not swept | light: clean; dark: clean |
| gallery/overlays/dialog | yes | button, textbox, heading, paragraph, tooltip | not swept | light: clean; dark: clean |
| gallery/overlays/alert | yes | button, heading, paragraph | not swept | light: clean; dark: clean |
| gallery/overlays/drawer | yes | button, heading, paragraph, tooltip | not swept | light: clean; dark: clean |
| gallery/overlays/drawer-2 | yes | button, heading, paragraph, tooltip | not swept | light: clean; dark: clean |
| gallery/overlays/tooltip | yes | tooltip, button, textbox, group | not swept | light: clean; dark: clean |
| gallery/overlays/hovercard | yes | link | not swept | light: clean; dark: clean |
| gallery/overlays/toast | yes | button, switch | not swept | light: clean; dark: clean |
| gallery/overlays/accordion | yes | button, region | not swept | light: clean; dark: clean |
| gallery/overlays/collapsible | yes | button | not swept | light: clean; dark: clean |
| gallery/overlays/carousel | yes | tab, button, region, group, tablist | not swept | light: clean; dark: clean |
| gallery/overlays/nav | yes | link, listitem, button, navigation, list | not swept | light: clean; dark: clean |
| gallery/overlays/menubar | yes | menuitem, menuitemcheckbox, menubar, separator | not swept | light: clean; dark: clean |
| gallery/overlays/toolbar | yes | button, separator, tooltip, toolbar | not swept | light: clean; dark: clean |
| gallery/overlays/scroll | yes | region | not swept | light: clean; dark: clean |
| gallery/overlays/split | yes | separator | not swept | light: clean; dark: clean |

## Live runs (real Claude, self-repair)

| Run | Model | Outcome | Repair retries | Time |
|---|---|---|---:|---:|
| Deliberately broken widget (4 failing blocks), repaired by the model | anthropic/claude-sonnet-5.5 | repaired | 1 | 7.1s |
| "The most complex widget you can make" | anthropic/claude-opus-5.5 | clean | 0 | 50.4s |
| Settings panel | anthropic/claude-sonnet-5.5 | clean | 0 | 8.8s |
| Kanban board | anthropic/claude-sonnet-5.5 | clean | 0 | 10.6s |
| Shader hero | anthropic/claude-sonnet-5.5 | clean | 0 | 9.5s |
