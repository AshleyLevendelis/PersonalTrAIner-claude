// ---------------------------------------------------------------------------
// THE LEVEL AS THE APP KNOWS IT. A leaf module (no imports) so load-prescription.ts can read it without a cycle
// (lifter-context imports exercise-plan, which imports load-prescription): the lead's re-review of f88f3f0, item 5.
// ---------------------------------------------------------------------------

const LEVELS = ['beginner', 'novice', 'intermediate', 'advanced'] as const
export type KnownLevel = typeof LEVELS[number]

/**
 * THE LEVEL AS THE APP KNOWS IT, or null (the lead's review of 3d32785, M6): the case is normalised ("Intermediate",
 * " novice "), and anything that is not one of the four levels is NOT KNOWN, never read as a known non-beginner.
 */
export function knownTrainingLevel(raw: string | null | undefined): KnownLevel | null {
  const v = (raw ?? '').trim().toLowerCase()
  return (LEVELS as readonly string[]).includes(v) ? v as KnownLevel : null
}
