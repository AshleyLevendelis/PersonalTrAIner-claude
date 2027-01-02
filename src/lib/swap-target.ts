import { exerciseAliasFor, normaliseAliasPhrase, romanianHeMeans } from './exercise-aliases'
import { EXERCISE_DATABASE, logOnlyExercises, machineVersions } from './exercise-db'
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

  // NEVER A SIBLING FOR THE LIFT HE NAMED (the lead's review, 28 Nov 2026, MUST 6, and its re-review): "conventional
  // deadlifts" on a day holding Romanian Deadlifts matched the RDL; "military press" matched Backpack Overhead Press;
  // "pull ups" matched Scapular Pull-Ups. (Bare "overhead press" on that day IS his lift on his kit, below.) Each feeds a swap, a dose change, a removal or a reorder. A list of variant
  // words cannot keep up with the catalogue (the re-review found "suitcase", "scapular", "-es" plurals through it), so
  // the catalogue itself decides: when his words ARE one catalogue lift (its name, any plural, his shorthand through the
  // alias table), only that lift on the day answers. Any other lift the loose steps reach is a sibling (CSCS: a variant
  // is a different lift, with its own load and pattern), and he is asked, never given one. Only words that name no one
  // catalogue lift ("squats", "the presses") are matched loosely against the day, which is what disambiguates them.
  const spoken = a.replace(/^(?:the|my|those|these|that|this|your)\s+/, '')
  const named = romanianHeMeans(spoken, exercises.map(e => e.name)) ?? catalogueLiftFor(spoken)
  if (named) {
    const itself = names.map((n, i) => ({ n, i })).filter(({ n }) => sameLift(n, named)).map(({ i }) => i)
    if (itself.length === 1) return { index: itself[0] }
    if (itself.length > 1) return { ambiguous: itself.map(i => exercises[i].name) }
    // THE SAME LIFT ON HIS KIT (the lead's re-review, 29 Nov 2026, SHOULD a): "bench press" on a home plan holding only
    // Dumbbell Bench Press, "deadlifts" with only Kettlebell Deadlift. When he named no implement and one lift on the day
    // differs from the one he named ONLY by its implement (every word he said in it), it is that lift on his kit. A
    // variant word (romanian, suitcase, single-leg) or a word he said that the name lacks ("military") still makes a
    // sibling, and two such lifts are a question.
    const saidWords = liftKey(spoken).split(' ')
    if (!saidWords.some(w => IMPLEMENTS.has(w))) {
      const namedWords = liftKey(named).split(' ')
      const onHisKit = names.map((n, i) => ({ w: liftKey(n).split(' '), i })).filter(({ w }) =>
        saidWords.every(x => w.includes(x))
        && w.every(x => namedWords.includes(x) || IMPLEMENTS.has(x))
        && namedWords.every(x => w.includes(x) || IMPLEMENTS.has(x))).map(({ i }) => i)
      if (onHisKit.length === 1) return { index: onHisKit[0] }
    }
    // Its siblings on the day: what his words reach loosely, and any lift sharing every word of the one he named
    // ("Romanian Deadlifts" for Deadlifts, "Backpack Overhead Press" for the Overhead Press) or all of whose words
    // the named one has.
    const namedKey = liftKey(named).split(' ')
    const near = [...new Set([...looseHits(a, spoken, names), ...names.map((n, i) => ({ w: liftKey(n).split(' '), i }))
      .filter(({ w }) => namedKey.every(x => w.includes(x)) || w.every(x => namedKey.includes(x))).map(({ i }) => i)])].sort((x, y) => x - y)
    return near.length > 0 ? { ambiguous: near.map(i => exercises[i].name), sibling: true } : null
  }
  const hits = looseHits(a, spoken, names)
  if (hits.length === 1) return { index: hits[0] }
  if (hits.length > 1) return { ambiguous: hits.map(i => exercises[i].name) }
  return null
}

/**
 * THE FIRST OF THESE DAYS THAT HOLDS THE LIFT HE NAMED (24 Dec 2026). Which lift his words mean is asked of all the days
 * together, and then for the first day with that one on it. Asked day by day, "squats", said of Monday's barbell squats,
 * found Thursday's front squat, and "bench" a dumbbell press: a swap of the wrong lift, or the barbell's weight on it.
 */
export function firstDayWith(arg: string, days: readonly { exercises: { name: string }[] }[]): { dayIndex: number; exIndex: number } | null {
  const names = [...new Set(days.flatMap(d => d.exercises.map(e => e.name)))]
  const meant = resolveExerciseOnDay(arg, names.map(name => ({ name })))
  const name = meant && 'index' in meant ? names[meant.index] : arg
  for (const [dayIndex, day] of days.entries()) {
    const hit = resolveExerciseOnDay(name, day.exercises)
    if (hit && 'index' in hit) return { dayIndex, exIndex: hit.index }
  }
  return null
}

/**
 * The loose steps, first that reaches anything: a substring either way ("Squats" inside "Barbell Squats", or a model's
 * over-long "Barbell Back Squats" containing the plan's name); every word of the request in the name ("squat
 * barbell"); every word by its stem (HOW HE SAYS IT, Builder C's find, 28 Nov 2026: "the squats", "back squats", "my
 * leg presses" matched nothing, so every coach edit said "I couldn't match").
 */
function looseHits(a: string, spoken: string, names: string[]): number[] {
  const all = names.map((n, i) => ({ n, i }))
  const substring = all.filter(({ n }) => n.includes(a) || a.includes(n))
  if (substring.length > 0) return substring.map(({ i }) => i)
  const words = a.split(' ').filter(w => w.length > 2)
  if (words.length > 0) {
    const wordHits = all.filter(({ n }) => words.every(w => n.includes(w) || w.includes(n)))
    if (wordHits.length > 0) return wordHits.map(({ i }) => i)
  }
  const stems = spoken.split(/[^a-z0-9]+/).filter(w => w.length > 1).map(stemOf)
  if (stems.length > 0) {
    const stemHits = all.filter(({ n }) => { const nw = n.split(/[^a-z0-9]+/).filter(Boolean).map(stemOf); return stems.every(s => nw.includes(s)) })
    if (stemHits.length > 0) return stemHits.map(({ i }) => i)
  }
  return []
}

/** A name's words in order, shorthand written out ("db" is dumbbell, "sl" single leg), each by its stem, as one key. */
function liftKey(s: string): string {
  // Stem first ("presses" to "press"), as the alias normaliser alone makes "presse" of it.
  const stemmed = s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(stemOf).join(' ')
  // IN ORDER: "Cable High-to-Low Fly" and "Cable Low-to-High Fly" share every word and are opposite lifts.
  return normaliseAliasPhrase(stemmed).split(' ').filter(Boolean).map(stemOf).join(' ')
}

function sameLift(dayName: string, catalogueName: string): boolean {
  return liftKey(dayName) === liftKey(catalogueName)
}

let catalogueKeys: Map<string, string | null> | null = null
/** The one catalogue lift (the plan's, a machine version, a log-only one) whose name these words are; null when none or two. */
function catalogueLiftFor(spoken: string): string | null {
  if (!catalogueKeys) {
    catalogueKeys = new Map()
    for (const e of [...EXERCISE_DATABASE, ...machineVersions(), ...logOnlyExercises()]) {
      const k = liftKey(e.name)
      const had = catalogueKeys.get(k)
      catalogueKeys.set(k, had === undefined || had === e.name ? e.name : null)
    }
  }
  const alias = exerciseAliasFor(spoken) ?? exerciseAliasFor(spoken.split(' ').map(stemOf).join(' '))
  if (alias) return alias
  return catalogueKeys.get(liftKey(spoken)) ?? null
}

/** The words that name an implement, not a variant: a lift differing only by one is the same lift on other kit. */
const IMPLEMENTS = new Set(['barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'smith', 'band', 'backpack', 'bodyweight'])

/** "A", "A or B", "A, B or C". */
function listOr(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`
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
        ? `${sayDay} has ${listOr(hit.ambiguous)} rather than "${input.exerciseArg.trim()}" as you named it. ${hit.ambiguous.length === 1 ? 'Is that the one you mean?' : 'Which one do you mean?'}`
        : `${sayDay} has more than one of those — ${hit.ambiguous.join(' and ')}. Which one?`,
    }
  }

  return { ok: true, dayName: input.planDayName, exIndex: hit.index, exerciseName: exercises[hit.index].name }
}
