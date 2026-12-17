/**
 * Keys compared by code unit, never by locale, so a stored print reads the same on every phone (P3g).
 * A value as text that reads the same however it was built (in memory, or read back from a jsonb column, which reorders
 * keys: shorter first, then bytewise) — keys sorted, undefined keys left out. Moved out of offer-still-holds.ts (P3f) so
 * the ease-off's and lighter-today's format fingerprints share the one definition.
 */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`
  }
  return JSON.stringify(value ?? null)
}
