import { Badge } from "@/components/ui/badge"
import { isKeywordNew } from "@/lib/keywords"
import type { CatalogItem, Decision } from "@/lib/types"
import { cn } from "cn"

export function KeywordBadges({
  item,
  decision,
  today,
}: {
  item: CatalogItem
  decision: Decision | undefined
  today: string
}) {
  const viewed = decision?.viewed === true
  const tag = decision?.decision ?? null
  return (
    <div className="flex flex-wrap items-center gap-1">
      {isKeywordNew(item, today) ? (
        <Badge className="bg-blue-700 text-white hover:bg-blue-700">新</Badge>
      ) : null}
      {item.rating ? (
        <Badge
          className={cn(
            "hover:bg-inherit",
            item.rating === "S" && "bg-amber-700 text-white hover:bg-amber-700",
            item.rating === "A" && "bg-emerald-700 text-white hover:bg-emerald-700",
            item.rating === "B" && "bg-stone-600 text-white hover:bg-stone-600",
          )}
        >
          {item.rating}
        </Badge>
      ) : null}
      <Badge variant={viewed ? "secondary" : "outline"} className={cn(!viewed && "border-amber-400 text-amber-800")}>
        {viewed ? "已查看" : "未查看"}
      </Badge>
      {tag === "do" ? <Badge className="bg-emerald-700 text-white hover:bg-emerald-700">做</Badge> : null}
      {tag === "skip" ? <Badge className="bg-rose-700 text-white hover:bg-rose-700">不做</Badge> : null}
    </div>
  )
}
