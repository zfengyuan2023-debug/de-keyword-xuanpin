"use client"

import { DecisionActions } from "@/components/decision-actions"
import { KeywordBadges } from "@/components/keyword-badges"
import { ProductThumb } from "@/components/product-thumb"
import { formatCount, formatEuro, formatGrowth, formatRatio } from "@/lib/format"
import type { SortKey } from "@/lib/filter"
import type { CatalogItem, Decision, DecisionValue } from "@/lib/types"
import { cn } from "cn"

function Growth({ value }: { value: number | null }) {
  const text = formatGrowth(value)
  if (value == null || !Number.isFinite(value)) return <span className="text-muted-foreground">{text}</span>
  return (
    <span className={cn(value > 0 && "text-emerald-700", value < 0 && "text-rose-700")}>{text}</span>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="font-medium tabular-nums">{value}</div>
    </div>
  )
}

function Secondary({ item }: { item: CatalogItem }) {
  return (
    <p className="mt-1 text-xs leading-5 text-muted-foreground">
      <span>{item.translation_zh ?? "暂无中文"}</span>
      <span> · 月购买 {formatCount(item.monthly_purchases)}</span>
      <span>
        {" "}
        · 环比 <Growth value={item.mom_growth} />
      </span>
      <span>
        {" "}
        · 同比 <Growth value={item.yoy_growth} />
      </span>
      {item.star_rating != null ? <span> · 评分 {item.star_rating.toFixed(1)}</span> : null}
      {item.product_direction ? <span> · {item.product_direction}</span> : null}
    </p>
  )
}

export function KeywordList({
  items,
  decisions,
  today,
  layout,
  sort,
  direction,
  onSort,
  onOpen,
  onViewed,
  onDecision,
  onAmazon,
}: {
  items: CatalogItem[]
  decisions: Record<string, Decision>
  today: string
  layout: "table" | "card"
  sort: SortKey
  direction: "asc" | "desc"
  onSort: (key: SortKey) => void
  onOpen: (id: string) => void
  onViewed: (id: string, viewed: boolean) => void
  onDecision: (id: string, decision: DecisionValue | null) => void
  onAmazon: (id: string) => void
}) {
  const cards = (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {items.map((item) => {
        const decision = decisions[item.id]
        const viewed = decision?.viewed === true
        return (
          <article
            key={item.id}
            className={cn(
              "flex flex-col rounded-lg border bg-card p-3 shadow-xs",
              !viewed && "border-amber-300",
              decision?.decision === "do" && "border-emerald-300 bg-emerald-50/40",
              decision?.decision === "skip" && "border-rose-200 bg-rose-50/40",
            )}
          >
            <div
              role="button"
              tabIndex={0}
              className="block w-full cursor-pointer rounded-md focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onOpen(item.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault()
                  onOpen(item.id)
                }
              }}
            >
              <ProductThumb
                url={item.image_url}
                alt={`${item.keyword} 的代表商品图`}
                className="h-40 w-full"
              />
            </div>
            <div className="mt-3">
              <KeywordBadges item={item} decision={decision} today={today} />
              <h2 className="mt-2 text-base font-semibold leading-snug">
                <button type="button" className="text-left hover:text-primary" onClick={() => onOpen(item.id)}>
                  {item.keyword}
                </button>
              </h2>
              <Secondary item={item} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <Metric label="月搜索量" value={formatCount(item.monthly_search_volume)} />
              <Metric label="商品数" value={formatCount(item.product_count)} />
              <Metric label="供需比" value={formatRatio(item.supply_demand_ratio)} />
              <Metric label="中位价" value={formatEuro(item.mid_price_eur)} />
            </dl>
            <div className="mt-3">
              <DecisionActions
                decision={decision}
                amazonUrl={item.amazon_de_search_url}
                onViewed={(viewedNext) => onViewed(item.id, viewedNext)}
                onDecision={(next) => onDecision(item.id, next)}
                onAmazon={() => onAmazon(item.id)}
              />
            </div>
          </article>
        )
      })}
    </div>
  )

  const table = (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full min-w-[1080px] border-collapse text-sm">
        <thead className="bg-secondary/70 text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">图片</th>
            <th className="px-3 py-2 font-medium">
              <SortButton active={sort === "keyword"} direction={direction} onClick={() => onSort("keyword")}>
                关键词
              </SortButton>
            </th>
            <th className="px-3 py-2 font-medium">
              <SortButton active={sort === "volume"} direction={direction} onClick={() => onSort("volume")}>
                月搜索量
              </SortButton>
            </th>
            <th className="px-3 py-2 font-medium">
              <SortButton active={sort === "products"} direction={direction} onClick={() => onSort("products")}>
                商品数
              </SortButton>
            </th>
            <th className="px-3 py-2 font-medium">
              <SortButton active={sort === "ratio"} direction={direction} onClick={() => onSort("ratio")}>
                供需比
              </SortButton>
            </th>
            <th className="px-3 py-2 font-medium">
              <SortButton active={sort === "price"} direction={direction} onClick={() => onSort("price")}>
                中位价
              </SortButton>
            </th>
            <th className="px-3 py-2 font-medium">标记</th>
            <th className="px-3 py-2 font-medium">操作</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const decision = decisions[item.id]
            const viewed = decision?.viewed === true
            return (
              <tr
                key={item.id}
                className={cn(
                  "border-t align-top",
                  !viewed && "bg-amber-50/80",
                  decision?.decision === "do" && "bg-emerald-50/70",
                  decision?.decision === "skip" && "bg-rose-50/60",
                )}
              >
                <td className="px-3 py-3">
                  <div
                    role="button"
                    tabIndex={0}
                    className="block w-16 cursor-pointer rounded-md focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => onOpen(item.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        onOpen(item.id)
                      }
                    }}
                  >
                    <ProductThumb
                      url={item.image_url}
                      alt={`${item.keyword} 的代表商品图`}
                      className="h-16 w-16"
                    />
                  </div>
                </td>
                <td className="max-w-md px-3 py-3">
                  <button
                    type="button"
                    className="text-left text-base font-semibold leading-snug hover:text-primary"
                    onClick={() => onOpen(item.id)}
                  >
                    {item.keyword}
                  </button>
                  <Secondary item={item} />
                </td>
                <td className="px-3 py-3 font-medium tabular-nums">{formatCount(item.monthly_search_volume)}</td>
                <td className="px-3 py-3 tabular-nums">{formatCount(item.product_count)}</td>
                <td className="px-3 py-3 tabular-nums" title="数据源给出的供需比，原样显示">
                  {formatRatio(item.supply_demand_ratio)}
                </td>
                <td className="px-3 py-3 tabular-nums">{formatEuro(item.mid_price_eur)}</td>
                <td className="px-3 py-3">
                  <KeywordBadges item={item} decision={decision} today={today} />
                </td>
                <td className="px-3 py-3">
                  <DecisionActions
                    decision={decision}
                    amazonUrl={item.amazon_de_search_url}
                    onViewed={(viewedNext) => onViewed(item.id, viewedNext)}
                    onDecision={(next) => onDecision(item.id, next)}
                    onAmazon={() => onAmazon(item.id)}
                  />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )

  if (layout === "card") return cards
  return (
    <>
      <div className="hidden lg:block">{table}</div>
      <div className="lg:hidden">{cards}</div>
    </>
  )
}

function SortButton({
  active,
  direction,
  onClick,
  children,
}: {
  active: boolean
  direction: "asc" | "desc"
  onClick: () => void
  children: string
}) {
  return (
    <button type="button" className={cn("inline-flex items-center gap-1", active && "text-foreground")} onClick={onClick}>
      {children}
      <span aria-hidden className="text-[10px]">
        {active ? (direction === "asc" ? "↑" : "↓") : ""}
      </span>
    </button>
  )
}
