import type { Decision, DecisionPatch, DecisionValue } from "./types"

export function emptyDecision(now: string): Decision {
  return {
    viewed: false,
    viewed_at: null,
    decision: null,
    updated_at: now,
  }
}

export function applyDecision(
  current: Decision | undefined,
  patch: DecisionPatch,
  now: string,
): Decision {
  const decision = patch.decision !== undefined ? patch.decision : (current?.decision ?? null)
  let viewed = patch.viewed ?? current?.viewed ?? false
  if ((patch.decision === "do" || patch.decision === "skip") && patch.viewed !== false) {
    viewed = true
  }
  let viewedAt = current?.viewed_at ?? null
  if (!viewed) viewedAt = null
  else if (!viewedAt) viewedAt = now
  return {
    viewed,
    viewed_at: viewedAt,
    decision,
    updated_at: now,
  }
}

export function isDecisionValue(value: unknown): value is DecisionValue {
  return value === "do" || value === "skip"
}

export function parseDecision(value: unknown, fallbackNow: string): Decision | null {
  if (!value || typeof value !== "object") return null
  const record = value as Record<string, unknown>
  const viewed = record.viewed === true
  const decision = record.decision == null ? null : isDecisionValue(record.decision) ? record.decision : undefined
  if (decision === undefined) return null
  if (record.viewed != null && typeof record.viewed !== "boolean") return null
  const updated =
    typeof record.updated_at === "string" && record.updated_at ? record.updated_at : fallbackNow
  const viewedAt =
    typeof record.viewed_at === "string"
      ? record.viewed_at
      : viewed
        ? updated
        : null
  return {
    viewed,
    viewed_at: viewed ? viewedAt : null,
    decision,
    updated_at: updated,
  }
}

export function mergeDecisionMaps(
  current: Record<string, Decision>,
  incoming: Record<string, Decision>,
  mode: "merge" | "replace",
): { decisions: Record<string, Decision>; imported: number } {
  if (mode === "replace") {
    return { decisions: { ...incoming }, imported: Object.keys(incoming).length }
  }
  const next = { ...current }
  let imported = 0
  for (const [id, decision] of Object.entries(incoming)) {
    const existing = next[id]
    if (!existing || decision.updated_at >= existing.updated_at) {
      next[id] = decision
      imported += 1
    }
  }
  return { decisions: next, imported }
}
