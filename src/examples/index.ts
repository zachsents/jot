import stays from "./stays.ui?raw"
import settings from "./settings.ui?raw"
import todo from "./todo.ui?raw"
import print from "./print.ui?raw"
import shader from "./shader.ui?raw"
import doodle from "./doodle.ui?raw"
import { DATA } from "./data"

export interface Example {
  id: string
  title: string
  blurb: string
  source: string
  data: Record<string, unknown[]>
}

export const EXAMPLES: Example[] = [
  { id: "stays", title: "Stays", blurb: "Sort or reorder the list. Type to find a stay.", source: stays, data: { stays: DATA.stays } },
  { id: "settings", title: "Settings", blurb: "Try the switches and select. A before hook requires approval to erase data.", source: settings, data: {} },
  { id: "todo", title: "To-do", blurb: "This sortable list supports typeahead. The demo includes a dismissible panel and sandboxed logic.", source: todo, data: { todos: DATA.todos } },
  { id: "print", title: "Print", blurb: "The live status card includes a Vega-Lite chart.", source: print, data: { temps: DATA.temps } },
  { id: "shader", title: "Shader", blurb: "Use the sliders or pointer to control the main WGSL shader.", source: shader, data: {} },
  { id: "doodle", title: "Doodle", blurb: "Draw with the pointer. The canvas script runs in a sandbox.", source: doodle, data: {} },
]
