// Copy a code block: a UI SDK primitive (definePrimitive, the way its docs build one), drawn as the
// renderer's ghost button with a tooltip that says what happened.
import { definePrimitive } from "@ui-sdk/core"
import { createParts } from "@ui-sdk/react/primitive"
import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { Icon } from "./ui"

type CopyOptions = { text?: string }
type CopyState = "idle" | "copied" | "failed"

const copyButton = definePrimitive({
  name: "copy-button",
  options: { text: "string" },
  state: (_: CopyOptions) => ({ status: "idle" as CopyState }),
  api: (context) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    context.onDestroy(() => clearTimeout(timer))
    return {
      async copy() {
        clearTimeout(timer)
        const { text = "" } = context.options()
        const ok = await navigator.clipboard?.writeText(text).then(
          () => true,
          () => false,
        )
        context.store.set({ status: ok ? "copied" : "failed" })
        timer = setTimeout(() => context.store.set({ status: "idle" }), ok ? 1600 : 4000)
      },
    }
  },
  slots: (slot) => ({
    root: slot<object, { status: CopyState }>({
      state: (state) => ({ status: state.status }),
      attrs: () => ({ type: "button" }),
      press: ({ api }) => void api.copy(),
    }),
  }),
})

const { Root: CopyRoot } = createParts(copyButton, { root: "button" })

const LABEL: Record<CopyState, string> = { idle: "Copy", copied: "Copied", failed: "Couldn't copy: select the text instead" }

export function CopyButton({ text }: { text: string }) {
  return (
    <CopyRoot
      text={text}
      render={(props, state) => (
        <Tooltip type="label">
          <TooltipTrigger render={<button {...props} className="jot-btn jot-btn-icon copy-btn" data-variant="ghost" data-size="sm" aria-label={LABEL[state.status]} />}>
            <Icon name={state.status === "copied" ? "check" : "copy"} size={14} />
          </TooltipTrigger>
          <TooltipContent className="jot-tooltip">
            {LABEL[state.status]}
          </TooltipContent>
        </Tooltip>
      )}
    />
  )
}
