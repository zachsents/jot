// A doc from docs/, as a page: a table of contents beside it, code blocks with a copy button. Links to
// other pages of the site go through the router; #anchors are plain anchors.
import { useRouter } from "@tanstack/react-router"
import { useEffect, useMemo, useState, type MouseEvent } from "react"
import { COMPILE_TIME_TIP, formatMs, timedCompile } from "../lib/compile-time"
import { REPO } from "../lib/format"
import { markdown } from "../lib/markdown"
import { useReady } from "../lib/ready"
import { CopyButton } from "./copy-button"
import { ExtLink, Icon } from "./ui"

export function Doc({ source, file, levels = [2], className }: { source: string; file: string; levels?: number[]; className?: string }) {
  const router = useRouter()
  const { blocks, headings } = useMemo(() => markdown(source), [source])
  const toc = headings.filter((h) => levels.includes(h.level))
  useReady()
  // each Jot example's compile time, measured here once the compiler (wasm) has loaded
  const [ms, setMs] = useState<Record<number, number>>({})
  useEffect(() => {
    if (!blocks.some((b) => b.kind !== "html" && b.jot)) return
    let gone = false
    void import("../../../src/lang/compile").then(async ({ init, compile }) => {
      await init()
      if (gone) return
      const t: Record<number, number> = {}
      blocks.forEach((b, i) => {
        if (b.kind !== "html" && b.jot) t[i] = timedCompile(compile, b.code, { final: true }).ms
      })
      setMs(t)
    })
    return () => {
      gone = true
    }
  }, [blocks])
  // a link to another page of the site, inside the doc's HTML: navigate without a reload
  const onClick = (e: MouseEvent) => {
    const a = (e.target as HTMLElement).closest("a")
    const href = a?.getAttribute("href")
    if (!a || !href?.startsWith("/") || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    void router.navigate({ href })
  }
  return (
    <div className={["page page-spec", className].filter(Boolean).join(" ")}>
      <nav className="spec-toc" aria-label="On this page">
        <div className="toc-title">On this page</div>
        {toc.map((h) => (
          <a key={h.id} href={`#${h.id}`} className={`toc-l${h.level}`}>
            {h.text}
          </a>
        ))}
        <ExtLink className="toc-src" href={`${REPO}/blob/main/docs/${file}`}>
          <Icon name="github" size={14} />
          <span>{file} on GitHub</span>
        </ExtLink>
      </nav>
      <article className="md" onClick={onClick}>
        {blocks.map((b, i) =>
          b.kind === "html" ? (
            <div key={i} className="md-run" dangerouslySetInnerHTML={{ __html: b.html }} />
          ) : (
            <div key={i} className="md-code">
              <div className="md-code-head">
                <span className="md-lang">{b.lang}</span>
                {b.jot ? (
                  <span className="md-ms" title={COMPILE_TIME_TIP}>
                    {ms[i] === undefined ? null : `compiled in ${formatMs(ms[i])}`}
                  </span>
                ) : null}
                <CopyButton text={b.code} />
              </div>
              <pre className={b.jot ? "code-block is-jot" : "code-block"} dangerouslySetInnerHTML={{ __html: b.html }} />
            </div>
          ),
        )}
      </article>
    </div>
  )
}
