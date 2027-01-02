// ---------------------------------------------------------------------------
// THE NEXT SET'S WEIGHT, NUDGED BY THE REPS JUST DONE — his ruling 23 Nov 2026, "1" (from three options: per lift
// plus a tap-free nudge, over asking after every set every week, and over leaving it). The once-per-lift
// Too easy / About right / Too hard question stays; this adds no tap. It reads the reps he LOGGED on the set above
// and, only when they land clearly outside the prescribed range, moves the next set's blank weight one step.
//
// CSCS basis (mine, recorded in BACKLOG): straight sets at a fixed load lose a rep or so per set to fatigue, so a set
// one rep either side of the range is the plan working, not a wrong weight. THREE OR MORE reps over the top of the
// range is about three reps further from failure than the set asked for, which is roughly 7-10% of load: the next
// set goes up ONE step (about 5%, at least one plate step), deliberately the cautious half, because fatigue keeps
// building through the session and the lift's own question moves next session. TWO OR MORE under the bottom is a
// load the set cannot reach: the next set comes down about 5% (on a small load only when the lighter weight fits the reps
// he got better than this one does). Never in the testing week (it has its own per-set
// ask), a deload, the first session back from a break, a stepped (pyramid) prescription, a timed or distance set,
// a warm-up, a drop or a bodyweight set; and never past a stated kit limit.
// ---------------------------------------------------------------------------

import { nextSetRungsKg, probeNextKg, plateStepKg, statedCeilingKg, loadingMode, effectiveLoadingCeilingKg, getLoadingCeilingKg, categorize, smallestStepKg, lightestStepDownKg, isExternallyLoaded } from './load-prescription'
import { outgrownWeightKg, sessionRaiseCeilingKg, type MoveShape } from './outgrown'
import { progressionShape, isSmallLoad, repShapeFor } from './progression-engine'
import { stepDownFits, repsFirstTarget, repsAfterStep } from './reps-first'
import { onRackOf } from './dumbbell-rack'
import { lifterContextOf } from './lifter-context'
import type { ExerciseEntry } from './exercise-db'
import type { UserProfile } from './types'
import { carriedWeightFor, tooMuchTodayKg, type CarrySet } from './set-row'
import { repsLookImpossible } from './set-plausibility'

/** Reps over the top of the range that move the next set up. */
const NUDGE_UP_OVER_TOP = 3
/** Reps under the bottom of the range that move the next set down. */
const NUDGE_DOWN_UNDER_BOTTOM = 2

export interface NudgeSet extends CarrySet {
  reps_completed: number
  rpe?: number | null
}

export interface SetNudge {
  kg: number
  direction: 'up' | 'down'
  fromSet: number
  reps: number
  /** The nudge stopped at the implement's ceiling (or his stated limit): the line says so. */
  atCeiling?: boolean
}

/** "9-11" -> [9, 11], "8" -> [8, 8]; null for a timed or distance prescription ("30s", "40m") or none. */
export function repRange(prescribedReps: string | null | undefined): [number, number] | null {
  const text = (prescribedReps ?? '').trim()
  if (!text || /[a-z]/i.test(text.replace(/reps?/i, ''))) return null
  const m = /^(\d+)(?:\s*[-–]\s*(\d+))?/.exec(text)
  if (!m) return null
  const lo = Number(m[1])
  const hi = m[2] != null ? Number(m[2]) : lo
  return lo > 0 && hi >= lo ? [lo, hi] : null
}

export function setNudgeFor(input: NudgeAsk): SetNudge | null { return onRackOf(input.profile, () => nudgeOnTheRack(input)) }
type NudgeAsk = Parameters<typeof nudgeOnTheRack>[0]
function nudgeOnTheRack(input: {
  setNumber: number
  loggedWorkingSets: readonly NudgeSet[]
  prescribedReps: string | null | undefined
  perSetLoadKg?: readonly (number | null)[]
  entry: ExerciseEntry | undefined
  profile: UserProfile | null | undefined
  /** False in the testing week, a deload, the first session back from a break, or on an unloaded lift. */
  enabled: boolean
  /**
   * Never UP today (the lead's review S4, 30 Nov 2026): from 28 weeks pregnant (no new heavier weights, a hard stop),
   * or a lift eased for being away (its first session back holds). Down still applies.
   */
  noUp?: boolean
  /**
   * The weight today's session started from (the card's number for set 1). A chain of nudges never takes the lift past
   * one session's raise from it (the lead's review S6). Absent: the first working set he logged today.
   */
  sessionStartKg?: number | null
}): SetNudge | null {
  if (!input.enabled || input.setNumber < 2) return null
  const range = repRange(input.prescribedReps)
  if (!range) return null
  const carry = carriedWeightFor(input.setNumber, input.loggedWorkingSets, input.perSetLoadKg)
  if (!carry || carry.isBodyweight || !(carry.kg > 0)) return null
  const above = input.loggedWorkingSets.find(l => l.set_number === carry.fromSet)
  const reps = Number(above?.reps_completed)
  if (!Number.isFinite(reps) || reps <= 0) return null
  const [lo, hi] = range
  // A REP COUNT NOBODY DID (his "Ask once, then save", 14 Nov 2026) never moves a weight.
  if (repsLookImpossible(reps, hi)) return null
  if (reps >= hi + NUDGE_UP_OVER_TOP) {
    if (input.noUp) return null
    // ...AND A STEP UP IS CHECKED FOR SIZE THE SAME WAY (reps-first.ts): where one step is a big jump, the set has to reach
    // the number that earns it. 18 reps on a 10-15 at 5 kg is not two reps at 7.5.
    if (input.entry && isSmallLoad(carry.kg, input.entry.name) && reps < repsFirstTarget(carry.kg, smallestStepKg(input.entry, carry.kg), range, repShapeFor(input.entry.name, lifterContextOf(input.profile) ?? {}))) return null
    const oneStep = nextSetRungsKg(carry.kg, input.entry, input.profile)[0], tooMuch = tooMuchTodayKg(input.loggedWorkingSets, carry.kg, lo)
    // (Nor to a weight he could not take the range's bottom at, or one he has already been short with today.)
    if (oneStep != null && (tooMuch != null && oneStep >= tooMuch || input.entry && isSmallLoad(carry.kg, input.entry.name) && repsAfterStep(carry.kg, reps, 2, oneStep) < lo)) return null
    // ONE SESSION'S CEILING (S6; outgrown.ts): the same 10% / 5% and one step for a lifter barred from catching up, from
    // the weight the session started at, so set 2, 3 and 4 nudging in turn cannot pass what the card itself allows.
    const shape: MoveShape = input.entry ? progressionShape(input.entry.name, lifterContextOf(input.profile) ?? {}) : { lowerBodyCompound: false, noCatchUp: true }
    const firstLogged = [...input.loggedWorkingSets].sort((a, b) => a.set_number - b.set_number).find(l => Number(l.weight_kg) > 0)
    const start = input.sessionStartKg != null && input.sessionStartKg > 0 ? input.sessionStartKg : Number(firstLogged?.weight_kg ?? carry.kg)
    const sessionCeiling = sessionRaiseCeilingKg(start, plateStepKg(input.entry ? loadingMode(input.entry) : 'stack', start), shape)
    const followed = followUpKg(carry.kg, reps, lo, hi, oneStep, input.entry, input.profile, shape)
    const wanted = followed == null ? null : tooMuch != null && followed >= tooMuch ? oneStep! : Math.min(followed, sessionCeiling)
    // NEVER PAST THE IMPLEMENT (the lead, 4 Dec 2026, the simulator's F4: 147 of 3,000, a dumbbell hip thrust nudged to
    // 56-60 kg over a 48 kg dumbbell, a Russian twist to 14 over 12): the nudge checked his stated limit only. Every
    // path clamps to the ceiling, and the line says it stopped there.
    const ceiling = input.entry
      ? (input.profile ? effectiveLoadingCeilingKg(input.entry, categorize(input.entry), input.profile) : getLoadingCeilingKg(input.entry, categorize(input.entry)))
      : Infinity
    const kg = wanted == null ? null : Math.min(wanted, ceiling)
    return kg != null && kg > carry.kg ? { kg, direction: 'up', fromSet: carry.fromSet, reps, ...(kg < wanted! ? { atCeiling: true } : {}) } : null
  }
  if (reps <= lo - NUDGE_DOWN_UNDER_BOTTOM) {
    const down = probeNextKg(carry.kg, 'hard', input.entry, input.profile)
    // Never lighter than the implement goes: an empty bar has no 17.5.
    const kg = input.entry && isExternallyLoaded(input.entry) ? Math.max(down, lightestStepDownKg(input.entry)) : down
    // A STEP DOWN IS CHECKED FOR SIZE ON A SMALL LOAD (22 Dec 2026, reps-first.ts stepDownFits): 12 reps on a 14-17 at 5 kg
    // is not a reason to halve the weight. The next set stays, and does the reps it can.
    if (input.entry && isSmallLoad(carry.kg, input.entry.name) && !stepDownFits(carry.kg, carry.kg - kg, reps, lo)) return null
    return kg < carry.kg ? { kg, direction: 'down', fromSet: carry.fromSet, reps } : null
  }
  return null
}

/**
 * HOW FAR UP, WHEN THE SET ABOVE BEAT THE RANGE BY A LOT (30 Nov 2026, his push day: bench printed at 52.5 kg for 6-8,
 * lifted 60 x 10, 80 x 6, 90 x 6, 95 x 6). One step was right for a set that just cleared the margin and far too
 * timid for one that buried it. CSCS, mine: the rest of the session follows the set by the SAME rule the plan already
 * uses for a weight clearly outgrown between sessions (outgrown.ts): the set read as taken to the limit (the app's
 * standing safe read), its estimated max carried to the TOP of the range, in whole steps of the implement, never more
 * than one session's raise (outgrown.ts sessionRaiseCeilingKg, from the weight the session STARTED at), never past a stated kit
 * limit, and never less than the one step the nudge already gave. Each later set reads the set just done, so a lifter
 * who keeps clearing the range keeps climbing set by set, and one who lands in it stays.
 */
function followUpKg(
  carriedKg: number,
  reps: number,
  lo: number,
  hi: number,
  oneStep: number | undefined,
  entry: ExerciseEntry | undefined,
  profile: UserProfile | null | undefined,
  shape: MoveShape,
): number | null {
  const step = plateStepKg(entry ? loadingMode(entry) : 'stack', carriedKg)
  const outgrown = outgrownWeightKg(carriedKg, [reps], lo, hi, step, shape)
  const best = Math.max(oneStep ?? 0, outgrown ?? 0)
  if (!(best > carriedKg)) return null
  const stated = entry && profile ? statedCeilingKg(entry, profile) : null
  if (stated != null && best > stated) return oneStep != null && oneStep > carriedKg ? oneStep : null
  return best
}
