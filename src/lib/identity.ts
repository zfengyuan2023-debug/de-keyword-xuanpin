export function displayKeyword(keyword: string): string {
  return keyword.trim().replace(/\s+/g, " ")
}

export function normalizeKeyword(keyword: string): string {
  return displayKeyword(keyword).toLocaleLowerCase("de-DE")
}

export function keywordId(marketId: number, keyword: string): string {
  return `${marketId}|${normalizeKeyword(keyword)}`
}

export function isKeywordId(value: string): boolean {
  return /^\d+\|.+/.test(value)
}

export function amazonDeSearchUrl(keyword: string, provided: unknown): string {
  if (typeof provided === "string") {
    const trimmed = provided.trim()
    try {
      const url = new URL(trimmed)
      const host = url.hostname.toLowerCase()
      if (
        url.protocol === "https:" &&
        (host === "www.amazon.de" || host === "amazon.de")
      ) {
        return trimmed
      }
    } catch {
      // Fall through to the canonical search URL.
    }
  }
  return `https://www.amazon.de/s?k=${encodeURIComponent(displayKeyword(keyword))}`
}

export function cleanImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || /^(null|none|n\/a|undefined|-)$/i.test(trimmed)) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol === "https:" || url.protocol === "http:") return trimmed
  } catch {
    return null
  }
  return null
}
