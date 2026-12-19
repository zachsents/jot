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
  { id: "stays", title: "Stays", blurb: "a list that sorts, reorders and jumps by typing", source: stays, data: { stays: DATA.stays } },
  { id: "settings", title: "Settings", blurb: "switches, a select, before-hooks that wait for approval", source: settings, data: {} },
  { id: "todo", title: "To-do", blurb: "sortable list, typeahead, a dismissable panel, sandboxed logic", source: todo, data: { todos: DATA.todos } },
  { id: "print", title: "Print", blurb: "a live status card with a Vega-Lite chart", source: print, data: { temps: DATA.temps } },
  { id: "shader", title: "Shader", blurb: "a WGSL hero bound to sliders and the pointer", source: shader, data: {} },
  { id: "doodle", title: "Doodle", blurb: "a sandboxed canvas script, draw with the pointer", source: doodle, data: {} },
]
