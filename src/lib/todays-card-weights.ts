// ---------------------------------------------------------------------------
// TODAY'S CARD WEIGHTS — the number each lift's row SHOWS today, and why (Builder E's ask, 28 Nov 2026: the coach's
// sets/reps/weight card must measure from the card's number, and copying TodayPanel's effect would be a second rule).
// Moved here verbatim from TodayPanel: the double-progression answer read against the plan's own week (cardLoadFor),
// the break easing (liftLayoff / layoffWeightFrom), the from-28-weeks hold, a weight he set himself left alone; and
// liveRowExercise, which puts those numbers on the row (and eases a printed weight after a break).
// ---------------------------------------------------------------------------

import { getDoubleProgressionRecommendation, getAddedLoadProgression, withWorkingLoadKg, cardLoadFor, type DoubleProgressionRecommendation, type WorkingSetContext } from './progression-engine'
import { easesWeights, easeWeightKg, easeAddedKg, layoffWeightFrom, liftLayoff, type LayoffStatus } from './layoff'
import { layoffLiftNote, staleLiftNote } from './coach-voice'
import { planDaysForDate } from './plan-week'
import { lateInPregnancy, PREGNANCY_HOLD_NOTE } from './health-conditions'
import { prescribedRepsHigh } from './set-plausibility'
import { getExerciseEntry, type ExerciseEntry } from './exercise-db'
import { getLastSessionSets } from './set-log-store'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { RelatedCardArgs, RelatedCardWeight } from './related-lift-price'

/** `related`: the lift the number came from, when today's weight is a related lift's (related-lift-price.ts). */
export interface CardNote { note: string; didProgress: boolean; findWeight?: boolean; staleEased?: boolean; related?: string }
export interface CardWeights {
  /** The working weight the row shows, by exercise name, where the log decides it. */
  loads: Record<string, number>
  /** The added weight (a belt), likewise. */
  added: Record<string, number>
  /** The line under the row: why that number. */
  notes: Record<string, CardNote>
}

export interface CardWeightsInput {
  profileId: string | null | undefined
  today: string
  liveWeek: number
  workout: WorkoutDay | null | undefined
  liveWeekPlan: WorkoutDay[]
  mesocycle: MesocycleWeek[] | null | undefined
  planCreatedAt: string | null | undefined
  currentWeek: MesocycleWeek | undefined
  profile: UserProfile | null | undefined
  layoff: LayoffStatus
}

const NONE: CardWeights = { loads: {}, added: {}, notes: {} }

function parseRepsLow(reps: string): number {
  const rangeMatch = reps.match(/^(\d+)\s*-\s*(\d+)$/)
  if (rangeMatch) return parseInt(rangeMatch[1])
  const single = parseInt(reps)
  return isNaN(single) ? 8 : single
}

export function parseRepsHigh(reps: string): number {
  const rangeMatch = reps.match(/^(\d+)\s*-\s*(\d+)$/)
  if (rangeMatch) return parseInt(rangeMatch[2])
  const single = parseInt(reps)
  return isNaN(single) ? 12 : single
}

/** What the engine needs to tell a build-up from a working set, read off this exercise's own prescription. */
export function workingCtx(ex: Exercise): WorkingSetContext {
  return { repRangeLow: parseRepsLow(ex.reps), perSetLoadKg: ex.per_set_load?.map(s => s.load_kg), prescribedSets: ex.sets }
}

/** Today's card weights for every lift on today's session. Empty in plan week 1 and with nothing to read. */
/** The reads the card makes, injectable so a gate can drive the real function (test:related-lift-price). */
export interface CardWeightsReads {
  lastSessionSets: typeof getLastSessionSets
  recommendation: typeof getDoubleProgressionRecommendation
}
const REAL_READS: CardWeightsReads = { lastSessionSets: getLastSessionSets, recommendation: getDoubleProgressionRecommendation }

export async function todaysCardWeights({ profileId, today, liveWeek, workout, liveWeekPlan, mesocycle, planCreatedAt, currentWeek, profile, layoff }: CardWeightsInput, reads: CardWeightsReads = REAL_READS): Promise<CardWeights> {
  if (!profileId || liveWeek <= 1 || !workout || workout.exercises.length === 0) return NONE
  const results = await Promise.all(
    // A pull-up's suggested_load_kg is null, so this filter meant the
    // progression engine was NEVER asked about the four lifts that take
    // added weight — the read-back half of that loop was not merely
    // unwired, it was unreachable.
    workout.exercises
      // ONLY A REP PRESCRIPTION (19 Nov 2026, his summary: "Suitcase Carry — Hit 40 reps on every set"): a carry's
      // "40m" and a hold's "30-45s" were read as rep counts. They follow the plan's own distance and load ramp.
      // A WEIGHT HE SET HIMSELF this week (item 12) is the card's, not the log's.
      .filter(ex => !ex.weight_set_by_user && (ex.suggested_load_kg != null || ex.suggested_added_load_kg != null) && prescribedRepsHigh(ex.reps) != null
        // A WARM-UP MOVE IS NOT PROGRESSED FROM ITS LOG (24 Nov 2026, warmup.ts primerPrescription): a dose for the
        // person, priced the same on every route (checkDoubleProgression already leaves primers out).
        && getExerciseEntry(ex.name)?.mechanics_tier !== 'primer')
      .map(async ex => {
        if (ex.suggested_added_load_kg != null) {
          const added = await getAddedLoadProgression(profileId, ex.name, today, parseRepsHigh(ex.reps))
          return [ex.name, added, 'added'] as const
        }
        const rec = await reads.recommendation(profileId, ex.name, today, parseRepsHigh(ex.reps), workingCtx(ex))
        if (rec || ex.suggested_load_kg == null) return [ex.name, rec, 'load'] as const
        // NEVER LOGGED: priced from the same lift on the other free-weight implement, if he has logged that
        // (related-lift-price.ts, 30 Nov 2026). Only an estimate is raised: a number he told us at setup stands.
        const related = await relatedCardWeight(reads, { profileId, ex, today, profile, layoff, currentWeek })
        return [ex.name, related, 'related'] as const
      })
)
    const nextLoads: Record<string, number> = {}
    const nextAdded: Record<string, number> = {}
    const nextNotes: Record<string, CardNote> = {}
    for (const [name, rec, kind] of results) {
      if (!rec) continue
      if (kind === 'related') {
        const r = rec as RelatedCardWeight
        nextLoads[name] = r.kg
        // A stale-eased related price is a lift coming back: it carries the flag that holds today's nudge (S4).
        nextNotes[name] = { note: r.note, didProgress: false, related: r.fromName, staleEased: r.staleEased }
        continue
      }
      // Kept in separate maps on purpose: one is the weight of the bar,
      // the other is what you hang off yourself, and a consumer that
      // confused them would render "+15kg" as a 15kg lift.
      // THE FIRST SESSION BACK AFTER A BREAK: no increment in any band (a session
      // that earned one before the break is not evidence about today), and in the
      // easing bands the weight comes down from LAST time's weight.
      // ...AND THE SAME FOR ONE LIFT THAT HAS BEEN AWAY WHILE TRAINING WENT ON (18 Nov 2026, liftLayoff): the
      // stronger of the whole-training break and this lift's own gap. Its note says how long, never "your break".
      const lay = liftLayoff(layoff, (rec as { lastDate?: string | null }).lastDate ?? null, today)
      if (lay.band !== 'none') {
        const say = (from: number, to: number, added = false) => lay.perLift ? staleLiftNote(lay.daysAway, from, to, added) : layoffLiftNote(lay, from, to, added)
        if (kind === 'added') {
          const last = (rec as { lastAddedKg: number }).lastAddedKg
          const eased = easeAddedKg(last, lay)
          nextAdded[name] = eased
          nextNotes[name] = { note: say(last, eased, true), didProgress: false }
        } else {
          const last = (rec as { lastWeightKg: number }).lastWeightKg
          const eased = layoffWeightFrom(last, lay, getExerciseEntry(name))
          nextLoads[name] = eased
          nextNotes[name] = { note: say(last, eased), didProgress: false, staleEased: !!lay.perLift && eased < last }
        }
        continue
      }
      if (kind === 'added') {
        nextAdded[name] = (rec as { addedKg: number }).addedKg
        nextNotes[name] = { note: rec.note, didProgress: rec.didProgress }
        continue
      }
      // THE LOG'S ANSWER, READ AGAINST THE PLAN'S OWN WEEK (11 Nov 2026): a deload stays a deload, the session
      // after one does not start from the deload's weight, and a session done as written follows the plan.
      const load = rec as DoubleProgressionRecommendation
      const printed = workout.exercises.find(e => e.name === name)?.suggested_load_kg
      if (printed == null) { nextLoads[name] = load.weightKg; nextNotes[name] = { note: load.note, didProgress: load.didProgress }; continue }
      const then = load.lastDate ? planDaysForDate(load.lastDate, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined) : null
      const thenWeek = then?.week != null ? mesocycle?.find(w => w.week_number === then.week) : undefined
      const thenSlot = then?.days.flatMap(d => d.exercises).find(e => e.name === name)
      const card = cardLoadFor(load, {
        printedKg: printed,
        printedThenKg: thenSlot?.suggested_load_kg ?? undefined,
        todayIsDeload: !!currentWeek?.is_deload,
        lastWasDeload: !!thenWeek?.is_deload,
        testingWeekDecided: !!thenWeek?.isCalibrationWeek && thenSlot?.calibration_anchored_kg != null,
      }, name)
      nextLoads[name] = card.weightKg
      nextNotes[name] = { note: card.note, didProgress: card.didProgress, findWeight: card.findWeight }
    }
    // FROM 28 WEEKS PREGNANT, NO NEW HEAVIER WEIGHTS (his ruling 15 Nov 2026, "Ask due date"): a weight that would
    // go up stays at last time's, and the note says why. Lower or the same is untouched.
    if (lateInPregnancy(profile, today)) {
      for (const [name, rec, kind] of results) {
        if (!rec || kind === 'added') continue
        const last = (rec as { lastWeightKg?: number }).lastWeightKg
        if (last != null && nextLoads[name] != null && nextLoads[name] > last) {
          nextLoads[name] = last
          nextNotes[name] = { note: PREGNANCY_HOLD_NOTE, didProgress: false }
        }
      }
      for (const [name, rec, kind] of results) {
        if (!rec || kind !== 'added') continue
        const last = (rec as { lastAddedKg?: number }).lastAddedKg
        if (last != null && nextAdded[name] != null && nextAdded[name] > last) {
          nextAdded[name] = last
          nextNotes[name] = { note: PREGNANCY_HOLD_NOTE, didProgress: false }
        }
      }
    }
  return { loads: nextLoads, added: nextAdded, notes: nextNotes }
}

/**
 * A NEVER-LOGGED LIFT'S CARD WEIGHT FROM A RELATED LIFT: the rules live with the pricing (related-lift-price.ts
 * relatedCardWeight), loaded on demand so they stay off the first paint. A chunk that cannot load (no signal) leaves the
 * printed number, which is the safe side; nothing else is caught.
 */
async function relatedCardWeight(reads: CardWeightsReads, args: RelatedCardArgs): Promise<RelatedCardWeight | null> {
  // A BUDGET, NOT A WAIT (30 Nov 2026, found by verify:moved-edit): every coach offer and today's card wait on this
  // function, and a slow read here held a coach offer back by seconds. Past the budget the printed number stands,
  // which is the safe side, and nothing else on the card waits longer than it did before.
  let timer: ReturnType<typeof setTimeout> | undefined
  const budget = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), RELATED_PRICE_BUDGET_MS) })
  const work = (async () => {
    let mod: typeof import('./related-lift-price')
    try { mod = await import('./related-lift-price') } catch { return null }
    return mod.relatedCardWeight(reads, args)
  })()
  try { return await Promise.race([work, budget]) } finally { clearTimeout(timer) }
}
/** How long today's card waits for a related price before keeping the printed number. */
export const RELATED_PRICE_BUDGET_MS = 1500

/**
 * TODAY'S ROW OF ONE EXERCISE — the plan's slot with today's progressed or
 * eased weight put in. One function, read by the list and by the coach line,
 * so the line can never name a weight the card does not show.
 */
export function liveRowExercise(
  ex: Exercise,
  { progressedLoads, progressedAddedLoads, layoff, profile, notes }: { progressedLoads: Record<string, number>; progressedAddedLoads: Record<string, number>; layoff: LayoffStatus; profile?: UserProfile; notes?: Record<string, CardNote> },
): { rowEx: Exercise; printedEasedFrom: number | null; progressedLoad: number | undefined } {
  // The progressed added weight REPLACES the plan's figure on the row, so a
  // trainee who hit their reps last week actually sees +17.5kg rather than
  // the plan's +15kg with a note about it. Substituted here, on a copy,
  // rather than mutating the plan — the peek and program-browse surfaces
  // deliberately show plan-derived numbers only (except the program's TODAY row, which reads this same function since
  // 3 Dec 2026, useTodaysCardRows, so the two cannot disagree).
  // AFTER A BREAK, A LIFT WITH NO HISTORY IS EASED TOO. Its number is the plan's
  // printed one, and the plan's weekly ramp kept climbing while the person did not.
  const easePrinted = easesWeights(layoff)
  const progressedAdded = progressedAddedLoads[ex.name]
    ?? (easePrinted && ex.suggested_added_load_kg != null ? easeAddedKg(ex.suggested_added_load_kg, layoff) : undefined)
  const withAdded = progressedAdded != null && ex.suggested_added_load_kg != null
    ? { ...ex, suggested_added_load_kg: progressedAdded }
    : ex
  // AND THE ORDINARY WEIGHT, for the same reason and on the same copy. The
  // chip above already said "from your last session" and the note below
  // already said "Held at 35kg" — the figure between them was still the
  // plan's. withWorkingLoadKg moves all three views of it together and
  // scales the ramp rather than flattening it; see its own note.
  const printedEasedFrom = progressedLoads[ex.name] == null && easePrinted && !ex.weight_set_by_user && ex.suggested_load_kg != null
    ? ex.suggested_load_kg : null
  const progressedLoad = progressedLoads[ex.name]
    ?? (printedEasedFrom != null ? easeWeightKg(printedEasedFrom, layoff, getExerciseEntry(ex.name)) : undefined)
  const loaded = progressedLoad != null
    ? withWorkingLoadKg(withAdded, progressedLoad, profile)
    : withAdded
  // WHERE A RELATED LIFT PRICED IT (30 Nov 2026): said on the row itself, so every reader of today's row (the card,
  // the coach) can name the lift the number came from. Render-time only; never written to the plan.
  const relatedFrom = notes?.[ex.name]?.related
  const rowEx = relatedFrom && progressedLoad != null && printedEasedFrom == null
    ? { ...loaded, load_source: 'related_lift' as const, load_source_from: relatedFrom }
    : loaded
  return { rowEx, printedEasedFrom, progressedLoad }
}
