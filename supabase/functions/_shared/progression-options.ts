// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/progression-options.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// WHAT THE APP CAN ACTUALLY DO ABOUT A LIFT THAT HAS NOT MOVED (Builder E15, 10 Dec 2026).
//
// Ashley's live report, December 2026. A noon reach-out: "Trap Bar Deadlift has sat at 95kg for 3 sessions. Normal, and
// there's a fix. Want it?" He asked "What's the fix?" and the coach invented one: "a quick 3-week rep cycle ... drop to
// 5s this week, build to 6s next week, push for 7s or 8s on week three", "without frying your nervous system", a swap
// of his MAIN lift to Conventional Deadlifts (against his 16 Nov ruling, "main lifts for the whole plan"), and then
// "Next week, when the new block starts, we'll lock in 95kg for 5s". It was his deload week. Nothing in the app runs a
// rep cycle, nothing can "lock in" a number for next week, and the deload was already the plan's answer.
//
// THE PATTERN, not the example: the coach describes programming the app has no mechanism for, and states it as planned.
// So this is the list of what the app CAN do, each with its real mechanism and the coach tool that reaches it, read off
// the code that does it (progression-engine.ts, lift-effort.ts, set-nudge.ts, the swap route, propose_exercise_dose):
//
//   tell_effort   The Too easy / About right / Too hard answer after a lift's last set (his 11 Nov ruling, "One tap per
//                 lift"), or told to the coach (propose_lift_effort). Too easy: the next session STARTS about 10% up and
//                 finds his weight. About right two sessions running at one weight: up a step. Too hard: held; two
//                 running come down a step. A session ticked through with no answer records the bottom of the range and
//                 never earns a step: the commonest reason a lift "sits" (measured 11 Nov, the too-easy plan).
//   add_a_rep     Double progression, the plan's own rule: the weight stays until every set reaches the top of the range,
//                 then goes up a step. Reps climbing at one weight IS progress.
//   step_down     A small drop to rebuild the reps (propose_exercise_dose with the lower weight): the same move the app
//                 makes itself after two hard sessions running.
//   swap          An ACCESSORY for a variation through the swap route (propose_exercise_swap). Never a main lift unless
//                 he asks (his 16 Nov ruling, "main lifts for the whole plan; accessories change at a new block").
//
// And two findings that need no fix at all: a DELOAD or TESTING week (the weight is meant to be lighter or found this
// week; no plateau message is sent in one), and a lift whose reps are climbing.
//
// CSCS basis, mine (recorded in BACKLOG, 10 Dec 2026): a stall is three exposures with no progress by either lever
// (load or reps), the double-progression standard coach-patterns.ts already uses. The first response to a stall in a
// linear or double-progression model is to check the effort read (was there more in it?), then to rebuild reps at a
// slightly lighter load; a planned deload already dissipates fatigue, so a stall seen just before one is read again
// after it. Changing the main movement is a block-level decision, not a stall fix.
//
// NO IMPORTS: synced to supabase/functions/_shared/ (scripts/sync-shared-code.mjs) so the reach-out's fixed sentence
// and the coach read the same options.
// ---------------------------------------------------------------------------

export type WeekKind = 'loading' | 'deload' | 'testing'

export interface LiftSession {
  date: string
  /** Working sets only, in order: weight in kg, reps, and the effort answer (1-10) where one was given. */
  sets: { w: number; r: number; rpe?: number | null }[]
}

export type StallFinding =
  /** Not three sessions at one weight yet: nothing to say. */
  | 'too_soon'
  /** The weight went up, or the reps did: progress. */
  | 'progressing'
  /** This week is a deload: lighter on purpose. */
  | 'deload_week'
  /** This week finds the weights: nothing has been set to stall against. */
  | 'testing_week'
  /** Every set at the top of the range each time: the plan's next step moves it, not him. */
  | 'plan_held'
  /** His last answer was Too easy: the next session already starts heavier. */
  | 'next_goes_up'
  /** Two hard (or short) sessions running: the app already brings it down a step next time. */
  | 'app_steps_down'
  /** Same weight, no rep gained, and no answer to how it felt. */
  | 'no_effort_answer'
  /** Same weight, no rep gained, answered About right. */
  | 'flat_about_right'
  /** Same weight, the last session Too hard or short of the range. */
  | 'too_hard'

export type OptionKey = 'tell_effort' | 'add_a_rep' | 'step_down' | 'swap'

export interface ProgressionOption {
  key: OptionKey
  /** The coach tool that carries it out, or null when the plan's own rule does it as he trains. */
  tool: 'propose_lift_effort' | 'propose_exercise_dose' | 'propose_exercise_swap' | null
  /** What it does, in the app's words, for the coach's facts. */
  how: string
}

export interface ProgressionRead {
  lift: string
  finding: StallFinding
  /** A stall the coach may name: same weight, no rep gained, in a loading week, not the plan holding it. */
  stalled: boolean
  weightKg: number
  /** Sessions at that weight. */
  sessions: number
  /** Reps on the top set, first and last of the run. */
  repsFirst: number
  repsLast: number
  repsTop: number | null
  /** The lighter weight step_down offers (one of the app's own steps), or null. */
  lighterKg: number | null
  /** The real options, best first. Empty when nothing needs fixing. */
  options: ProgressionOption[]
}

const MIN_SESSIONS = 3

const fmt = (kg: number) => `${Math.round(kg * 100) / 100} kg`

/** The effort word a 1-10 answer reads as (lift-effort.ts effortFromRpe, held equal by test:progression-options). */
function effortOf(rpe: number | null | undefined): 'easy' | 'right' | 'hard' | null {
  if (rpe == null || !Number.isFinite(rpe)) return null
  if (rpe <= 6) return 'easy'
  if (rpe >= 9.5) return 'hard'
  return 'right'
}

/** The answer a session carries: on its last working set that has one (progression-engine.ts sessionEffort). */
function sessionAnswer(s: LiftSession): 'easy' | 'right' | 'hard' | null {
  for (let i = s.sets.length - 1; i >= 0; i--) {
    const e = effortOf(s.sets[i].rpe)
    if (e) return i === 0 && s.sets.length > 1 ? null : e
  }
  return null
}

const top = (s: LiftSession) => s.sets.reduce((b, x) => (x.w > b.w || (x.w === b.w && x.r > b.r) ? x : b), { w: 0, r: 0 })
const shortOf = (s: LiftSession, repsMin: number | null) => repsMin != null && s.sets.some(x => x.r < repsMin)

/**
 * Reads a lift's recent sessions (oldest first) against the plan, and says what it is and what the app can do.
 * `stepKg` is the app's own increment for this lift at this weight; `floorKg` its implement's lightest.
 */
export function readProgression(input: {
  lift: string
  sessions: readonly LiftSession[]
  repsMin: number | null
  repsTop: number | null
  weekKind: WeekKind | null
  mainLift: boolean
  stepKg: number | null
  floorKg?: number
}): ProgressionRead {
  const all = input.sessions.filter(s => s.sets.length > 0)
  const last = all[all.length - 1]
  const lastTop = last ? top(last) : { w: 0, r: 0 }
  // The run: the latest sessions at the latest top weight.
  const run: LiftSession[] = []
  for (let i = all.length - 1; i >= 0 && top(all[i]).w === lastTop.w; i--) run.unshift(all[i])
  const base = {
    lift: input.lift, weightKg: lastTop.w, sessions: run.length,
    repsFirst: run.length ? top(run[0]).r : 0, repsLast: lastTop.r, repsTop: input.repsTop,
    lighterKg: null as number | null, options: [] as ProgressionOption[],
  }
  if (input.weekKind === 'deload') return { ...base, finding: 'deload_week', stalled: false }
  if (input.weekKind === 'testing') return { ...base, finding: 'testing_week', stalled: false }
  if (run.length < MIN_SESSIONS || !(lastTop.w > 0)) return { ...base, finding: 'too_soon', stalled: false }
  const window = run.slice(-MIN_SESSIONS)
  const total = (s: LiftSession) => s.sets.filter(x => x.w === top(s).w).reduce((a, x) => a + x.r, 0)
  if (top(window[window.length - 1]).r > top(window[0]).r || total(window[window.length - 1]) > total(window[0])) {
    return { ...base, finding: 'progressing', stalled: false }
  }
  if (input.repsTop != null && window.every(s => s.sets.every(x => x.r >= input.repsTop!))) {
    return { ...base, finding: 'plan_held', stalled: false }
  }

  const step = input.stepKg != null && input.stepKg > 0 ? input.stepKg : null
  const lighter = step != null ? Math.max(input.floorKg ?? 0, lastTop.w - step) : null
  const lighterKg = lighter != null && lighter < lastTop.w ? lighter : null
  const answer = sessionAnswer(last)
  const hardOrShort = (s: LiftSession) => sessionAnswer(s) === 'hard' || shortOf(s, input.repsMin)
  if (answer === 'easy') return { ...base, lighterKg, finding: 'next_goes_up', stalled: false }
  if (hardOrShort(last) && window.length >= 2 && hardOrShort(window[window.length - 2]) && lighterKg != null) {
    return { ...base, lighterKg, finding: 'app_steps_down', stalled: false }
  }

  const tellEffort: ProgressionOption = {
    key: 'tell_effort', tool: 'propose_lift_effort',
    how: 'Answer how it felt after the last set (or tell me): Too easy starts the next session about 10% heavier and finds the weight; About right two sessions running moves it up a step.',
  }
  const addRep: ProgressionOption = {
    key: 'add_a_rep', tool: null,
    how: input.repsTop != null
      ? `Add a rep where you can: ${input.repsTop} on every set moves the weight up a step (the plan's own rule).`
      : 'Add a rep where you can: reps climbing at the same weight is progress, and the weight follows.',
  }
  const stepDown: ProgressionOption | null = lighterKg != null ? {
    key: 'step_down', tool: 'propose_exercise_dose',
    how: `Drop to ${fmt(lighterKg)} and build the reps back before going again (a weight change he applies, Just today or Whole block).`,
  } : null
  const swap: ProgressionOption | null = input.mainLift ? null : {
    key: 'swap', tool: 'propose_exercise_swap',
    how: 'Swap it for a variation for the rest of the block (an accessory; never the main lift unless he asks).',
  }
  const options = (finding: StallFinding): ProgressionOption[] => {
    const order: (ProgressionOption | null)[] = finding === 'too_hard' ? [stepDown, addRep, swap]
      : finding === 'flat_about_right' ? [addRep, stepDown, swap]
        : [tellEffort, addRep, stepDown, swap]
    return order.filter((o): o is ProgressionOption => !!o)
  }
  const finding: StallFinding = hardOrShort(last) ? 'too_hard' : answer === 'right' ? 'flat_about_right' : 'no_effort_answer'
  return { ...base, lighterKg, finding, stalled: true, options: options(finding) }
}

/** The best option's key, for a message that may say only one. */
export function bestOption(read: ProgressionRead): OptionKey | null {
  return read.options[0]?.key ?? null
}

/**
 * THE COACH'S FACTS FOR A LIFT (a line under PATTERNS THE APP SEES): the finding, then the options the app has, by tool.
 * Never a scheme: the line ends by saying nothing else exists.
 */
export function progressionFactLine(read: ProgressionRead): string | null {
  const w = fmt(read.weightKg)
  switch (read.finding) {
    case 'too_soon': case 'progressing': return null
    case 'deload_week': return `- ${read.lift}: this is a DELOAD week, lighter on purpose. Its weight is not meant to move this week, so it is not a plateau: never offer a fix for it this week.`
    case 'testing_week': return `- ${read.lift}: this is the TESTING week, which finds the working weights. Nothing has been set to stall against yet.`
    case 'plan_held': return `- ${read.lift}: ${w}, every set at the top of the range: the plan's next step moves it, not him. Not a plateau.`
    case 'next_goes_up': return `- ${read.lift}: his last answer was Too easy, so the next session already starts heavier and finds his weight. Nothing to fix.`
    case 'app_steps_down': return `- ${read.lift}: hard or short two sessions running, so the app already brings it down to ${fmt(read.lighterKg ?? read.weightKg)} next time to get the reps back. Nothing else to fix.`
    default: {
      const why = read.finding === 'no_effort_answer' ? 'with no answer to how it felt'
        : read.finding === 'flat_about_right' ? 'answered About right' : 'the last session hard or short of the range'
      const opts = read.options.map((o, i) => `(${i + 1}) ${o.how}${o.tool ? ` [${o.tool}]` : ' [no tool: the plan does it as he trains]'}`).join(' ')
      return `- ${read.lift}: ${w} for ${read.sessions} sessions, top set ${read.repsFirst} to ${read.repsLast} reps, ${why}. WHAT THE APP CAN DO, best first: ${opts} Offer one of these by its tool; the app has no other mechanism (no rep cycle, wave, percentage scheme or plan "for next week").`
    }
  }
}

/**
 * THE REACH-OUT SAYS THE FINDING AND THE ONE BEST OPTION (never "there's a fix, want it?"). `hey` is the greeting the
 * message opens with. Null when there is nothing worth a message (a deload, the testing week, progress).
 */
export function stallMessage(hey: string, p: { lift: string; weight: string; sessions: number; option?: OptionKey | null; repsTop?: number | null; lighter?: string | null }): string | null {
  const said = `${hey}${p.lift} has been at ${p.weight} for ${p.sessions} sessions.`
  switch (p.option ?? 'tell_effort') {
    case 'add_a_rep': return p.repsTop
      ? `${said} The weight goes up once every set reaches ${p.repsTop} reps. Can you find one more rep on each set next time?`
      : `${said} More reps at the same weight is progress, and the weight follows. Can you find one more rep on each set next time?`
    case 'step_down': return p.lighter
      ? `${said} Dropping to ${p.lighter} for a session or two lets you build the reps back before going again. Want it at ${p.lighter}?`
      : `${said} More reps at the same weight is progress, and the weight follows. Can you find one more rep on each set next time?`
    case 'swap': case 'tell_effort': default:
      return `${said} If it's felt easy, tell me and the next session starts about 10% heavier to find your real weight. How has it felt?`
  }
}

/** The one-tap answers under that message: each is something he would say, and each reaches a real tool. */
export function stallChips(option: OptionKey | null | undefined, lighter?: string | null): string[] {
  if (option === 'add_a_rep') return ['I can', 'It feels too heavy']
  if (option === 'step_down' && lighter) return [`Drop it to ${lighter}`, 'Keep it as it is']
  return ["It's felt easy", 'About right', "It's been hard"]
}

/** The week review's "what dragged" line for a stuck lift: the finding and its one option, never "want a fix?". */
export function stallDrag(p: { lift: string; weight: string; option?: OptionKey | null; repsTop?: number | null; lighter?: string | null }): string {
  const said = `${p.lift} has held at ${p.weight} though.`
  if (p.option === 'add_a_rep') return p.repsTop ? `${said} Add a rep wherever you can next week: ${p.repsTop} on every set moves it up.` : `${said} Add a rep wherever you can next week and the weight follows.`
  if (p.option === 'step_down' && p.lighter) return `${said} Want it at ${p.lighter} next week to build the reps back?`
  return `${said} If it's felt easy, tell me and its next session starts about 10% heavier. How has it felt?`
}

/** What the coach is told to say when it writes the reach-out itself (reminder-writer.ts): the finding and the option. */
export function stallBrief(p: { lift: string; weight: string; sessions: number; option?: OptionKey | null; repsTop?: number | null; lighter?: string | null }): string {
  const what = p.option === 'add_a_rep'
    ? (p.repsTop ? `the weight goes up once every set reaches ${p.repsTop} reps, so add a rep wherever they can next time` : 'add a rep wherever they can next time; the weight follows')
    : p.option === 'step_down' && p.lighter ? `offer to drop it to ${p.lighter} for a session or two to build the reps back, as one short question`
      : 'if it has felt easy, telling you makes the next session start about 10% heavier to find their real weight; ask how it has felt, as one short question'
  return `${p.lift} has been at ${p.weight} for ${p.sessions} sessions with no rep gained. Say that, and in the SAME message the one thing to do about it: ${what}. Never hold the fix back for them to ask for. Nothing else exists to offer: no rep cycle, wave or percentage scheme, no swap of the lift, nothing "locked in" for next week. Never give a reason for the hold: no plateau, nervous system, stimulus or adaptation.`
}
