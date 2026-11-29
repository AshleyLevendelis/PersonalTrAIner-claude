import { exerciseAliasFor, normaliseAliasPhrase } from './exercise-aliases'
// ---------------------------------------------------------------------------
// WHICH EXERCISE, ON WHICH DAY — resolved the way a person means it.
//
// Ashley, 8 Sep 2026: asking the coach to swap an exercise answers "I couldn't
// find that on your current plan." The handler required THREE exact strings —
// a day name matching the plan's spelling, the old exercise's full catalogue
// name, and the new one's — and every near miss collapsed into that one
// sentence. MEASURED against a real generated Tuesday:
//
//   day      "Tuesday" ok · "today" MISS · "Tue" MISS
//   old_item "Barbell Squats" ok · "Squats" MISS · "Barbell" MISS
//   new_item "Lateral Raises" ok · "Lateral Raise" MISS
//
// "Swap this exercise" is the request; the model has to invent all three, and
// one wrong plural sends the whole thing to the same dead end.
//
// So resolution lives here, pure, and it REFUSES WITH A REASON rather than
// returning null. A swap rewrites the plan, so a near miss must never be
// guessed at: two candidates come back as a question naming both, which is
// the same rule the set parser already follows for an ambiguous lift.
// ---------------------------------------------------------------------------

/** Just enough of a plan day for the resolver — deliberately not WorkoutDay, so this stays testable with a literal. */
export interface SwapDay {
  day: string
  exercises: { name: string }[]
}

export type SwapTargetResult =
  | { ok: true; dayName: string; exIndex: number; exerciseName: string }
  /** `message` is shown to the trainee verbatim; it says which of the three parts could not be resolved. */
  | { ok: false; reason: 'no_day' | 'no_exercise' | 'ambiguous_exercise'; message: string }

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function normalise(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * The day the request means.
 *
 * "today"/"tomorrow" are resolved against the caller's own idea of today
 * rather than a clock read here — the app has one clock (dev-clock) and this
 * module having a second is how two parts of one screen come to disagree
 * about what day it is.
 *
 * Returns the day's name AS THE PLAN SPELLS IT, so everything downstream keys
 * off the plan's own string rather than the model's.
 */
export function resolveDayName(arg: string, days: SwapDay[], todayName: string): string | null {
  const a = normalise(arg)
  if (!a) return null

  if (a === 'today') return days.find(d => normalise(d.day) === normalise(todayName))?.day ?? null
  if (a === 'tomorrow') {
    const i = WEEKDAYS.indexOf(normalise(todayName))
    if (i === -1) return null
    return days.find(d => normalise(d.day) === WEEKDAYS[(i + 1) % 7])?.day ?? null
  }

  const exact = days.find(d => normalise(d.day) === a)
  if (exact) return exact.day
  // "Tue", "Thurs" — a prefix, but only when it picks out exactly one day.
  const prefixed = days.filter(d => normalise(d.day).startsWith(a) || a.startsWith(normalise(d.day)))
  return prefixed.length === 1 ? prefixed[0].day : null
}

/**
 * Which exercise on this day the request means.
 *
 * Exact name, then a substring either way ("Squats" inside "Barbell Squats",
 * or a model's over-long "Barbell Back Squats" containing the plan's name),
 * then a word-level match for the case those miss. Each step only counts when
 * it lands on exactly ONE exercise; two is a question, never a coin toss.
 */
export function resolveExerciseOnDay(arg: string, exercises: { name: string }[]): { index: number } | { ambiguous: string[]; sibling?: true } | null {
  const a = normalise(arg)
  if (!a) return null
  const names = exercises.map(e => normalise(e.name))

  const exact = names.indexOf(a)
  if (exact !== -1) return { index: exact }

  // NEVER A SIBLING FOR THE LIFT HE NAMED (the lead's review, 28 Nov 2026, MUST 6): "conventional deadlifts" on a day
  // holding Romanian Deadlifts went through the alias to "Deadlifts" and matched the RDL as one clean hit, the word
  // that told the two lifts apart thrown away; "RDLs" reached Single-Leg RDL; "military press" reached Backpack
  // Overhead Press. Each feeds a swap, a dose change, a removal or a reorder, so a quick Apply acted on the wrong lift.
  // So every loose hit is held to two rules (CSCS: a variant is a different lift, with its own load and pattern):
  //   1. a qualifier he SAID (conventional, barbell, standing, military, single-leg...) is in the hit's name, unless
  //      the hit IS the lift his words name (the alias table: "military press" is the Overhead Press);
  //   2. where his words name one lift (the alias table), a hit carrying a qualifier that neither his words nor that
  //      lift has ("romanian", "single leg", "backpack") is a sibling of it, not it, and so is one missing a qualifier
  //      that lift has (rule 3 below).
  // A hit that fails is a sibling: when the day holds only siblings he is ASKED which, never given one.
  const spoken = a.replace(/^(?:the|my|those|these|that|this|your)\s+/, '')
  const alias = exerciseAliasFor(spoken)
  const said = qualifiersIn(spoken)
  const aliasWords = alias ? stemSet(alias) : null
  const siblings = new Set<number>()
  const isAliasLift = (n: string) => !!aliasWords && sameWords(stemSet(n), aliasWords)
  const holds = (i: number): boolean => {
    const n = names[i]
    if (isAliasLift(n)) return true
    const nameWords = stemSet(n)
    if ([...said].some(q => !nameWords.has(q))) return false
    if (aliasWords && [...qualifiersIn(n)].some(q => !said.has(q) && !aliasWords.has(q))) return false
    // 3. ...and the other way: a qualifier of the lift his words name ("romanian" for "RDLs") is in the hit's name, so
    //    "RDLs" never lands on plain Deadlifts.
    if (aliasWords && [...aliasWords].some(q => QUALIFIERS.has(q) && !nameWords.has(q))) return false
    return true
  }
  // One step's hits: the ones that hold decide; the rest are remembered as siblings.
  const decide = (hits: number[]): { index: number } | { ambiguous: string[] } | null => {
    const good = hits.filter(holds)
    hits.filter(i => !good.includes(i)).forEach(i => siblings.add(i))
    if (good.length === 1) return { index: good[0] }
    if (good.length > 1) return { ambiguous: good.map(i => exercises[i].name) }
    return null
  }
  const all = names.map((n, i) => ({ n, i }))

  const substring = decide(all.filter(({ n }) => n.includes(a) || a.includes(n)).map(({ i }) => i))
  if (substring) return substring

  // Every word of the request appears in the name. Catches "squat barbell" and "barbell squat" (singular) alike,
  // which substring matching cannot.
  const words = a.split(' ').filter(w => w.length > 2)
  if (words.length > 0) {
    const wordHits = decide(all.filter(({ n }) => words.every(w => n.includes(w) || w.includes(n))).map(({ i }) => i))
    if (wordHits) return wordHits
  }

  // HOW HE SAYS IT (Builder C's find, measured by Builder E, 28 Nov 2026): "the squats", "back squats", "RDLs" matched
  // nothing on a day holding Barbell Back Squat and Romanian Deadlifts, so every coach edit said "I couldn't match".
  // The coach passes his words. So: a leading "the/my/those" is dropped, each word is compared by its stem (a plural s
  // or es off, on both sides), and gym shorthand goes through the alias table resolveExerciseName uses. Still only one
  // hit counts; two is a question.
  const stems = spoken.split(' ').filter(w => w.length > 1).map(stemOf)
  if (stems.length > 0) {
    const stemHits = decide(all.filter(({ n }) => { const nw = n.split(/[^a-z0-9]+/).filter(Boolean).map(stemOf); return stems.every(s => nw.includes(s)) }).map(({ i }) => i))
    if (stemHits) return stemHits
  }
  const alias2 = alias ?? exerciseAliasFor(stems.join(' '))
  if (alias2) {
    const target = normalise(alias2)
    const aliasHits = decide(all.filter(({ n }) => n === target || n.includes(target) || target.includes(n) || stemOf(n) === stemOf(target)).map(({ i }) => i))
    if (aliasHits) return aliasHits
  }
  if (siblings.size > 0) return { ambiguous: [...siblings].sort((x, y) => x - y).map(i => exercises[i].name), sibling: true }
  return null
}

/** Words that tell one variant of a lift from another. A name holding the family word without these is a sibling. */
const QUALIFIERS = new Set([
  'conventional', 'romanian', 'sumo', 'stiff', 'deficit', 'trap', 'hex', 'barbell', 'dumbbell', 'kettlebell', 'cable',
  'machine', 'smith', 'band', 'banded', 'landmine', 'backpack', 'bodyweight', 'weighted', 'standing', 'seated', 'military',
  'single', 'one', 'incline', 'decline', 'flat', 'front', 'back', 'goblet', 'bulgarian', 'split', 'paused', 'close', 'wide',
])

/** The words of a name or a phrase, shorthand written out ("db" is dumbbell, "sl" single leg) and singular. */
function stemSet(s: string): Set<string> {
  return new Set(normaliseAliasPhrase(s).split(' ').filter(Boolean).map(stemOf))
}

function qualifiersIn(s: string): Set<string> {
  return new Set([...stemSet(s)].filter(w => QUALIFIERS.has(w)))
}

function sameWords(x: Set<string>, y: Set<string>): boolean {
  return x.size === y.size && [...x].every(w => y.has(w))
}

/** A word without its plural ending: "squats" -> "squat", "lunges" -> "lunge", "presses" -> "press", "press" stays. */
function stemOf(word: string): string {
  if (word.length > 4 && /(ss|sh|ch|x)es$/.test(word)) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

/**
 * The whole target for a swap: which day, and which exercise on it.
 *
 * Every failure carries a sentence that says which part failed and what the
 * alternatives were — the thing the single "I couldn't find that on your
 * current plan" could never do, and the reason a real swap request looked
 * identical to a request about a plan that had changed underneath.
 */
export function resolveSwapTarget(input: {
  dayArg: string
  exerciseArg: string
  days: SwapDay[]
  todayName: string
}): SwapTargetResult {
  const dayName = resolveDayName(input.dayArg, input.days, input.todayName)
  if (!dayName) {
    return {
      ok: false,
      reason: 'no_day',
      message: input.dayArg.trim()
        ? `I don't have a "${input.dayArg.trim()}" on your plan this week — which day did you mean?`
        : 'Which day did you want to change?',
    }
  }

  const day = input.days.find(d => d.day === dayName)!
  return resolveExerciseOnSession({ exerciseArg: input.exerciseArg, sayDay: dayName, planDayName: dayName, exercises: day.exercises })
}

/**
 * Which exercise, on a session that has ALREADY been resolved.
 *
 * 9 Oct 2026 (H15). The coach's tools used to resolve the day here, by
 * weekday name, against the plan's raw rows — so "swap the kickbacks on
 * Friday", said about Monday's session moved to Friday, found Friday's own
 * empty row and answered "Friday is a rest day". The day is now resolved by
 * session-ref.ts (the same cells the week strip is drawn from) and this takes
 * its answer in two parts, because they are two different things:
 *
 *   sayDay      — the weekday the person sees it on; every sentence uses it
 *   planDayName — the plan row it lives in; the result's `dayName`, the key
 *                 the edit writes to
 */
export function resolveExerciseOnSession(input: {
  exerciseArg: string
  sayDay: string
  planDayName: string
  exercises: { name: string }[]
}): SwapTargetResult {
  const { sayDay, exercises } = input
  const hit = resolveExerciseOnDay(input.exerciseArg, exercises)
  if (!hit) {
    return {
      ok: false,
      reason: 'no_exercise',
      message: exercises.length === 0
        ? `${sayDay} is a rest day — there's nothing on it to swap.`
        : `I couldn't match "${input.exerciseArg.trim()}" to anything on ${sayDay}. It has: ${exercises.map(e => e.name).join(', ')}.`,
    }
  }
  if ('ambiguous' in hit) {
    return {
      ok: false,
      reason: 'ambiguous_exercise',
      // A sibling is a different lift from the one he named, so it is asked about by name, never picked (MUST 6).
      message: hit.sibling
        ? `${sayDay} doesn't have "${input.exerciseArg.trim()}" as you named it. It has ${hit.ambiguous.join(' and ')}, a different lift. Did you mean ${hit.ambiguous.length === 1 ? 'that' : 'one of those'}?`
        : `${sayDay} has more than one of those — ${hit.ambiguous.join(' and ')}. Which one?`,
    }
  }

  return { ok: true, dayName: input.planDayName, exIndex: hit.index, exerciseName: exercises[hit.index].name }
}
