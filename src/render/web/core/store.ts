// The widget state store: one flat map of #ids and @collections, batched per microtask.
export class Store {
  values: Record<string, unknown> = {}
  private listeners = new Set<(changed: Set<string>) => void>()
  private pending = new Set<string>()
  private scheduled = false
  get(id: string) {
    return this.values[id]
  }
  set(id: string, v: unknown) {
    if (Object.is(this.values[id], v)) return
    this.values[id] = v
    this.pending.add(id)
    if (!this.scheduled) {
      this.scheduled = true
      queueMicrotask(() => {
        this.scheduled = false
        const changed = this.pending
        this.pending = new Set()
        this.listeners.forEach((l) => l(changed))
      })
    }
  }
  /** ids changed since the listeners last heard (they hear on the next microtask) */
  pendingIds(): ReadonlySet<string> {
    return this.pending
  }
  subscribe(fn: (changed: Set<string>) => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
}

