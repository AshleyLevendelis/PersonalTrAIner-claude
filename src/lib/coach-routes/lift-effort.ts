// ---------------------------------------------------------------------------
// HOW A LIFT FELT, TOLD TO THE COACH: the shared planner (28 Nov 2026, docs/audits/coach-awareness-2026-11-28.md (b) 2).
//
// Exercise asks Too easy / About right / Too hard once a lift's sets are in, and keeps the answer as the effort on the
// LAST WORKING SET (his ruling 11 Nov 2026, "One tap per lift"; SetGrid's sayEffort). "That bench felt easy" said in the
// chat had no route to the same record, so the next weight never heard it. This plans that one write, from the day's
// own log, never from a number the coach supplies:
//
//   - the lift is found in THAT DAY'S LOGGED working sets, by his words; two that fit are asked about, never guessed;
//   - the row written is the lift's last working set, as logged (weight, reps, unit, set number untouched), with the
//     effort the screen's tap would store (EFFORT_RPE), so progression reads one rule for both surfaces;
//   - nothing is refused for being early: a lift stopped short still has a last working set, and how it felt is the
//     most useful thing to know about it (advise-then-allow; the screen asks only once all sets are in because that is
//     when a tap row appears, not because an earlier answer is wrong). The card says it is short.
//
// Pure: the day's logs and his words in, the write and the card's words out. The caller writes through logSet.
// ---------------------------------------------------------------------------
import { EFFORT_RPE, effortFromRpe, type LiftEffort } from '../lift-effort'
import type { ExerciseSetLog } from '../types'

const WORDS: Record<LiftEffort, string> = { easy: 'too easy', right: 'about right', hard: 'too hard' }

/**
 * The words round the answer, said as people and the buttons under the coach's own messages say them ("It felt easy",
 * "It's been hard", "It was too hard", "It feels too heavy"). Only what comes before the word, never a "not" or a "bit".
 */
const LEAD_IN = /^(?:(?:it|that|this|they)(?:'s|\s+has|\s+have)?\s+)?(?:(?:felt|feels|feel|was|were|is|been)\s+)*(?:(?:really|pretty|quite|way)\s+)?/

/** His word for how it felt, from a closed list; null when it is not one of them (asked, never guessed). */
export function readLiftEffort(said: string): LiftEffort | null {
  const s = said.trim().toLowerCase().replace(/’/g, "'").replace(/[.!]+$/, '').replace(LEAD_IN, '')
  if (/^(too easy|easy|very easy|light|too light|a breeze)$/.test(s)) return 'easy'
  if (/^(about right|right|just right|fine|good|ok|okay|spot on)$/.test(s)) return 'right'
  if (/^(too hard|hard|very hard|heavy|too heavy|tough|brutal|maxed out)$/.test(s)) return 'hard'
  return null
}

type DayLog = Pick<ExerciseSetLog, 'exercise_name' | 'exercise_id' | 'set_number' | 'weight_kg' | 'reps_completed' | 'unit' | 'is_bodyweight' | 'added_load_kg' | 'is_warmup' | 'circuit' | 'drop_index' | 'rpe' | 'date'>

export type LiftEffortPlan =
  | { ok: true; effort: LiftEffort; lift: string; set: DayLog; rpe: number; lead: string; row: { field: string; before: string; after: string }; short: boolean }
  | { ok: false; reason: string; choices?: string[] }

export const LIFT_EFFORT_REFUSALS = {
  word: 'Was it too easy, about right or too hard?',
  none: (day: string) => `I can't see any working sets logged ${day}, so there's nothing to put that on yet.`,
  noLift: (day: string) => `I can't find that lift in what's logged ${day}. Which one was it?`,
  which: 'Which one do you mean?',
  same: (lift: string, effort: LiftEffort) => `${lift} is already down as ${WORDS[effort]}.`,
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

const LITTLE = new Set(['the', 'those', 'these', 'that', 'your', 'and', 'set', 'sets'])
/** "squats" and "squat" are one word, as "presses" and "press" are. */
const single = (w: string) => (/(?:ch|sh|ss|x)es$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) ? w.slice(0, -1) : w)

/** A name as the coach's messages say it: "Barbell Bench Press" is "bench". */
const plain = (n: string) => norm(n).replace(/^barbell /, '').replace(/\bbench press$/, 'bench').split(' ').map(single).join(' ')

/**
 * The lift his words name among the day's logged lifts: an exact name first, else every word he used in one name. "The
 * squats" is Barbell Back Squat (the tool's own example, and the coach's own message, name lifts in the plural). Two
 * that hold the words are asked about, never guessed, unless one of them IS those words said plainly: the coach's messages
 * call Barbell Squats "squats" (coach-findings.ts liftSaid), so beside a front squat that is the one meant.
 */
function findLift(names: string[], said: string): string[] {
  const want = norm(said)
  if (!want) return []
  const exact = names.filter(n => norm(n) === want)
  if (exact.length > 0) return exact
  const words = want.split(' ').filter(w => w.length >= 3 && !LITTLE.has(w)).map(single)
  if (words.length === 0) return []
  const holding = names.filter(n => { const h = ` ${norm(n)} `; return words.every(w => h.includes(` ${w}`)) })
  const plainly = holding.filter(n => plain(n) === words.join(' '))
  return holding.length > 1 && plainly.length === 1 ? plainly : holding
}

/** The lifts among `names` that a sentence speaks of, in the coach's words or in full; "front squat" is not also "squat". */
export function liftsSpokenOf(text: string, names: readonly string[]): string[] {
  const t = ` ${norm(text).split(' ').map(single).join(' ')} `
  const heard = names.map(n => ({ n, p: [plain(n), norm(n).split(' ').map(single).join(' ')].find(p => t.includes(` ${p} `)) })).filter((x): x is { n: string; p: string } => !!x.p)
  return heard.filter(a => !heard.some(b => b.p !== a.p && ` ${b.p} `.includes(` ${a.p} `))).map(x => x.n)
}

/** The newest day, before `before` when given, on which a lift his words name was done; null when none in these logs. */
export function lastDayWithLift(logs: readonly DayLog[], lift: string, before?: string): string | null {
  const days = new Map<string, string[]>()
  for (const l of logs) if (!l.is_warmup && !l.circuit && (!before || l.date < before)) days.set(l.date, [...(days.get(l.date) ?? []), l.exercise_name])
  return [...days].filter(([, names]) => findLift([...new Set(names)], lift).length > 0).map(([d]) => d).sort().pop() ?? null
}

/** THE TRIAL. `prescribedSets` (when known) only decides whether the card says the lift was stopped short. */
export function planLiftEffort(input: {
  logs: readonly DayLog[]
  lift: string
  said: string
  dayWords: string
  prescribedSets?: (liftName: string) => number | null
  /** That day was in a deload week: the answer is kept, and the next weight goes by the plan (progression-engine). */
  deloadWeek?: boolean
}): LiftEffortPlan {
  const effort = readLiftEffort(input.said)
  if (!effort) return { ok: false, reason: LIFT_EFFORT_REFUSALS.word }
  const working = input.logs.filter(l => !l.is_warmup && !l.circuit && (l.drop_index ?? 0) === 0)
  if (working.length === 0) return { ok: false, reason: LIFT_EFFORT_REFUSALS.none(input.dayWords) }
  const names = [...new Set(working.map(l => l.exercise_name))]
  const found = findLift(names, input.lift)
  if (found.length === 0) return { ok: false, reason: LIFT_EFFORT_REFUSALS.noLift(input.dayWords), choices: names }
  if (found.length > 1) return { ok: false, reason: LIFT_EFFORT_REFUSALS.which, choices: found }
  const lift = found[0]
  const sets = working.filter(l => l.exercise_name === lift)
  const last = sets.reduce((a, b) => (b.set_number > a.set_number ? b : a))
  const before = effortFromRpe(last.rpe)
  if (before === effort) return { ok: false, reason: LIFT_EFFORT_REFUSALS.same(lift, effort) }
  const planned = input.prescribedSets?.(lift) ?? null
  const short = planned != null && sets.length < planned
  return {
    ok: true, effort, lift, set: last, rpe: EFFORT_RPE[effort], short,
    lead: `Want me to put ${lift} down as ${WORDS[effort]}?${short ? ` That's after ${sets.length} of ${planned} sets.` : ''}${input.deloadWeek ? ' It\'s a deload week, so it\'s kept but the next weight goes by your plan.' : ' The next weight for it takes that into account.'}`,
    row: { field: `${lift}, how it felt`, before: before ? WORDS[before] : 'not said', after: WORDS[effort] },
  }
}
