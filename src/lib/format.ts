export function formatCount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—"
  const digits = Number.isInteger(value) ? 0 : 1
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: digits,
  }).format(value)
}

export function formatEuro(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—"
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
  }).format(value)
}

export function formatRatio(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—"
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 }).format(value)
}

export function formatGrowth(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—"
  const percent = value * 100
  const sign = percent > 0 ? "+" : ""
  return `${sign}${percent.toFixed(1)}%`
}
