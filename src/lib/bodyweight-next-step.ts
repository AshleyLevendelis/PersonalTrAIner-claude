// ---------------------------------------------------------------------------
// THE NEXT STEP ON A BODYWEIGHT LIFT, loaded on demand (the lead's re-review: off the first load). The rule and its
// CSCS basis are documented at the top of bodyweight-progression.ts, which holds the small, synchronous pieces the
// set rows draw (the allowance's hang phrase, the next-set line, the effort words).
// ---------------------------------------------------------------------------
import { outOfReach, reachOf } from './reps-first'
import { BODYWEIGHT_ADDED_OFFER_KG, type BodyweightSession, type BodyweightStep, type BodyweightStepInput } from './bodyweight-progression'

const HOLD_SETS_UNDER = 2

const kg = (n: number) => `${n} kg`

/** The belt a session carried: its heaviest added weight, or null. */
function beltOf(s: BodyweightSession): number | null {
  const kg = s.sets.map(x => x.addedKg).filter((v): v is number => v != null && v > 0)
  return kg.length ? Math.max(...kg) : null
}

/** Every prescribed set logged at the top of the range (the last a rep short at most, reachOf), and at the belt when there was one. */
function atTop(s: BodyweightSession, repHigh: number, prescribedSets: number, strict: boolean): boolean {
  const belt = beltOf(s)
  // The prescribed sets, in order: an extra set past the plan never stands in for one he could not do (F9).
  const done = s.sets.slice(0, Math.max(1, prescribedSets)).filter(x => belt == null || (x.addedKg ?? 0) >= belt)
  return prescribedSets > 0 && done.length >= prescribedSets && reachOf(done.map(x => x.reps), strict) >= repHigh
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

function movesOn(s: BodyweightSession, repHigh: number, prescribedSets: number, strict: boolean): boolean {
  return atTop(s, repHigh, prescribedSets, strict) || s.effort === 'easy'
}

/**
 * THE NEXT STEP for one bodyweight lift, from his last comparable session. Null when there is nothing to say: no such
 * session, or no reps to read.
 */
export function bodyweightNextStep(input: BodyweightStepInput): BodyweightStep | null {
  const { last, before, repLow, repHigh, allowance, prescribedSets } = input, strict = input.strict ?? true
  if (!(repHigh >= repLow) || repLow <= 0) return null
  const range = `${repLow}-${repHigh}`
  // A CARD-BUILT BELT CARRIES OVER A DELOAD AND INTO A NEW BLOCK (the lead's review, SHOULD 3): no session to judge
  // today, but the belt he earned is not dropped. Held, never stepped (the reps are new).
  if ((!last || last.sets.length === 0) && input.carriedBeltKg != null && input.carriedBeltKg > 0 && allowance && input.planAddedKg == null) {
    const carried = Math.min(input.carriedBeltKg, allowance.maxKg)
    return { kind: 'hold', rowAddedKg: carried, note: `+${kg(carried)} again, from before: get every set to ${repHigh} with it and it moves on.` }
  }
  // ON A ROW THE PLAN PRINTS A BELT ON, "no belt today" has to be said as 0, or the printed figure shows through.
  const noBelt = input.planAddedKg != null ? 0 : undefined
  const shutWhy = input.pregnant ? 'no added weight while pregnant' : `this week's ${range} is not a week for added weight`
  // A PRINTED BELT IS NOT A PASS (the lead's review of e6b989f, S7): pregnant (or any day added weight is shut), the
  // row is bodyweight whatever the plan printed, and the line says why.
  if (input.planAddedKg != null && !allowance) {
    return { kind: 'hold', rowAddedKg: 0, note: `Bodyweight today: ${shutWhy}. Aim for ${repHigh} on every set.` }
  }
  if (!last || last.sets.length === 0) return null
  const belt = beltOf(last)
  if (belt == null && input.planAddedKg != null) {
    // ...and a session he could not complete at bodyweight holds there, never on to the plan's belt (F9 applies).
    const under = setsUnder(last, repLow, prescribedSets)
    if (under >= HOLD_SETS_UNDER) {
      return { kind: 'hold', rowAddedKg: 0, note: `${under} of ${Math.max(prescribedSets, last.sets.length)} sets came in under ${repLow} last time: bodyweight today, and get every set to ${repLow} before any added weight.` }
    }
    // ADDED WEIGHT IS EARNED LIKE ANY OTHER (2 Jan 2027): every set at the top at bodyweight first, and then the smallest plate. The plan's own belt had
    // stood until his log carried one: 6, 6, 6, 5 at bodyweight and +5 kg the week after.
    return movesOn(last, repHigh, prescribedSets, strict) && last.effort !== 'hard'
      ? { kind: 'chase', rowAddedKg: Math.min(BODYWEIGHT_ADDED_OFFER_KG, input.planAddedKg, allowance!.maxKg), note: `${repHigh} a set at bodyweight, so +${kg(Math.min(BODYWEIGHT_ADDED_OFFER_KG, input.planAddedKg, allowance!.maxKg))} today on ${allowance!.phrase}.` }
      : { kind: 'hold', rowAddedKg: 0, note: `Bodyweight today: ${repHigh} on every set earns the first added weight.` }
  }

  if (belt != null) {
    // A BELT LAST TIME. Only where today still allows one: else today is bodyweight, and the card says so.
    if (!allowance) {
      return { kind: 'hold', rowAddedKg: noBelt, note: `Bodyweight today: ${shutWhy}. Aim for ${repHigh} on every set.` }
    }
    const capped = Math.min(belt, allowance.maxKg)
    const cap = capped < belt ? ` (+${kg(capped)}, the most for this lift)` : ''
    // A BELT OUT OF REACH COMES DOWN AT ONCE, whatever he answered (22 Dec 2026, the loaded lifts' rule, outOfReach): three single reps at +12.5 kg on a 6-8 had read "+12.5 again" for ever.
    const tooHeavy = outOfReach(last.sets.slice(0, Math.max(1, prescribedSets)).filter(x => (x.addedKg ?? 0) >= belt).map(x => x.reps), repLow)
    // (Hard or short two sessions running comes down, the loaded lifts' rule. Short twice had held for ever: +10 kg x 5, 4, 4, 3 three weeks running.)
    const missed = (s: BodyweightSession) => s.effort === 'hard' || setsUnder(s, repLow, prescribedSets) >= HOLD_SETS_UNDER
    if (tooHeavy || (missed(last) && before != null && beltOf(before) != null && beltOf(before)! >= belt && missed(before))) {
      const down = Math.max(0, capped - BODYWEIGHT_ADDED_OFFER_KG)
      const why = tooHeavy ? `Well short of ${repLow} reps last time` : last.effort === 'hard' && before!.effort === 'hard' ? 'Too hard twice running' : 'Hard two sessions running'
      return down > 0
        ? { kind: 'down', rowAddedKg: down, note: `${why}: down to +${kg(down)} today, same ${range}.` }
        : { kind: 'down', rowAddedKg: noBelt, note: `${why}: bodyweight today, same ${range}.` }
    }
    if (last.effort === 'hard') {
      return { kind: 'hold', rowAddedKg: capped, note: `Too hard last time: +${kg(capped)} again${cap}, same ${range}. Twice running and it comes down a step.` }
    }
    const under = setsUnder(last, repLow, prescribedSets)
    if (under >= HOLD_SETS_UNDER) {
      return { kind: 'hold', rowAddedKg: capped, note: `${under} sets came in under ${repLow} last time: +${kg(capped)} again${cap}, and get every set to ${repLow} first.` }
    }
    if (!movesOn(last, repHigh, prescribedSets, strict) || input.holdForPregnancy) {
      return { kind: 'chase', rowAddedKg: capped, note: `Holding at +${kg(capped)}${cap}: every set at ${repHigh} with it moves you on.` }
    }
    // The next step is offered, never applied: a plate pair, or the plan's own figure where it prints a heavier one.
    const next = Math.min(Math.max(belt + BODYWEIGHT_ADDED_OFFER_KG, input.planAddedKg ?? 0), allowance.maxKg)
    if (next <= capped) {
      return { kind: 'hold', rowAddedKg: capped, note: `+${kg(capped)} is the most for this lift: keep it, and own every rep.` }
    }
    const why = last.effort === 'easy' && !atTop(last, repHigh, prescribedSets, strict) ? 'Too easy last time' : `${repHigh} a set at +${kg(belt)} last time`
    return { kind: 'add_load', rowAddedKg: capped, offerKg: next, fromKg: capped, note: `${why}: try +${kg(next)} today on ${allowance.phrase}, or keep +${kg(capped)}.` }
  }

  // (One more rep is not a step: with no weight to add, the last set is beaten like the others.)
  const all = strict || !allowance
  // THE PRESCRIBED SETS ARE THE EVIDENCE: an extra set past the plan never sets "lowest" or "under".
  const reps = last.sets.slice(0, Math.max(1, prescribedSets)).map(s => s.reps)
  const under = setsUnder(last, repLow, prescribedSets)
  if (under >= HOLD_SETS_UNDER) {
    return { kind: 'hold', note: `${under} of ${Math.max(prescribedSets, reps.length)} sets came in under ${repLow} last time: same ${range} today, and get every set to ${repLow} before anything gets harder.` }
  }
  if (last.effort === 'hard') {
    return { kind: 'hold', note: `Too hard last time: same ${range} today, no step up.` }
  }
  if (!movesOn(last, repHigh, prescribedSets, all)) {
    // From 28 weeks nothing moves on, so the line does not say it will.
    if (input.holdForPregnancy) return { kind: 'hold', note: `Last time ${reps.join(', ')}: from 28 weeks it stays as it is, and the effort stays comfortable.` }
    return { kind: 'chase', note: `Last time ${reps.join(', ')}: aim to beat one of those today, up to ${repHigh}. Every set at ${repHigh} moves you on.` }
  }
  const why = atTop(last, repHigh, prescribedSets, true) ? `Hit ${repHigh} on every set last time` : atTop(last, repHigh, prescribedSets, all) ? `${repHigh} on all but the last set last time` : 'Too easy last time'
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
  const floor = atTop(last, repHigh, prescribedSets, all) ? repHigh + 1 : repLow
  const wanted = Math.max(lowest + 1, floor)
  const targetReps = ceiling != null ? Math.min(wanted, ceiling) : wanted
  return { kind: 'add_rep', targetReps, note: `${why}: beat your lowest set by one, ${targetReps} on every set today.` }
}
