// ---------------------------------------------------------------------------
// A WEIGHT CLEARLY OUTGROWN IN ONE SESSION (18 Nov 2026; docs/plans/weights-leftovers-2026-11-18.md, gap 3).
//
// Reaching the top of the range earns one step. Beating it by a wide margin (100 kg x 20 when 8-12 was asked) used
// to earn the same one step, so a weight that was far too light took many sessions to catch up. Now, when EVERY
// working set beats the top of the range by at least half the range's width and at least 3 reps, the next weight is
// worked from the weakest of those sets: its estimated one-rep max (Epley, the formula every record here uses) taken
// back to the top of the range, capped at one session's raise (sessionRaiseCeilingKg, below; it was a flat 10%) and
// laid on whole steps of the implement. Never less than the ordinary one step.
//
// Basis (CSCS): the "2-for-2" rule raises load when the top of the range is beaten by two or more reps. Pure and import-free, so the card's rule and
// the testing week's anchor share it.
//
// ONE DEFINITION OF HOW FAR A LIFT MOVES IN ONE SESSION (the lead's review of 7132010, 11 Dec 2026, S6; CSCS, the
// lead's): the card, the session after a deload, the set nudge (a chain of nudges included) and the testing week's
// anchor all stop at sessionRaiseCeilingKg: 10% over the weight a lower-body compound started from, 5% for everything
// else, and ONE step for a lifter or lift barred from catching up (progression-engine.ts catchUpBarred). It replaces
// the 10% everywhere that outgrownWeightKg used to apply on its own.
// ---------------------------------------------------------------------------

/** The most one session may raise a lower-body compound, and anything else (the rulebook's T7). */
export const PER_SESSION_CAP_LOWER_COMPOUND = 0.10
export const PER_SESSION_CAP_OTHER = 0.05

/** What decides how far one session may move a lift: its kind, and whether he may catch up. */
export interface MoveShape {
  lowerBodyCompound: boolean
  noCatchUp: boolean
  /** Held by something about the body, or not known, and not by the level alone: every set must reach the top before a step. Absent: as noCatchUp. */
  strict?: boolean
}

/**
 * THE HEAVIEST ONE SESSION MAY TAKE A LIFT FROM `fromKg`: whole steps up to the cap (never fewer than one step), or one
 * step when he may not catch up. `fromKg` itself when there is nothing to step from.
 */
export function sessionRaiseCeilingKg(fromKg: number, stepKg: number, shape: MoveShape): number {
  if (!(fromKg > 0) || !(stepKg > 0)) return fromKg
  const cap = shape.lowerBodyCompound ? PER_SESSION_CAP_LOWER_COMPOUND : PER_SESSION_CAP_OTHER
  const steps = shape.noCatchUp ? 1 : Math.max(1, Math.floor((fromKg * cap) / stepKg + 1e-9))
  return Math.round((fromKg + steps * stepKg) * 100) / 100
}

/** The beat over the top that counts as clearly outgrown: half the range's width, and never fewer than 3 reps. */
export function outgrownMargin(low: number, high: number): number {
  return Math.max(3, Math.ceil((high - Math.max(1, low)) / 2))
}

/**
 * The next weight for a weight clearly outgrown, or null when the sets do not clear the margin (the caller then
 * does what it did before). `stepKg` is one real step of the implement.
 */
export function outgrownWeightKg(lastWeightKg: number, reps: readonly number[], low: number, high: number, stepKg: number, shape: MoveShape): number | null {
  if (!(lastWeightKg > 0) || !(stepKg > 0) || !(high > 0) || reps.length === 0) return null
  const need = high + outgrownMargin(low, high)
  if (!reps.every(r => r >= need)) return null
  const weakest = Math.min(...reps)
  const e1rm = lastWeightKg * (1 + weakest / 30)
  const atTop = high === 1 ? e1rm : e1rm / (1 + high / 30)
  const target = Math.min(atTop, sessionRaiseCeilingKg(lastWeightKg, stepKg, shape))
  const steps = Math.max(1, Math.floor((target - lastWeightKg) / stepKg + 1e-9))
  return Math.round((lastWeightKg + steps * stepKg) * 100) / 100
}
