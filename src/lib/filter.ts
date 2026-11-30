import { normalizeKeyword } from "./identity"
import { isKeywordNew } from "./keywords"
import type { CatalogItem, Decision, RatingGrade } from "./types"

export type ViewFilter = "all" | "unread" | "read"
export type DecisionFilter = "all" | "do" | "skip" | "untagged"
export type SortKey = "volume" | "products" | "ratio" | "purchases" | "price" | "keyword"
export type SortDirection = "asc" | "desc"

export type KeywordQuery = {
  q?: string
  view?: ViewFilter
  decision?: DecisionFilter
  rating?: RatingGrade | "none" | "all"
  freshOnly?: boolean
  sort?: SortKey
  direction?: SortDirection
  today: string
}

const SORTS: SortKey[] = ["volume", "products", "ratio", "purchases", "price", "keyword"]

export function parseViewFilter(value: string | null): ViewFilter {
  return value === "unread" || value === "read" ? value : "all"
}

export function parseDecisionFilter(value: string | null): DecisionFilter {
  return value === "do" || value === "skip" || value === "untagged" ? value : "all"
}

export function parseSortKey(value: string | null): SortKey {
  return SORTS.includes(value as SortKey) ? (value as SortKey) : "volume"
}

export function parseSortDirection(value: string | null, sort: SortKey): SortDirection {
  if (value === "asc" || value === "desc") return value
  return sort === "keyword" ? "asc" : "desc"
}

export function parseRatingFilter(value: string | null): RatingGrade | "none" | "all" {
  if (value === "S" || value === "A" || value === "B" || value === "none") return value
  return "all"
}

function decisionOf(
  decisions: Record<string, Decision>,
  id: string,
): Decision | undefined {
  return decisions[id]
}

function sortValue(item: CatalogItem, sort: SortKey): number | string | null {
  switch (sort) {
    case "volume":
      return item.monthly_search_volume
    case "products":
      return item.product_count
    case "ratio":
      return item.supply_demand_ratio
    case "purchases":
      return item.monthly_purchases
    case "price":
      return item.mid_price_eur
    case "keyword":
      return item.keyword
  }
}

export function queryKeywords(
  items: CatalogItem[],
  decisions: Record<string, Decision>,
  query: KeywordQuery,
): CatalogItem[] {
  const needle = query.q ? normalizeKeyword(query.q) : ""
  const view = query.view ?? "all"
  const decision = query.decision ?? "all"
  const rating = query.rating ?? "all"
  const sort = query.sort ?? "volume"
  const direction = query.direction ?? (sort === "keyword" ? "asc" : "desc")

  const filtered = items.filter((item) => {
    const record = decisionOf(decisions, item.id)
    const viewed = record?.viewed === true
    if (view === "unread" && viewed) return false
    if (view === "read" && !viewed) return false
    const tag = record?.decision ?? null
    if (decision === "do" && tag !== "do") return false
    if (decision === "skip" && tag !== "skip") return false
    if (decision === "untagged" && tag != null) return false
    if (rating === "none" && item.rating != null) return false
    if (rating !== "all" && rating !== "none" && item.rating !== rating) return false
    if (query.freshOnly && !isKeywordNew(item, query.today)) return false
    if (!needle) return true
    const haystack = normalizeKeyword(item.keyword)
    const translation = item.translation_zh ? normalizeKeyword(item.translation_zh) : ""
    return haystack.includes(needle) || translation.includes(needle)
  })

  const sorted = [...filtered].sort((a, b) => {
    const left = sortValue(a, sort)
    const right = sortValue(b, sort)
    const leftMissing = left == null
    const rightMissing = right == null
    if (leftMissing && rightMissing) return a.keyword.localeCompare(b.keyword, "de")
    if (leftMissing) return 1
    if (rightMissing) return -1
    let compared = 0
    if (typeof left === "string" && typeof right === "string") {
      compared = left.localeCompare(right, "de")
    } else {
      compared = Number(left) - Number(right)
    }
    if (compared === 0) compared = a.keyword.localeCompare(b.keyword, "de")
    return direction === "asc" ? compared : -compared
  })
  return sorted
}

export function paginate<T>(items: T[], page: number, pageSize: number): {
  page: number
  pages: number
  start: number
  slice: T[]
} {
  const size = Math.max(1, pageSize)
  const pages = Math.max(1, Math.ceil(items.length / size))
  const safePage = Math.min(Math.max(1, page), pages)
  const start = (safePage - 1) * size
  return { page: safePage, pages, start, slice: items.slice(start, start + size) }
}
