export type RatingGrade = "S" | "A" | "B"

export type DecisionValue = "do" | "skip"

export type CatalogItem = {
  id: string
  market_id: number
  keyword: string
  translation_zh: string | null
  monthly_search_volume: number
  product_count: number
  image_url: string | null
  amazon_de_search_url: string
  rating: RatingGrade | null
  star_rating: number | null
  supply_demand_ratio: number | null
  mid_price_eur: number | null
  monthly_purchases: number | null
  mom_growth: number | null
  yoy_growth: number | null
  product_direction: string | null
  first_seen_date: string
  last_seen_date: string
  source_is_new: boolean | null
}

export type CatalogFile = {
  version: 1
  updated_at: string | null
  snapshot_date: string | null
  first_seen: Record<string, string>
  items: CatalogItem[]
}

export type Decision = {
  viewed: boolean
  viewed_at: string | null
  decision: DecisionValue | null
  updated_at: string
}

export type DecisionsFile = {
  version: 1
  decisions: Record<string, Decision>
}

export type DecisionPatch = {
  viewed?: boolean
  decision?: DecisionValue | null
}

export type BoardPayload = {
  items: CatalogItem[]
  decisions: Record<string, Decision>
  today: string
  latest_snapshot: string | null
  error: string | null
  /** Build stamp of the shipped keyword file. Browser catalog imports are tied to it. */
  catalog_updated_at: string | null
}

export type IngestMode = "upsert" | "replace"

export type IngestSummary = {
  added: number
  updated: number
  removed: number
  skipped_count: number
  skipped_sample: { keyword: string | null; reason: string }[]
  total: number
  snapshot_date: string
  mode: IngestMode
}

export type NormalizedKeyword = {
  marketId: number
  keyword: string
  translationZh?: string | null
  monthlySearchVolume: number
  productCount: number
  imageUrl?: string | null
  amazonDeSearchUrl: string
  rating?: RatingGrade | null
  starRating?: number | null
  supplyDemandRatio?: number | null
  midPriceEur?: number | null
  monthlyPurchases?: number | null
  momGrowth?: number | null
  yoyGrowth?: number | null
  productDirection?: string | null
  sourceIsNew: boolean | null
  firstSeenDate: string | null
  amazonUrlProvided: boolean
}

export type NormalizedIngest = {
  snapshotDate: string
  items: NormalizedKeyword[]
  skipped: { keyword: string | null; reason: string }[]
}
