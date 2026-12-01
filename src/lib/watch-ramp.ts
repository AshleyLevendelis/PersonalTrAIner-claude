// ---------------------------------------------------------------------------
// THE BUILD-UP FOR THE WATCH (his gym report, 1 Dec 2026: "the watch doesn't show warm up sets. For example deadlifts
// went straight to my working sets on the watch").
//
// The watch had been sent each lift's WORKING sets only, by design ("the watch counts working sets"), so a Trap Bar
// Deadlift with three build-up rows on the phone opened at "SET 1 OF 3, 95 kg" on the wrist. His 17 Sep ruling is a box
// for every set, the build-up marked and never counted; the watch now follows the phone.
//
// READ FROM THE SAME PLACE THE EXERCISE TAB READS IT: formatRampSets on the live row (the rows SetGrid draws), the
// warm-up logs through filterWarmupSets (the ramp counter's own count), and the rest after the LAST warm-up through
// restAfterWarmupSeconds (SetGrid's own rule, 24 Nov 2026). Never a second ladder.
// ---------------------------------------------------------------------------
import { formatRampSets, filterWarmupSets } from './session-derive'
import { restAfterWarmupSeconds } from './warmup-rest'
import { prescribedRepsHigh } from './set-plausibility'
import type { Exercise, ExerciseSetLog } from './types'

export interface WatchRamp {
  /** The build-up rows in order: reps, and the weight when the row has one. */
  warmups: { reps: number; kg?: number }[]
  /** Build-up rows already logged today (the phone's "Warm-up 2/3"). */
  warmupsDone: number
  /** Seconds of rest after the last build-up row, before Set 1; 0 for none. */
  warmupRestSeconds: number
}

/** The build-up the phone draws for this row, or nothing when it draws none (no ramp, or one for another lift). */
export function watchRampFor(rowEx: Exercise, logs: ExerciseSetLog[], exerciseId: string, workingRestSeconds: number): WatchRamp | Record<string, never> {
  const ramp = formatRampSets(rowEx)
  if (!ramp || ramp.kind === 'stale' || ramp.sets.length === 0) return {}
  return {
    warmups: ramp.sets.map(s => ({ reps: s.reps, ...('kg' in s ? { kg: s.kg } : {}) })),
    warmupsDone: filterWarmupSets(logs, exerciseId, rowEx.name).length,
    warmupRestSeconds: restAfterWarmupSeconds({
      isLastWarmup: true,
      workingSetsLogged: 0,
      workingRestSeconds,
      isMainLift: rowEx.tier === 'tier_1_primary',
      repsHigh: prescribedRepsHigh(rowEx.reps),
    }),
  }
}
