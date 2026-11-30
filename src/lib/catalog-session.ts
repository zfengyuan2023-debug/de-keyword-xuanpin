import { mergeCatalog } from "./merge"
import { normalizeIngest } from "./normalize"
import type { CatalogFile, CatalogItem, IngestMode, IngestSummary } from "./types"

export type CatalogSnapshot = {
  items: CatalogItem[]
  first_seen: Record<string, string>
  snapshot_date: string | null
}

export type CatalogOverlay = {
  shipped_updated_at: string | null
  snapshot_date: string | null
  items: CatalogItem[]
  first_seen: Record<string, string>
}

export function ingestIntoCatalog(
  catalog: { items: CatalogItem[]; first_seen?: Record<string, string> },
  data: unknown,
  options: { filename?: string; mode: IngestMode },
): { snapshot: CatalogSnapshot; summary: IngestSummary } {
  const normalized = normalizeIngest(data, { filename: options.filename })
  if (normalized.items.length === 0) {
    throw new Error("文件里没有可用关键词，词库未改动")
  }
  const firstSeen = { ...(catalog.first_seen ?? {}) }
  for (const item of catalog.items) {
    if (!firstSeen[item.id]) firstSeen[item.id] = item.first_seen_date
  }
  const merged = mergeCatalog(catalog.items, normalized.items, normalized.snapshotDate, options.mode)
  for (const item of merged.items) {
    const remembered = firstSeen[item.id]
    if (remembered && remembered < item.first_seen_date) item.first_seen_date = remembered
    firstSeen[item.id] = item.first_seen_date
  }
  return {
    snapshot: {
      items: merged.items,
      first_seen: firstSeen,
      snapshot_date: normalized.snapshotDate,
    },
    summary: {
      added: merged.added,
      updated: merged.updated,
      removed: merged.removed,
      skipped_count: normalized.skipped.length,
      skipped_sample: normalized.skipped.slice(0, 20),
      total: merged.items.length,
      snapshot_date: normalized.snapshotDate,
      mode: options.mode,
    },
  }
}

/** A published keyword update wins. A same-build browser import stays. Decisions are not part of this choice. */
export function selectPublishedCatalog(
  shipped: CatalogItem[],
  shippedUpdatedAt: string | null,
  overlay: CatalogOverlay | null,
): CatalogItem[] {
  if (!overlay) return shipped
  if (overlay.shipped_updated_at !== shippedUpdatedAt) return shipped
  if (!Array.isArray(overlay.items) || overlay.items.length === 0) return shipped
  return overlay.items
}

export function toCatalogFile(current: CatalogFile, snapshot: CatalogSnapshot, updatedAt: string): CatalogFile {
  return {
    version: 1,
    updated_at: updatedAt,
    snapshot_date: snapshot.snapshot_date,
    first_seen: snapshot.first_seen,
    items: snapshot.items,
  }
}
