// ---------------------------------------------------------------------------
// THE ACCELERATOR. Every other backward-reading path in this app is a brake.
//
// VISION.md: "The app currently prescribes forward. It should also read
// backward... Progression that ignores what the user did isn't progression."
// Two thirds of that shipped: block-review.ts holds a stalled lift's weight
// flat (Step 4), block-consistency.ts holds volume when attendance drops
// (Step 5). Both can only ever slow someone down.
//
// Nothing could speed them up. Beat the prescription for four weeks and the
// next block still started from the formula's original guess — the session
// screen's "go up next time" note (progression-engine.ts) is DISPLAY ONLY and
// was never written back. This is that missing half.
//
// IT PROPOSES; IT NEVER APPLIES. Ashley's ruling, asked directly, 1 Sep 2026,
// and the asymmetry with block-review is principled rather than accidental:
//
//   - block-review APPLIES its hold directly, because a decline there would
//     mean adding weight to someone who is genuinely stalled — the worse
//     outcome. (Her own correction, recorded in that file.)
//   - this OFFERS, because a decline here means the app simply doesn't add
//     weight to someone who earned it — the safe outcome. And an automatic
//     version would silently reward chasing rep counts, which the original
//     design doc parked for exactly that reason: it "risks encouraging
//     chasing reps past good form".
//
// The brake may act alone. The accelerator asks first.
//
// NO NEW TABLE. The offer lives on the pending_actions rail, whose partial
// unique index on (profile_id, scope_key) for open rows gives "offered once
// per block per lift" for free — a second check on the same day collides and
// returns the existing row rather than raising a duplicate card. Decline is a
// row status, so it is remembered without a schema change.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile, Exercise } from './types'
import type { ExerciseHistorySession } from './exercise-history'
import { getActiveMesocycleWeek } from './calculations'
import { lateInPregnancy } from './health-conditions'
import { getLocalDateString, getAppNow } from './dev-clock'
import {
  MIN_SESSIONS_TO_JUDGE,
  didExerciseStallInBlock,
  lastLoggedWeight,
  getBlockDateRange,
  getWeekDateRange,
} from './block-review'
import { getExerciseHistory } from './exercise-history'
import { getExerciseId, getExerciseEntry } from './exercise-db'
import { isMainLiftSlot } from './mesocycle-edit'
import { prescribeLoad, DELOAD_LOAD_FRACTION } from './load-prescription'
import { saveMesocycleWeek } from './mesocycle-persistence'
import {
  createPendingAction,
  claimPendingAction,
  resolvePendingAction,
  declinePendingAction,
} from './pending-actions-store'
import { rampHoldsToday } from './ramp-today'
import { getActiveAdaptationsChecked } from './plan-adaptations-store'
import { constraintProfile, effectiveConstraints } from './effective-constraints'
import { getLastWorkingSessionDate, getLastSessionSets } from './set-log-store'
import { layoffStatus, easesWeights, liftLayoff } from './layoff'
import { mainSlotLastDate } from './todays-card-weights'

/** What the offer would change, and everything confirm needs to apply it without re-reading history. */
export interface BeatTargetPayload {
  blockNumber: number
  dayName: string
  exIndex: number
  exerciseName: string
  plannedKg: number
  /** What the new block starts at: last block's best set in the new block's reps (carriedForRepRange). */
  liftedKg: number
  /** The new block's rep range, so the sentence can say what the number is for. */
  repsLabel?: string
}

export interface BeatTargetOffer {
  id: string
  text: string
  payload: BeatTargetPayload
}

/**
 * Did this lift genuinely outgrow its prescription during the block?
 *
 * DELIBERATELY THE INVERSE OF THE STALL CHECK, not a second definition of
 * progress. `didExerciseStallInBlock` already encodes what this app means by
 * "improved", and reusing it inverted is what stops the brake and the
 * accelerator drifting apart into two opinions about the same four weeks.
 *
 * The length test is NOT redundant with it. `didExerciseStallInBlock` returns
 * FALSE when there are fewer than three sessions — meaning "not enough data
 * to say", not "went well" — so a bare `!stalled` would read two lucky
 * sessions as evidence. Same three-session bar as the stall check, for the
 * same reason Ashley gave: with one comparison, an off day and a real trend
 * look identical.
 */
export function beatTargetInBlock(
  sessionsInBlock: ExerciseHistorySession[],
  plannedKg: number,
  /** What the last block says the NEW one can start at (carriedForRepRange). Defaults to the weight last lifted. */
  carryKg?: number,
): boolean {
  if (sessionsInBlock.length < MIN_SESSIONS_TO_JUDGE) return false
  if (didExerciseStallInBlock(sessionsInBlock)) return false
  // The person is working above what the next block is about to ask for.
  // Strictly above: equal is the plan being correct, not behind.
  return (carryKg ?? lastLoggedWeight(sessionsInBlock)) > plannedKg
}

/**
 * THE LAST BLOCK'S BEST SET, SAID IN THE NEW BLOCK'S REPS (runs 3-4, M43;
 * Ashley, 10 Oct 2026: "adjust for the new rep range"). A new block changes the
 * rep range, so last block's working weight is the wrong number to start from:
 * 18 kg x 11 is about 20 kg for 6-8. Decided as a CSCS coach: the set's
 * estimated one-rep max (Epley, the formula every record here uses) taken back
 * down to the TOP of the new range, so the bottom of it still leaves a rep or
 * two in reserve. Rounded down to the half kilo; the confirm then clamps it to
 * the kit and the stated limit through prescribeLoad. Null when the range has
 * no number to aim at.
 */
export function carriedForRepRange(e1rmKg: number, repsLabel: string | undefined | null): number | null {
  const tops = (repsLabel ?? '').match(/\d+/g)?.map(Number).filter(n => n > 0) ?? []
  if (!(e1rmKg > 0) || tops.length === 0) return null
  const top = Math.max(...tops)
  const kg = top === 1 ? e1rmKg : e1rmKg / (1 + top / 30)
  return Math.floor(kg * 2) / 2
}

/**
 * States both numbers and takes no view on the person.
 *
 * No praise: "great work, you smashed it" is precisely the encouragement the
 * automatic version was rejected for, since the app cannot see whether the
 * last two reps were clean. It reports what was lifted and what was planned,
 * and asks.
 */
export function offerText(exerciseName: string, plannedKg: number, liftedKg: number, repsLabel?: string): string {
  return repsLabel
    ? `Your ${exerciseName} sets last block work out at about ${liftedKg}kg for this block's ${repsLabel} reps, and it is planned from ${plannedKg}kg. `
      + `Want me to start it from that?`
    : `You've been working ${exerciseName} at ${liftedKg}kg, and the next block is planned from ${plannedKg}kg. `
      + `Want me to start it from what you're actually lifting?`
}

/**
 * The weight the plan currently holds for this exact slot, or null if the slot
 * is no longer what the offer was raised against. Used as the confirm-time
 * precondition: a rebuild, a swap or an injury adaptation between the offer
 * and the tap changes the very number this was comparing to, and applying a
 * stale catch-up would write a weight nobody agreed to.
 */
function plannedKgForSlot(
  mesocycle: MesocycleWeek[],
  blockNumber: number,
  dayName: string,
  exIndex: number,
  exerciseName: string,
): number | null {
  const week = mesocycle.find(w => w.block_number === blockNumber && w.week_in_block === 1)
  const ex = week?.days.find(d => d.day === dayName)?.exercises[exIndex]
  if (!ex || ex.name !== exerciseName) return null
  return ex.suggested_load_kg ?? null
}

/** Stable per block and per lift, so the rail's unique index enforces "offered once". */
function scopeKeyFor(p: BeatTargetPayload): string {
  return `load_catchup:b${p.blockNumber}:${p.exerciseName.toLowerCase()}`
}

export interface CheckBeatTargetParams {
  profileId: string
  mesocycle: MesocycleWeek[]
  planCreatedAt: string
  now: Date
  /** The profile: pregnancy and its due date (from 28 weeks no raise is offered, the lead's review H3), and who is lifting
   *  for whether a block ramp holds today (ramp-today.ts, H2). */
  profile: UserProfile | null
}

/**
 * Whether each block-start ramp holds TODAY, asked as the card asks it (the lead's review of 3d32785, H2): the profile
 * with any running ease-off laid over, and whether the layoff rules ease THIS lift today (the lead's re-review of f88f3f0,
 * item 1): the whole break or the lift's own gap, worked out from history as the card does (liftLayoff over the slot's last
 * date, its close variations counted: todays-card-weights.ts mainSlotLastDate). Any read failing is not known, and a ramp
 * that is not known to hold does not take the offer's place (the offer only ever asks: the safe side).
 */
async function blockRampHolds(profileId: string, profile: UserProfile, now: Date, ramps: readonly Exercise[]): Promise<(ex: Exercise) => boolean> {
  if (ramps.length === 0) return () => false
  const today = getLocalDateString(now)
  const [adaptations, last] = await Promise.all([
    // THE CHECKED READ (the lead's third review, D): getActiveAdaptations answers [] on an error, so its catch never ran.
    getActiveAdaptationsChecked(profileId).then(r => (r.failed ? null : r.rows), () => null),
    getLastWorkingSessionDate(profileId, today).then(d => ({ d }), () => null),
  ])
  if (adaptations == null || last == null) return () => false
  const pool = constraintProfile(profile, effectiveConstraints(profile, adaptations, now))
  const whole = layoffStatus(last.d, today)
  const eased = new Map<string, boolean | null>()
  await Promise.all(ramps.map(async ex => {
    const own = await getLastSessionSets(profileId, ex.id ?? getExerciseId(ex.name), today, { throwOnFail: true })
      .then(r => ({ d: r[0]?.date ?? null }), () => null)
    if (own == null) { eased.set(ex.name, null); return }
    // The close variations through the same throwing read (the lead's review of 158d55b, item 1): a failure is not known.
    const slot = await mainSlotLastDate((id, before) => getLastSessionSets(profileId, id, before, { throwOnFail: true }), ex.name, own.d, today, { checked: true })
      .then(d => ({ d }), () => null)
    if (slot == null) { eased.set(ex.name, null); return }
    eased.set(ex.name, easesWeights(liftLayoff(whole, slot.d, today)))
  }))
  return ex => rampHoldsToday(ex, { isDeload: false, liftEased: name => eased.get(name) ?? null, profile: pool })
}

/**
 * Check-on-load, at a block boundary — the same shape and the same reason as
 * block-review.ts and block-consistency.ts: there is no scheduled-job infra
 * in this codebase, so periodic checks run the next time the app opens.
 *
 * Returns at most ONE offer. A block boundary can easily produce three or
 * four eligible lifts, and four confirm cards at once is a wall, not a
 * conversation — the strongest single case is offered and the rest are left
 * for the formula, which is the conservative direction. The one chosen is the
 * biggest gap between planned and lifted.
 */
export async function checkForBeatTargetOffer(
  { profileId, mesocycle, planCreatedAt, now, profile }: CheckBeatTargetParams,
): Promise<BeatTargetOffer | null> {
  if (mesocycle.length === 0) return null
  // FROM 28 WEEKS PREGNANT NO NEW HEAVIER WEIGHTS (his ruling 15 Nov 2026, a hard stop; the lead's review H3): the block
  // that starts then holds, so nothing offers to raise it. No profile to read is not known: no offer (fails safe).
  if (!profile || lateInPregnancy(profile, getLocalDateString(now))) return null

  const liveWeek = getActiveMesocycleWeek(planCreatedAt, now, mesocycle.length)
  const currentWeek = mesocycle.find(w => w.week_number === liveWeek)
  // Only at the start of a block after the first: before that there is no
  // finished block to read.
  if (!currentWeek || currentWeek.block_number == null || currentWeek.block_number <= 1 || currentWeek.week_in_block !== 1) {
    return null
  }

  const { start, end } = getBlockDateRange(planCreatedAt, currentWeek.block_number - 1)
  // THE LAST BLOCK'S LOADING SESSIONS ONLY (Builder B4, 11 Dec 2026, the audit's L6): a block ends on its deload, so the
  // most recent session was always the deload's lighter weight, the carry came out under the plan, and the offer never
  // fired (0 in 450 simulated plans). Deload and testing weeks are read past, by the same week arithmetic as the range.
  const paused = mesocycle
    .filter(w => w.block_number === currentWeek.block_number! - 1 && (w.is_deload || w.isCalibrationWeek))
    .map(w => getWeekDateRange(planCreatedAt, w.week_number))
  const isLoading = (date: string) => !paused.some(p => date >= p.start && date < p.end)
  const candidates: BeatTargetPayload[] = []
  const rampHolds = await blockRampHolds(profileId, profile as UserProfile, now, currentWeek.days.flatMap(d => d.exercises).filter(e => e.calibration_ramp === 'block'))

  for (const day of currentWeek.days) {
    for (let exIndex = 0; exIndex < day.exercises.length; exIndex++) {
      const ex = day.exercises[exIndex]
      if (!isMainLiftSlot(ex)) continue
      // A MAIN LIFT WITH THE BLOCK'S CALIBRATION RAMP IS TESTED IN THE SESSION INSTEAD (his ruling 12 Dec 2026, "Go with
      // the build-up in the session"; calibration-ramp.ts): its first session's answer re-anchors the block, so it is
      // never also offered. A lift the ramp excludes keeps the offer, read TODAY (H2: a break, a joint flagged since,
      // pregnancy, a profile not read: the ramp stands down on the card, so the offer stays).
      if (ex.calibration_ramp === 'block' && rampHolds(ex)) continue
      // A lift block-review already held is one that stalled. It cannot also
      // have beaten its target, and re-reading it here would be asking the
      // same four weeks the same question twice.
      if (ex.block_hold_note) continue
      const plannedKg = ex.suggested_load_kg
      // Nothing to raise on a bodyweight movement — its progress lives in the
      // rep count, which this load-shaped mechanism cannot express.
      if (plannedKg == null || plannedKg <= 0) continue

      const sessionsInBlock = (await getExerciseHistory(profileId, ex.id ?? getExerciseId(ex.name)))
        .filter(s => s.date >= start && s.date < end && isLoading(s.date))
      // In the new block's reps, from the most recent session's best set.
      const recent = [...sessionsInBlock].sort((a, b) => b.date.localeCompare(a.date))[0]
      const carryKg = recent ? (carriedForRepRange(recent.topSetE1RM, ex.reps) ?? lastLoggedWeight(sessionsInBlock)) : 0
      if (!beatTargetInBlock(sessionsInBlock, plannedKg, carryKg)) continue

      candidates.push({
        blockNumber: currentWeek.block_number,
        dayName: day.day,
        exIndex,
        exerciseName: ex.name,
        plannedKg,
        liftedKg: carryKg,
        repsLabel: ex.reps,
      })
    }
  }

  if (candidates.length === 0) return null
  const best = candidates.sort((a, b) => (b.liftedKg - b.plannedKg) - (a.liftedKg - a.plannedKg))[0]

  const row = await createPendingAction({
    profileId,
    actionClass: 'plan_mutation',
    kind: 'propose_load_catchup',
    scopeKey: scopeKeyFor(best),
    preconditions: {
      blockNumber: best.blockNumber,
      dayName: best.dayName,
      exIndex: best.exIndex,
      exerciseName: best.exerciseName,
      plannedKg: best.plannedKg,
    },
    payload: best as unknown as Record<string, unknown>,
    diff: {
      rows: [{ field: best.exerciseName, before: `${best.plannedKg}kg`, after: `${best.liftedKg}kg` }],
      rationale: `Block ${best.blockNumber} starts from what you actually lifted last block.`,
      reversible: true,
    },
  })

  return { id: row.id, text: offerText(best.exerciseName, best.plannedKg, best.liftedKg, best.repsLabel), payload: best }
}

export interface ConfirmBeatTargetParams {
  offerId: string
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  profileId: string
}

/**
 * Applies the catch-up across every week of the block, and returns the
 * patched mesocycle for the caller to merge into state.
 *
 * THE LOAD IS REBUILT, NEVER PATCHED FIELD BY FIELD. `prescribeLoad` with
 * `forceStartingWeightKg` is the same door block-review.ts and
 * mesocycle-edit.ts's recomputeLoad already use, and it returns the number,
 * the display string and the per-set breakdown from one calculation — so the
 * three cannot disagree. Setting `suggested_load_kg` by hand is exactly the
 * bug that had this app telling the coach 7.5kg for a lift it had prescribed
 * at 8kg (fixed 1 Sep 2026); the fix was to stop having a second way to write
 * a weight, and this does not add one back.
 */
/** One lift's slot, and the weight actually lifted, to re-anchor a block from. */
export interface LiftedAnchor {
  blockNumber: number
  dayName: string
  exIndex: number
  exerciseName: string
  liftedKg: number
  /**
   * The first week-in-block to touch. The accelerator re-anchors the whole
   * block (1); a calibration-week anchor touches only the weeks AFTER the one
   * just trained, because the calibration week itself is already logged.
   */
  fromWeekInBlock?: number
}

/**
 * THE ONE PLACE A LOGGED WEIGHT IS WRITTEN INTO THE PRINTED PLAN. Shared by
 * the accelerator's confirm and by the calibration-week anchor (10 Sep 2026),
 * so the two cannot drift on the rule that matters: NEVER DOWNWARD. A later
 * week of the block can legitimately sit above the lifted weight (the phase
 * steps up within a block) and pulling it down would be this path quietly
 * acting as a brake — the one thing it must not do, since holding back is
 * block-review's job and its evidence bar.
 *
 * Pure: returns the patched plan and whether anything changed. Saving is the
 * caller's, so a gate can run this against a generated plan with no database.
 */
export function patchBlockFromLiftedKg(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  anchor: LiftedAnchor,
): { next: MesocycleWeek[]; patched: boolean; unmarked?: boolean } {
  const entry = getExerciseEntry(anchor.exerciseName)
  if (!entry) return { next: mesocycle, patched: false }
  const fromWeek = anchor.fromWeekInBlock ?? 1
  // WHAT THE PLAN CAN ACTUALLY BE WRITTEN AT. Somebody who has said their
  // heaviest dumbbells are 24kg and logs a borrowed 30 is re-anchored to 24 —
  // prescribeLoad clamps the forced number to what they own. Working from the
  // lifted figure anyway got two things wrong (test log H18, 9 Oct 2026): the
  // deload was written at 70% of 30 rather than of 24, which rounds to the
  // same dumbbell as the loading weeks when the limit is low, so the recovery
  // week stopped being lighter; and a week already printed AT the limit was
  // rewritten with the identical number and reported as changed, which is how
  // the app came to announce "now starts from your 30kg set" over a plan that
  // read 24 before and after.
  //
  // ASKED OF prescribeLoad ITSELF rather than re-derived from the ceilings: it
  // is the one place every clamp lives (the table, a stated limit, and a bag's
  // strap limit, which is not a "ceiling" in the other two's sense). A first
  // version capped at the stated/table ceiling only and still wrote a
  // backpack's deload at 70% of a logged 26kg the bag is never prescribed.
  const reachableKg = prescribeLoad(entry, profile, { forceStartingWeightKg: anchor.liftedKg }).starting_weight_kg ?? anchor.liftedKg

  let patched = false
  /** A find-your-weight mark cleared where the number did not move (B5f): `patched` still means the number moved. */
  let unmarked = false
  const next = mesocycle.map(week => {
    if (week.block_number !== anchor.blockNumber) return week
    if ((week.week_in_block ?? 1) < fromWeek) return week
    // THE LIFT, WHEREVER THE WEEK PUT IT (3 Nov 2026). The anchored slot when it still holds the lift; otherwise the
    // slot the week-to-week rotation moved it to. Found when the one-leg dumbbell RDL joined the catalogue: week 3 of
    // a block traded Saturday's Romanian Deadlifts for Thursday's one-leg RDL, and a 30 kg calibration set reached
    // weeks 2 and nothing after, so the deload was 70% of the GUESS (12 kg) instead of the 24 kg written
    // (test:calibration-search). Day and index first, so a lift on two days keeps its own slot.
    const home = week.days.find(d => d.day === anchor.dayName)
    const at = home?.exercises[anchor.exIndex]?.name === anchor.exerciseName
      ? { dayName: anchor.dayName, index: anchor.exIndex }
      : week.days.flatMap(d => d.exercises.map((e, i) => ({ dayName: d.day, index: i, name: e.name })))
        .find(x => x.name === anchor.exerciseName) ?? null
    if (!at) return week
    const target = week.days.find(d => d.day === at.dayName)!.exercises[at.index]
    // A DELOAD STAYS A DELOAD. The generator builds the block's deload at
    // DELOAD_LOAD_FRACTION of week 3's number; re-anchoring it to the full
    // lifted weight would make the recovery week the heaviest in its block
    // — the exact "deload heavier than the week before" defect the quality
    // grid already counts. So the deload's target is the same fraction of
    // the anchor, and prescribeLoad's own rounding holds it at the
    // equipment floor where that lands under it (the generator's
    // deloadAtFloor case, reached by the same arithmetic).
    const targetKg = week.is_deload ? reachableKg * DELOAD_LOAD_FRACTION : reachableKg
    // NEVER DOWNWARD — except a deload sitting ABOVE its own fraction (runs
    // 3-4, M43: a deload stored at the 24 kg limit, as heavy as the loading
    // weeks, was never lowered because this guard only ever raised). A deload
    // is defined by being lighter; bringing it down to its fraction is the
    // plan keeping its own rule, not this path acting as a brake.
    const deloadTooHeavy = week.is_deload && target.suggested_load_kg != null && target.suggested_load_kg > targetKg
    // A FIND-YOUR-WEIGHT PRICE SHE HAS NOW LIFTED IS HER NUMBER (B5f, the lead's review of B5e F2): where the printed
    // number already IS what she lifted, nothing moves, but the guess mark goes, so the 28-week hold reads it again.
    const unmark = (): MesocycleWeek => {
      unmarked = true
      return { ...week, days: week.days.map(d => (d.day === at.dayName ? { ...d, exercises: d.exercises.map((e, i) => (i === at.index ? { ...e, find_weight_price: undefined } : e)) } : d)) }
    }
    if (!deloadTooHeavy && target.suggested_load_kg != null && target.suggested_load_kg >= targetKg) return target.find_weight_price && target.suggested_load_kg === targetKg ? unmark() : week

    const load = prescribeLoad(entry, profile, {
      targetRpeLabel: target.intensity || '',
      isFirstBlock: false,
      sets: target.sets,
      repRangeLabel: target.reps,
      forceStartingWeightKg: targetKg,
    })
    // "PATCHED" MEANS THE NUMBER MOVED. Rounding to a real dumbbell or one
    // more clamp inside prescribeLoad (a backpack's strap limit) can hand back
    // exactly what was already printed; that week is left as it was, and if
    // every week is, nothing was patched and nothing may be announced.
    if (load.starting_weight_kg === target.suggested_load_kg) return target.find_weight_price ? unmark() : week
    const patchedEx: Exercise = {
      ...target,
      suggested_load: load.display,
      suggested_load_kg: load.starting_weight_kg,
      per_set_load: load.per_set,
      load_guidance: load.basis,
      // WHY IT IS WHERE IT IS, from the same calculation as the number. This
      // patch used to leave the old week's reason standing ("next weight up is
      // too big a jump") beside a weight that had just jumped — and a week
      // re-anchored to the person's own dumbbell limit carried no reason for
      // stopping there at all.
      load_hold: load.hold ?? undefined,
      // Her own lifted weight, so the proportion clamps leave it standing (types.ts, load_from_log).
      load_from_log: true,
      // A weight she lifted is no longer the find-your-weight guess (B5e F2): the 28-week hold reads it again.
      find_weight_price: undefined,
    }
    patched = true
    return {
      ...week,
      days: week.days.map(d => (d.day === at.dayName
        ? { ...d, exercises: d.exercises.map((e, i) => (i === at.index ? patchedEx : e)) }
        : d)),
    }
  })
  return { next, patched, unmarked }
}

/**
 * THE TESTING WEEK'S OTHER ANSWER: THE GUESS WAS TOO HEAVY (24 Nov 2026; docs/plans/testing-week-both-ways.md).
 *
 * `patchBlockFromLiftedKg` only ever raises, and that is right for the accelerator. In the testing week the printed
 * number was an admitted guess, and a set he rated Hard, fell short of the range on, or chose to lift lighter is the
 * same kind of evidence as a heavier set. Ashley, 24 Nov 2026: "Week 2 and some prescribed sets are too light while
 * others are too heavy": the heavy half was the guess plus a step, written whatever week 1 said.
 *
 * Every week of the block after the testing week is scaled by the same ratio (the week after it lands on `toKg`), so
 * the block keeps its own climb and its deload stays a deload. Never raises a week. Pure; the caller saves.
 */
export function lowerBlockFromKg(
  mesocycle: MesocycleWeek[],
  profile: UserProfile,
  anchor: LiftedAnchor & { fromKg: number },
): { next: MesocycleWeek[]; patched: boolean } {
  const entry = getExerciseEntry(anchor.exerciseName)
  if (!entry || !(anchor.fromKg > 0) || !(anchor.liftedKg > 0) || anchor.liftedKg >= anchor.fromKg) return { next: mesocycle, patched: false }
  const ratio = anchor.liftedKg / anchor.fromKg
  const fromWeek = anchor.fromWeekInBlock ?? 1
  let patched = false
  const next = mesocycle.map(week => {
    if (week.block_number !== anchor.blockNumber || (week.week_in_block ?? 1) < fromWeek) return week
    const home = week.days.find(d => d.day === anchor.dayName)
    const at = home?.exercises[anchor.exIndex]?.name === anchor.exerciseName
      ? { dayName: anchor.dayName, index: anchor.exIndex }
      : week.days.flatMap(d => d.exercises.map((e, i) => ({ dayName: d.day, index: i, name: e.name })))
        .find(x => x.name === anchor.exerciseName) ?? null
    if (!at) return week
    const target = week.days.find(d => d.day === at.dayName)!.exercises[at.index]
    if (target.suggested_load_kg == null) return week
    const load = prescribeLoad(entry, profile, {
      targetRpeLabel: target.intensity || '',
      isFirstBlock: false,
      sets: target.sets,
      repRangeLabel: target.reps,
      forceStartingWeightKg: target.suggested_load_kg * ratio,
    })
    // NEVER RAISES: rounding to the implement can land on the printed number or above it, and then the week stays.
    if (load.starting_weight_kg == null || load.starting_weight_kg >= target.suggested_load_kg) return week
    const patchedEx: Exercise = {
      ...target,
      suggested_load: load.display,
      suggested_load_kg: load.starting_weight_kg,
      per_set_load: load.per_set,
      load_guidance: load.basis,
      load_hold: load.hold ?? undefined,
      load_from_log: true,
      // A weight she lifted is no longer the find-your-weight guess (B5e F2): the 28-week hold reads it again.
      find_weight_price: undefined,
    }
    patched = true
    return {
      ...week,
      days: week.days.map(d => (d.day === at.dayName
        ? { ...d, exercises: d.exercises.map((e, i) => (i === at.index ? patchedEx : e)) }
        : d)),
    }
  })
  return { next, patched }
}

export async function confirmBeatTargetOffer(
  { offerId, mesocycle, profile, profileId }: ConfirmBeatTargetParams,
): Promise<MesocycleWeek[] | null> {
  // THE PRECONDITION IS THE PLAN NOT HAVING MOVED. Between the offer being
  // raised and the tap, a rebuild, a swap or an injury adaptation can change
  // the very weight this was comparing against — applying a stale catch-up
  // then would write a number nobody agreed to. The rail checks this before
  // it claims, so a moved plan comes back 'stale' rather than being applied.
  const claim = await claimPendingAction(offerId, async pre => plannedKgForSlot(
    mesocycle,
    pre.blockNumber as number,
    pre.dayName as string,
    pre.exIndex as number,
    pre.exerciseName as string,
  ) === (pre.plannedKg as number))
  if (claim.outcome !== 'claimed') return null
  const payload = claim.row.payload as unknown as BeatTargetPayload
  // An offer raised before 28 weeks and tapped after it is refused, with nothing written (H3).
  if (lateInPregnancy(profile, getLocalDateString(getAppNow(profileId)))) {
    await resolvePendingAction(offerId, 'failed', { landed: [], failed: [{ op: 'load_catchup', error: 'From 28 weeks pregnant the plan holds its weights.' }] })
    return null
  }

  const entry = getExerciseEntry(payload.exerciseName)
  if (!entry) return null

  const { next, patched } = patchBlockFromLiftedKg(mesocycle, profile, {
    blockNumber: payload.blockNumber,
    dayName: payload.dayName,
    exIndex: payload.exIndex,
    exerciseName: payload.exerciseName,
    liftedKg: payload.liftedKg,
  })

  if (!patched) {
    // The plan moved under the offer — a rebuild, a swap, a rotation. Resolve
    // it rather than leaving a card that can never apply, and change nothing.
    await resolvePendingAction(offerId, 'failed', {
      landed: [],
      failed: [{ op: 'load_catchup', error: 'The plan changed before this was confirmed.' }],
    })
    return null
  }

  await Promise.all(
    next.filter(w => w.block_number === payload.blockNumber).map(w => saveMesocycleWeek(profileId, w)),
  )
  // THE RECEIPT QUOTES WHAT WAS WRITTEN, read back off the plan — not the
  // lifted figure, which a stated dumbbell limit can sit below.
  const writtenKg = plannedKgForSlot(next, payload.blockNumber, payload.dayName, payload.exIndex, payload.exerciseName)
  await resolvePendingAction(offerId, 'done', {
    landed: [`${payload.exerciseName} starts block ${payload.blockNumber} at ${writtenKg ?? payload.liftedKg}kg.`],
    failed: [],
  })
  return next
}

export async function declineBeatTargetOffer(offerId: string): Promise<void> {
  await declinePendingAction(offerId)
}
