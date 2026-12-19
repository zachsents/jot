// The base group behaviors, each on the real @ui-sdk/core helper:
//   (focus)     createRovingFocus: every group has one Tab stop; arrows, Home and End move between items.
//   +roving     the same, said out loud (it's on by default in a group); `loop:false` stops at the ends.
//   +typeahead  createTypeahead + labelOf: type letters to jump to an item by its label.
//   +sortable   createReorder: drag to reorder, or Space to pick up, arrows to move, Space to drop, Escape to cancel.

import { createReorder, createRovingFocus, createTypeahead, isTypeaheadKey, labelOf } from "@ui-sdk/core"
import { registerGroupTrait } from "./group"

registerGroupTrait({
  name: "__focus",
  priority: 50,
  setup(g) {
    const roving = createRovingFocus(g.context, {
      slot: "item",
      key: "focused",
      orientation: () => {
        const o = g.orientation()
        return o === "grid" ? "both" : o
      },
      loop: () => g.opts().jot?.n.props.loop !== false,
    } as any) as any
    return {
      roving,
      focus: (key: string) => roving.focus(key),
      keydown(event: KeyboardEvent, el: HTMLElement) {
        if (g.has("grid")) return false
        return !!roving.keydown(event, el)
      },
      itemAttrs(state: any, part: any) {
        if (g.has("grid")) return {}
        return { tabindex: roving.tabIndex(state, part), "data-focused": state.focused === part.key ? "" : undefined }
      },
      itemBind(el: HTMLElement, part: any) {
        return roving.bind(el, part)
      },
      press(key: string) {
        if (!g.has("grid")) roving.focus(key)
      },
    }
  },
})

// +roving is the default focus model; registering it makes the name valid and documents it
registerGroupTrait({ name: "roving", priority: 49, setup: () => ({}) })

registerGroupTrait({
  name: "typeahead",
  priority: 10,
  setup(g) {
    const typeahead = createTypeahead() as any
    const jump = (event: KeyboardEvent, el: HTMLElement) => {
      if (event.key === " ") event.preventDefault()
      const items = g.focus.items()
      const index = typeahead(
        event.key,
        items.map((item) => labelOf(item.el)),
        items.findIndex((item) => item.el === el),
      )
      if (index !== -1) g.focus.focus(items[index].key)
      return true
    }
    return {
      typeahead,
      keydown(event: KeyboardEvent, el: HTMLElement) {
        // a query in progress owns Space, so "new y" can be typed
        if (event.key === " " && typeahead.active()) return jump(event, el)
        if (event.key !== " " && isTypeaheadKey(event)) return jump(event, el)
        return false
      },
    }
  },
})

registerGroupTrait({
  name: "sortable",
  priority: 20,
  setup(g) {
    const reorder = createReorder(g.context, {
      slot: "item",
      key: "value",
      draft: "moving",
      orientation: () => g.orientation(),
      label: (key: string) => g.labelOf(key),
      set: (value: string[], details: any) => g.change("value", value, details),
    } as any) as any
    return {
      reorder,
      keydown(event: KeyboardEvent, _el: HTMLElement, key: string) {
        if (!g.has("sortable")) return false
        return !!reorder.keydown(event, key)
      },
      pointerdown(event: PointerEvent, key: string) {
        if (!g.has("sortable")) return false
        reorder.pointerdown(event, key)
        return true
      },
      itemAttrs(state: any, part: any) {
        return {
          "data-moving": reorder.moving(state, part.key) ? "" : undefined,
          "data-dragging": reorder.dragging(state, part.key) ? "" : undefined,
        }
      },
      itemBind(el: HTMLElement, part: any) {
        return reorder.bind(el, part)
      },
    }
  },
})
