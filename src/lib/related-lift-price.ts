// ---------------------------------------------------------------------------
// A LIFT NEVER LOGGED, PRICED FROM ONE HE HAS (30 Nov 2026, his push day). Barbell Bench Press was printed at 52.5 kg
// for 3 x 6-8 from strength standards alone; he had never logged it, but had logged Neutral-Grip Dumbbell Press at
// 24-25 kg per hand for 9-10. Nothing in the app read one lift's log to price another: today's card asks the log by
// the lift's own id, finds nothing and keeps the printed estimate.
//
// CSCS, mine (basis in BACKLOG, 30 Nov 2026):
//  - RELATED means the same lift on the other free-weight implement (presses and rows only): the same load category, the same movement
//    pattern and pressing or pulling angle, a compound, barbell <-> a pair of dumbbells. Never a machine, a cable or a
//    Smith (their friction and leverage vary by make), never an isolation, never across angles (an incline press does
//    not price a flat one).
//  - THE SET IS READ AS TAKEN TO THE LIMIT (the app's standing safe read, working-weight.ts): estimated max by Epley
//    from the best working set of the last session of the related lift, sets of 1-15 reps only, within 8 weeks.
//  - THE CONVERSION IS THE LOW END. A pair of dumbbells usually moves 80-90% of what the barbell does for the same
//    reps. Going dumbbells -> barbell divides by the high end (0.9, so x1.11, rounded down to x1.1); barbell ->
//    dumbbells multiplies by the low end (0.8). Either way the new lift starts at the lighter of the readings.
//  - A LIGHTER VARIANT (close-grip, floor press) keeps its own price_fraction off the converted number.
//  - THE WEIGHT IS FOR THE TOP OF TODAY'S RANGE WITH TWO REPS LEFT (RPE 8), rounded DOWN to a real step.
//  - It only ever RAISES a printed estimate: a related lift that reads lighter is noise about this one (his dumbbells
//    may have been a pump finisher), and the printed estimate is already the cautious number. It never replaces a
//    number he told us at setup, one he set himself, or one from this lift's own log.
// ---------------------------------------------------------------------------

import { EXERCISE_DATABASE, getExerciseEntry, type ExerciseEntry } from './exercise-db'
import { withWorkingLoadKg, catchUpBarred } from './progression-engine'
import { layoffWeightFrom, liftLayoff, type LayoffStatus } from './layoff'
import { lateInPregnancy } from './health-conditions'
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile } from './types'
import { categorize, getEquipmentFloorKg, isExternallyLoaded, loadingMode, plateStepKg, statedCeilingKg, variantPriceFraction } from './load-prescription'
import { percentOf1RM, LIFT_SET_MAX_REPS } from './working-weight'
import { lifterContextOf } from './lifter-context'

/** Dumbbells -> barbell: a pair moves at most 90% of the barbell, so the barbell is at least 1/0.9 of the pair. */
/* The card's sentence lives here, beside the only thing that writes it, so it loads on demand with it (first paint). */
/**
 * A NEVER-LOGGED LIFT PRICED FROM ONE HE HAS (related-lift-price.ts, 30 Nov 2026): says which lift, what he did on it
 * and that this is a start, so the number is never read as his own log of this lift.
 */
export function relatedLiftNote(
  r: { kg: number; fromName: string; fromKg: number; fromReps: number; fromPerHand: boolean },
  how: { capped?: 'kit' | 'plan' | null; easedDays?: number | null } = {},
): string {
  const when = how.easedDays != null && how.easedDays >= 10 ? `, ${Math.round(how.easedDays / 7)} weeks ago, so eased` : ''
  const held = how.capped === 'kit' ? ', held at your kit limit' : how.capped === 'plan' ? ', held at the plan\'s ceiling for it' : ''
  return `From your ${r.fromName} (${r.fromKg} kg${r.fromPerHand ? ' per hand' : ''} × ${r.fromReps}${when}): about ${r.kg} kg here to start${held}. Go up if it moves fast.`
}

export const DUMBBELL_PAIR_TO_BARBELL = 1.1
/** Barbell -> dumbbells: a pair moves at least 80% of the barbell. */
export const BARBELL_TO_DUMBBELL_PAIR = 0.8
/** A related lift's log older than this says nothing about today. */
export const RELATED_LOG_MAX_AGE_DAYS = 56
/** The effort the converted number is for: two reps left. */
const TARGET_RPE = 8

type FreeMode = 'barbell' | 'dumbbell'
const MACHINE = /machine|cable|smith|landmine/i
/** Leg drive or momentum moves more than the strict lift can (the lead's review, S3): never a relation either way. */
const NOT_STRICT = /push press|jerk|thruster|cheat|kipping|swing|clean|squeeze|floor/i
/**
 * The pair ratio (a pair of dumbbells moves 80-90% of the bar) is a PRESSING and ROWING figure. A squat or a carry
 * with dumbbells is held, not pressed, and is limited by grip and upper back long before the legs (measured 30 Nov
 * 2026: a back squat would have priced dumbbell front squats at 40 kg a hand from 100 kg). A floor or squeeze press
 * moves a different range or way (shorter, or crushed together), so it neither prices nor is priced.
 */
const PAIR_RATIO_CATEGORIES = new Set(['bench', 'overhead', 'row'])
const freeMode = (e: ExerciseEntry): FreeMode | null => {
  // A Smith bar loads like a barbell and moves on rails: never free weight (measured, 30 Nov 2026: it was related).
  if (e.equipment.some(q => MACHINE.test(q))) return null
  const m = loadingMode(e)
  return m === 'barbell' || m === 'dumbbell' ? m : null
}
const isCompound = (e: ExerciseEntry) => e.mechanics_tier === 'tier1_compound' || e.mechanics_tier === 'tier2_compound'

/** The catalogue lifts whose log can price `target`: same lift, the other free-weight implement. */
export function relatedLiftsFor(target: ExerciseEntry): ExerciseEntry[] {
  const mode = freeMode(target)
  const cat = categorize(target)
  if (!mode || !cat || !PAIR_RATIO_CATEGORIES.has(cat) || !isCompound(target) || target.unilateral || !isExternallyLoaded(target) || NOT_STRICT.test(target.name)) return []
  return EXERCISE_DATABASE.filter(e =>
    e.id !== target.id
    && freeMode(e) != null && freeMode(e) !== mode
    && isCompound(e) && !e.unilateral && isExternallyLoaded(e) && !NOT_STRICT.test(e.name)
    && categorize(e) === cat
    && e.movement_pattern === target.movement_pattern
    && e.angle_vector === target.angle_vector)
}

export interface RelatedSet { weight_kg: number; reps_completed: number; is_bodyweight?: boolean; is_warmup?: boolean; rpe?: number | null }
export interface RelatedPrice {
  kg: number
  fromName: string
  fromKg: number
  fromReps: number
  fromPerHand: boolean
  /** True when a stated kit limit held the number under what the related lift supports. */
  kitCapped: boolean
}

const topOfRange = (repsLabel: string): number | null => {
  const n = (repsLabel.match(/\d+/g) ?? []).map(Number).filter(x => x > 0)
  return n.length === 0 || /[a-z]/i.test(repsLabel.replace(/reps?/i, '')) ? null : Math.max(...n)
}

/**
 * Today's weight for `target` from the related lifts' last sessions, or null. `sessions` holds, per related lift, its
 * last session's working sets and that session's date. The best reading among them is used, then the printed number
 * must be beaten for it to count (the caller passes `printedKg`).
 */
export function priceFromRelatedLift(
  target: ExerciseEntry,
  repsLabel: string,
  printedKg: number,
  /** `prescribedTop`: the top of the range THAT session's date prescribed the related lift. A number: a set at exactly it
   *  with no effort answer is a tick. Null: asked and not known, so every set with no answer is read as a tick (fails safe).
   *  Absent: not asked (a caller with no plan), and the sets are read as typed. */
  sessions: { entry: ExerciseEntry; sets: readonly RelatedSet[]; daysAgo: number; prescribedTop?: number | null }[],
  /** A stated kit limit for the target (statedCeilingKg): the converted number never passes it. */
  ceilingKg: number | null = null,
): RelatedPrice | null {
  const tMode = freeMode(target)
  const top = topOfRange(repsLabel)
  if (!tMode || top == null || top > LIFT_SET_MAX_REPS) return null
  let best: RelatedPrice | null = null
  for (const s of sessions) {
    const mode = freeMode(s.entry)
    if (!mode || mode === tMode || !(s.daysAgo >= 0) || s.daysAgo > RELATED_LOG_MAX_AGE_DAYS) continue
    for (const set of s.sets) {
      const w = Number(set.weight_kg), r = Number(set.reps_completed)
      if (set.is_warmup || set.is_bodyweight || !(w > 0) || !Number.isInteger(r) || r < 1 || r > LIFT_SET_MAX_REPS) continue
      // AN UNTYPED TICK IS DONE AS PRESCRIBED, NEVER A SET TO THE LIMIT (the lead's review of 8893e70, item 1; S5's rule): a
      // tick logs the top of its range (L4), so its reps are the app's number, not a count he made. It supports its own
      // weight, converted, for as many reps as it logged or fewer, and nothing for more: never worked up to more reps, and
      // never above what the same set read to the limit would price.
      const answered = set.rpe != null && Number.isFinite(Number(set.rpe))
      const tick = !answered && s.prescribedTop !== undefined && (s.prescribedTop == null || r === s.prescribedTop)
      if (tick && top > r) continue
      const convert = (x: number) => mode === 'dumbbell' ? (x * 2) * DUMBBELL_PAIR_TO_BARBELL : (x * BARBELL_TO_DUMBBELL_PAIR) / 2
      // Into the target's own unit: a dumbbell log is per hand, a barbell log is the bar.
      // A lighter variant (close-grip, floor press) keeps its own discount off the parent's price (price_fraction).
      const toLimit = convert(w * (1 + r / 30)) * variantPriceFraction(target) * percentOf1RM(top, TARGET_RPE) / 100
      const raw = tick ? Math.min(convert(w) * variantPriceFraction(target), toLimit) : toLimit
      const step = plateStepKg(tMode)
      const kitCapped = ceilingKg != null && raw > ceilingKg
      const capped = kitCapped ? ceilingKg : raw
      // NEVER UNDER THE IMPLEMENT (the simulator's D1, 5 Dec 2026): an 8 kg dumbbell press priced a close-grip bench at
      // 15 kg, under the empty bar, and the card said 15 over boxes of 20. The bar is where he starts.
      const kg = Math.max(getEquipmentFloorKg(target), Math.floor(capped / step + 1e-9) * step)
      if (!best || kg > best.kg) best = { kg, fromName: s.entry.name, fromKg: w, fromReps: r, fromPerHand: mode === 'dumbbell', kitCapped }
    }
  }
  // At or below the printed number too (the lead's review of e6b989f, S1): his log is evidence either way.
  return best ?? null
}

/** `staleEased`: the related log was old enough to be eased, so today's set nudge never moves it up (set-nudge noUp). */
export interface RelatedCardWeight { kg: number; note: string; fromName: string; staleEased: boolean }
/**
 * HIS RELATED LOG EXISTS, AND TODAY HOLDS IT BACK (a deload, the first session back from a break, late pregnancy): the
 * printed number stands, eased and labelled as those rules say. Not "no evidence", so never a first-session card (the
 * lead's review of e6b989f, S1).
 */
const RELATED_HELD = { held: true } as const
export interface RelatedCardArgs {
  profileId: string; ex: Exercise; today: string; profile: UserProfile | null | undefined; layoff: LayoffStatus; currentWeek: MesocycleWeek | undefined
  /** Was this date in a deload week: its weight is light on purpose and says nothing about another lift (1 Jan 2027). */
  deloadOn?: (date: string) => boolean
  /** The reps the plan prescribed a lift on a date ("8-12"), or null when not known: a tick is read off it. */
  prescribedRepsOn?: (exerciseName: string, date: string) => string | null
}

/**
 * A NEVER-LOGGED LIFT'S CARD WEIGHT FROM A RELATED LIFT (related-lift-price.ts), or null. The lead's review of 30 Nov
 * 2026 (M1-M4), each a rule the lift's OWN log already obeys on this card, so a related price can never skip one:
 *  - only a lift with NO working set of its own ever logged (the engine also answers null for a short last session);
 *  - never a number he told us at setup;
 *  - never in a deload week, or the first session back after a whole break (the printed number is eased then, and
 *    the label says so), or from 28 weeks pregnant (no new heavier weights: the printed plan stands);
 *  - a related log 10+ days old is eased by the per-lift stale rule (liftLayoff), and the note says so;
 *  - the number is the one the row will SHOW: put through withWorkingLoadKg's clamp, and the note says when a kit or
 *    plan ceiling held it. A result at or below the printed number is used too (the lead's review of e6b989f, S1).
 */
export async function relatedCardWeight(
  reads: { lastSessionSets: (profileId: string, exerciseId: string, beforeDate: string, opts?: { throwOnFail?: boolean }) => Promise<ExerciseSetLog[]> },
  { profileId, ex, today, profile, layoff, currentWeek, prescribedRepsOn, deloadOn }: RelatedCardArgs,
): Promise<RelatedCardWeight | typeof RELATED_HELD | null> {
  const printed = ex.suggested_load_kg
  const entry = getExerciseEntry(ex.name)
  if (!entry || printed == null || ex.load_source === 'known_weight') return null
  const held = !!currentWeek?.is_deload || layoff.band !== 'none' || lateInPregnancy(profile, today)
  // A READ THAT FAILED IS NOT "NEVER LOGGED" (the lead's follow-up, 30 Nov 2026): the shared reader answers [] when it
  // times out after 4 s, so a lift he HAS logged could be priced from another. This read asks to be told, and a failed
  // one leaves the printed number.
  let own: ExerciseSetLog[]
  try { own = await reads.lastSessionSets(profileId, entry.id, today, { throwOnFail: true }) } catch { return null }
  if (own.some(s => !s.is_warmup)) return null
  const related: ExerciseEntry[] = relatedLiftsFor(entry)
  if (related.length === 0) return null
  const sessions = await Promise.all(related.map(async r => {
    // PAST A DELOAD TO THE SESSION BEFORE IT (sim-lived.md fault 4): 20 kg a hand for 17, then a deload at 14, priced the incline bar at the
    // empty 20 kg for a man good for 55.
    let sets = await reads.lastSessionSets(profileId, r.id, today)
    for (let i = 0; i < 3 && sets[0]?.date && deloadOn?.(sets[0].date); i++) {
      const before = await reads.lastSessionSets(profileId, r.id, sets[0].date)
      if (before.length === 0) break
      sets = before
    }
    const date = sets[0]?.date ?? null
    const daysAgo = date ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000) : -1
    // THE RANGE THAT DAY PRESCRIBED, so a tick is read as one (item 1). Not known is null: every unanswered set a tick.
    const reps = date && prescribedRepsOn ? prescribedRepsOn(r.name, date) : null
    const prescribedTop = reps ? topOfRange(reps) : null
    return { entry: r, sets, daysAgo, date, prescribedTop }
  }))
  if (held) return sessions.some(s => s.sets.some(x => !x.is_warmup)) ? RELATED_HELD : null
  const price = priceFromRelatedLift(entry, ex.reps, printed, sessions, profile ? statedCeilingKg(entry, profile) : null)
  if (!price) return null
  const lay = liftLayoff(layoff, sessions.find(s => s.entry.name === price.fromName)?.date ?? null, today)
  const eased = layoffWeightFrom(price.kg, lay, entry)
  // NEVER ABOVE THE PRINTED NUMBER FOR A LIFTER BARRED FROM CATCHING UP (the lead's review H2, and of 8893e70 item 1): a
  // beginner, a flagged or "Other" joint, any pregnancy, or a lifter not known opens no lift above the plan by ANY road.
  const barred = catchUpBarred(ex.name, lifterContextOf(profile) ?? {})
  const clamped = withWorkingLoadKg(ex, eased, profile ?? undefined).suggested_load_kg ?? eased
  const shown = barred ? Math.min(clamped, printed) : clamped
  // REAL EVIDENCE WINS (the lead's review of e6b989f, S1): a related lift that prices at or below the printed number is
  // still his log, and is used; only NO related log falls through to the first-session price.
  // "Held at your kit limit" only when the limit is what the row shows: an old log eased BELOW the limit was not held
  // by it (the lead's follow-up). The easing is said on its own ("N weeks ago, so eased").
  const staleEased = eased < price.kg
  const capped = price.kitCapped && !staleEased ? 'kit' : shown < eased ? 'plan' : null
  return {
    kg: shown,
    fromName: price.fromName,
    staleEased,
    note: relatedLiftNote({ ...price, kg: shown }, { capped, easedDays: eased < price.kg ? lay.daysAway : null }),
  }
}
