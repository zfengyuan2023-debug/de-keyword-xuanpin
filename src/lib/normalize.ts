import { asIsoDate, berlinToday, dateFromFilename } from "./dates"
import { amazonDeSearchUrl, cleanImageUrl, displayKeyword } from "./identity"
import type { NormalizedIngest, NormalizedKeyword, RatingGrade } from "./types"

const ROW_KEYS = ["keywords", "items", "rows", "data", "list", "results"]

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function pick(record: Record<string, unknown>, keys: string[]): unknown {
  const lookup = new Map(Object.keys(record).map((key) => [key.toLowerCase(), record[key]]))
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(record, key)) return record[key]
    const found = lookup.get(key.toLowerCase())
    if (found !== undefined) return found
  }
  return undefined
}

export function parseNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null
  if (typeof value !== "string") return null
  let text = value.trim().replace(/\s/g, "").replace(/%$/, "")
  if (!text || text === "-" || text === "—" || /^null$/i.test(text)) return null
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(text)) {
    text = text.replace(/\./g, "").replace(",", ".")
  } else if (/^-?\d+,\d+$/.test(text)) {
    text = text.replace(",", ".")
  } else {
    text = text.replace(/,/g, "")
  }
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

function optionalText(value: unknown): string | null | undefined {
  if (value === undefined) return undefined
  return parseText(value)
}

function optionalNumber(value: unknown): number | null | undefined {
  if (value === undefined) return undefined
  return parseNumber(value)
}

function parseText(value: unknown): string | null {
  if (typeof value !== "string") return null
  const text = value.trim()
  if (!text || /^(null|none|n\/a|-)$/i.test(text)) return null
  return text
}

function parseGrade(value: unknown): RatingGrade | null {
  if (typeof value !== "string") return null
  const grade = value.trim().toUpperCase()
  if (grade === "S" || grade === "A" || grade === "B") return grade
  return null
}

function parseBool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value
  if (typeof value === "number") {
    if (value === 1) return true
    if (value === 0) return false
  }
  if (typeof value === "string") {
    const text = value.trim().toLowerCase()
    if (["true", "1", "yes", "y", "是", "新"].includes(text)) return true
    if (["false", "0", "no", "n", "否"].includes(text)) return false
  }
  return null
}

function parseMarketId(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) return value
  if (typeof value === "string") {
    const text = value.trim().toLowerCase()
    if (text === "4" || text === "de" || text === "amazon.de" || text === "germany" || text === "德国") {
      return 4
    }
    const number = Number(text)
    if (Number.isInteger(number) && number > 0) return number
  }
  return fallback
}

function keywordLabel(record: Record<string, unknown>): string | null {
  return parseText(
    pick(record, ["keyword", "kw", "term", "search_term", "query", "关键词", "关键字"]),
  )
}

function normalizeRow(
  value: unknown,
  defaultMarketId: number,
): { item: NormalizedKeyword } | { skip: { keyword: string | null; reason: string } } {
  if (!isRecord(value)) {
    return { skip: { keyword: null, reason: "不是对象" } }
  }
  const keyword = keywordLabel(value)
  if (!keyword) return { skip: { keyword: null, reason: "缺少关键词" } }

  const volume = parseNumber(
    pick(value, [
      "monthly_search_volume",
      "monthly_searches",
      "search_volume",
      "searches",
      "searchVolume",
      "月搜索量",
      "搜索量",
    ]),
  )
  const products = parseNumber(
    pick(value, ["product_count", "products", "productCount", "goods_count", "商品数", "产品数"]),
  )
  if (volume == null) return { skip: { keyword, reason: "缺少月搜索量" } }
  if (products == null) return { skip: { keyword, reason: "缺少商品数" } }

  const providedAmazonUrl = pick(value, [
    "amazon_de_search_url",
    "amazon_url",
    "search_url",
    "url",
    "亚马逊链接",
  ])
  const marketId = parseMarketId(
    pick(value, ["market_id", "marketId", "market", "市场"]),
    defaultMarketId,
  )
  const rawGrade = pick(value, ["rating", "grade", "level", "rank", "评级", "等级"])
  const grade = parseGrade(rawGrade)
  const explicitStars = parseNumber(
    pick(value, ["star_rating", "stars", "rating_score", "avg_rating", "评分"]),
  )
  const starCandidate = explicitStars ?? (grade ? null : parseNumber(rawGrade))
  const ratingNumber =
    starCandidate != null && starCandidate >= 0 && starCandidate <= 5 ? starCandidate : null

  return {
    item: {
      marketId,
      keyword: displayKeyword(keyword),
      translationZh: optionalText(
        pick(value, [
          "translation_zh",
          "translation",
          "keyword_cn",
          "keyword_zh",
          "chinese",
          "cn",
          "zh",
          "翻译",
          "中文",
          "中文翻译",
        ]),
      ),
      monthlySearchVolume: volume,
      productCount: products,
      imageUrl: (() => {
        const image = pick(value, ["image_url", "imageUrl", "image", "img", "图片", "主图"])
        return image === undefined ? undefined : cleanImageUrl(image)
      })(),
      amazonDeSearchUrl: amazonDeSearchUrl(keyword, providedAmazonUrl),
      amazonUrlProvided: typeof providedAmazonUrl === "string" && providedAmazonUrl.trim().length > 0,
      rating: pick(value, ["rating", "grade", "level", "rank", "评级", "等级"]) === undefined ? undefined : grade,
      starRating:
        pick(value, ["star_rating", "stars", "rating_score", "avg_rating", "评分"]) === undefined &&
        (grade != null || pick(value, ["rating", "grade", "level", "rank", "评级", "等级"]) === undefined)
          ? undefined
          : ratingNumber,
      supplyDemandRatio: optionalNumber(
        pick(value, ["supply_demand_ratio", "supplyDemandRatio", "ratio", "供需比"]),
      ),
      midPriceEur: optionalNumber(
        pick(value, [
          "mid_price_eur",
          "median_price",
          "mid_price",
          "price",
          "中位价",
          "中间价",
        ]),
      ),
      monthlyPurchases: optionalNumber(
        pick(value, ["monthly_purchases", "purchases", "purchase_volume", "月购买量", "月购买"]),
      ),
      momGrowth: optionalNumber(
        pick(value, ["mom_growth", "growth_mom", "mom", "searches_growth", "环比", "环比增长"]),
      ),
      yoyGrowth: optionalNumber(
        pick(value, ["yoy_growth", "growth_yoy", "yoy", "同比", "同比增长"]),
      ),
      productDirection: optionalText(
        pick(value, ["product_direction", "direction", "niche", "category_zh", "产品方向", "方向"]),
      ),
      sourceIsNew: parseBool(pick(value, ["is_new", "isNew", "new", "新"])),
      firstSeenDate: asIsoDate(pick(value, ["first_seen", "firstSeen", "first_seen_date", "首次出现"])),
    },
  }
}

export function normalizeIngest(data: unknown, options?: { filename?: string; now?: Date }): NormalizedIngest {
  let rows: unknown[] = []
  let meta: Record<string, unknown> = {}
  if (Array.isArray(data)) {
    rows = data
  } else if (isRecord(data)) {
    const key = ROW_KEYS.find((candidate) => Array.isArray(data[candidate]))
    if (!key) {
      throw new Error("无法识别日更文件：需要关键词数组，或包含 keywords / items 的对象")
    }
    rows = data[key] as unknown[]
    meta = data
  } else {
    throw new Error("无法识别日更文件：根节点必须是 JSON 对象或数组")
  }

  const snapshotDate =
    asIsoDate(pick(meta, ["snapshot_date", "snapshotDate", "date", "as_of", "generated_at", "数据日期"])) ??
    (options?.filename ? dateFromFilename(options.filename) : null) ??
    berlinToday(options?.now)
  const defaultMarketId = parseMarketId(pick(meta, ["market_id", "marketId", "market"]), 4)

  const items: NormalizedKeyword[] = []
  const skipped: { keyword: string | null; reason: string }[] = []
  for (const row of rows) {
    const result = normalizeRow(row, defaultMarketId)
    if ("item" in result) items.push(result.item)
    else skipped.push(result.skip)
  }
  return { snapshotDate, items, skipped }
}
