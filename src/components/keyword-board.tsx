"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { DecisionActions } from "@/components/decision-actions"
import { KeywordBadges } from "@/components/keyword-badges"
import { KeywordList } from "@/components/keyword-list"
import { ProductThumb } from "@/components/product-thumb"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  ingestIntoCatalog,
  selectPublishedCatalog,
  type CatalogOverlay,
} from "@/lib/catalog-session"
import { applyDecision, mergeDecisionMaps, parseDecision } from "@/lib/decisions"
import {
  paginate,
  parseDecisionFilter,
  parseRatingFilter,
  parseSortDirection,
  parseSortKey,
  parseViewFilter,
  queryKeywords,
  type SortKey,
} from "@/lib/filter"
import { formatCount, formatEuro, formatGrowth, formatRatio } from "@/lib/format"
import { isKeywordId } from "@/lib/identity"
import { isKeywordNew } from "@/lib/keywords"
import type { BoardPayload, Decision, DecisionPatch } from "@/lib/types"
import { cn } from "cn"

const STORAGE_KEY = "de-keyword-desk.decisions.v1"
const CATALOG_KEY = "de-keyword-desk.catalog.v1"
const PAGE_SIZE = 40

function writeLocal(decisions: Record<string, Decision>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(decisions))
}

function readStoredDecisions(shipped: Record<string, Decision>): Record<string, Decision> {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    writeLocal(shipped)
    return shipped
  }
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return shipped
    const incoming: Record<string, Decision> = {}
    const now = new Date().toISOString()
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!isKeywordId(id)) continue
      const decision = parseDecision(value, now)
      if (decision) incoming[id] = decision
    }
    const merged = mergeDecisionMaps(shipped, incoming, "merge").decisions
    writeLocal(merged)
    return merged
  } catch {
    return shipped
  }
}

function readCatalogOverlay(shippedUpdatedAt: string | null): CatalogOverlay | null {
  const raw = localStorage.getItem(CATALOG_KEY)
  if (!raw) return null
  try {
    const overlay = JSON.parse(raw) as CatalogOverlay
    if (overlay.shipped_updated_at !== shippedUpdatedAt) {
      localStorage.removeItem(CATALOG_KEY)
      return null
    }
    if (!Array.isArray(overlay.items) || overlay.items.length === 0) return null
    return overlay
  } catch {
    return null
  }
}

function writeCatalogOverlay(overlay: CatalogOverlay) {
  localStorage.setItem(CATALOG_KEY, JSON.stringify(overlay))
}

export function KeywordBoard({ initial }: { initial: BoardPayload }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [items, setItems] = useState(initial.items)
  const [decisions, setDecisions] = useState(initial.decisions)
  const [error] = useState(initial.error)
  const [latest, setLatest] = useState(initial.latest_snapshot)
  const firstSeenRef = useRef<Record<string, string>>(
    Object.fromEntries(initial.items.map((item) => [item.id, item.first_seen_date])),
  )
  const itemsRef = useRef(items)
  const [queryText, setQueryText] = useState(searchParams.get("q") ?? "")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [backupOpen, setBackupOpen] = useState(false)
  const [ingestOpen, setIngestOpen] = useState(false)
  const [replaceCatalog, setReplaceCatalog] = useState(false)
  const decisionsRef = useRef(decisions)
  decisionsRef.current = decisions
  itemsRef.current = items

  const view = parseViewFilter(searchParams.get("view"))
  const decisionFilter = parseDecisionFilter(searchParams.get("decision"))
  const rating = parseRatingFilter(searchParams.get("rating"))
  const sort = parseSortKey(searchParams.get("sort"))
  const direction = parseSortDirection(searchParams.get("dir"), sort)
  const freshOnly = searchParams.get("fresh") === "1"
  const layout = searchParams.get("layout") === "card" ? "card" : "table"
  const requestedPage = Number(searchParams.get("page") ?? "1")

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const current = new URLSearchParams(window.location.search).get("q") ?? ""
      if (current === queryText.trim()) return
      updateParams({ q: queryText.trim() || null })
    }, 180)
    return () => window.clearTimeout(handle)
    // updateParams reads the live URL, so it stays current without being a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryText])

  useEffect(() => {
    const stored = readStoredDecisions(decisionsRef.current)
    decisionsRef.current = stored
    setDecisions(stored)

    const overlay = readCatalogOverlay(initial.catalog_updated_at)
    const nextItems = selectPublishedCatalog(initial.items, initial.catalog_updated_at, overlay)
    if (overlay && nextItems === overlay.items) {
      setItems(overlay.items)
      setLatest(overlay.snapshot_date)
      firstSeenRef.current = overlay.first_seen ?? {}
    }
  }, [initial.catalog_updated_at, initial.items])

  function updateParams(changes: Record<string, string | null>, resetPage = true) {
    const next = new URLSearchParams(window.location.search)
    for (const [key, value] of Object.entries(changes)) {
      if (!value) next.delete(key)
      else next.set(key, value)
    }
    if (resetPage) next.delete("page")
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  function persist(id: string, patch: DecisionPatch) {
    const now = new Date().toISOString()
    const next = applyDecision(decisionsRef.current[id], patch, now)
    const merged = { ...decisionsRef.current, [id]: next }
    decisionsRef.current = merged
    setDecisions(merged)
    writeLocal(merged)
  }

  const filtered = useMemo(
    () =>
      queryKeywords(items, decisions, {
        q: searchParams.get("q") ?? "",
        view,
        decision: decisionFilter,
        rating,
        freshOnly,
        sort,
        direction,
        today: latest ?? "",
      }),
    [items, decisions, searchParams, view, decisionFilter, rating, freshOnly, sort, direction, latest],
  )
  const page = paginate(filtered, Number.isFinite(requestedPage) ? requestedPage : 1, PAGE_SIZE)
  const selected = items.find((item) => item.id === selectedId) ?? null

  const stats = useMemo(() => {
    let unread = 0
    let read = 0
    let pursue = 0
    let skip = 0
    let fresh = 0
    for (const item of items) {
      const decision = decisions[item.id]
      if (decision?.viewed) read += 1
      else unread += 1
      if (decision?.decision === "do") pursue += 1
      else if (decision?.decision === "skip") skip += 1
      if (isKeywordNew(item, latest ?? "")) fresh += 1
    }
    return { unread, read, pursue, skip, fresh, total: items.length }
  }, [items, decisions, latest])

  function openKeyword(id: string) {
    setSelectedId(id)
    if (!decisionsRef.current[id]?.viewed) persist(id, { viewed: true })
  }

  function changeSort(key: SortKey) {
    if (sort === key) {
      updateParams({ dir: direction === "asc" ? "desc" : "asc" }, false)
      return
    }
    updateParams({ sort: key === "volume" ? null : key, dir: key === "keyword" ? "asc" : "desc" })
  }

  function markPageViewed() {
    const ids = page.slice.filter((item) => !decisionsRef.current[item.id]?.viewed).map((item) => item.id)
    if (ids.length === 0) {
      toast.info("这一页都已经看过了。")
      return
    }
    const now = new Date().toISOString()
    const merged = { ...decisionsRef.current }
    for (const id of ids) merged[id] = applyDecision(merged[id], { viewed: true }, now)
    decisionsRef.current = merged
    setDecisions(merged)
    writeLocal(merged)
    toast.success(`已把本页 ${ids.length} 个关键词标为已查看。`)
  }

  function exportDecisions() {
    const exportedAt = new Date().toISOString()
    const payload = {
      version: 1 as const,
      exported_at: exportedAt,
      decisions: decisionsRef.current,
    }
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `keyword-decisions-${exportedAt.slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  async function importDecisions(file: File) {
    let json: unknown
    try {
      json = JSON.parse(await file.text())
    } catch {
      toast.error("这个文件不是合法的 JSON。")
      return
    }
    const source =
      json && typeof json === "object" && "decisions" in json
        ? (json as { decisions: unknown }).decisions
        : json
    if (!source || typeof source !== "object" || Array.isArray(source)) {
      toast.error("导入文件需要是决定映射，或包含 decisions 字段")
      return
    }
    const now = new Date().toISOString()
    const parsed: Record<string, Decision> = {}
    for (const [id, value] of Object.entries(source as Record<string, unknown>)) {
      if (!isKeywordId(id)) continue
      const decision = parseDecision(value, now)
      if (decision) parsed[id] = decision
    }
    const merged = mergeDecisionMaps(decisionsRef.current, parsed, "merge")
    decisionsRef.current = merged.decisions
    setDecisions(merged.decisions)
    writeLocal(merged.decisions)
    setBackupOpen(false)
    toast.success(`已导入 ${merged.imported} 条决定。`)
  }

  async function importKeywords(file: File) {
    let json: unknown
    try {
      json = JSON.parse(await file.text())
    } catch {
      toast.error("这个文件不是合法的 JSON。")
      return
    }
    try {
      const result = ingestIntoCatalog(
        { items: itemsRef.current, first_seen: firstSeenRef.current },
        json,
        { filename: file.name, mode: replaceCatalog ? "replace" : "upsert" },
      )
      setItems(result.snapshot.items)
      setLatest(result.snapshot.snapshot_date)
      firstSeenRef.current = result.snapshot.first_seen
      writeCatalogOverlay({
        shipped_updated_at: initial.catalog_updated_at,
        snapshot_date: result.snapshot.snapshot_date,
        items: result.snapshot.items,
        first_seen: result.snapshot.first_seen,
      })
      setIngestOpen(false)
      toast.success(
        `新增 ${result.summary.added}，更新 ${result.summary.updated}，当前共 ${result.summary.total}。已查看和做/不做都还在。`,
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "关键词没有导入")
    }
  }

  const rangeStart = filtered.length === 0 ? 0 : page.start + 1
  const rangeEnd = page.start + page.slice.length

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 py-4 lg:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
                  DE
                </span>
                <div>
                  <h1 className="text-xl font-semibold tracking-tight">德国站关键词选品</h1>
                  <p className="text-sm text-muted-foreground">
                    厨房 / 家居生活 · amazon.de · 卖家精灵近 30 天 · 月搜索量 &gt; 3000 · 商品数 &lt; 1000
                  </p>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setIngestOpen(true)}>
                导入今日关键词
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setBackupOpen(true)}>
                决定备份
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Stat label="全部" value={stats.total} active={view === "all" && decisionFilter === "all" && !freshOnly} onClick={() => updateParams({ view: null, decision: null, fresh: null, rating: null })} />
            <Stat label="未查看" value={stats.unread} active={view === "unread"} onClick={() => updateParams({ view: view === "unread" ? null : "unread" })} />
            <Stat label="已查看" value={stats.read} active={view === "read"} onClick={() => updateParams({ view: view === "read" ? null : "read" })} />
            <Stat label="做" value={stats.pursue} active={decisionFilter === "do"} onClick={() => updateParams({ decision: decisionFilter === "do" ? null : "do" })} />
            <Stat label="不做" value={stats.skip} active={decisionFilter === "skip"} onClick={() => updateParams({ decision: decisionFilter === "skip" ? null : "skip" })} />
            <Stat label="新" value={stats.fresh} active={freshOnly} onClick={() => updateParams({ fresh: freshOnly ? null : "1" })} />
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <Input
              value={queryText}
              onChange={(event) => setQueryText(event.target.value)}
              placeholder="搜索德语关键词或中文"
              aria-label="搜索关键词"
              className="lg:max-w-sm"
            />
            <div className="flex flex-wrap gap-1.5">
              <FilterGroup label="查看">
                <Chip active={view === "all"} onClick={() => updateParams({ view: null })}>全部</Chip>
                <Chip active={view === "unread"} onClick={() => updateParams({ view: "unread" })}>未查看</Chip>
                <Chip active={view === "read"} onClick={() => updateParams({ view: "read" })}>已查看</Chip>
              </FilterGroup>
              <FilterGroup label="决定">
                <Chip active={decisionFilter === "all"} onClick={() => updateParams({ decision: null })}>全部</Chip>
                <Chip active={decisionFilter === "do"} onClick={() => updateParams({ decision: "do" })}>做</Chip>
                <Chip active={decisionFilter === "skip"} onClick={() => updateParams({ decision: "skip" })}>不做</Chip>
                <Chip active={decisionFilter === "untagged"} onClick={() => updateParams({ decision: "untagged" })}>未标记</Chip>
              </FilterGroup>
              <FilterGroup label="评级">
                <Chip active={rating === "all"} onClick={() => updateParams({ rating: null })}>全部</Chip>
                <Chip active={rating === "S"} onClick={() => updateParams({ rating: "S" })}>S</Chip>
                <Chip active={rating === "A"} onClick={() => updateParams({ rating: "A" })}>A</Chip>
                <Chip active={rating === "B"} onClick={() => updateParams({ rating: "B" })}>B</Chip>
              </FilterGroup>
            </div>
            <div className="flex gap-1.5 lg:ml-auto">
              <Chip active={layout === "table"} onClick={() => updateParams({ layout: null }, false)}>列表</Chip>
              <Chip active={layout === "card"} onClick={() => updateParams({ layout: "card" }, false)}>卡片</Chip>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-[1600px] flex-col gap-4 px-4 py-4 lg:px-6">
        {error ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <p>
            数据日期 {latest ?? "尚无"} · 显示 {rangeStart}–{rangeEnd} / 筛选 {filtered.length} / 词库 {stats.total}
          </p>
            <Button type="button" variant="outline" size="sm" onClick={markPageViewed} disabled={page.slice.length === 0}>
            本页标为已查看
          </Button>
        </div>

        {items.length === 0 ? (
          <EmptyState
            title="词库还是空的"
            body="把 2026-11-30 的种子文件放到 data/seed/seed-keywords-20261130.json，或用「导入今日关键词」送入日更 JSON。搜索量和商品数会按文件原样保存。"
          />
        ) : filtered.length === 0 ? (
          <EmptyState title="没有符合筛选的关键词" body="放宽搜索、查看状态或做/不做筛选。决定都还在，只是当前条件没有命中。" />
        ) : (
          <KeywordList
            items={page.slice}
            decisions={decisions}
            today={latest ?? ""}
            layout={layout}
            sort={sort}
            direction={direction}
            onSort={changeSort}
            onOpen={openKeyword}
            onViewed={(id, viewed) => persist(id, { viewed })}
            onDecision={(id, next) => persist(id, { decision: next })}
            onAmazon={(id) => {
              if (!decisionsRef.current[id]?.viewed) persist(id, { viewed: true })
            }}
          />
        )}

        <Pagination
          page={page.page}
          pages={page.pages}
          onPage={(next) => updateParams({ page: next <= 1 ? null : String(next) }, false)}
        />
        <p className="pb-6 text-xs leading-5 text-muted-foreground">
          已查看、做、不做按「市场 + 关键词」存在这台浏览器里。刷新、重新打开，以及以后更新词库，都不会清掉这些决定。页头「决定备份」可以导出或再导入这份记录。
        </p>
      </main>

      <Dialog open={selected != null} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {selected ? (
            <>
              <DialogHeader>
                <DialogTitle className="pr-8 text-xl">{selected.keyword}</DialogTitle>
                <DialogDescription>{selected.translation_zh ?? "暂无中文"}</DialogDescription>
              </DialogHeader>
              <ProductThumb
                url={selected.image_url}
                alt={`${selected.keyword} 的代表商品图`}
                className="h-56 w-full"
              />
              <KeywordBadges item={selected} decision={decisions[selected.id]} today={latest ?? ""} />
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                <Detail label="月搜索量" value={formatCount(selected.monthly_search_volume)} />
                <Detail label="商品数" value={formatCount(selected.product_count)} />
                <Detail label="供需比" value={formatRatio(selected.supply_demand_ratio)} />
                <Detail label="中位价" value={formatEuro(selected.mid_price_eur)} />
                <Detail label="月购买" value={formatCount(selected.monthly_purchases)} />
                <Detail label="环比" value={formatGrowth(selected.mom_growth)} />
                <Detail label="同比" value={formatGrowth(selected.yoy_growth)} />
                <Detail label="评分" value={selected.star_rating == null ? "—" : selected.star_rating.toFixed(1)} />
                <Detail label="评级" value={selected.rating ?? "—"} />
              </dl>
              <p className="text-sm">
                <span className="text-muted-foreground">产品方向 </span>
                {selected.product_direction ?? "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                首次出现 {selected.first_seen_date} · 最近出现 {selected.last_seen_date}
              </p>
              <DecisionActions
                decision={decisions[selected.id]}
                amazonUrl={selected.amazon_de_search_url}
                onViewed={(viewed) => persist(selected.id, { viewed })}
                onDecision={(next) => persist(selected.id, { decision: next })}
                onAmazon={() => {
                  if (!decisionsRef.current[selected.id]?.viewed) persist(selected.id, { viewed: true })
                }}
              />
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={backupOpen} onOpenChange={setBackupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>决定备份</DialogTitle>
            <DialogDescription>
              导出或导入已查看、做、不做。导入默认按时间合并，较新的记录会覆盖同一关键词上的旧记录。
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={exportDecisions}>
              导出决定
            </Button>
            <label className="inline-flex">
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void importDecisions(file)
                  event.target.value = ""
                }}
              />
              <span className="inline-flex h-9 cursor-pointer items-center rounded-md border px-4 text-sm font-medium">
                导入决定
              </span>
            </label>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={ingestOpen} onOpenChange={setIngestOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>导入今日关键词</DialogTitle>
            <DialogDescription>
              JSON 里已有的关键词会更新搜索量和商品数，并保留已查看、做、不做。新关键词记为未查看。这份导入只在这台浏览器里，决定存在另一份记录中。勾选替换后，不在这份文件里的词会从列表消失，但它们的决定仍留着。网站下次发布新词库时，会改用新词库，决定仍然保留。
            </DialogDescription>
          </DialogHeader>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={replaceCatalog}
              onChange={(event) => setReplaceCatalog(event.target.checked)}
            />
            用这份文件替换词库（决定仍保留）
          </label>
          <label className="inline-flex">
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void importKeywords(file)
                event.target.value = ""
              }}
            />
            <span className="inline-flex h-9 cursor-pointer items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">
              选择 JSON 文件
            </span>
          </label>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function Stat({
  label,
  value,
  active,
  onClick,
}: {
  label: string
  value: number
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-md border px-3 py-1.5 text-left",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent",
      )}
    >
      <span className="block text-[11px] opacity-80">{label}</span>
      <span className="text-lg font-semibold tabular-nums leading-none">{formatCount(value)}</span>
    </button>
  )
}

function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-md border bg-background px-1.5 py-1">
      <span className="px-1 text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button type="button" size="sm" variant={active ? "default" : "ghost"} aria-pressed={active} onClick={onClick}>
      {children}
    </Button>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-secondary/60 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="font-medium tabular-nums">{value}</div>
    </div>
  )
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg border border-dashed bg-card px-6 py-16 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-muted-foreground">{body}</p>
    </div>
  )
}

function Pagination({
  page,
  pages,
  onPage,
}: {
  page: number
  pages: number
  onPage: (page: number) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        上一页
      </Button>
      <span className="text-sm tabular-nums text-muted-foreground">
        第 {page} / {pages} 页
      </span>
      <Button type="button" variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        下一页
      </Button>
    </div>
  )
}
