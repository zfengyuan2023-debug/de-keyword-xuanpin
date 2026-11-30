import { Suspense } from "react"
import { KeywordBoard } from "@/components/keyword-board"
import type { BoardPayload, CatalogFile } from "@/lib/types"
import catalogJson from "../../data/keywords.json"

const catalog = catalogJson as CatalogFile

function latestSnapshot(file: CatalogFile): string | null {
  return (
    file.snapshot_date ??
    file.items.reduce<string | null>((max, item) => {
      if (!max || item.last_seen_date > max) return item.last_seen_date
      return max
    }, null)
  )
}

export default function Page() {
  const latest = latestSnapshot(catalog)
  const initial: BoardPayload = {
    items: catalog.items,
    decisions: {},
    today: latest ?? "",
    latest_snapshot: latest,
    error: catalog.items.length > 0 ? null : "词库是空的",
    catalog_updated_at: catalog.updated_at,
  }
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted-foreground">正在打开选品台…</p>}>
      <KeywordBoard initial={initial} />
    </Suspense>
  )
}
