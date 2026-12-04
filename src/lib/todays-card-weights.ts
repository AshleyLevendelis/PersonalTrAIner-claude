// ---------------------------------------------------------------------------
// TODAY'S CARD WEIGHTS — the number each lift's row SHOWS today, and why (Builder E's ask, 28 Nov 2026: the coach's
// sets/reps/weight card must measure from the card's number, and copying TodayPanel's effect would be a second rule).
// Moved here verbatim from TodayPanel: the double-progression answer read against the plan's own week (cardLoadFor),
// the break easing (liftLayoff / layoffWeightFrom), the from-28-weeks hold, a weight he set himself left alone; and
// liveRowExercise, which puts those numbers on the row (and eases a printed weight after a break).
// ---------------------------------------------------------------------------

import { getDoubleProgressionRecommendation, getAddedLoadProgression, sessionEffort, withWorkingLoadKg, cardLoadFor, type DoubleProgressionRecommendation, type WorkingSetContext } from './progression-engine'
import { bodyweightNextStep, addedLoadSourceFor, hangPhrase, type BodyweightStep, type BodyweightStepKind, type AddedLoadSource, type BodyweightAllowance, type BodyweightSession } from './bodyweight-progression'
import { isPregnant } from './health-conditions'
import { kitItemsFor } from './kit-list'
import { isExternallyLoaded, addedLoadAllowance, statedImplementKg } from './load-prescription'
import { getFlaggedJoints } from './exercise-plan'
import { PHASE_CONFIGS } from './periodization'
import { repRange } from './set-nudge'
import { easesWeights, easeWeightKg, easeAddedKg, layoffWeightFrom, liftLayoff, type LayoffStatus } from './layoff'
import { layoffLiftNote, staleLiftNote } from './coach-voice'
import { planDaysForDate } from './plan-week'
import { lateInPregnancy, PREGNANCY_HOLD_NOTE } from './health-conditions'
import { prescribedRepsHigh } from './set-plausibility'
import { getExerciseEntry, getExerciseId, isIndicatedFor, type ExerciseEntry } from './exercise-db'
import { getLastSessionSets } from './set-log-store'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import type { RelatedCardArgs, RelatedCardWeight } from './related-lift-price'

/** `related`: the lift the number came from, when today's weight is a related lift's (related-lift-price.ts). */
export interface CardNote {
  note: string; didProgress: boolean; findWeight?: boolean; staleEased?: boolean; related?: string
  /** A bodyweight lift's next step from his log (bodyweight-progression.ts): its kind, and an added load OFFERED (the
   *  total for today, and what the row carries before he taps). */
  bodyweight?: { kind: BodyweightStepKind; offerKg?: number; fromKg?: number }
}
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
      .filter(ex => !ex.weight_set_by_user && (ex.suggested_load_kg != null || ex.suggested_added_load_kg != null || isBodyweightRepLift(ex)) && prescribedRepsHigh(ex.reps) != null
        // A WARM-UP MOVE IS NOT PROGRESSED FROM ITS LOG (24 Nov 2026, warmup.ts primerPrescription): a dose for the
        // person, priced the same on every route (checkDoubleProgression already leaves primers out).
        && getExerciseEntry(ex.name)?.mechanics_tier !== 'primer')
      .map(async ex => {
        if (isBodyweightRepLift(ex)) return bodyweightCard(reads, { profileId, ex, today, profile, mesocycle, currentWeek, layoff, liveWeekPlan, planCreatedAt })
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
      if (kind === 'bodyweight') {
        const step = rec as BodyweightStep
        nextNotes[name] = { note: step.note, didProgress: step.kind === 'add_load' || step.kind === 'add_rep', bodyweight: { kind: step.kind, ...(step.offerKg != null ? { offerKg: step.offerKg, fromKg: step.fromKg ?? 0 } : {}) } }
        // The belt the row carries today (last time's, capped, or brought down a step): the row, the box and the
        // coach read it from here. A raise is never put here: it is offered.
        if (step.rowAddedKg != null) nextAdded[name] = step.rowAddedKg
        continue
      }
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
 * A BODYWEIGHT LIFT COUNTED IN REPS (4 Dec 2026, bodyweight-progression.ts): no weight on the row, no assistance, no
 * implement that carries load (a band is resistance that can be raised: not this), a rep prescription, not a warm-up
 * move. The card reads his log for these too: before this nothing did, so a chin-up never moved on.
 */
export function isBodyweightRepLift(ex: Exercise): boolean {
  if (ex.suggested_load_kg != null || ex.suggested_added_load_kg != null || ex.suggested_assistance_kg != null) return false
  if (ex.weight_set_by_user || prescribedRepsHigh(ex.reps) == null) return false
  const entry = getExerciseEntry(ex.name)
  if (!entry || entry.mechanics_tier === 'primer' || entry.prescription_type === 'time') return false
  if (isExternallyLoaded(entry) || entry.equipment.some(e => /band/i.test(e))) return false
  return true
}

/** Added load open to him for this lift: the plan's own, or a thing in his kit. Never assumed. */
function addedLoadSourceOf(ex: Exercise, profile: UserProfile | null | undefined, mesocycle: MesocycleWeek[] | null | undefined): AddedLoadSource | null {
  const entry = getExerciseEntry(ex.name)
  const planLoadsIt = !!mesocycle?.some(w => w.days.some(d => d.exercises.some(e => e.name === ex.name && e.suggested_added_load_kg != null)))
  return addedLoadSourceFor({
    acceptsAddedLoad: entry?.accepts_added_load === true,
    beginner: !profile?.training_experience || profile.training_experience === 'beginner',
    pregnant: isPregnant(profile),
    planLoadsIt,
    kit: profile ? kitItemsFor(profile) : [],
  })
}

/** The phase a stored week is in, read back from its label (the week stores the label, not the phase). */
function phaseOfWeek(week: MesocycleWeek | undefined): string | null {
  const label = week?.phase_label
  if (!label) return null
  return Object.values(PHASE_CONFIGS).find(c => c.label === label)?.phase ?? null
}

/**
 * ADDED WEIGHT OPEN ON THIS LIFT TODAY (the lead's review, 4 Dec 2026): the gates the plan prices a belt through
 * (addedLoadAllowance: no deload, no testing week, a loading phase, past novice, a belt-sized rep target, 0.35 of body
 * weight), and on top of them: not the first session back, not pregnant, not a rehab drill for a joint he has flagged
 * (a step-up for a knee), no heavier than the implement he says he owns, and a way to hang it that fits the movement.
 * Null when any says no. One function for the card, the set nudge and the effort line, so they cannot disagree.
 */
export function bodyweightAllowanceOf(ex: Exercise, ctx: { profile: UserProfile | null | undefined; mesocycle: MesocycleWeek[] | null | undefined; currentWeek: MesocycleWeek | undefined; layoff: LayoffStatus }): BodyweightAllowance | null {
  const { profile, currentWeek } = ctx
  const entry = getExerciseEntry(ex.name)
  if (!entry || !profile || ctx.layoff.band !== 'none') return null
  if (isIndicatedFor(entry, getFlaggedJoints(profile.injuries ?? []))) return null
  const phase = phaseOfWeek(currentWeek)
  if (!phase) return null
  const gate = addedLoadAllowance(entry, profile, { repRangeLabel: ex.reps, phase, isDeload: !!currentWeek?.is_deload, isCalibrationWeek: !!currentWeek?.isCalibrationWeek })
  if (!gate) return null
  const source = addedLoadSourceOf(ex, profile, ctx.mesocycle)
  if (!source) return null
  const phrase = hangPhrase(entry, source)
  if (!phrase) return null
  const kit = source === 'dumbbells' ? statedImplementKg(profile, 'dumbbell')
    : source === 'kettlebell' ? statedImplementKg(profile, 'single_implement')
      : source === 'weighted_bag' ? statedImplementKg(profile, 'improvised') : null
  const maxKg = Math.floor(Math.min(gate.maxKg, kit ?? Infinity) / 2.5) * 2.5
  return maxKg >= 2.5 ? { maxKg, phrase } : null
}

/**
 * One bodyweight lift's card answer (bodyweight-progression.ts), from his last COMPARABLE session: a deload, testing
 * week or first session back reads nothing (the plan's own week stands, bodyweight, its own sets), and a last session
 * from a deload, a testing week or a different rep range is no history (the loaded path's lastWasDeload rule).
 */
async function bodyweightCard(
  reads: CardWeightsReads,
  { profileId, ex, today, profile, mesocycle, currentWeek, layoff, liveWeekPlan, planCreatedAt }: { profileId: string; ex: Exercise; today: string; profile: UserProfile | null | undefined; mesocycle: MesocycleWeek[] | null | undefined; currentWeek: MesocycleWeek | undefined; layoff: LayoffStatus; liveWeekPlan: CardWeightsInput['liveWeekPlan']; planCreatedAt: CardWeightsInput['planCreatedAt'] },
) {
  const range = repRange(ex.reps)
  if (!range || currentWeek?.is_deload || currentWeek?.isCalibrationWeek) return [ex.name, null, 'bodyweight'] as const
  const id = ex.id ?? getExerciseId(ex.name)
  const last = await reads.lastSessionSets(profileId, id, today).catch(() => [])
  if (last.length === 0) return [ex.name, null, 'bodyweight'] as const
  const lastDate = last[0]?.date ?? null
  if (liftLayoff(layoff, lastDate, today).band !== 'none') return [ex.name, null, 'bodyweight'] as const
  const comparable = (date: string | null) => {
    if (!date) return false
    const then = planDaysForDate(date, today, liveWeekPlan, mesocycle ?? undefined, planCreatedAt ?? undefined)
    const thenWeek = then?.week != null ? mesocycle?.find(w => w.week_number === then.week) : undefined
    if (thenWeek?.is_deload || thenWeek?.isCalibrationWeek) return false
    // A PREVIOUS BLOCK'S RANGE IS NO HISTORY (the lead's review): a new block resets the range on purpose. Inside a
    // block the plan moves the range up a rep a week (13-15, 14-16, 15-17), so last week's sets are read against TODAY's
    // range: the plan's own ramp is never counted twice.
    return thenWeek?.block_number == null || currentWeek?.block_number == null || thenWeek.block_number === currentWeek.block_number
  }
  const session = (rows: typeof last): BodyweightSession | null => rows.length === 0 ? null : {
    sets: [...rows].sort((a, b) => a.set_number - b.set_number)
      .map(r => ({ reps: Number(r.reps_completed), addedKg: r.added_load_kg ?? null }))
      .filter(r => r.reps > 0 && r.reps <= 3 * range[1]),
    effort: sessionEffort(rows),
  }
  if (!comparable(lastDate)) return [ex.name, null, 'bodyweight'] as const
  const beforeRows = lastDate ? await reads.lastSessionSets(profileId, id, lastDate).catch(() => []) : []
  const beforeDate = beforeRows[0]?.date ?? null
  const step = bodyweightNextStep({
    last: session(last),
    before: comparable(beforeDate) ? session(beforeRows) : null,
    prescribedSets: ex.sets,
    repLow: range[0],
    repHigh: range[1],
    allowance: bodyweightAllowanceOf(ex, { profile, mesocycle, currentWeek, layoff }),
    holdForPregnancy: lateInPregnancy(profile, today),
  })
  return [ex.name, step, 'bodyweight'] as const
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
 * AN ADDED LOAD HE TOOK TODAY on a bodyweight lift: kept for that date on the phone (TodayPanel writes it on his tap).
 * Read here too so the coach's rows carry the same offers the card's rows do.
 */
export const addedOfferKey = (profileId: string, date: string) => `fitplan_added_offer_${profileId}_${date}`
export function readTakenOffers(profileId: string | null | undefined, date: string): Record<string, number> {
  if (!profileId) return {}
  try {
    const v = JSON.parse(localStorage.getItem(addedOfferKey(profileId, date)) ?? '{}')
    return v && typeof v === 'object' ? v as Record<string, number> : {}
  } catch { return {} }
}

/** How long a coach turn waits for today's card weights before telling the coach they were not read: the card's own
 * related-price budget and a second for its reads. */
export const CHAT_CARD_WEIGHTS_BUDGET_MS = RELATED_PRICE_BUDGET_MS + 1000

/**
 * TODAY'S ROWS, AS THE CARD SHOWS THEM, for the coach (the lead's review of a4c98a7, S1): the same two calls the card
 * makes (todaysCardWeights, then liveRowExercise with the offers he took), each turn. Null when they are not read within
 * the budget or the read fails: the coach is then given no planned weight at all.
 */
export async function todaysCardRows(input: CardWeightsInput, opts: { budgetMs?: number; reads?: CardWeightsReads } = {}): Promise<Exercise[] | null> {
  const workout = input.workout
  if (!workout || !input.profileId) return null
  const taken = readTakenOffers(input.profileId, input.today)
  const work = todaysCardWeights(input, opts.reads ?? REAL_READS)
    .then(w => workout.exercises.map(ex => liveRowExercise(ex, { progressedLoads: w.loads, progressedAddedLoads: { ...w.added, ...taken }, layoff: input.layoff, profile: input.profile ?? undefined, notes: w.notes }).rowEx))
    .catch(() => null)
  let timer: ReturnType<typeof setTimeout> | undefined
  const budget = new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), opts.budgetMs ?? CHAT_CARD_WEIGHTS_BUDGET_MS) })
  try { return await Promise.race([work, budget]) } finally { clearTimeout(timer) }
}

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
  // ...AND ON A BODYWEIGHT LIFT THAT TAKES ONE (4 Dec 2026): the plan printed none, and either he took today's offer or
  // last session carried a belt (bodyweight-progression.ts). The row carries it, so the chip and the box agree.
  const takesAdded = ex.suggested_added_load_kg != null || getExerciseEntry(ex.name)?.accepts_added_load === true
  const withAdded = progressedAdded != null && takesAdded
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
