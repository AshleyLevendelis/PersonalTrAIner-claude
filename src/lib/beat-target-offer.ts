// ---------------------------------------------------------------------------
// THE ONE PLACE A LOGGED WEIGHT IS WRITTEN INTO THE PRINTED PLAN (patchBlockFromLiftedKg), and the carry conversion
// (carriedForRepRange).
//
// THE BLOCK-START OFFER THIS FILE WAS BUILT FOR IS RETIRED (his ruling 17 Dec 2026, "Update automatically", which
// REPLACES his 1 Sep "it proposes; it never applies" and his 10 Oct "Offer it" for the block-start carry): the weeks ahead
// now follow his log on their own (reforecast.ts), through the writer below. What it must never do is unchanged: write a
// weight DOWN (holding back is the card's "Too hard" and block-review's job, with their evidence bar), or past his kit.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile, Exercise } from './types'
import { getExerciseEntry } from './exercise-db'
import { prescribeLoad, DELOAD_LOAD_FRACTION } from './load-prescription'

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

/** The logged session a forecast is worked out from: which, when, and its sets as they stood. */
export interface ForecastSource { session: string; date: string; read: string }

/** What a row goes back to when its forecast is taken off: the plan's own number, kept from the FIRST forecast over it. */
function forecastBaseOf(row: Exercise, from: ForecastSource): Exercise['forecast_base'] {
  const was = row.load_source === 'log_forecast' ? row.forecast_base : undefined
  if (was) return { ...was, ...from }
  // A forecast from before the base was kept has none to go back to: it stays raise-only.
  if (row.load_source === 'log_forecast' || row.suggested_load_kg == null) return undefined
  return { kg: row.suggested_load_kg, ...(row.load_source ? { source: row.load_source } : {}), ...(row.load_from_log ? { log: true as const } : {}), ...(row.load_hold ? { hold: row.load_hold } : {}), ...from }
}

/**
 * ONE ROW'S FORECAST SET EXACTLY, up or down (22 Dec 2026), for the two moves patchBlockFromLiftedKg never makes: a
 * forecast taken back to the plan's own number when the log it was read from was corrected (`from` null), and a lift the
 * card is holding, brought to the weight the card holds. Priced through prescribeLoad, so every clamp applies. Null when
 * the row is not one to touch (his own weight for the week) or nothing changes.
 */
export function writeForecastKg(row: Exercise, profile: UserProfile, kg: number, from: ForecastSource | null): Exercise | null {
  const entry = getExerciseEntry(row.name)
  if (!entry || row.weight_set_by_user || row.suggested_load_kg == null || !(kg > 0)) return null
  const base = from ? forecastBaseOf(row, from) : row.forecast_base
  if (!base) return null
  const load = prescribeLoad(entry, profile, { targetRpeLabel: row.intensity || '', isFirstBlock: false, sets: row.sets, repRangeLabel: row.reps, forceStartingWeightKg: kg })
  if (load.starting_weight_kg == null) return null
  const priced = { ...row, suggested_load: load.display, suggested_load_kg: load.starting_weight_kg, per_set_load: load.per_set, load_guidance: load.basis }
  // Back at the plan's own number, the row is the plan's again: its source, its marks and its reason.
  if (!from || load.starting_weight_kg === base.kg) return { ...priced, load_hold: base.hold, load_source: base.source, load_from_log: base.log, forecast_base: undefined }
  if (load.starting_weight_kg === row.suggested_load_kg) return null
  return { ...priced, load_hold: load.hold ?? undefined, load_source: 'log_forecast', load_from_log: base.log, forecast_base: base }
}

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
  /** The last week-in-block to touch (absent: to the end of the block). The re-forecast writes one week at a time, each
   *  at its own number, rather than spreading one week's figure over the weeks after it (the lead's review, item 8). */
  throughWeekInBlock?: number
  /** 'forecast': a week AHEAD worked out from his log (reforecast.ts), marked as the plan's forecast (load_source
   *  'log_forecast'), never as a weight he lifted (no load_from_log: item 5). Absent: a weight he lifted. */
  as?: 'forecast'
  /** With `as: 'forecast'`: the session it is worked out from (types.ts forecast_base). */
  from?: ForecastSource
  /** With `as: 'forecast'`: the weight being carried was ALSO one he lifted (a rebuild carrying a row that held both marks;
   *  the lead's re-review N3). The lifted mark is kept beside the forecast's. */
  liftedToo?: boolean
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
    if (anchor.throughWeekInBlock != null && (week.week_in_block ?? 1) > anchor.throughWeekInBlock) return week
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
      ...target, climb_from: undefined,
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
      // Her own lifted weight, so the proportion clamps leave it standing (types.ts, load_from_log). A FORECAST is not one
      // (item 5): the plan's own number, inside the clamps, and the coach calls it the plan's forecast.
      // A FORECAST OVER A WEIGHT HE LIFTED KEEPS THE LIFTED MARK (the lead's re-review N3): the forecast only ever raises,
      // and the mark is the floor the settle passes never pull under (loadSetByAnotherRoad); the coach still calls the
      // number the plan's forecast (coachLoadSourceKey reads log_forecast first).
      ...(anchor.as === 'forecast'
        ? { load_from_log: target.load_from_log || anchor.liftedToo ? true : undefined, load_source: 'log_forecast' as const,
            // What it said before, kept with the session it came from; and a hold from the last block has done its job once
            // a session of this one moved it.
            forecast_base: anchor.from ? forecastBaseOf(target, anchor.from) : target.forecast_base, block_hold_note: undefined }
        : { load_from_log: true, forecast_base: undefined }),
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
      ...target, climb_from: undefined,
      suggested_load: load.display,
      suggested_load_kg: load.starting_weight_kg,
      per_set_load: load.per_set,
      load_guidance: load.basis,
      load_hold: load.hold ?? undefined,
      load_from_log: true,
      // A weight she lifted is no longer the find-your-weight guess (B5e F2): the 28-week hold reads it again.
      find_weight_price: undefined,
      forecast_base: undefined,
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
