// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/stall-words.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// THE STUCK-LIFT MESSAGES (Builder E15, 10 Dec 2026): the reach-out's finding and its one option, the week review's
// "what dragged", their buttons and the brief the coach writes the reach-out from. Split from progression-options.ts so
// the phrasebook (coach-voice.ts, on the first download) carries only these words. NO IMPORTS: synced to
// supabase/functions/_shared/ for the server's copy of the phrasebook (coach-moments.ts) and the reminder writer.
// ---------------------------------------------------------------------------

/** The option a message names (progression-options.ts OptionKey, held equal by test:grounded-advice). */
export type OptionKey = 'tell_effort' | 'add_a_rep' | 'step_down' | 'swap'

/**
 * WHAT "TOO EASY" WILL DO, IN HIS WORDS (the lead's review of batch 1, 2c/3a): "about 10% heavier" is true only for a
 * lifter who may catch up; for a beginner, a sore joint, pregnancy or a level not known it is one step, and where one
 * step is a big jump at this weight, reps first (progression-engine.ts tooEasyMove). Absent: the 10% search.
 */
export type EasyMove = 'search' | 'step' | 'reps_first' | 'hold'
function easyThen(move: EasyMove | null | undefined, its: boolean): string {
  const s = its ? 'its next session' : 'the next session'
  if (move === 'hold') return `${s} stays at this weight, since from 28 weeks your weights hold`
  if (move === 'step') return `${s} goes up one step`
  if (move === 'reps_first') return `${s} adds reps first, since one step is a big jump at this weight`
  return `${s} starts about 10% heavier${its ? '' : ' to find your real weight'}`
}

/**
 * THE REACH-OUT SAYS THE FINDING AND THE ONE BEST OPTION (never "there's a fix, want it?"). `hey` is the greeting the
 * message opens with. Null when there is nothing worth a message (a deload, the testing week, progress).
 */
export function stallMessage(hey: string, p: { lift: string; weight: string; sessions: number; option?: OptionKey | null; repsTop?: number | null; lighter?: string | null; easy?: EasyMove | null }): string | null {
  const said = `${hey}${p.lift} has been at ${p.weight} for ${p.sessions} sessions.`
  switch (p.option ?? 'tell_effort') {
    case 'add_a_rep': return p.repsTop
      ? `${said} The weight goes up once every set reaches ${p.repsTop} reps. Can you find one more rep on each set next time?`
      : `${said} More reps at the same weight is progress, and the weight follows. Can you find one more rep on each set next time?`
    case 'step_down': return p.lighter
      ? `${said} Dropping to ${p.lighter} for a session or two lets you build the reps back before going again. Want it at ${p.lighter}?`
      : `${said} More reps at the same weight is progress, and the weight follows. Can you find one more rep on each set next time?`
    case 'swap': case 'tell_effort': default:
      return `${said} If it's felt easy, tell me and ${easyThen(p.easy, false)}. How has it felt?`
  }
}

/** The one-tap answers under that message: each is something he would say, and each reaches a real tool. */
export function stallChips(option: OptionKey | null | undefined, lighter?: string | null): string[] {
  if (option === 'add_a_rep') return ['I can', 'It feels too heavy']
  if (option === 'step_down' && lighter) return [`Drop it to ${lighter}`, 'Keep it as it is']
  return ["It's felt easy", 'About right', "It's been hard"]
}

/** The week review's "what dragged" line for a stuck lift: the finding and its one option, never "want a fix?". */
export function stallDrag(p: { lift: string; weight: string; option?: OptionKey | null; repsTop?: number | null; lighter?: string | null; easy?: EasyMove | null }): string {
  const said = `${p.lift} has held at ${p.weight} though.`
  if (p.option === 'add_a_rep') return p.repsTop ? `${said} Add a rep wherever you can next week: ${p.repsTop} on every set moves it up.` : `${said} Add a rep wherever you can next week and the weight follows.`
  if (p.option === 'step_down' && p.lighter) return `${said} Want it at ${p.lighter} next week to build the reps back?`
  return `${said} If it's felt easy, tell me and ${easyThen(p.easy, true)}. How has it felt?`
}

/** What the coach is told to say when it writes the reach-out itself (reminder-writer.ts): the finding and the option. */
export function stallBrief(p: { lift: string; weight: string; sessions: number; option?: OptionKey | null; repsTop?: number | null; lighter?: string | null; easy?: EasyMove | null }): string {
  const what = p.option === 'add_a_rep'
    ? (p.repsTop ? `the weight goes up once every set reaches ${p.repsTop} reps, so add a rep wherever they can next time` : 'add a rep wherever they can next time; the weight follows')
    : p.option === 'step_down' && p.lighter ? `offer to drop it to ${p.lighter} for a session or two to build the reps back, as one short question`
      : `if it has felt easy, telling you means ${easyThen(p.easy, false).replace('your real weight', 'their real weight')}; ask how it has felt, as one short question`
  return `${p.lift} has been at ${p.weight} for ${p.sessions} sessions with no rep gained. Say that, and in the SAME message the one thing to do about it: ${what}. Never hold the fix back for them to ask for. Nothing else exists to offer: no rep cycle, wave or percentage scheme, no swap of the lift, nothing "locked in" for next week. Never give a reason for the hold: no plateau, nervous system, stimulus or adaptation.`
}
