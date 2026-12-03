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
//
// THE ROWS THE PHONE WILL SAVE, BY NUMBER (1 Dec 2026, the lead's review M1/S1/S3). Typing Set 1 on the phone re-works
// the build-up toward that weight (rampToward, his 30 Nov bench): the weights and even the number of rows change. The
// watch had been sent the printed ladder once and a COUNT of rows done, so it showed 40 x 8 while the phone saved 45,
// and a warm-up ticked out of order on the phone left the two disagreeing. Now each row goes by its number, with the
// weight and reps its tick will save (the live ladder, a typed draft, a logged row's own numbers) and whether it is
// saved, worked out by the same functions SetGrid uses (set1SaidKg, liveRamp, warmupRowNumbersOf). Set 1's weight as he
// has said it rides along, so the watch's Set 1 and rest screens show the phone's Set 1 row, not the plan's figure.
import { formatRampSets, filterWarmupSets, filterLoggableSets, set1SaidKg, liveRamp, warmupRowNumbersOf } from './session-derive'
import { restAfterWarmupSeconds } from './warmup-rest'
import { prescribedRepsHigh } from './set-plausibility'
import type { Exercise, ExerciseSetLog } from './types'

export interface WatchRampRow {
  /** The row's own number: its tick is "Warm-up n". */
  n: number
  reps: number
  /** The weight its tick will save; absent for a row with none (bodyweight, or one he added with no weight yet). */
  kg?: number
  /** Saved on the phone. */
  done?: boolean
}

export interface WatchRamp {
  /** The build-up rows the phone draws, in order, by number. */
  warmups: WatchRampRow[]
  /** Build-up rows saved today (older watches read only this count). */
  warmupsDone: number
  /** Seconds of rest after the last build-up row, before Set 1; 0 for none. */
  warmupRestSeconds: number
  /** Set 1's weight as he has said it (typed or logged), when he has. */
  set1Kg?: number
}

/** What the phone holds beside the logs: a typed-but-unsaved box (useActiveSession's drafts) and the rows he added. */
export interface WatchRampHeld {
  draft: (id: string, setNumber: number) => { weight?: string; reps?: string; isBodyweight?: boolean } | undefined
  extras: (id: string) => number[]
}

const NONE: WatchRampHeld = { draft: () => undefined, extras: () => [] }

/** The build-up the phone draws for this row, or nothing when it draws none (no ramp, or one for another lift). */
export function watchRampFor(rowEx: Exercise, logs: ExerciseSetLog[], exerciseId: string, workingRestSeconds: number, held: WatchRampHeld = NONE): WatchRamp | Record<string, never> {
  const ramp = formatRampSets(rowEx)
  if (!ramp || ramp.kind === 'stale') return {}
  const printed = ramp.sets.map(r => ({ setNumber: r.setNumber, reps: r.reps, kg: 'kg' in r ? r.kg : undefined, percent: 'percent' in r ? r.percent : undefined }))
  const said = ramp.kind === 'kg'
    ? set1SaidKg(filterLoggableSets(logs, exerciseId, rowEx.name).find(l => l.set_number === 1), held.draft(exerciseId, 1))
    : null
  const live = liveRamp(printed, said, rowEx.suggested_load_kg, rowEx.name) ?? []
  const warmLogs = filterWarmupSets(logs, exerciseId, rowEx.name)
  const numbers = warmupRowNumbersOf(live.map(r => r.setNumber), warmLogs.map(l => l.set_number), held.extras(`${exerciseId}#warmup`))
  if (numbers.length === 0) return {}
  const warmups = numbers.map((n): WatchRampRow => {
    const log = warmLogs.find(l => l.set_number === n)
    if (log) {
      const kg = Number(log.weight_kg)
      return { n, reps: Number(log.reps_completed) || 0, ...(!log.is_bodyweight && kg > 0 ? { kg } : {}), done: true }
    }
    const row = live.find(r => r.setNumber === n)
    const draft = held.draft(`${exerciseId}#warmup`, n)
    const typedKg = parseFloat(draft?.weight ?? '')
    const typedReps = parseInt(draft?.reps ?? '', 10)
    // A row he added and has not typed has empty boxes on the phone: no reps, no weight, as its tick says.
    const reps = typedReps > 0 ? typedReps : row?.reps ?? 0
    const kg = !draft?.isBodyweight && typedKg > 0 ? typedKg : row?.kg
    return { n, reps, ...(kg != null ? { kg } : {}) }
  })
  return {
    warmups,
    warmupsDone: warmups.filter(w => w.done).length,
    warmupRestSeconds: restAfterWarmupSeconds({
      isLastWarmup: true,
      workingSetsLogged: 0,
      workingRestSeconds,
      isMainLift: rowEx.tier === 'tier_1_primary',
      repsHigh: prescribedRepsHigh(rowEx.reps),
    }),
    ...(said != null ? { set1Kg: said } : {}),
  }
}
