import { dayBefore } from "./dates"
import { keywordId } from "./identity"
import type { CatalogItem, IngestMode, NormalizedKeyword } from "./types"

export type MergeResult = {
  items: CatalogItem[]
  added: number
  updated: number
  removed: number
}

function toItem(
  row: NormalizedKeyword,
  id: string,
  snapshotDate: string,
  previous: CatalogItem | undefined,
): CatalogItem {
  const firstSeen = previous
    ? previous.first_seen_date
    : row.firstSeenDate
      ? row.firstSeenDate
      : row.sourceIsNew === false
        ? dayBefore(snapshotDate)
        : snapshotDate
  return {
    id,
    market_id: row.marketId,
    keyword: row.keyword,
    translation_zh: row.translationZh === undefined ? (previous?.translation_zh ?? null) : row.translationZh,
    monthly_search_volume: row.monthlySearchVolume,
    product_count: row.productCount,
    image_url: row.imageUrl === undefined ? (previous?.image_url ?? null) : row.imageUrl,
    amazon_de_search_url: row.amazonUrlProvided || !previous ? row.amazonDeSearchUrl : previous.amazon_de_search_url,
    rating: row.rating === undefined ? (previous?.rating ?? null) : row.rating,
    star_rating: row.starRating === undefined ? (previous?.star_rating ?? null) : row.starRating,
    supply_demand_ratio:
      row.supplyDemandRatio === undefined ? (previous?.supply_demand_ratio ?? null) : row.supplyDemandRatio,
    mid_price_eur: row.midPriceEur === undefined ? (previous?.mid_price_eur ?? null) : row.midPriceEur,
    monthly_purchases:
      row.monthlyPurchases === undefined ? (previous?.monthly_purchases ?? null) : row.monthlyPurchases,
    mom_growth: row.momGrowth === undefined ? (previous?.mom_growth ?? null) : row.momGrowth,
    yoy_growth: row.yoyGrowth === undefined ? (previous?.yoy_growth ?? null) : row.yoyGrowth,
    product_direction:
      row.productDirection === undefined ? (previous?.product_direction ?? null) : row.productDirection,
    first_seen_date: firstSeen,
    last_seen_date: snapshotDate,
    source_is_new: previous ? previous.source_is_new : row.sourceIsNew,
  }
}

export function mergeCatalog(
  existing: CatalogItem[],
  incoming: NormalizedKeyword[],
  snapshotDate: string,
  mode: IngestMode,
): MergeResult {
  const map = new Map(existing.map((item) => [item.id, item]))
  const seen = new Set<string>()
  let added = 0
  let updated = 0

  for (const row of incoming) {
    const id = keywordId(row.marketId, row.keyword)
    const previous = map.get(id)
    map.set(id, toItem(row, id, snapshotDate, previous))
    if (seen.has(id)) continue
    seen.add(id)
    if (previous) updated += 1
    else added += 1
  }

  let removed = 0
  if (mode === "replace") {
    for (const item of existing) {
      if (!seen.has(item.id)) {
        map.delete(item.id)
        removed += 1
      }
    }
  }

  const items = [...map.values()].sort((a, b) => {
    const byVolume = b.monthly_search_volume - a.monthly_search_volume
    if (byVolume !== 0) return byVolume
    return a.keyword.localeCompare(b.keyword, "de")
  })
  return { items, added, updated, removed }
}
