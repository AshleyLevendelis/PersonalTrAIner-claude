// ---------------------------------------------------------------------------
// A BODYWEIGHT LIFT MOVES ON WHEN HE DOES (4 Dec 2026, his report: "This is week 3 and prescribed pull ups haven't
// gone up at all. Is that correct?"). Nothing on today's card read his log for a lift with no weight, so 3 x 10 or
// 3 x 15 logged on a chin-up changed nothing. This is double progression for bodyweight work, read from his last
// session: the next step, said on the card, and told to the coach.
//
// CSCS basis (the lead's decisions, recorded in BACKLOG): double progression is the standard way to progress a fixed
// load, and for a bodyweight lift the load is fixed by the body. Reps climb inside the range; every set at the top
// earns a harder version, in the order a coach reaches for: an added load where he has something to hang (the
// smallest a belt or a dumbbell takes, 2.5 kg, OFFERED and never applied, his 1 Sep rule for any raise from the log);
// otherwise a slower lowering (3 seconds, more time under tension on the same range), then one more rep. Two or more
// sets under the bottom of the range, or "Too hard", hold. Never in a deload, the testing week or the first session
// back from a break (the plan's own week stands), never a heavier step from 28 weeks pregnant, never added load while
// pregnant or for a beginner, and no kit is ever assumed.
// ---------------------------------------------------------------------------

import type { LiftEffort } from './lift-effort'

/** The smallest added load a belt or a dumbbell between the feet takes. */
export const BODYWEIGHT_ADDED_OFFER_KG = 2.5
/** The slower lowering, in seconds. */
export const SLOW_LOWERING_SECONDS = 3
/** Sets under the bottom of the range that hold the lift. */
const HOLD_SETS_UNDER = 2
/** Reps over the top of the range on one set that make the NEXT set the harder option (set-nudge's own margin). */
export const BODYWEIGHT_SET_NUDGE_OVER_TOP = 3

export type BodyweightStepKind = 'add_load' | 'slow_lowering' | 'add_rep' | 'hold' | 'chase'

export interface BodyweightStep {
  kind: BodyweightStepKind
  /** The line under the lift, in his words. */
  note: string
  /** add_load only: the added weight offered, never applied until he taps. */
  offerKg?: number
  /** add_rep only: the rep target for every set today. */
  targetReps?: number
}

export interface BodyweightSession {
  /** Working-set reps, in set order. */
  reps: number[]
  /** The answer to "How did that feel?", when given. */
  effort: LiftEffort | null
}

/** Where added load comes from, when it is open to him: the plan's own, or a named thing in his kit. */
export type AddedLoadSource = 'plan' | 'dumbbells' | 'kettlebell' | 'weighted_bag'

export interface BodyweightStepInput {
  last: BodyweightSession | null
  /** The session before last, to know whether the top was reached twice running. */
  before?: BodyweightSession | null
  repLow: number
  repHigh: number
  /** Null when added load is not open to him (the lift does not take it, a beginner, pregnant, nothing to hang). */
  addedLoad: AddedLoadSource | null
  /** Deload, testing week, first session back: the plan's own week stands, no line. */
  paused: boolean
  /** From 28 weeks pregnant: no step up. */
  holdForPregnancy?: boolean
}

function atTop(s: BodyweightSession, repHigh: number): boolean {
  return s.reps.length > 0 && s.reps.every(r => r >= repHigh)
}

function movesOn(s: BodyweightSession, repHigh: number): boolean {
  return atTop(s, repHigh) || s.effort === 'easy'
}

function hangPhrase(source: AddedLoadSource): string {
  if (source === 'dumbbells') return 'a dumbbell held between your feet'
  if (source === 'kettlebell') return 'a kettlebell held between your feet'
  if (source === 'weighted_bag') return 'a weighted bag on your back'
  return 'a belt'
}

/** What last time earned: why, in his terms. "Hit 10 on every set" or "Too easy". */
function earnedBy(s: BodyweightSession, repHigh: number): string {
  return atTop(s, repHigh) ? `Hit ${repHigh} on every set last time` : 'Too easy last time'
}

/**
 * THE NEXT STEP for one bodyweight lift, from his last session (and the one before). Null when there is nothing to
 * say: no session, a paused week, or no reps to read.
 */
export function bodyweightNextStep(input: BodyweightStepInput): BodyweightStep | null {
  const { last, before, repLow, repHigh } = input
  if (input.paused || !last || last.reps.length === 0 || !(repHigh >= repLow) || repLow <= 0) return null
  const range = `${repLow}-${repHigh}`
  const under = last.reps.filter(r => r < repLow).length
  if (under >= HOLD_SETS_UNDER) {
    return { kind: 'hold', note: `${under} of ${last.reps.length} sets came in under ${repLow} last time: same ${range} today, and get every set to ${repLow} before anything gets harder.` }
  }
  if (last.effort === 'hard') {
    return { kind: 'hold', note: `Too hard last time: same ${range} today, no step up.` }
  }
  if (!movesOn(last, repHigh)) {
    return { kind: 'chase', note: `Last time ${last.reps.join(', ')}: aim to beat one of those today, up to ${repHigh}. Every set at ${repHigh} moves you on.` }
  }
  if (input.holdForPregnancy) {
    return { kind: 'hold', note: `${earnedBy(last, repHigh)}: from 28 weeks it stays as it is, and the effort stays comfortable.` }
  }
  const why = earnedBy(last, repHigh)
  if (input.addedLoad) {
    return {
      kind: 'add_load',
      offerKg: BODYWEIGHT_ADDED_OFFER_KG,
      note: `${why}: try +${BODYWEIGHT_ADDED_OFFER_KG} kg on ${hangPhrase(input.addedLoad)}, or a ${SLOW_LOWERING_SECONDS}-second lowering on every rep.`,
    }
  }
  // Twice running at the top: the slower lowering has had its session, so one more rep than his lowest set.
  if (before && movesOn(before, repHigh)) {
    const targetReps = Math.max(repHigh + 1, Math.min(...last.reps) + 1)
    return { kind: 'add_rep', targetReps, note: `${why} again: keep the ${SLOW_LOWERING_SECONDS}-second lowering and aim for ${targetReps} on every set today.` }
  }
  return { kind: 'slow_lowering', note: `${why}: today lower for ${SLOW_LOWERING_SECONDS} seconds on every rep, same ${range}.` }
}

/**
 * THE NEXT SET, ON A BODYWEIGHT LIFT (the twin of set-nudge.ts, which moves a weight): a set 3+ reps over the top of
 * the range makes the next set the harder option. A line, never a number in a box. Null when nothing applies.
 */
export function bodyweightSetNudge(input: {
  setNumber: number
  /** Working sets logged so far today: set number and reps. */
  logged: readonly { set_number: number; reps_completed: number }[]
  repHigh: number | null
  enabled: boolean
  addedLoad: AddedLoadSource | null
}): string | null {
  if (!input.enabled || input.setNumber < 2 || input.repHigh == null) return null
  // The set just above, only: a later set waits for its own turn.
  const above = input.logged.find(l => l.set_number === input.setNumber - 1)
  const reps = Number(above?.reps_completed)
  // A rep count nobody did (three times the top) never moves anything (set-plausibility's rule).
  if (!Number.isFinite(reps) || reps < input.repHigh + BODYWEIGHT_SET_NUDGE_OVER_TOP || reps > 3 * input.repHigh) return null
  const harder = input.addedLoad
    ? `add ${BODYWEIGHT_ADDED_OFFER_KG} kg (${hangPhrase(input.addedLoad)}) or lower for ${SLOW_LOWERING_SECONDS} seconds`
    : `lower for ${SLOW_LOWERING_SECONDS} seconds on every rep`
  return `${reps} reps on set ${input.setNumber - 1}, well past ${input.repHigh}: on this set, ${harder}.`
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

/** The effort answer's line, on a bodyweight lift (lift-effort's own words are about a weight). */
export function bodyweightEffortLine(effort: LiftEffort): string {
  if (effort === 'easy') return 'Next time moves you on to a harder version.'
  if (effort === 'right') return 'Good. Every set at the top of the range moves you on.'
  return 'Next time stays the same.'
}
