import { berlinToday } from "./dates"
import { store } from "./store"
import type { BoardPayload } from "./types"

export async function getBoardPayload(): Promise<BoardPayload> {
  try {
    const { catalog, decisions } = await store.getBoard()
    const latest =
      catalog.snapshot_date ??
      catalog.items.reduce<string | null>((max, item) => {
        if (!max || item.last_seen_date > max) return item.last_seen_date
        return max
      }, null)
    return {
      items: catalog.items,
      decisions: decisions.decisions,
      today: berlinToday(),
      latest_snapshot: latest,
      error: null,
      catalog_updated_at: catalog.updated_at,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "读取词库失败"
    return {
      items: [],
      decisions: {},
      today: berlinToday(),
      latest_snapshot: null,
      error: message,
      catalog_updated_at: null,
    }
  }
}
