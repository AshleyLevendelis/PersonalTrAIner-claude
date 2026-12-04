// ---------------------------------------------------------------------------
// A BODYWEIGHT LIFT MOVES ON WHEN HE DOES (4 Dec 2026, his report: "This is week 3 and prescribed pull ups haven't
// gone up at all. Is that correct?"). Nothing on today's card read his log for a lift with no weight, so 3 x 10 or
// 3 x 15 logged on a chin-up changed nothing. This is double progression for bodyweight work, read from his last
// comparable session: the next step, said on the card, and told to the coach.
//
// CSCS basis (the lead's decisions, recorded in BACKLOG; revised after the lead's review the same day):
//   - Double progression is the standard way to progress a fixed load, and for a bodyweight lift the load is the body.
//     Reps climb inside the range; every PRESCRIBED set logged at the top (or "Too easy") earns a harder version.
//   - The harder version is added weight only where the plan itself could load the lift this week
//     (load-prescription.ts addedLoadAllowance: no deload, no testing week, a loading phase, past novice, a rep
//     target a belt belongs on), never pregnant, never a rehab drill for a joint he has flagged, never over 0.35 of
//     body weight or the heaviest implement he says he owns, and only with a way to hang it that fits the movement.
//     It is OFFERED, never applied (his 1 Sep rule for any raise from the log), and so is every later belt step.
//   - Otherwise the step is the rep target: beat the lowest set by one, up to 20 (the rep ceiling, 18 Nov 2026).
//     Nothing slows a lift the plan does not (his ruling: no tempo on chin-ups or dips).
//   - "Too hard" holds; twice running on a belt, the belt comes down a step. Two sets under the bottom of the range
//     hold. A set logged without the belt is not at the top. From 28 weeks pregnant nothing steps up.
//   - A paused week (deload, testing week, first session back) and a last session from a deload, a testing week or a
//     previous block are not read: the plan's own week stands. Inside a block last week's sets are read against today's
//     range, which the plan has already moved up a rep, so its ramp is never counted twice.
// ---------------------------------------------------------------------------

import type { LiftEffort } from './lift-effort'

/** The smallest added load a belt or a dumbbell takes, and every belt step after it. */
export const BODYWEIGHT_ADDED_OFFER_KG = 2.5
/** The rep ceiling for a lift whose resistance can be raised (18 Nov 2026): bodyweight alone is not capped. */
export const BODYWEIGHT_REP_CEILING = 20
/** Sets under the bottom of the range that hold the lift. */
const HOLD_SETS_UNDER = 2
/** Reps over the top of the range on one set that make the NEXT set the harder option (set-nudge's own margin). */
const BODYWEIGHT_SET_NUDGE_OVER_TOP = 3

export type BodyweightStepKind = 'add_load' | 'add_rep' | 'hold' | 'chase' | 'down'

export interface BodyweightStep {
  kind: BodyweightStepKind
  /** The line under the lift, in his words. */
  note: string
  /** The added weight on today's row (a belt carried from last time, or brought down), when there is one. */
  rowAddedKg?: number
  /** add_load only: the added weight OFFERED for today, in total; nothing changes until he taps. */
  offerKg?: number
  /** add_load only: what the row carries before he taps (0 with no belt yet). */
  fromKg?: number
  /** add_rep only: the rep target for every set today. */
  targetReps?: number
}

export interface BodyweightSet {
  reps: number
  /** The added weight this set carried, or null for none. */
  addedKg: number | null
}

export interface BodyweightSession {
  /** Working sets, in set order. */
  sets: BodyweightSet[]
  /** The answer to "How did that feel?", when given. */
  effort: LiftEffort | null
}

/** Where added load comes from, when it is open to him: the plan's own, or a named thing in his kit. */
export type AddedLoadSource = 'plan' | 'dumbbells' | 'kettlebell' | 'weighted_bag'

/** Added weight open on this lift today: the most it may be, and how to hang it. Null when any gate says no. */
export interface BodyweightAllowance {
  maxKg: number
  phrase: string
}

export interface BodyweightStepInput {
  /** His last COMPARABLE session (same rep range, not a deload or testing week), or null. */
  last: BodyweightSession | null
  /** The comparable session before it, to know whether "Too hard" came twice running. */
  before?: BodyweightSession | null
  /** The plan's sets today: "every set at the top" means every one of these logged. */
  prescribedSets: number
  repLow: number
  repHigh: number
  allowance: BodyweightAllowance | null
  /** From 28 weeks pregnant: no step up. */
  holdForPregnancy?: boolean
  /**
   * The rep ceiling, or null for none: 20 where the lift's resistance can be raised (it takes added load), none for a
   * lift that is bodyweight alone (his 18 Nov ruling caps only lifts whose resistance can rise; the lead's review).
   */
  repCeiling?: number | null
  /** The belt the PLAN prints today, if any: the plan's own belt stands until his log carries one. */
  planAddedKg?: number | null
  /**
   * A belt he built on the card, from his last COMPARABLE belted session before a deload, testing week or a new block
   * (the lead's review, SHOULD 3): with no comparable session today, it is carried rather than dropped.
   */
  carriedBeltKg?: number | null
}

/** The belt a session carried: its heaviest added weight, or null. */
function beltOf(s: BodyweightSession): number | null {
  const kg = s.sets.map(x => x.addedKg).filter((v): v is number => v != null && v > 0)
  return kg.length ? Math.max(...kg) : null
}

/** Every prescribed set logged at the top of the range, and at the belt when there was one. */
function atTop(s: BodyweightSession, repHigh: number, prescribedSets: number): boolean {
  const belt = beltOf(s)
  // The prescribed sets, in order: an extra set past the plan never stands in for one he could not do (F9).
  const done = s.sets.slice(0, Math.max(1, prescribedSets)).filter(x => x.reps >= repHigh && (belt == null || (x.addedKg ?? 0) >= belt))
  return prescribedSets > 0 && done.length >= prescribedSets
}

/**
 * PRESCRIBED SETS UNDER THE RANGE (F9, the simulator on main: "1, 0, 0, 0" with "Too easy" stepped up): a set logged at
 * 0 reps is a set under the range, and so is a prescribed set not logged at all. Two or more hold the lift, before any
 * effort answer is read. Sets past the plan are not counted.
 */
function setsUnder(s: BodyweightSession, repLow: number, prescribedSets: number): number {
  const prescribed = s.sets.slice(0, Math.max(1, prescribedSets))
  return prescribed.filter(x => x.reps < repLow).length + Math.max(0, prescribedSets - prescribed.length)
}

function movesOn(s: BodyweightSession, repHigh: number, prescribedSets: number): boolean {
  return atTop(s, repHigh, prescribedSets) || s.effort === 'easy'
}

/**
 * HOW TO HANG IT, BY MOVEMENT, or null when nothing he has fits the movement (no offer then). A belt or a vest on a
 * pull-up or a dip; a dumbbell or kettlebell held on a step-up; a vest or a bag on the back for a push-up.
 */
export function hangPhrase(lift: { name: string; movement_pattern: string }, source: AddedLoadSource): string | null {
  const dip = /\bdips?\b/i.test(lift.name)
  if (lift.movement_pattern === 'vertical_pull' || dip) {
    if (source === 'weighted_bag') return 'your weighted vest or bag'
    if (source === 'dumbbells') return 'a dumbbell on a dip belt or between your feet'
    if (source === 'kettlebell') return 'a kettlebell held between your feet'
    return 'a dip belt or a weighted vest'
  }
  if (lift.movement_pattern === 'single_leg' || lift.movement_pattern === 'knee_dominant') {
    if (source === 'dumbbells' || source === 'plan') return 'a dumbbell held at your side'
    if (source === 'kettlebell') return 'a kettlebell held at your chest'
    if (source === 'weighted_bag') return 'a weighted bag on your back'
    return null
  }
  if (lift.movement_pattern === 'horizontal_push') {
    if (source === 'weighted_bag' || source === 'plan') return 'a weighted vest or a plate on your back'
    return null
  }
  return null
}

const kg = (n: number) => `${n} kg`

/**
 * THE NEXT STEP for one bodyweight lift, from his last comparable session. Null when there is nothing to say: no such
 * session, or no reps to read.
 */
export function bodyweightNextStep(input: BodyweightStepInput): BodyweightStep | null {
  const { last, before, repLow, repHigh, allowance, prescribedSets } = input
  if (!(repHigh >= repLow) || repLow <= 0) return null
  const range = `${repLow}-${repHigh}`
  // A CARD-BUILT BELT CARRIES OVER A DELOAD AND INTO A NEW BLOCK (the lead's review, SHOULD 3): no session to judge
  // today, but the belt he earned is not dropped. Held, never stepped (the reps are new).
  if ((!last || last.sets.length === 0) && input.carriedBeltKg != null && input.carriedBeltKg > 0 && allowance && input.planAddedKg == null) {
    const carried = Math.min(input.carriedBeltKg, allowance.maxKg)
    return { kind: 'hold', rowAddedKg: carried, note: `+${kg(carried)} again, from before: get every set to ${repHigh} with it and it moves on.` }
  }
  if (!last || last.sets.length === 0) return null
  const belt = beltOf(last)
  // THE PLAN'S OWN BELT STANDS until his log carries one (one rule for both routes, the lead's review MUST 1).
  if (belt == null && input.planAddedKg != null) return null

  if (belt != null) {
    // A BELT LAST TIME. Only where today still allows one: else today is bodyweight, and the card says so.
    if (!allowance) {
      return { kind: 'hold', note: `Bodyweight today: this week's ${range} is not a week for added weight. Aim for ${repHigh} on every set.` }
    }
    const capped = Math.min(belt, allowance.maxKg)
    const cap = capped < belt ? ` (+${kg(capped)}, the most for this lift)` : ''
    if (last.effort === 'hard' && before?.effort === 'hard' && beltOf(before) != null) {
      const down = Math.max(0, capped - BODYWEIGHT_ADDED_OFFER_KG)
      return down > 0
        ? { kind: 'down', rowAddedKg: down, note: `Too hard twice running: down to +${kg(down)} today, same ${range}.` }
        : { kind: 'down', note: `Too hard twice running: bodyweight today, same ${range}.` }
    }
    if (last.effort === 'hard') {
      return { kind: 'hold', rowAddedKg: capped, note: `Too hard last time: +${kg(capped)} again${cap}, same ${range}. Twice running and it comes down a step.` }
    }
    const under = setsUnder(last, repLow, prescribedSets)
    if (under >= HOLD_SETS_UNDER) {
      return { kind: 'hold', rowAddedKg: capped, note: `${under} sets came in under ${repLow} last time: +${kg(capped)} again${cap}, and get every set to ${repLow} first.` }
    }
    if (!movesOn(last, repHigh, prescribedSets) || input.holdForPregnancy) {
      return { kind: 'chase', rowAddedKg: capped, note: `Holding at +${kg(capped)}${cap}: every set at ${repHigh} with it moves you on.` }
    }
    // The next step is offered, never applied: a plate pair, or the plan's own figure where it prints a heavier one.
    const next = Math.min(Math.max(belt + BODYWEIGHT_ADDED_OFFER_KG, input.planAddedKg ?? 0), allowance.maxKg)
    if (next <= capped) {
      return { kind: 'hold', rowAddedKg: capped, note: `+${kg(capped)} is the most for this lift: keep it, and own every rep.` }
    }
    const why = last.effort === 'easy' && !atTop(last, repHigh, prescribedSets) ? 'Too easy last time' : `${repHigh} on every set at +${kg(belt)} last time`
    return { kind: 'add_load', rowAddedKg: capped, offerKg: next, fromKg: capped, note: `${why}: try +${kg(next)} today on ${allowance.phrase}, or keep +${kg(capped)}.` }
  }

  // THE PRESCRIBED SETS ARE THE EVIDENCE: an extra set past the plan never sets "lowest" or "under".
  const reps = last.sets.slice(0, Math.max(1, prescribedSets)).map(s => s.reps)
  const under = setsUnder(last, repLow, prescribedSets)
  if (under >= HOLD_SETS_UNDER) {
    return { kind: 'hold', note: `${under} of ${Math.max(prescribedSets, reps.length)} sets came in under ${repLow} last time: same ${range} today, and get every set to ${repLow} before anything gets harder.` }
  }
  if (last.effort === 'hard') {
    return { kind: 'hold', note: `Too hard last time: same ${range} today, no step up.` }
  }
  if (!movesOn(last, repHigh, prescribedSets)) {
    return { kind: 'chase', note: `Last time ${reps.join(', ')}: aim to beat one of those today, up to ${repHigh}. Every set at ${repHigh} moves you on.` }
  }
  const why = atTop(last, repHigh, prescribedSets) ? `Hit ${repHigh} on every set last time` : 'Too easy last time'
  if (input.holdForPregnancy) {
    return { kind: 'hold', note: `${why}: from 28 weeks it stays as it is, and the effort stays comfortable.` }
  }
  if (allowance && BODYWEIGHT_ADDED_OFFER_KG <= allowance.maxKg) {
    return { kind: 'add_load', offerKg: BODYWEIGHT_ADDED_OFFER_KG, fromKg: 0, note: `${why}: try +${kg(BODYWEIGHT_ADDED_OFFER_KG)} on ${allowance.phrase}, or aim for one more rep on every set.` }
  }
  const lowest = Math.min(...reps)
  const ceiling = input.repCeiling ?? null
  if (ceiling != null && lowest >= ceiling) {
    return { kind: 'hold', note: `${why}: ${ceiling} on every set is the most reps this lift is taken to. Keep it, and own every rep.` }
  }
  // Never below the range's top + 1 at the top, never below the range's bottom otherwise (the lead's review, SHOULD 4).
  const floor = atTop(last, repHigh, prescribedSets) ? repHigh + 1 : repLow
  const wanted = Math.max(lowest + 1, floor)
  const targetReps = ceiling != null ? Math.min(wanted, ceiling) : wanted
  return { kind: 'add_rep', targetReps, note: `${why}: beat your lowest set by one, ${targetReps} on every set today.` }
}

/**
 * THE NEXT SET, ON A BODYWEIGHT LIFT (the twin of set-nudge.ts, which moves a weight): a set 3+ reps over the top of
 * the range offers added weight on the next set, where it is open. A line, never a number in a box. Null when nothing
 * applies, and always null with no added weight open: nothing slows a lift the plan does not.
 */
export function bodyweightSetNudge(input: {
  setNumber: number
  /** Working sets logged so far today: set number and reps. */
  logged: readonly { set_number: number; reps_completed: number }[]
  repHigh: number | null
  enabled: boolean
  allowance: BodyweightAllowance | null
  /** The added weight the row already carries today: the line never offers past the cap or the kit (SHOULD 6). */
  currentAddedKg?: number | null
}): string | null {
  if (!input.enabled || !input.allowance || input.setNumber < 2 || input.repHigh == null) return null
  if (!bodyweightOfferOpen(input.allowance, input.currentAddedKg)) return null
  // The set just above, only: a later set waits for its own turn.
  const above = input.logged.find(l => l.set_number === input.setNumber - 1)
  const reps = Number(above?.reps_completed)
  // A rep count nobody did (three times the top) never moves anything (set-plausibility's rule).
  if (!Number.isFinite(reps) || reps < input.repHigh + BODYWEIGHT_SET_NUDGE_OVER_TOP || reps > 3 * input.repHigh) return null
  return `${reps} reps on set ${input.setNumber - 1}, well past ${input.repHigh}: on this set, add ${kg(BODYWEIGHT_ADDED_OFFER_KG)} (${input.allowance.phrase}).`
}

/** Another step of added weight is open: an allowance, and a step from where the row stands stays under its cap. */
export function bodyweightOfferOpen(allowance: BodyweightAllowance | null, currentAddedKg?: number | null): boolean {
  return !!allowance && (currentAddedKg ?? 0) + BODYWEIGHT_ADDED_OFFER_KG <= allowance.maxKg
}

/** The kit or plan that opens added load, or null. Inputs are plain so the gate can drive it without a profile. */
export function addedLoadSourceFor(input: {
  acceptsAddedLoad: boolean
  beginner: boolean
  pregnant: boolean
  planLoadsIt: boolean
  kit: readonly string[]
}): AddedLoadSource | null {
  if (!input.acceptsAddedLoad || input.beginner || input.pregnant) return null
  // A thing he owns is named first (it is what he will reach for); the plan's own belt otherwise.
  if (input.kit.includes('dumbbells')) return 'dumbbells'
  if (input.kit.includes('kettlebell')) return 'kettlebell'
  if (input.kit.includes('weighted_bag')) return 'weighted_bag'
  if (input.planLoadsIt) return 'plan'
  return null
}

/** The effort answer's line, on a bodyweight lift: what will really happen next time. */
export function bodyweightEffortLine(effort: LiftEffort, lift: { belted: boolean; offerOpen: boolean }): string {
  if (effort === 'easy') {
    return lift.offerOpen ? `Next time offers ${kg(BODYWEIGHT_ADDED_OFFER_KG)} more.` : 'Next time aims for one more rep on every set.'
  }
  if (effort === 'right') return 'Good. Every set at the top of the range moves you on.'
  return lift.belted ? 'Next time stays the same. Twice running and the added weight comes down a step.' : 'Next time stays the same.'
}
