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

/**
 * A LEVEL NOT READ (P3b, the lead's review item 10): App fills a missing `training_experience` with 'novice' so the plan
 * can be built, and that fill reads, everywhere, as a known novice. App marks such a profile with this symbol (spreads keep
 * it, JSON and the database never see it), the way INJURIES_NOT_READ marks an injuries list not read, and the readers
 * that must fail safe ask `knownLevelOf`, never the raw field.
 */
export const LEVEL_NOT_READ: unique symbol = Symbol('level-not-read')

/** The level as the app KNOWS it for this profile: null when not one of the four, or when App filled it in. */
export function knownLevelOf(profile: { training_experience?: string | null } | null | undefined): KnownLevel | null {
  if (!profile || (profile as { [LEVEL_NOT_READ]?: boolean })[LEVEL_NOT_READ]) return null
  return knownTrainingLevel(profile.training_experience)
}
