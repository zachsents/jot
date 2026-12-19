// The gallery: every component and behavior, one live tile per block of src/gallery/*.jot (lib/gallery.ts).
// A block that throws draws an error card in its tile; it never breaks the page.
import { createFileRoute, useHydrated } from "@tanstack/react-router"
import { InputGroup, Input } from "@ui-sdk/react/input"
import { Radio, RadioGroup } from "@ui-sdk/react/radio"
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control"
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import type { EscapeError } from "../../../src/render/web"
import { Tile } from "../components/tile"
import { Icon } from "../components/ui"
import { allBlocks, label, type Block } from "../lib/gallery"
import { HOST_THEMES } from "../lib/host-themes"
import { galleryState } from "../lib/hooks"
import { inline } from "../lib/markdown"
import { useReady } from "../lib/ready"
import { seo } from "../lib/seo"

const blocks = allBlocks()
const families = [...new Set(blocks.map((b) => b.family))]
const counts = new Map<string, number>()
for (const b of blocks) counts.set(b.family, (counts.get(b.family) ?? 0) + 1)

export const Route = createFileRoute("/gallery")({
  validateSearch: (s: Record<string, unknown>): { family?: string; host?: string } => ({
    ...(typeof s.family === "string" && families.includes(s.family) ? { family: s.family } : {}),
    ...(typeof s.host === "string" && HOST_THEMES.some((t) => t.id === s.host && t.id !== "default") ? { host: s.host } : {}),
  }),
  head: () => seo({ title: "Gallery · Jot", path: "/gallery", description: "Every Jot component and behavior, each one live: press, drag and type in them, and see what they send the agent." }),
  component: Gallery,
})

const GalleryTile = memo(function GalleryTile({ block, hidden, onDrawn, onEscapeError }: { block: Block; hidden: boolean; onDrawn: (b: Block, error?: string) => void; onEscapeError: (b: Block, e: EscapeError) => void }) {
  return (
    <Tile
      role="listitem"
      hidden={hidden}
      data-family={block.family}
      data-name={block.name}
      source={block.source}
      onDrawn={(error) => onDrawn(block, error)}
      onEscapeError={(e) => onEscapeError(block, e)}
      head={
        <>
          <div className="tile-title">
            <code className="tile-name">{block.name}</code>
            <span className="tile-fam">{label(block.family)}</span>
          </div>
          <p className="tile-cap" dangerouslySetInnerHTML={{ __html: inline(block.caption) }} />
        </>
      }
    />
  )
})

function Gallery() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  // the prerendered page is the whole gallery; the family in the URL applies once the page is live
  const hydrated = useHydrated()
  const family = hydrated ? (search.family ?? "all") : "all"
  // the host theme the tiles are drawn under: its variables on the tiles' container, which Jot's tokens take there
  const host = HOST_THEMES.find((t) => t.id === (hydrated ? search.host : undefined)) ?? HOST_THEMES[0]
  const [query, setQuery] = useState("")

  // every tile reports once, drawn or thrown; the page is ready when all have
  const left = useRef(blocks.length)
  const [done, setDone] = useState(blocks.length === 0)
  useEffect(() => {
    galleryState.blocks = blocks.length
    galleryState.tiles = blocks.length
    galleryState.rendered = 0
    galleryState.thrown = []
    galleryState.escapeErrors = []
  }, [])
  const onDrawn = useCallback((b: Block, error?: string) => {
    if (error) galleryState.thrown.push({ family: b.family, name: b.name, error })
    else galleryState.rendered++
    if (--left.current === 0) setDone(true)
  }, [])
  const onEscapeError = useCallback((b: Block, e: EscapeError) => {
    galleryState.escapeErrors.push({ family: b.family, name: b.name, message: e.message })
  }, [])
  useReady(done)

  const q = query.trim().toLowerCase()
  const shown = useMemo(() => {
    const ok = new Set<Block>()
    for (const b of blocks) if ((family === "all" || b.family === family) && (!q || `${b.name} ${b.caption} ${b.family} ${b.source}`.toLowerCase().includes(q))) ok.add(b)
    return ok
  }, [family, q])
  const famShown = new Map<string, number>()
  for (const b of shown) famShown.set(b.family, (famShown.get(b.family) ?? 0) + 1)

  const pick = (f: string) => navigate({ search: (s) => ({ ...s, family: f === "all" ? undefined : f }), replace: true, resetScroll: false })
  const pickHost = (h: string) => navigate({ search: (s) => ({ ...s, host: h === "default" ? undefined : h }), replace: true, resetScroll: false })

  return (
    <div className="page page-gallery" data-rendered={done ? "1" : undefined}>
      <header className="page-head">
        <div>
          <h1>Gallery</h1>
          <p className="lede">Every component and behavior, each one live. Press, drag and type in them; what a tile would send the agent shows under it.</p>
        </div>
        <div className="host-pick">
          <SegmentedControl className="seg host-seg" aria-label="Host theme" value={host.id} onValueChange={(v) => v && pickHost(v as string)}>
            <SegmentedControlIndicator className="seg-indicator" />
            {HOST_THEMES.map((t) => (
              <SegmentedControlItem key={t.id} className="seg-item" value={t.id}>
                {t.label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <p className="host-note">
            Host theme: <span>{host.note}</span>
          </p>
        </div>
      </header>
      <div className="toolbar">
        <RadioGroup className="chips-filter" aria-label="Family" value={family} onValueChange={(v) => v && pick(v)} loop={false}>
          {["all", ...families].map((f) => (
            <Radio key={f} value={f} className="fchip">
              <span>{f === "all" ? "All" : label(f)}</span>
              <span className="fchip-n">{f === "all" ? blocks.length : counts.get(f)}</span>
            </Radio>
          ))}
        </RadioGroup>
        <InputGroup className="search jot-input-wrap">
          <Icon name="search" size={15} />
          <Input className="jot-input" type="search" placeholder={`Search ${blocks.length} examples`} aria-label="Search the gallery" autoComplete="off" spellCheck={false} value={query} onValueChange={(v) => setQuery(v)} />
        </InputGroup>
        <span className="count" aria-live="polite">
          {blocks.length ? `${shown.size} of ${blocks.length}` : ""}
        </span>
      </div>
      <div className={host.vars["--color-background-primary"] ? "tiles jot-host" : "tiles"} role="list" data-host={host.id} style={host.vars as CSSProperties}>
        {blocks.map((b, i) => {
          const first = i === 0 || blocks[i - 1].family !== b.family
          const n = famShown.get(b.family) ?? 0
          const tile = <GalleryTile key={`${b.family}/${b.index}`} block={b} hidden={!shown.has(b)} onDrawn={onDrawn} onEscapeError={onEscapeError} />
          if (!first) return tile
          return [
            <div key={`h/${b.family}`} className="fam-head" data-family={b.family} role="presentation" hidden={!n || family !== "all"}>
              <h2>{label(b.family)}</h2>
              <span>{n}</span>
            </div>,
            tile,
          ]
        })}
      </div>
      <p className="empty gallery-empty" hidden={shown.size > 0}>
        {!blocks.length ? (
          <>
            No gallery files yet. Each family adds <code>src/gallery/&lt;family&gt;.jot</code>, and it shows up here.
          </>
        ) : (
          `Nothing matches “${query}”.`
        )}
      </p>
    </div>
  )
}
