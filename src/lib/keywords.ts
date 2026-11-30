import type { CatalogItem } from "./types"

/** 新 follows the keyword's own first_seen date against the dataset date, not the server clock. */
export function isKeywordNew(item: CatalogItem, dataDate: string): boolean {
  return dataDate.length > 0 && item.first_seen_date === dataDate
}
