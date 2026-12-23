// ---------------------------------------------------------------------------
// "THE APP HAS RUN OUT OF THINGS TO ADD" — one rule, one place.
//
// Ashley's ruling, 5 Sep 2026, choosing this over adding a set, rotating the
// exercise, or letting the reps climb further: when a lift genuinely cannot
// get heavier, SAY SO and ask for one logged set, rather than showing an
// identical week as though it were progress.
//
// Measured on a 250-plan stride of the 9,216-plan grid: 41.6% of plans carry
// at least one week that repeats its predecessor exactly, and 99.9% of those
// are a genuinely stalled lift rather than one day standing still while the
// rest of the week catches up. The worst trace is a BEGINNER whose bench press
// reads `3 x 11-13 @ 30kg` character-for-character from week 11 to week 15 —
// the last third of a sixteen-week plan.
//
// THE HONEST SENTENCE ALREADY EXISTED. load-prescription.ts has written it
// since 30 Aug 2026 — "This is as far as the estimate goes… Log a set and the
// number can start moving again." — and it ships inside `load_guidance`, which
// the card renders only behind the ⓘ. Correct words, written down, one tap
// away from nobody. This module does not rewrite them; it decides when the
// fact deserves to be visible WITHOUT a tap, and gives the coach the same
// fact so the two cannot disagree.
//
// WHY THIS IS NOT JUST `load_hold != null`. A weight held at the ceiling while
// the rep target climbs is a lift that is still progressing — saying "at your
// ceiling" there would be alarming and false. The condition is both halves:
// the weight cannot move AND no other lever moved either.
// ---------------------------------------------------------------------------

import type { Exercise } from './types'
import { getExerciseEntry } from './exercise-db'
import { loadingMode } from './load-prescription'

/**
 * The weight is pinned by something structural, not by choice.
 *
 * 'floor' and 'matched' are deliberately NOT here. A load rounded up to the
 * bar has not run out of room, and one lowered to match the same lift's other
 * slot this week is a coherence decision about presentation — neither says
 * "this is as far as the app can take you".
 *
 * 'unaffordable_step' IS here, added 19 Sep 2026, and it is the commonest of
 * the three. It is technically a decision rather than a limit — the app could
 * put the next dumbbell on — but it is not a decision the trainee can argue
 * with this week, and a weight that is not going up is a weight that is not
 * going up. Measured: 236 of the 241 repeated weeks that carried no
 * explanation at all were this.
 */
function weightCannotMove(ex: Exercise): boolean {
  return ex.load_hold === 'ceiling'
    || ex.load_hold === 'implement'
    || ex.load_hold === 'stated_limit'
    || ex.load_hold === 'unaffordable_step'
}

/**
 * "your 24kg dumbbells" — the thing a lift held at a STATED limit is held by,
 * in the person's own terms. Read off the row (its weight IS the limit) and
 * the catalogue (which implement the lift uses); a lift a dumbbell or a
 * kettlebell can do does not guess which one they meant.
 */
function statedLimitWords(ex: Exercise): string {
  const kg = ex.suggested_load_kg
  const entry = getExerciseEntry(ex.name)
  const equipment = entry?.equipment ?? []
  const noun = !entry ? null
    : equipment.includes('weighted backpack') ? 'bag'
    : loadingMode(entry) === 'dumbbell' ? 'dumbbells'
      : equipment.includes('dumbbell') && equipment.includes('kettlebell') ? null
        : equipment.includes('kettlebell') ? 'kettlebell'
          : equipment.includes('dumbbell') ? 'dumbbell'
            : null
  if (kg == null) return noun ? `your heaviest ${noun}` : 'the heaviest you have'
  return noun ? `your ${kg}kg ${noun}` : `the ${kg}kg you have`
}

/**
 * Every other lever tried this week and could not move either.
 *
 * 'bought' and 'walked' mean a lever DID move — the week is not repeating and
 * this must return false for them, which is the whole reason the generator
 * records what the bump did rather than just whether it ran.
 */
function noLeverLeft(ex: Exercise): boolean {
  // 'band' added 19 Sep 2026. The 25% divergence backstop refusing the next
  // rep bump is a different KIND of no from a cap — the lever exists and the
  // app declined to pull it — but from the trainee's side a rep that is not
  // there is a rep that is not there, and the week is identical either way.
  if (ex.rep_bump === 'capped' || ex.rep_bump === 'range_fixed' || ex.rep_bump === 'band' || ex.rep_bump === 'held') return true
  if (ex.distance_bump === 'capped') return true
  return false
}

/**
 * Is this week's prescription for this lift a repeat the app cannot improve on?
 *
 * Both halves required. See the module comment for why either alone is wrong.
 */
export function atPrescribedCeiling(ex: Exercise): boolean {
  return weightCannotMove(ex) && noLeverLeft(ex)
}

/**
 * The at-a-glance label, for beside the load on a card.
 *
 * Deliberately short — this sits on a phone row next to a weight chip, and the
 * full explanation is one tap away in load_guidance, which already says it
 * properly. THREE wordings because the three causes are genuinely different
 * claims, and Ashley ruled on 19 Sep 2026 (from three options) that the third
 * gets its own line rather than borrowing one of the others: a barbell is at a
 * GUESS about this person's strength and a logged set can move it; a backpack
 * is at the heaviest a backpack goes, and no amount of logging changes that;
 * and a 7.5kg raise whose next notch is 27% heavier is the hopeful one — it
 * starts moving again on its own as soon as the trainee can afford the jump.
 * Calling that "as heavy as this gets" would be the small lie this module
 * exists to remove.
 */
export function ceilingLabel(ex: Exercise): string | null {
  // A FOURTH WORDING, and the one case that does not wait for "no lever left"
  // (9 Oct 2026, test log H18: a lift sat at a tester's 24kg dumbbell limit
  // "with 14 weeks to go" and nothing on the row said why). The other three
  // describe the week — "the app has run out of things to add" — so they stay
  // silent while a rep is still being bought. This one describes the WEIGHT,
  // and it is a fact about the person's own kit that is true every week it
  // sits there: it cannot be alarming, because they told us, and it is what
  // stops a flat number reading as an app that has forgotten to progress.
  if (ex.load_hold === 'stated_limit') return `held at ${statedLimitWords(ex)}`
  if (!atPrescribedCeiling(ex)) return null
  if (ex.load_hold === 'implement') return 'as heavy as this gets'
  if (ex.load_hold === 'unaffordable_step') return 'next weight up is too big a jump'
  return "at your estimate's ceiling"
}

/**
 * The ceiling label the CARD shows, given where today's number came from. A number from his own sets (logged, eased
 * after a break, or eased after weeks away from this one lift) is no longer the estimate holding the weight, so the
 * estimate labels go; "held at your 24kg dumbbells" stays, because the heaviest dumbbell he owns is still the
 * heaviest after he logs a set. Two checks asked this of one line of the card; they now ask this function.
 */
export function shownCeilingLabel(source: string | undefined, ex: Exercise): string | null {
  // A first-time price is a start below the estimate, so the estimate is not what stops it either.
  const fromHisSets = source === 'logged' || source === 'eased' || source === 'eased_lift' || source === 'first_time'
  return fromHisSets && ex.load_hold !== 'stated_limit' ? null : ceilingLabel(ex)
}

/**
 * The same fact in a sentence, for the coach's plan context.
 *
 * The coach was describing these weeks as progression because nothing told it
 * otherwise — the identical prescription reached it with no note attached. The
 * wording names the ACTION, because a lift stuck on an estimate is the single
 * best moment to ask for a logged set and the coach is the surface that can
 * ask.
 */
export function ceilingNoteForCoach(ex: Exercise): string | null {
  // Told whenever it is true, for the same reason the card is: the coach was
  // otherwise free to promise a heavier dumbbell next week.
  if (ex.load_hold === 'stated_limit')
    return `this is ${statedLimitWords(ex)}, the heaviest they have said they own, so the weight will not rise — do not present it as progression; reps are the lever, and if they say they have something heavier their limit can be raised`
  if (!atPrescribedCeiling(ex)) return null
  if (ex.load_hold === 'implement')
    return 'this is the heaviest the implement goes, so the weight will not rise again — do not present it as progression'
  if (ex.load_hold === 'unaffordable_step')
    return 'the next weight up would be a jump of more than a tenth, so the weight is held on purpose and the reps are the lever — do not present it as progression, and say it is temporary if it comes up'
  return 'this has reached the estimate ceiling and cannot rise until a set is logged — do not present it as progression, and it is a good moment to ask for one logged set'
}
