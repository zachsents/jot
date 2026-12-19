// The gallery's blocks once a page has loaded them (the gallery page imports them up front): an embedded block
// (`widget src:gallery/<name>`) then draws in the same frame as its tile, so the tile never grows as it lands.
// Other pages load them on their first embed.
export const loaded: { blocks?: () => { name: string; source: string }[] } = {}
