// ---------------------------------------------------------------------------
// THE TRAINING HE ENJOYS, READ (his ruling 15 Dec 2026; workout-types.ts builds it into the plan). Kept free of the plan
// engine's imports: running.ts liftingDaysFor reads classDayFrom, and onboarding-slots.ts imports running.ts.
// ---------------------------------------------------------------------------
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const dayIx = (day: string) => WEEK.indexOf(String(day).trim().toLowerCase().slice(0, 3))

export const WORKOUT_TYPES = ['circuits', 'hiit', 'classes', 'jumps'] as const
export type WorkoutType = (typeof WORKOUT_TYPES)[number]

/** His picks, read safely: known values only, in the setup order, each once. Anything else is nothing. */
export function enjoyedTrainingOf(profile: { enjoyed_training?: readonly string[] | null } | null | undefined): WorkoutType[] {
  const have = new Set(Array.isArray(profile?.enjoyed_training) ? profile!.enjoyed_training : [])
  return WORKOUT_TYPES.filter(t => have.has(t))
}

export function isWorkoutType(v: unknown): v is WorkoutType {
  return typeof v === 'string' && (WORKOUT_TYPES as readonly string[]).includes(v)
}

// ---------------------------------------------------------------------------
// Classes: which training day becomes the class-style session (read by running.ts liftingDaysFor)
// ---------------------------------------------------------------------------

/** Lifting keeps this many days before a class takes one. */
export const CLASS_DAY_LIFT_FLOOR = 3

/** The lifting day a class-style session takes, or null (no class pick, or lifting would fall under three days, or
 *  `canHold` false: his own pool cannot make a class-style session, so lifting keeps the day: P3b, the lead's review
 *  item 9, read by exercise-plan.ts classSessionPossible). The day whose loss leaves the fewest lifting days back to
 *  back; the latest on a tie. */
export function classDayFrom(liftDays: readonly string[], profile: { enjoyed_training?: readonly string[] | null; running_goal?: unknown }, canHold = true): string | null {
  if (!canHold || !enjoyedTrainingOf(profile).includes('classes') || profile.running_goal) return null
  if (liftDays.length <= CLASS_DAY_LIFT_FLOOR) return null
  const sorted = [...liftDays].sort((a, b) => dayIx(a) - dayIx(b))
  let best: { day: string; score: number } | null = null
  for (const day of sorted) {
    const rest = new Set(sorted.filter(d => d !== day).map(dayIx))
    let score = 0
    for (const i of rest) if (rest.has((i + 1) % 7)) score++
    if (!best || score <= best.score) best = { day, score }
  }
  return best?.day ?? null
}

