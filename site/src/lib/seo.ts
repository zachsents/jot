// Each route's head: its title, description, canonical URL and the link-preview card.
import { SITE_URL } from "./format"

const DESCRIPTION = "Jot is a terse UI language agents write instead of HTML or JSX. It renders while it streams, gives agents UI SDK behaviors as stackable traits, and compiles to native widgets."

export function seo(o: { title: string; path: string; description?: string }) {
  const description = o.description ?? DESCRIPTION
  const url = `${SITE_URL}${o.path}`
  return {
    meta: [
      { title: o.title },
      { name: "description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Jot" },
      { property: "og:title", content: o.title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:image", content: `${SITE_URL}/og.png` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: o.title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: `${SITE_URL}/og.png` },
    ],
    links: [{ rel: "canonical", href: url }],
  }
}
