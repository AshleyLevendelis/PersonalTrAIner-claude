// ---------------------------------------------------------------------------
// VISION-ARCHITECTURE.md §3.3/§3.4 — writes a parsed, non-ambiguous
// interpretation through the SAME facades SetGrid.tsx uses (useActiveSession's
// logSet, never saveSet directly) so a chat-logged set is indistinguishable
// from a tap-logged one in the store. Takes the hook's functions as
// parameters rather than being a hook itself — this runs from
// ChatAssistant.tsx's event handlers, not render, and pure dependency
// injection keeps it unit-testable without mounting React.
// ---------------------------------------------------------------------------

import type { ParsedSetGroup } from './set-parse'
import type { SaveSetInput } from './set-log-store'
import type { ExerciseSetLog } from './types'
import { nextExtraSetNumber } from './session-derive'
import { isOwnNumber } from './circuit-sets'
import { nextOwnSetNumber } from './own-workout'
import { loggedLater, type OwnCorrection } from './own-correct'
import { prescriptionUnit } from './set-log-store'
import { saveCardioLog } from './cardio-log-store'
import { effortForRpe, effortLabel } from './cardio-effort'

export interface LogWorkoutContext {
  profileId: string
  date: string
  weekNumber: number
  dayName: string
  setsFor: (exerciseId: string, exerciseName?: string) => ExerciseSetLog[]
  /** HIS OWN WORKOUT'S SETS OF THE LIFT, which setsFor leaves out: what a correction is of when he logged them last. */
  ownSetsFor?: (exerciseId: string, exerciseName: string) => { rows: ExerciseSetLog[]; taken: number[] }
  logSet: (input: SaveSetInput) => ExerciseSetLog | null
  declareOffPlan: (name: string) => void
  /** name -> prescribed set count, for exercises that ARE in today's plan (off-plan exercises pass 0). */
  todaysPlanSetCounts: Map<string, number>
  /** name -> today's suggested_load_kg, for exercises that ARE in today's plan and are externally loaded. Used only for the §3.5 progression-moment receipt note — never a write. */
  todaysPlanLoads: Map<string, number>
  /**
   * This log CORRECTS what is already recorded for these exercises today
   * rather than adding to it. Clears each exercise's existing sets for the
   * day before writing, so a re-stated "no, it was 3x10" replaces the wrong
   * 3x8 instead of sitting alongside it.
   *
   * Opt-in, and it must stay that way: "I did three more sets" is the common
   * case and appending is correct there. Requires deleteSet — without it this
   * flag is ignored rather than half-applied.
   */
  replaceExisting?: boolean
  /** `isWarmup` is part of a row's identity — without it this deletes the WORKING set of the same number. */
  deleteSet?: (key: { exerciseId: string; setNumber: number; isWarmup: boolean; dropIndex: number }) => void
}

/**
 * VISION-ARCHITECTURE.md §3.5 — "the moment prescriptions stop being
 * guesses." Scoped down from the full detector (2-consecutive-sessions,
 * propose_load_recalibration) to just the receipt-level language: a
 * single logged weight >15% off the plan's suggested load gets one line
 * saying what changes. No plan write here — the existing progression
 * engine (getDoubleProgressionRecommendation, already reading
 * exercise_set_logs the same way for tap-logged sets) is what actually
 * derives next session's number from this row; NL-logged sets already go
 * through the identical store, so the "flip to logged provenance" §3.5
 * describes happens for free once this row exists — no separate write.
 */
const MATERIAL_DIVERGENCE_FRACTION = 0.15

function progressionNote(loggedWeightKg: number, prescribedLoadKg: number | undefined): string | undefined {
  if (prescribedLoadKg == null || prescribedLoadKg <= 0) return undefined
  const divergence = (loggedWeightKg - prescribedLoadKg) / prescribedLoadKg
  if (Math.abs(divergence) < MATERIAL_DIVERGENCE_FRACTION) return undefined
  return divergence > 0
    ? 'Heavier than the estimate — next session builds from your numbers.'
    : 'Lighter than the estimate — next session builds from your numbers.'
}

export interface LogWorkoutReceiptRow {
  label: string
  detail: string
  note?: string
}

/**
 * Fills free PRESCRIBED slots (1..prescribedSets) first, in order, then
 * overflows into extra-set numbers past everything ever used — never the
 * reverse. `nextExtraSetNumber` alone always returns a number past the
 * prescription, which is correct for the "+ Add Set" button (there is
 * always already-prescribed content ahead of it) but wrong here: the
 * FIRST NL-logged set for a freshly-prescribed exercise must land in slot
 * 1, not slot `prescribedSets + 1`.
 */
function allocateSetNumbers(count: number, prescribedSets: number, loggedSetNumbers: number[]): number[] {
  const used = new Set(loggedSetNumbers)
  const result: number[] = []
  for (let i = 1; i <= prescribedSets && result.length < count; i++) {
    if (!used.has(i)) { result.push(i); used.add(i) }
  }
  while (result.length < count) {
    const next = nextExtraSetNumber(prescribedSets, loggedSetNumbers, result)
    result.push(next)
  }
  return result
}

function ownNumbers(count: number, own: { rows: ExerciseSetLog[]; taken: number[] }): number[] {
  const out = own.rows.map(l => l.set_number).filter(isOwnNumber).slice(0, count)
  while (out.length < count) out.push(nextOwnSetNumber([...own.taken, ...out], { sets: [] }))
  return out
}

/**
 * Writes every set in every non-ambiguous group. Callers must have already
 * filtered out groups whose `resolution === 'ambiguous'` or whose
 * `ambiguity` is set — those block the whole turn (§3.1: "at most one
 * plan-mutation proposal per turn" extends here to "resolve every
 * ambiguity before any of this turn's sets write," so a partially-parsed
 * message never silently logs half of what was said).
 */
export interface LoggedSetKey {
  exerciseId: string
  setNumber: number
}

/**
 * A set as it stood BEFORE a correction replaced it — enough to write it back
 * exactly, which is why it is a whole SaveSetInput and not a natural key.
 *
 * Added 5 Sep 2026. Undo for a chat log was a pure delete of what this turn
 * wrote, which is right for "I did three more sets" and silently destructive
 * for "no, 3x10 deadlifts": the correction deleted the original three sets,
 * undo deleted the three replacing them, and the trainee was left with none of
 * the six — having tapped a button labelled Undo. Same lesson as
 * restoreStepsForDate: when a write REPLACES rather than appends, its inverse
 * has to carry what it replaced.
 */
export type ReplacedSetPreImage = SaveSetInput

export function executeLogWorkout(groups: ParsedSetGroup[], ctx: LogWorkoutContext): {
  rows: LogWorkoutReceiptRow[]
  totalSets: number
  loggedKeys: LoggedSetKey[]
  replacedSets: number
  replacedLogs: ReplacedSetPreImage[]
  /** Corrections made to a workout of his own: its record follows (own-correct.ts). */
  ownCorrections: OwnCorrection[]
  /** The cardio this turn wrote, by the client id its Undo deletes by. */
  cardioLogged: string[]
  /** Cardio the store REFUSED — said on the receipt, never counted as logged. */
  cardioRefused: number
} {
  const rows: LogWorkoutReceiptRow[] = []
  const loggedKeys: LoggedSetKey[] = []
  const replacedLogs: ReplacedSetPreImage[] = []
  const cardioLogged: string[] = []
  const ownCorrections: OwnCorrection[] = []
  let cardioRefused = 0
  let totalSets = 0
  let replacedSets = 0

  for (const group of groups) {
    if (group.routesToCardio) {
      // LOGGED LIKE THE SCREENS LOG IT, since 24 Sep 2026. This wrote an RPE
      // of 5 nobody chose, stored the whole "30 min walk" phrase as the
      // activity, read back "Cardio", and pushed its receipt row whether or
      // not the store took the write — so "0 min walk" was refused and still
      // reported as logged. Now: the activity's name, her effort (the parse
      // never lets a cardio group through without one), the read-back in the
      // screen's own words, and a refusal said as a refusal.
      const activity = group.cardioActivity ?? group.matchedRawPhrase
      const minutes = group.cardioMinutes ?? 0
      const effort = effortForRpe(group.cardioRpe)
      const view = group.cardioRpe != null
        ? saveCardioLog({
          userId: ctx.profileId,
          date: ctx.date,
          activityName: activity,
          durationMinutes: minutes,
          intensityRpe: group.cardioRpe,
        })
        : null
      if (view) {
        if (view.clientId) cardioLogged.push(view.clientId)
        rows.push({ label: activity, detail: `${minutes} min${effort ? ` · ${effortLabel(effort)}` : ''}` })
      } else {
        cardioRefused++
        rows.push({ label: activity, detail: `${minutes} min`, note: "Not saved — that length doesn't look right. Tell me the minutes again." })
      }
      continue
    }

    if (!group.exerciseId || !group.exerciseName || group.sets.length === 0) continue
    const exerciseId = group.exerciseId
    const exerciseName = group.exerciseName

    // WHOSE SETS A CORRECTION IS OF (25 Dec 2026): the plan's, or his own workout's where those were logged later.
    const planLogs = ctx.setsFor(exerciseId, exerciseName)
    const mine = ctx.replaceExisting && ctx.deleteSet ? ctx.ownSetsFor?.(exerciseId, exerciseName) : undefined
    const own = mine && loggedLater(mine.rows, planLogs) ? mine : null
    const isOffPlan = !own && !ctx.todaysPlanSetCounts.has(exerciseName)
    if (isOffPlan) ctx.declareOffPlan(exerciseName)
    const prescribedSets = ctx.todaysPlanSetCounts.get(exerciseName) ?? 0

    // A CORRECTION REPLACES; IT NEVER APPENDS.
    //
    // Found live: Ashley logged deadlifts, the reps came out wrong, she said
    // "No 3x10 deadlifts" — and the app wrote sets 4, 5 and 6 alongside the
    // wrong 1, 2 and 3. Her log read "3 working sets · 6 logged", and every
    // future weight for that lift would have built on six sets she never did.
    //
    // allocateSetNumbers below is append-only by design and that is right for
    // "I did three more" — the bug was that nothing above it could tell the
    // two apart. When the caller says this is a correction, the exercise's
    // existing sets for the day go first, so the allocator sees a clean slate
    // and refills from set 1.
    //
    // AND IT IS RECORDED BEFORE IT IS DESTROYED. Undo is offered on the very
    // next line of the receipt, and a delete-only undo would have left the
    // trainee with neither the wrong sets nor the right ones. The pre-image
    // below is what makes Undo mean "put it back".
    const existingLogs = own ? own.rows : planLogs
    if (ctx.replaceExisting && ctx.deleteSet) {
      for (const l of existingLogs) {
        replacedLogs.push({
          userId: ctx.profileId,
          date: ctx.date,
          weekNumber: ctx.weekNumber,
          day: ctx.dayName,
          exerciseId,
          exerciseName,
          setNumber: l.set_number,
          weightKg: l.weight_kg,
          repsCompleted: l.reps_completed,
          rpe: l.rpe ?? null,
          unit: l.unit,
          isBodyweight: l.is_bodyweight,
          isWarmup: l.is_warmup,
          addedLoadKg: l.added_load_kg ?? null,
        })
        // THE SAME ROW IT JUST SAVED A COPY OF. The pre-image three lines
        // above already carries `isWarmup: l.is_warmup`; the delete did not,
        // so a correction touching a build-up row would have removed the
        // working set beside it and left the build-up in place.
        ctx.deleteSet({ exerciseId, setNumber: l.set_number, isWarmup: !!l.is_warmup, dropIndex: l.drop_index ?? 0 })
        replacedSets++
      }
    }
    const loggedSetNumbers = ctx.replaceExisting && ctx.deleteSet ? [] : existingLogs.map(l => l.set_number)
    // His own workout's keep the numbers they had, and any more follow on in its own band, never on the plan's rows.
    const setNumbers = own ? ownNumbers(group.sets.length, own) : allocateSetNumbers(group.sets.length, prescribedSets, loggedSetNumbers)
    const now: OwnCorrection['now'] = []

    // Counted from what the STORE accepted, never from what was parsed. The
    // store refuses a weight nobody lifts (set-plausibility.ts), and a receipt
    // built from group.sets.length would then read "3 x 8 @ 900kg" over three
    // rows that do not exist — the same class of lie as the six deadlift sets
    // above, arriving from the other direction.
    let writtenSets = 0
    group.sets.forEach((set, i) => {
      const setNumber = setNumbers[i]
      const saved = ctx.logSet({
        userId: ctx.profileId,
        date: ctx.date,
        weekNumber: ctx.weekNumber,
        day: ctx.dayName,
        exerciseId,
        exerciseName,
        setNumber,
        weightKg: set.weightKg,
        addedLoadKg: set.addedLoadKg ?? null,
        repsCompleted: set.reps,
        rpe: set.rpe ?? null,
        unit: prescriptionUnit(),
        isBodyweight: set.isBodyweight,
        ...(group.bareName ? { bareName: true } : {}),
      })
      if (!saved) return
      writtenSets++
      totalSets++
      loggedKeys.push({ exerciseId, setNumber })
      now.push({ setNumber, weightKg: set.weightKg, repsCompleted: set.reps })
    })
    if (own) ownCorrections.push({ exerciseId, was: own.rows.map(l => l.set_number), now })

    // Every set refused. Say so rather than dropping the exercise out of the
    // receipt silently — a trainee who told the coach a number and sees no
    // row for it cannot tell whether it was misheard or thrown away.
    if (writtenSets === 0) {
      rows.push({
        label: exerciseName,
        detail: 'Not logged',
        note: "That weight is past anything I can record — tell me the number again and I'll log it.",
      })
      continue
    }

    // "+15kg", never a bare "15kg" — the receipt is the trainee's confirmation
    // of what we recorded, and a bare figure beside a chin-up reads as the
    // weight of the lift itself.
    const first = group.sets[0]
    const weightLabel = first?.addedLoadKg != null
      ? `BW +${first.addedLoadKg}kg`
      : first?.isBodyweight ? 'BW' : `${first?.weightKg}kg`
    const repsLabel = group.sets[0]?.repsRangeLabel ?? String(group.sets[0]?.reps)
    const note = group.resolution === 'unknown'
      ? 'Logged as a custom exercise — counts toward volume/history, excluded from progression'
      : isOffPlan
        ? "Not in today's plan — added to Additional Work"
        : !own && !group.sets[0]?.isBodyweight
          ? progressionNote(group.sets[0]?.weightKg ?? 0, ctx.todaysPlanLoads.get(exerciseName))
          : undefined
    rows.push({
      label: exerciseName,
      detail: `${writtenSets} × ${repsLabel} @ ${weightLabel}`,
      note,
    })
  }

  return { rows, totalSets, loggedKeys, replacedSets, replacedLogs, ownCorrections, cardioLogged, cardioRefused }
}
