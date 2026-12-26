// ---------------------------------------------------------------------------
// THE DESIGNER'S HARD STOPS, on their own (the lead's second review, 19 Dec 2026, N8): one stop for a workout of his
// own on the screen's picker and in the chat, so the screen reads it without loading the whole designer (the first
// paint stays as small as it was). workout-designer.ts re-exports these.
// ---------------------------------------------------------------------------
import type { ExerciseEntry } from './exercise-db'
import { swapHardStop } from './swap-advice'
import { olderAdultExclusion, beginnerSafeguardExclusion, OLDER_BEGINNER_REASON_TEXT } from './older-beginner'
import { pregnancyExclusion } from './pregnancy-rules'
import { injuriesKnown } from './injuries-known'
import { partitionInjuries } from './onboarding-slots'
import { knownLevelOf } from './training-level'
import { tooHardYet } from './first-block'
import { healthLeavesOut } from './health-training'
import { healthConditionsKnown } from './health-conditions'
import { WORKOUT_TYPE_WORDS } from './coach-voice'
import type { UserProfile } from './types'

/** The stops' own sentences (for his sign-off with the rest of designer-words.ts, which spreads these in). */
export const STOP_WORDS = {
  olderJump: (name: string) => `${name} has a jump with a landing, which your plan leaves out from 65, so I won't put it in.`,
  unplacedImpact: (name: string) => `${name} is a jumping move, and with an injury I can't place I leave those out, so I won't put it in.`,
  beginnerSafer: (name: string, why: string) => `${name} is ${why}, so I won't put it in yet.`,
  beginnerSaferKept: (name: string, why: string) => `${name} is ${why}. It's in because you asked for it.`,
  /** With a health tick (health-training.ts): `why` is the jump training's own sentence (coach-voice.ts jumpsHeld). */
  healthJump: (name: string, why: string) => `${name} is a jumping move, so I won't put it in. ${why}`,
  healthJumpKept: (name: string, why: string) => `${name} is a jumping move. ${why} It's in because you asked for it.`,
  buildUpTo: (name: string) => `${name} is one to build up to, so I won't put it in yet.`,
  buildUpToKept: (name: string) => `${name} is one to build up to. It's in because you asked for it; stop a rep or two early.`,
  emptyBarKept: (name: string) => `${name} starts at the empty bar, 20 kg, which is more than your plan would start you with. It's in because you asked for it; stop the set early if it feels heavy.`,
  hardCardioKept: (name: string) => `${name} is hard cardio, and your plan starts with easy, steady work for a few weeks first. It's in because you asked for it; keep it at a pace where you can still talk.`,
  olderJumpKept: (name: string) => `${name} has a jump with a landing, which your plan leaves out from 65. It's in because you asked for it; land softly.`,
}
const W = STOP_WORDS

/**
 * THE DESIGNER'S HARD STOPS, one function (the lead's review of the merged home fix, 18 Dec 2026: swapHardStop alone let
 * a 68-year-old's design hold burpees and read an injury the app could not place as none). A sentence, or null.
 */
export function designerStop(profile: UserProfile, exclusions: readonly string[], date: string): (entry: ExerciseEntry) => string | null {
  const parts = designerStopParts(profile, exclusions, date)
  return entry => parts.hard(entry) ?? parts.advice(entry)?.left ?? null
}

/**
 * THE STOPS IN TWO KINDS, for a list HE named (the lead's review, 18 Dec 2026, M8, read against his 28 Nov ruling "keep
 * the hard stops": the only refusals are pain triaged as a red flag, a move his injuries list excludes, the load ceilings
 * and the pregnancy rules, with his never-again list). `hard` refuses: swapHardStop, and an injury the app cannot place
 * (or a list it could not read) read the cautious way, no impact, which is the injuries stop when the injury cannot be
 * placed. `advice` is what a DESIGN leaves out by choice and HIS list keeps with a line saying why (advise, then allow):
 * from 65 no jump with a landing, and a beginner from 60's safer list (no technique, barbell, hanging or jumping lift).
 * A design treats both as stops (designerStop).
 */
export function designerStopParts(profile: UserProfile, exclusions: readonly string[], date: string, /** The plan block he is in (0 = the first): what his own list is measured against. Carried on the profile by forWeek. */ block = profile.plan_week?.block ?? 0): { hard: (entry: ExerciseEntry) => string | null; advice: (entry: ExerciseEntry) => { left: string; kept: string } | null } {
  const known = injuriesKnown(profile)
  const unplaced = !known || partitionInjuries([...(profile.injuries ?? [])]).unrecognised.length > 0
  // THE LEVEL AS THE APP KNOWS IT (the lead's second review, L1): a level not read is the beginner tier, here as in the
  // design, so the safer list cannot be skipped by a level the app never read.
  const asKnown = { ...profile, training_experience: knownLevelOf(profile) ?? 'beginner' } as UserProfile
  return {
    hard: entry => {
      const hard = swapHardStop(entry, profile, exclusions, date)
      if (hard) return hard
      // An injury it cannot place, or a list it could not read: no impact (the jump gates' own cautious reading).
      if (unplaced && pregnancyExclusion(entry) === 'impact') return W.unplacedImpact(entry.name)
      // A PREGNANT BEGINNER'S BALANCE LIST IS A HARD STOP (the lead's second review, N8: pregnancy rules are hard stops
      // under his 28 Nov ruling), on his own list as on a design.
      if (beginnerSafeguardExclusion(asKnown, entry) === 'balance') return W.beginnerSafer(entry.name, OLDER_BEGINNER_REASON_TEXT.balance)
      return null
    },
    advice: entry => {
      if (olderAdultExclusion(profile, entry)) return { left: W.olderJump(entry.name), kept: W.olderJumpKept(entry.name) }
      // A HEALTH TICK LEAVES OUT THE JUMPS (25 Dec 2026): advice on his own list, a stop on a design (his 28 Nov hard stops).
      if (healthLeavesOut(profile, entry)) {
        const said = WORKOUT_TYPE_WORDS.jumpsHeld[healthConditionsKnown(profile) ? 'health' : 'not_known']
        return { left: W.healthJump(entry.name, said), kept: W.healthJumpKept(entry.name, said) }
      }
      // DOABLE NOW (first-block.ts): a design starts where a new plan would.
      if (tooHardYet(asKnown, entry, block)) return { left: W.buildUpTo(entry.name), kept: W.buildUpToKept(entry.name) }
      // A BEGINNER FROM 60 (or a pregnant beginner) GETS THE SAFER LIST (21 Nov 2026, older-beginner.ts; the lead's
      // review M7: the designer had no such stop, so a 62-year-old beginner's design could hold a barbell or a hang).
      const why = beginnerSafeguardExclusion(asKnown, entry)
      if (why) return { left: W.beginnerSafer(entry.name, OLDER_BEGINNER_REASON_TEXT[why]), kept: W.beginnerSaferKept(entry.name, OLDER_BEGINNER_REASON_TEXT[why]) }
      return null
    },
  }
}

/**
 * ONE HARD STOP FOR A WORKOUT OF HIS OWN, on the screen's picker and in the chat (the lead's second review, N8): the
 * same request gets the same answer on both surfaces, so impact is refused with an injury the app cannot place ("Other")
 * or an injuries list it could not read, on both. A sentence, or null. The screen words it as "can't be picked".
 */
export function ownWorkoutHardStop(entry: ExerciseEntry, profile: UserProfile, exclusions: readonly string[], date: string): string | null {
  return designerStopParts(profile, exclusions, date).hard(entry)
}
