// ---------------------------------------------------------------------------
// A SHORT REST AFTER THE LAST WARM-UP, AND NONE BETWEEN THE OTHERS (24 Nov 2026).
//
// Ashley: "I noticed that warm up sets don't get rest timers. Why not?" They
// never had one, on purpose: a build-up set is followed by the next build-up,
// changing plates, not by the working rest. That is right BETWEEN warm-ups and
// wrong after the LAST one, where the next thing is the first heavy set. His
// "build it" the same day, on the shape below.
//
// CSCS basis (mine, recorded in BACKLOG): the last ramp set sits near the
// working weight, and the first working set should not be done short of breath
// from it. About a minute before ordinary work; 90 s before a main lift; two
// minutes before a heavy main lift (top of the range 6 reps or fewer), the
// load where incomplete phosphocreatine recovery costs reps. Never longer than
// the working rest the plan already prescribes for that lift.
//
// It only runs before the first working set: warm-ups logged after the work
// has started (logging late, or adding one) start nothing.
// ---------------------------------------------------------------------------

/** Seconds of rest after a warm-up set is ticked; 0 means no timer. */
export function restAfterWarmupSeconds(input: {
  /** The ticked row is the last warm-up row, the one directly above Set 1. */
  isLastWarmup: boolean
  /** Working sets of this lift already logged today. */
  workingSetsLogged: number
  /** The working rest the plan prescribes for this lift, in seconds (0 when unknown). */
  workingRestSeconds: number
  /** The day's main lift (tier 1). */
  isMainLift: boolean
  /** Top of the prescribed rep range, or null when it cannot be read. */
  repsHigh: number | null
}): number {
  if (!input.isLastWarmup || input.workingSetsLogged > 0) return 0
  const wanted = !input.isMainLift ? 60 : input.repsHigh != null && input.repsHigh <= 6 ? 120 : 90
  return input.workingRestSeconds > 0 ? Math.min(wanted, input.workingRestSeconds) : wanted
}

// ---------------------------------------------------------------------------
// AND A SHORT REST AFTER EVERY WARM-UP, GROWING WITH THE RAMP (3 Dec 2026, Ashley from the gym: "Warm up sets don't
// start a rest timer"; the lead's brief; CSCS, mine). The 24 Nov rule left the earlier build-up rows without one, which
// is right for an empty bar and wrong for the 70-85% rows near the top of a heavy ramp. Basis: a light row costs almost
// nothing, so about 30 s covers changing plates; each heavier row needs a little more, rising evenly to the rest the
// last warm-up already has (60-120 s, above). Rounded to 15 s so the clock reads cleanly. Never counted as working,
// never after work has started, and the same rest bar the working sets use, labelled for the warm-up.
// ---------------------------------------------------------------------------

/** Seconds after warm-up `index` (0-based) of `count`, when the last one gets `lastSeconds`; 0 means no timer. */
export function restBetweenWarmupsSeconds(input: { index: number; count: number; lastSeconds: number; workingSetsLogged: number }): number {
  const { index, count, lastSeconds, workingSetsLogged } = input
  if (workingSetsLogged > 0 || count < 1 || index < 0 || index >= count || !(lastSeconds > 0)) return 0
  if (index === count - 1) return lastSeconds
  const first = Math.min(30, lastSeconds)
  const raw = first + (lastSeconds - first) * (index / (count - 1))
  return Math.max(first, Math.round(raw / 15) * 15)
}

/** The rest engine's label for a rest between warm-ups: the lift's name, marked, so a working set's rest never matches. */
const WARMUP_REST_SUFFIX = ' warm-up'
export function warmupRestLabel(exerciseName: string): string {
  return `${exerciseName}${WARMUP_REST_SUFFIX}`
}
export function isWarmupRestLabel(label: string | null | undefined): boolean {
  return !!label && label.endsWith(WARMUP_REST_SUFFIX)
}
/** The lift a running rest belongs to, warm-up or working. */
export function restLiftName(label: string | null | undefined): string | null {
  if (!label) return null
  return isWarmupRestLabel(label) ? label.slice(0, -WARMUP_REST_SUFFIX.length) : label
}
