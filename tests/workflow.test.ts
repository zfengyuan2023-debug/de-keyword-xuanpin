import assert from "node:assert/strict"
import { mkdtemp, readFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import test from "node:test"
import { selectPublishedCatalog } from "../src/lib/catalog-session"
import { applyDecision } from "../src/lib/decisions"
import { queryKeywords } from "../src/lib/filter"
import { keywordId } from "../src/lib/identity"
import { isKeywordNew } from "../src/lib/keywords"
import { normalizeIngest } from "../src/lib/normalize"
import { createStore } from "../src/lib/store"

const today = "2026-11-30"

test("seed numbers and a missing image stay untouched", () => {
  const normalized = normalizeIngest(
    {
      snapshot_date: "2026-11-30",
      market_id: 4,
      keywords: [
        {
          关键词: "Kuchenform",
          中文: "蛋糕模具",
          月搜索量: 3123.5,
          商品数: "999",
          image_url: null,
          rating: "A",
          供需比: 0.0432,
          中位价: 19.99,
          月购买量: 640,
          环比: 12.5,
          同比: -3,
          产品方向: "烘焙模具",
          is_new: true,
          amazon_de_search_url: "https://www.amazon.de/s?k=Kuchenform",
        },
      ],
    },
    { filename: "seed-keywords-20261130.json" },
  )
  assert.equal(normalized.items.length, 1)
  const row = normalized.items[0]
  assert.equal(row.monthlySearchVolume, 3123.5)
  assert.equal(row.productCount, 999)
  assert.equal(row.imageUrl, null)
  assert.equal(row.translationZh, "蛋糕模具")
  assert.equal(row.rating, "A")
  assert.equal(row.supplyDemandRatio, 0.0432)
  assert.equal(row.amazonDeSearchUrl, "https://www.amazon.de/s?k=Kuchenform")
  assert.equal(normalized.snapshotDate, "2026-11-30")
})

test("identity ignores case and repeated spaces", () => {
  assert.equal(keywordId(4, "Kuchen Form"), keywordId(4, "kuchen  form"))
})

test("rows missing metrics are skipped instead of invented", () => {
  const normalized = normalizeIngest([{ keyword: "ohne zahlen" }, { keyword: "ok", searches: 4000, products: 10 }])
  assert.equal(normalized.items.length, 1)
  assert.equal(normalized.skipped.length, 1)
  assert.equal(normalized.items[0].monthlySearchVolume, 4000)
})

test("ingest updates metrics and keeps viewed and 做/不做", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "keyword-desk-"))
  const store = createStore(root)
  await store.ingestData(
    {
      keywords: [
        { keyword: "Kuchenform", monthly_search_volume: 4000, product_count: 120, image_url: null, rating: "A" },
        { keyword: "Teller", monthly_search_volume: 8000, product_count: 300, is_new: false },
      ],
    },
    { filename: "seed-keywords-20261130.json" },
  )
  const first = await store.getBoard()
  const id = first.catalog.items.find((item) => item.keyword === "Kuchenform")!.id
  await store.patchDecision(id, { decision: "do" })
  await store.patchDecision(id, { viewed: true })
  const before = JSON.parse(await readFile(path.join(root, "decisions.json"), "utf8"))

  const summary = await store.ingestData(
    {
      snapshot_date: "2026-12-01",
      keywords: [
        { keyword: "kuchenform", monthly_search_volume: 4500, product_count: 140, image_url: null },
        { keyword: "Sieb", monthly_search_volume: 5100, product_count: 80 },
      ],
    },
    { filename: "keywords-20261201.json", mode: "upsert" },
  )
  const afterCatalog = await store.getBoard()
  const afterDecisions = JSON.parse(await readFile(path.join(root, "decisions.json"), "utf8"))
  const updated = afterCatalog.catalog.items.find((item) => item.id === id)!
  assert.equal(updated.monthly_search_volume, 4500)
  assert.equal(updated.product_count, 140)
  assert.equal(updated.image_url, null)
  assert.equal(updated.first_seen_date, "2026-11-30")
  assert.equal(updated.last_seen_date, "2026-12-01")
  assert.equal(afterDecisions.decisions[id].decision, "do")
  assert.equal(afterDecisions.decisions[id].viewed, true)
  assert.equal(afterDecisions.decisions[id].viewed_at, before.decisions[id].viewed_at)
  assert.equal(summary.added, 1)
  assert.ok(afterCatalog.catalog.items.some((item) => item.keyword === "Teller"))
  const fresh = afterCatalog.catalog.items.find((item) => item.keyword === "Sieb")!
  assert.equal(isKeywordNew(fresh, "2026-12-01"), true)
  assert.equal(fresh.first_seen_date, "2026-12-01")
})

test("replacing the catalog does not delete decisions", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "keyword-desk-"))
  const store = createStore(root)
  await store.ingestData(
    { snapshot_date: "2026-11-30", keywords: [{ keyword: "Kuchenform", searches: 4000, products: 10 }] },
    { filename: "seed-keywords-20261130.json" },
  )
  const id = keywordId(4, "Kuchenform")
  await store.patchDecision(id, { decision: "skip" })
  await store.ingestData(
    { snapshot_date: "2026-12-01", keywords: [{ keyword: "Sieb", searches: 6000, products: 20 }] },
    { mode: "replace" },
  )
  const hidden = await store.getBoard()
  assert.equal(hidden.catalog.items.some((item) => item.id === id), false)
  assert.equal(hidden.decisions.decisions[id].decision, "skip")
  await store.ingestData(
    { snapshot_date: "2026-12-02", keywords: [{ keyword: "Kuchenform", searches: 4200, products: 11 }] },
    { mode: "upsert" },
  )
  const restored = await store.getBoard()
  const item = restored.catalog.items.find((row) => row.id === id)!
  assert.equal(item.first_seen_date, "2026-11-30")
  assert.equal(restored.decisions.decisions[id].decision, "skip")
  assert.equal(restored.decisions.decisions[id].viewed, true)
})

test("filters separate unread, read, 做, 不做 and untagged", () => {
  const idDo = keywordId(4, "alpha")
  const idSkip = keywordId(4, "beta")
  const idNew = keywordId(4, "gamma")
  const items = [
    base(idDo, "alpha", 9000),
    base(idSkip, "beta", 8000),
    base(idNew, "gamma", 7000),
  ]
  const decisions = {
    [idDo]: applyDecision(undefined, { decision: "do" }, "2026-11-30T00:00:00.000Z"),
    [idSkip]: applyDecision(undefined, { decision: "skip" }, "2026-11-30T00:00:00.000Z"),
  }
  assert.deepEqual(
    queryKeywords(items, decisions, { view: "unread", today }).map((item) => item.keyword),
    ["gamma"],
  )
  assert.deepEqual(
    queryKeywords(items, decisions, { view: "read", today }).map((item) => item.keyword),
    ["alpha", "beta"],
  )
  assert.deepEqual(
    queryKeywords(items, decisions, { decision: "do", today }).map((item) => item.keyword),
    ["alpha"],
  )
  assert.deepEqual(
    queryKeywords(items, decisions, { decision: "skip", today }).map((item) => item.keyword),
    ["beta"],
  )
  assert.deepEqual(
    queryKeywords(items, decisions, { decision: "untagged", today }).map((item) => item.keyword),
    ["gamma"],
  )
  assert.equal(isKeywordNew(items[2], today), true)
})

test("a later snapshot can omit secondary fields without erasing them", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "keyword-desk-"))
  const store = createStore(root)
  await store.ingestData(
    {
      snapshot_date: "2026-11-30",
      keywords: [
        {
          keyword: "Kuchenform",
          translation_zh: "蛋糕模具",
          monthly_search_volume: 4000,
          product_count: 120,
          image_url: null,
          rating: "A",
          product_direction: "烘焙",
        },
      ],
    },
    { filename: "seed-keywords-20261130.json" },
  )
  await store.ingestData(
    {
      snapshot_date: "2026-12-01",
      keywords: [{ keyword: "Kuchenform", monthly_search_volume: 4100, product_count: 110 }],
    },
    { filename: "keywords-20261201.json" },
  )
  const item = (await store.getBoard()).catalog.items[0]
  assert.equal(item.monthly_search_volume, 4100)
  assert.equal(item.product_count, 110)
  assert.equal(item.translation_zh, "蛋糕模具")
  assert.equal(item.rating, "A")
  assert.equal(item.product_direction, "烘焙")
  assert.equal(item.image_url, null)
})

test("first_seen stays on the record date and 新 follows that date", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "keyword-desk-"))
  const store = createStore(root)
  await store.ingestData(
    {
      generated_at: "2026-11-30T12:25:00+08:00",
      market: "amazon.de",
      keywords: [
        {
          keyword: "ölsprüher",
          translation: "喷油器",
          monthly_search_volume: 122573,
          product_count: 350,
          image_url: null,
          first_seen: "2026-11-30",
          is_new: true,
          growth_yoy: 1.2412,
        },
      ],
    },
    { filename: "seed-keywords-20261130.json" },
  )
  const item = (await store.getBoard()).catalog.items[0]
  assert.equal(item.keyword, "ölsprüher")
  assert.equal(item.monthly_search_volume, 122573)
  assert.equal(item.product_count, 350)
  assert.equal(item.image_url, null)
  assert.equal(item.translation_zh, "喷油器")
  assert.equal(item.first_seen_date, "2026-11-30")
  assert.equal(item.last_seen_date, "2026-11-30")
  assert.equal(isKeywordNew(item, "2026-11-30"), true)
  assert.equal(isKeywordNew(item, "2026-12-01"), false)
})

test("a later keyword publish replaces a browser catalog and keeps decisions", () => {
  const kept = applyDecision(undefined, { decision: "do" }, "2026-11-30T00:00:00.000Z")
  const decisions = { "4|alpha": kept }
  const shipped = [base("4|alpha", "alpha", 9000)]
  const imported = [base("4|beta", "beta", 1000)]
  const sameBuild = selectPublishedCatalog(shipped, "2026-11-30T05:06:43.558Z", {
    shipped_updated_at: "2026-11-30T05:06:43.558Z",
    snapshot_date: "2026-11-30",
    items: imported,
    first_seen: {},
  })
  const nextPublish = selectPublishedCatalog(shipped, "2026-12-01T00:00:00.000Z", {
    shipped_updated_at: "2026-11-30T05:06:43.558Z",
    snapshot_date: "2026-11-30",
    items: imported,
    first_seen: {},
  })
  assert.equal(sameBuild[0].keyword, "beta")
  assert.equal(nextPublish[0].keyword, "alpha")
  assert.equal(decisions["4|alpha"].decision, "do")
  assert.equal(decisions["4|alpha"].viewed, true)
})

test("clearing a tag keeps the viewed state", () => {
  const decided = applyDecision(undefined, { decision: "do" }, "2026-11-30T00:00:00.000Z")
  const cleared = applyDecision(decided, { decision: null }, "2026-11-30T01:00:00.000Z")
  assert.equal(cleared.decision, null)
  assert.equal(cleared.viewed, true)
  assert.equal(cleared.viewed_at, decided.viewed_at)
})

function base(id: string, keyword: string, volume: number) {
  return {
    id,
    market_id: 4,
    keyword,
    translation_zh: null,
    monthly_search_volume: volume,
    product_count: 10,
    image_url: null,
    amazon_de_search_url: `https://www.amazon.de/s?k=${keyword}`,
    rating: "B" as const,
    star_rating: null,
    supply_demand_ratio: 0.01,
    mid_price_eur: 12,
    monthly_purchases: 100,
    mom_growth: null,
    yoy_growth: null,
    product_direction: null,
    first_seen_date: today,
    last_seen_date: today,
    source_is_new: true,
  }
}
