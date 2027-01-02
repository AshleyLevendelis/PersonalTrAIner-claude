// ---------------------------------------------------------------------------
// WHAT A BLANK WEIGHT BOX LOGS, as one decision a gate can ASK rather than read
// out of the JSX (runs 3-4, H25, 10 Oct 2026; the carry-down rule is the
// tester's M11 from runs 1-2, taken from wip/x3-exercise-polish).
// Nothing here touches the store or the DOM.
// ---------------------------------------------------------------------------

/** The part of a logged working set the carry reads. */
export interface CarrySet {
  set_number: number
  weight_kg: number
  is_bodyweight?: boolean | null
  /** What hung from the belt. A belted set is stored as weight 0, bodyweight, with this number beside it. */
  added_load_kg?: number | null
}

export interface CarriedWeight {
  /** What a blank weight box on this row logs. 0 when the set above was bodyweight. */
  kg: number
  /** The set above was done at bodyweight, so a blank tick here is bodyweight too. */
  isBodyweight: boolean
  /** The set it came from — the marker under the row names it. */
  fromSet: number
}

/**
 * THE WEIGHT CARRIES DOWN — decided as a CSCS coach.
 *
 * Straight sets repeat the load unless the plan says otherwise, so the set
 * just done is the best evidence there is of what the next one weighs: better
 * than last week's number, and better than the plan's when she has already
 * departed from it on this exercise today. So the nearest LOGGED working set
 * above this row is what a blank box here logs.
 *
 * THE ONE EXCEPTION IS A PLAN THAT STEPS THE LOAD between those two sets (a
 * ramped or pyramid prescription: `perSetLoadKg` holds a different number for
 * each). There the plan's own number stands; carrying set 1's weight into a
 * set the plan deliberately made heavier would flatten the prescription.
 */
export function carriedWeightFor(
  setNumber: number,
  loggedWorkingSets: readonly CarrySet[],
  perSetLoadKg?: readonly (number | null)[],
): CarriedWeight | null {
  let above: CarrySet | null = null
  for (const l of loggedWorkingSets) {
    if (l.set_number < setNumber && (!above || l.set_number > above.set_number)) above = l
  }
  if (!above) return null
  const plannedAbove = perSetLoadKg?.[above.set_number - 1]
  const plannedHere = perSetLoadKg?.[setNumber - 1]
  if (plannedAbove != null && plannedHere != null && plannedAbove !== plannedHere) return null
  // A BELTED SET CARRIES ITS BELT (22 Dec 2026): it is stored as weight 0, bodyweight, with the added kilos beside it, so
  // reading the weight alone turned +2.5 kg on set 1 into 0 in every box below it, and a tick saved that 0.
  const added = Number(above.added_load_kg ?? 0)
  if (added > 0) return { kg: added, isBodyweight: false, fromSet: above.set_number }
  const kg = Number(above.weight_kg)
  if (above.is_bodyweight || !(kg > 0)) return { kg: 0, isBodyweight: true, fromSet: above.set_number }
  return { kg, isBodyweight: false, fromSet: above.set_number }
}

/**
 * A WEIGHT HE COULD NOT DO TODAY STAYS DONE WITH TODAY (2 Jan 2027, docs/plans/session-blueprints/weights-8.md): 6 kg for 3 of 10, 4 kg for 12 called easy, and the
 * next set went back to 6, for 2. The lightest weight over `kg` that fell two or more short of the range, or that he called Hard and came
 * down from: no later set goes to it, or past it, this session. Null where there was none.
 */
export function tooMuchTodayKg(sets: readonly { weight_kg: number; reps_completed: number; rpe?: number | null }[], kg: number, low: number | null | undefined): number | null {
  const over = sets.filter(s => Number(s.weight_kg) > kg && ((low != null && Number(s.reps_completed) <= low - 2) || (s.rpe != null && Number(s.rpe) >= 9))).map(s => Number(s.weight_kg))
  return over.length ? Math.min(...over) : null
}

export type BlankWeightSource = 'carried' | 'plan' | 'last_time' | 'fallback'

export interface BlankWeight {
  /** The text the empty box shows AND what a blank ✓ saves. '' means "type it". */
  text: string
  source: BlankWeightSource
  /** Set number the carry came from, when source is 'carried'. */
  fromSet?: number
}

/**
 * A WORKING SET'S BLANK BOX, IN ORDER (H25, decided as a CSCS coach, 10 Oct 2026).
 *
 * The tester's Romanian deadlifts said "24 kg per hand · start here" and a
 * blank tick logged 30 — last session's set — twice, the second time straight
 * after a typed 24. Last session's number outranked both today's plan and the
 * set she had just done. A coach writes today's prescription for today; last
 * week is evidence the plan has already used, not a second prescription.
 *
 *   1. the set just done today (carriedWeightFor), unless `noCarry`;
 *   2. today's plan: this set's own number, else the exercise's (marked as
 *      last session's when the two weights are the same, so its reps come too);
 *   3. last session's set, only when the plan carries no number;
 *   4. the fallback ('0' for a lift that carries no load, '' to ask).
 *
 * The SAME value is the grey placeholder and the saved weight, so the number
 * on screen is always the number that gets logged.
 */
export function blankWeightFor(input: {
  carry: CarriedWeight | null
  /** Calibration week sets 2+: the probe's guess must not carry or fill. */
  noCarry?: boolean
  planKg: number | null
  lastTimeKg: number | null
  fallback: string
}): BlankWeight {
  if (input.carry && !input.noCarry) {
    return { text: input.carry.isBodyweight ? '0' : String(input.carry.kg), source: 'carried', fromSet: input.carry.fromSet }
  }
  // SAME WEIGHT AS LAST TIME: last session's row IS today's plan, and its reps
  // are a real target at that weight (Ashley's 18 Sep "last time" ruling keeps
  // its one-tap repeat). At a different weight, last week's reps mean nothing
  // and the plan's row stands.
  if (input.planKg != null && input.lastTimeKg != null && input.lastTimeKg === input.planKg) {
    return { text: String(input.planKg), source: 'last_time' }
  }
  if (input.planKg != null) return { text: String(input.planKg), source: 'plan' }
  if (input.lastTimeKg != null) return { text: String(input.lastTimeKg), source: 'last_time' }
  return { text: input.fallback, source: 'fallback' }
}

/**
 * THE NEXT SET'S REPS FOLLOW THE SET JUST DONE — his ruling 27 Nov 2026, "Copy the last set" (over keeping the bottom
 * of the range and over the middle of it), from the gym: T-Bar Row 9-11, set 1 logged 35 kg x 11, and set 2 offered
 * 35 x 9. It REVERSES, for a row whose weight is carried from the set above, the earlier "a blank box logs the bottom
 * of the range" rule; he was told so and chose it.
 *
 * Only where the row's weight IS the set just done (source 'carried'), so the row reads as one source; never when the
 * set nudge moved the weight (more reps at a heavier weight, or the same reps at a lighter one, is the wrong target).
 * Capped at the top of the prescribed range, so an untyped tap never logs past what the plan asks (CSCS, mine: reps
 * beyond the top are what the nudge acts on, not a new target). Null where none of this applies.
 */
export function carriedRepsFor(input: {
  blank: BlankWeight
  nudged: boolean
  loggedWorkingSets: readonly { set_number: number; reps_completed?: number | null }[]
  prescribedReps: string | null | undefined
}): string | null {
  if (input.blank.source !== 'carried' || input.nudged || input.blank.fromSet == null) return null
  const above = input.loggedWorkingSets.find(l => l.set_number === input.blank.fromSet)
  const reps = Number(above?.reps_completed)
  if (!(reps > 0)) return null
  const nums = (input.prescribedReps ?? '').match(/\d+/g)
  const top = nums && nums.length > 0 ? Number(nums[nums.length - 1]) : null
  return String(top != null && top > 0 ? Math.min(reps, top) : reps)
}

/**
 * THE SAME WEIGHT AS THE SET JUST DONE COPIES ITS REPS, HOWEVER THE WEIGHT GOT THERE (the lead's QA walker Q3, 11 Dec 2026):
 * in a testing week "About right" fills set 2's box with set 1's 8 kg ("Set 2: stay at 8 kg"), a TYPED weight, so the
 * carried-row rule above never ran and the reps box offered the plan's number instead of set 1's 12. His 27 Nov "Copy the
 * last set" is about the weight staying the same, not about which code wrote it. Capped at the range's top, as above;
 * null when the weight differs or the set before carries no reps.
 */
function sameWeightRepsFor(input: {
  weightKg: number | null
  setNumber: number
  loggedWorkingSets: readonly { set_number: number; weight_kg?: number | null; reps_completed?: number | null }[]
  prescribedReps: string | null | undefined
}): string | null {
  if (input.weightKg == null || !(input.weightKg > 0)) return null
  const above = input.loggedWorkingSets.find(l => l.set_number === input.setNumber - 1)
  if (!above || Number(above.weight_kg) !== input.weightKg) return null
  const reps = Number(above.reps_completed)
  if (!(reps > 0)) return null
  return cappedAtPrescribedTop(String(reps), input.prescribedReps)
}

/**
 * WHAT A TICKED WORKING SET LOGS WITH NOTHING TYPED (Builder B4, 11 Dec 2026, the audit's L4; Ashley's 11 Dec "a ticked
 * set counts as the prescribed reps", over the earlier bottom of the range): the TOP of a rep range, the number a
 * loading week aims at, so a lift done exactly as written earns the plan's step. The faint number in the box is this
 * same value, so what is logged is what he sees. A single count ("8") is itself; a time or distance ("30-45s", "40m")
 * keeps its first number (those are not progressed from the log). Empty with no number to take.
 */
export function tickedRepsFor(prescribedReps: string | null | undefined): string {
  const label = (prescribedReps ?? '').trim()
  const range = /^(\d+)\s*-\s*(\d+)$/.exec(label)
  if (range) return range[2]
  return /\d+/.exec(label)?.[0] ?? ''
}

/**
 * NEVER ABOVE THE RANGE (his live report, 11 Dec 2026, via the lead: Chin-Ups prescribed 2 x 6-8 in a deload, both
 * boxes, the Log set button and the watch offering 10, last session's reps). Whatever a blank working set would log (last
 * time's set, the set just done, the prescription), it is capped at the top of TODAY's prescribed range, which in a deload
 * is the deload's own. One rule for the box, its tick, the Log set button and the watch (all read SetGrid's
 * blankRepsFor). A time or distance, or a count with no range, is left as it is. "Last time x 10" stays a hint.
 */
export function cappedAtPrescribedTop(reps: string, prescribedReps: string | null | undefined): string {
  const range = /^(\d+)\s*-\s*(\d+)$/.exec((prescribedReps ?? '').trim())
  const top = range ? Number(range[2]) : /^\d+$/.test((prescribedReps ?? '').trim()) ? Number(prescribedReps) : null
  const n = Number(reps)
  return top != null && Number.isFinite(n) && n > top ? String(top) : reps
}

/**
 * IN A WIDE RANGE THE BOX AIMS WHERE HE IS (2 Jan 2027, with the sheets' steady 8-12): the weight has just gone up and 12 is four reps past what he will do, so the box says 10, two over the bottom; he did 10 there last time, so
 * it says 11 (and 10 again where the weight holds after a hard or short day). A tick still logs the number in the box, and the top of the range still earns the step. In a range three wide or less that is the top anyway. Null (the top) with nothing to read.
 */
function firstSetReps(input: { hold?: boolean; blank: BlankWeight; typedKg?: number | null; lastTimeReps?: number | null; lastTimeKg?: number | null; prescribedReps: string | null | undefined }): string | null {
  const m = /^(\d+)\s*-\s*(\d+)$/.exec((input.prescribedReps ?? '').trim()), today = input.typedKg ?? Number(input.blank.text), then = Number(input.lastTimeKg), reps = Number(input.lastTimeReps)
  if (!m || !(today > 0) || !(then > 0) || !(reps > 0) || today < then) return null
  return String(Math.min(Number(m[2]), today > then ? Number(m[1]) + 2 : Math.max(Number(m[1]), reps + (input.hold ? 0 : 1))))
}

/**
 * WHAT A WORKING SET'S EMPTY REPS BOX HOLDS, ONE RULE (22 Dec 2026, docs/plans/weights-that-rise.md) for the box, its tick,
 * the Log set button, the watch (they read the row) and the measuring script. The first set offers the TOP of today's
 * range (his 11 Dec "a ticked set counts as the prescribed reps"); a later set at the same weight copies the set just done
 * (his 27 Nov "Copy the last set"), never past the top and NEVER UNDER THE BOTTOM of today's range. Last time's reps are the
 * hint under the row, not the offer (but see firstSetReps: where the range is five reps or wider they say how far up it to aim): at the same weight as last week they were under this week's range (187 sessions in
 * the audit's simulation), the tick saved them and the next set was cut for being short. A time or a distance has no range
 * to aim at, so it keeps last time's own.
 */
export function blankWorkingRepsFor(input: {
  setNumber: number
  blank: BlankWeight
  /** The set nudge moved this row's weight. */
  nudged: boolean
  /** A weight typed or filled on this row. */
  typedKg?: number | null
  loggedWorkingSets: readonly { set_number: number; weight_kg?: number | null; reps_completed?: number | null }[]
  lastTimeReps?: number | null
  lastTimeKg?: number | null
  prescribedReps: string | null | undefined
  /** The weight holds today after a hard or short session: the box asks for what he got, and no more. */
  hold?: boolean
}): string {
  const range = /^(\d+)(?:\s*-\s*(\d+))?$/.exec((input.prescribedReps ?? '').trim())
  if (!range && input.blank.source === 'last_time' && Number(input.lastTimeReps) > 0) return String(input.lastTimeReps)
  const copied = carriedRepsFor(input)
    ?? (input.typedKg != null ? sameWeightRepsFor({ weightKg: input.typedKg, setNumber: input.setNumber, loggedWorkingSets: input.loggedWorkingSets, prescribedReps: input.prescribedReps }) : null)
  if (copied == null) return firstSetReps(input) ?? tickedRepsFor(input.prescribedReps)
  return range && Number(copied) < Number(range[1]) ? range[1] : copied
}
