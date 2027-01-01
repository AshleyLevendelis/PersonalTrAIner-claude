import { daysBetween } from './session-move'
import { loadingMode, roundToPlate } from './load-prescription'
import type { ExerciseEntry } from './exercise-db'

// ---------------------------------------------------------------------------
// COMING BACK AFTER A BREAK (8 Oct 2026; plan: docs/plans/layoff-handling.md).
//
// Ashley asked what happens when somebody stops training for days or weeks. The
// answer was: the plan keeps running by date and the first session back is
// prescribed last time's weight PLUS an increment (the last-session lookup has no
// age limit). This module is the one place that turns "how long since the last
// working session" into what the first session back does.
//
// THE BANDS ARE A CSCS JUDGEMENT, not a measurement (CLAUDE.md, her 18 Sep
// delegation). Basis, recorded in the plan and BACKLOG: trained lifters keep most
// strength for about three weeks off and lose it progressively after; they regain
// it faster than they built it; the risk on return is unaccustomed work (soreness,
// joints), not the bar weight. So: under 10 days nothing changes; 10-20 days repeat
// last time with no increase; 3-6 weeks about 90%; 6-12 weeks about 80%; 12 weeks
// or more 80% and the offer to start the plan again (her ruling B, 8 Oct 2026).
//
// TODAY-ONLY AND DERIVED. Nothing is stored: the input is the last working session
// BEFORE today, so it switches itself off the day after the first session back and
// stays on through today's own session (a set logged today does not end it mid-way).
// It never edits the plan, the week or history, and it never raises a number.
// ---------------------------------------------------------------------------

export type LayoffBand = 'none' | 'hold' | 'ease90' | 'ease80' | 'restart'

export interface LayoffStatus {
  band: LayoffBand
  /** Whole days from the last working session to today; 0 when there is none to count from. */
  daysAway: number
  /** What the first session back's weights are multiplied by (1 = unchanged). */
  factor: number
  /** True when this is ONE lift's own gap (liftLayoff), not a break in all training: the card says so in different words. */
  perLift?: boolean
}

/** Lowest day count of each band, heaviest band last. */
const BANDS: { from: number; band: LayoffBand; factor: number }[] = [
  { from: 10, band: 'hold', factor: 1 },
  { from: 21, band: 'ease90', factor: 0.9 },
  { from: 42, band: 'ease80', factor: 0.8 },
  { from: 84, band: 'restart', factor: 0.8 },
]

export const NO_LAYOFF: LayoffStatus = { band: 'none', daysAway: 0, factor: 1 }

/**
 * The band for a gap. `lastSessionDate` is the date of the last WORKING session before
 * today (local YYYY-MM-DD), or null when nothing was ever logged — a person who has
 * never trained in the app has no break to come back from, and the plan's own
 * calibration week is what finds their weights.
 */
export function layoffStatus(lastSessionDate: string | null, today: string): LayoffStatus {
  if (!lastSessionDate) return NO_LAYOFF
  const daysAway = daysBetween(lastSessionDate, today)
  if (!Number.isFinite(daysAway) || daysAway <= 0) return NO_LAYOFF
  let hit: (typeof BANDS)[number] | null = null
  for (const b of BANDS) if (daysAway >= b.from) hit = b
  return hit ? { band: hit.band, daysAway, factor: hit.factor } : { ...NO_LAYOFF, daysAway }
}

/**
 * THE EASING FOR ONE LIFT (18 Nov 2026; docs/plans/weights-leftovers-2026-11-18.md, gap 2). The bands above were only
 * ever asked of the last session of ANY lift, so a lift dropped for a block (a swap, an injury ease-off, a rotation)
 * came back at its old weight plus a step, or at this week's printed number, which had climbed through weeks it was
 * never trained. The same bands, asked of the lift's own last session; the stronger of the two applies, never both.
 * A single lift never raises the restart offer (that is about the whole plan): its top band is the 80% easing.
 * Basis (CSCS): strength holds for two to three weeks without a stimulus and falls after, and it is specific to the
 * movement trained, so a month away from one lift is a month away whatever else was done.
 */
export function liftLayoff(whole: LayoffStatus, liftLastDate: string | null | undefined, today: string): LayoffStatus {
  const own = layoffStatus(liftLastDate ?? null, today)
  if (own.band === 'none') return whole
  const mine: LayoffStatus = { band: own.band === 'restart' ? 'ease80' : own.band, daysAway: own.daysAway, factor: own.factor, perLift: true }
  if (whole.band === 'none') return mine
  // Both apply: the heavier easing wins; on a tie the whole-training break keeps its own words and restart offer.
  return mine.factor < whole.factor ? mine : whole
}

/**
 * A MAIN LIFT'S PLANNED VARIATION IS NOT A BREAK (Builder B5e, 12 Dec 2026, the lead's review F1). The plan rotates a main
 * lift to its close variation for a block (main-lift-variation.ts: back squat in blocks 1 and 3, front squat in 2 and 4),
 * so the base lift comes back after about five weeks it was never "away" from: the same pattern, the same slot, trained
 * through. CSCS (mine): a close variation (MAIN_LIFT_VARIATIONS, same pattern, same kind of kit) carries most of the
 * lift's strength across, and it is the plan's own choice, so the gap that counts for the easing is the gap since the
 * SLOT was last trained: the later of the lift's own last date and its close variations' last dates. A lift outside that
 * map (a swap to an unrelated lift) is still a real gap and still eased. WHAT THE CODE DOES, whatever the reason the
 * variation was trained (B5f, the lead's review): an injury ease-off that put a lift FROM the map in the slot (front squat
 * for a sore back's back squat) also counts as the slot trained, so it skips the easing too. CSCS (mine): that is right,
 * a close variation carries the strength across whoever chose it; only an unrelated stand-in leaves a gap.
 */
export function slotLastDate(ownLastDate: string | null | undefined, variationLastDates: readonly (string | null | undefined)[]): string | null {
  let best: string | null = ownLastDate ?? null
  for (const d of variationLastDates) if (d && (!best || d > best)) best = d
  return best
}

/** True when the first session back's weights are reduced (not merely held). */
export function easesWeights(s: LayoffStatus): boolean {
  return s.factor < 1
}

/**
 * A working weight for the first session back: scaled by the band's factor, rounded to
 * something the lift can actually be loaded with, and NEVER above where it started. An
 * eased number is one the app invents, so it is plate-rounded (roundToPlate's own job);
 * the cap makes sure rounding up can never hand back more than last time.
 */
export function easeWeightKg(kg: number, s: LayoffStatus, entry: ExerciseEntry | null | undefined): number {
  if (!easesWeights(s) || !(kg > 0)) return kg
  const raw = kg * s.factor
  const rounded = entry ? roundToPlate(raw, loadingMode(entry)) : Math.round(raw * 2) / 2
  return Math.min(kg, rounded)
}

/** Added weight (a belt) for the first session back: one plate pair is 2.5kg, rounded down, never below zero. */
export function easeAddedKg(kg: number, s: LayoffStatus): number {
  if (!easesWeights(s) || !(kg > 0)) return kg
  return Math.max(0, Math.floor((kg * s.factor) / 2.5) * 2.5)
}

/**
 * What the progression engine's answer becomes on the first session back. In every band
 * the increment is gone (a session that earned one before a break is not evidence about
 * today); in the easing bands the weight is reduced from LAST time's weight, not from the
 * already-increased one.
 */
export function layoffWeightFrom(lastWeightKg: number, s: LayoffStatus, entry: ExerciseEntry | null | undefined): number {
  return s.band === 'none' ? lastWeightKg : easeWeightKg(lastWeightKg, s, entry)
}

/**
 * TODAY'S WORKING WEIGHT OF ONE LIFT AFTER A BREAK, as the Exercise card works it out (TodayPanel: the progression
 * engine's answer eased by layoffWeightFrom where the lift has history, else the printed figure eased by easeWeightKg).
 * One place, so Home's "Bench from 27.5 kg" is the card's 27.5 and not the plan's 30 from before the break (QA walk,
 * 10 Nov 2026). With no break it is the printed figure: Home does not ask the progression engine (named in BACKLOG).
 */
export function breakDayKg(printedKg: number, lastLoggedKg: number | null, s: LayoffStatus, entry: ExerciseEntry | null | undefined): number {
  if (s.band === 'none') return printedKg
  if (lastLoggedKg != null && lastLoggedKg > 0) return layoffWeightFrom(lastLoggedKg, s, entry)
  return easeWeightKg(printedKg, s, entry)
}

// ---------------------------------------------------------------------------
// FEWER SETS AS WELL AS LESS WEIGHT AFTER A MONTH AWAY (smart blocks, 15 Dec 2026; the rulebook's T13: "4 to 8 weeks:
// restart at about 80 to 85% of last loads, volume about 60 to 70% for week 1, back to plan over 2 weeks").
// CSCS (mine): the risk on return is unaccustomed VOLUME (soreness, joints) more than the bar's weight, so after 28 days
// or more without a working session the first week back is about 65% of the working sets and the second about 85%,
// then the plan's own. Measured from the first session back (the return), so it lasts two weeks, not one session;
// derived from the session dates each time, never stored. A gap under 28 days changes no sets (the weight bands above
// already cover it).
// ---------------------------------------------------------------------------

export const RETURN_GAP_DAYS = 28
export const RETURN_WEEK1_SETS = 0.65
export const RETURN_WEEK2_SETS = 0.85

/**
 * The share of working sets for today after a month or more away. `sessionDates` are the dates of working sessions
 * BEFORE today (local YYYY-MM-DD, any order). 1 when no such break ended in the last two weeks.
 *
 * FOR PHASE 2'S CALLER (the smarter-blocks review, 15 Dec 2026, LOW 12): an EMPTY list means "no sessions", and this
 * answers 1 (no break). A history that could NOT BE READ is not an empty one: the caller must not pass [] for a failed
 * read, or a month away reads as "no break" and the full sets come back. Read it strict and hold the plan's sets on a
 * failure, never this function's 1.
 */
export function returnSetsFactor(sessionDates: readonly string[], today: string): number {
  const dates = [...new Set(sessionDates.filter(d => d < today))].sort()
  if (dates.length === 0) return 1
  const last = dates[dates.length - 1]
  if (daysBetween(last, today) >= RETURN_GAP_DAYS) return RETURN_WEEK1_SETS
  for (let i = dates.length - 1; i >= 1; i--) {
    if (daysBetween(dates[i - 1], dates[i]) < RETURN_GAP_DAYS) continue
    const since = daysBetween(dates[i], today)
    if (since < 7) return RETURN_WEEK1_SETS
    if (since < 14) return RETURN_WEEK2_SETS
    return 1
  }
  return 1
}

/** A lift's working sets after the return factor: never under 1, a main lift never under 2, never more than written. */
export function returnSets(sets: number, factor: number, mainLift: boolean): number {
  if (factor >= 1 || !(sets > 0)) return sets
  const floor = Math.min(sets, mainLift ? 2 : 1)
  return Math.max(floor, Math.round(sets * factor))
}
