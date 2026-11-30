export function berlinToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

export function dayBefore(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

export function asIsoDate(value: unknown): string | null {
  if (typeof value !== "string") return null
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/)
  if (match) return match[1]
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return null
  return berlinToday(parsed)
}

export function dateFromFilename(name: string): string | null {
  const match = name.match(/(20\d{2})[-_]?(\d{2})[-_]?(\d{2})/)
  if (!match) return null
  const iso = `${match[1]}-${match[2]}-${match[3]}`
  const [year, month, day] = iso.split("-").map(Number)
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null
  }
  return iso
}
