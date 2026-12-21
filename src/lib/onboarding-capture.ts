import type { SessionDuration } from './types'
import type { PendingGoal } from './onboarding-draft-store'

// ---------------------------------------------------------------------------
// THREE THINGS SOMEONE SAYS IN PASSING THAT THE APP MUST NOT LEAVE TO THE MODEL
// (test log, 9 Oct 2026). Each was heard by the coach and then lost or blurred
// on the way to the screen, and each has a certain reading the app can take
// for itself — the same model-first, deterministic-behind shape as the
// allergen backstop.
//
//   L5  "3 meals and one snack" was ticked as "Meals a day — 3 meals". The
//       plan did include a snack, but only because snacks default to ON. The
//       mirror is the one that bites: "3 meals, no snacks" with the same
//       missed call gives a plan WITH a snack and nothing saying so.
//   L6  one sentence about body fat saved two near-identical goals.
//   M5  "40 minutes tops, hard stop" is stored as the 30-45 setting, whose
//       sessions may run to 45. The tick said "30-45 min" and nothing else.
//
// Pure functions, no React, so scripts/test-onboarding-receipts.ts can call
// them directly.
// ---------------------------------------------------------------------------

const NO_SNACKS = /\bno snacks?\b|\bwithout (any )?snacks?\b|\bmeals only\b|\b(don'?t|do not|never) snack\b|\bskip (the )?snacks?\b/i
const WITH_SNACKS = /(\band|\bplus|\bwith|\+|&)\s+(?:a |an |one |two |three |\d |some |a couple of )?snacks?\b|\bsnacks? (too|as well)(?=\s*(?:[,.!?]|$))/i

/**
 * Did they say whether they want snacks? true / false, or undefined when the
 * message does not say.
 *
 * Deliberately narrow, because this writes an answer without asking. A
 * message that mentions snacking more than once ("no snacks at work, but a
 * snack after training") or says both things is a conversation, not an
 * answer, and is left for the coach.
 */
export function snackAnswerIn(text: string): boolean | undefined {
  if ((text.match(/\bsnack/gi) ?? []).length !== 1 && !/\bmeals only\b/i.test(text)) return undefined
  const no = NO_SNACKS.test(text)
  const yes = WITH_SNACKS.test(text)
  return no === yes ? undefined : yes
}

// ---------------------------------------------------------------------------
// TRAINING DAYS, TYPED (7 Nov 2026, Ashley's setup: "I train mon, tue, thu,
// fri mornings and do muay thai tue and thu evenings"). The days question has
// tap buttons, but a typed answer was left entirely to the model. The app now
// reads the days itself when the reading is certain, the same shape as the
// snack and meal backstops above.
//
// A "run" is days written together: "mon, tue, thu, fri", "Tuesday and
// Thursday". A message with ONE run is that answer. With several, only a run
// introduced by the person's own training ("I train", "gym", "lift") and not
// by another sport or class counts, and only if exactly one run is. Anything
// that says "except", "not", "can't" or "next week" is a conversation, not an
// answer, and is left for the coach. And once the days are answered, only a
// run introduced by her own training changes them.
// ---------------------------------------------------------------------------

const DAY_NAMES: readonly [string, RegExp][] = [
  ['Mon', /^mon(day)?s?$/i],
  ['Tue', /^tue(s(day)?)?s?$|^tuesdays?$/i],
  ['Wed', /^wed(s|nesday)?s?$/i],
  ['Thu', /^thu(r(s(day)?)?)?s?$|^thursdays?$/i],
  ['Fri', /^fri(day)?s?$/i],
  ['Sat', /^sat(urday)?s?$/i],
  ['Sun', /^sun(day)?s?$/i],
]
const WEEK_ORDER = DAY_NAMES.map(d => d[0])
const dayOf = (word: string): string | undefined => DAY_NAMES.find(([, re]) => re.test(word))?.[0]

const DAY_WORD = /\b(?:mon(?:day)?s?|tue(?:s(?:day)?)?s?|tuesdays?|wed(?:s|nesday)?s?|thu(?:r(?:s(?:day)?)?)?s?|thursdays?|fri(?:day)?s?|sat(?:urday)?s?|sun(?:day)?s?)\b/gi
const JOINER = /^(?:\s*(?:,|&|\/|\+|and|or)\s*|\s+)$/i
const NOT_A_LIST = /\b(?:except|apart from|but not|not on|other than|excluding|no(?:t)? (?:on )?(?:mon|tue|wed|thu|fri|sat|sun)|can'?t|cannot|won'?t|unable|busy|off on|miss(?:ing)?|skip|next week|this week)/i
const OWN_TRAINING = /\b(?:i (?:can )?(?:train|lift|work ?out|go to the gym|gym)|train(?:ing)? (?:on|days?)|gym|lift(?:ing)?|weights|sessions?|free on|available)\b/i
const OTHER_ACTIVITY = /\b(?:muay thai|thai boxing|kick ?boxing|boxing|bjj|jiu[- ]?jitsu|judo|karate|mma|martial arts?|football|soccer|rugby|netball|hockey|basketball|tennis|squash|padel|swim(?:ming)?|run(?:ning)?|cycl(?:e|ing)|spin|yoga|pilates|climb(?:ing)?|dance|crossfit|hyrox|class(?:es)?|club|team|match(?:es)?|games?)\b/i

/** A run of days written together, where it sits in the text, and the words as written. */
export interface DayRun { days: string[]; start: number; end: number; words: string[] }

/**
 * The days in a message, grouped into runs: days separated only by commas,
 * "and", "or", "&", "/". "mon, tue, thu, fri mornings and do muay thai tue and
 * thu" is two runs. Shared by the training-days reader and the other-sport
 * reader (setup-sports.ts), so both see one message the same way.
 */
export function dayRunsIn(text: string): DayRun[] {
  const runs: DayRun[] = []
  let prevEnd = -1
  for (const h of text.matchAll(DAY_WORD)) {
    const at = h.index ?? 0
    const day = dayOf(h[0])
    if (!day) continue
    const between = prevEnd >= 0 ? text.slice(prevEnd, at) : null
    const end = at + h[0].length
    if (between !== null && JOINER.test(between)) { const r = runs[runs.length - 1]; r.days.push(day); r.words.push(h[0]); r.end = end }
    else runs.push({ days: [day], start: at, end, words: [h[0]] })
    prevEnd = end
  }
  return runs
}

/**
 * The training days a typed message gives, as the setup slot stores them
 * ("Mon".."Sun", week order), or undefined when the message does not say for
 * certain.
 */
export function trainingDaysIn(text: string, opts: { answered?: boolean } = {}): string[] | undefined {
  if (NOT_A_LIST.test(text)) return undefined
  const hits = [...text.matchAll(DAY_WORD)]
  // "Weekdays", "weekends", "every day": a whole span, certain only on its own.
  const span = /\b(?:weekends?|every ?day|daily|each day|7 days)\b/i.test(text)
  if (/\bweekdays?\b/i.test(text)) return hits.length === 0 && !span ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] : undefined
  if (span) return undefined
  if (hits.length === 0) return undefined
  const runs = dayRunsIn(text)
  // Which runs are the person's own training: the words before a run, back to
  // the previous run (or the start), say what it is for.
  const lead = (i: number) => text.slice(i === 0 ? 0 : runs[i - 1].start, runs[i].start)
  // Once the days are answered, only a plain statement about her own
  // training changes them; a passing mention of a day does not.
  const own = runs.filter((_, i) => runs.length === 1 && !opts.answered
    ? !OTHER_ACTIVITY.test(lead(i))
    : OWN_TRAINING.test(lead(i)) && !OTHER_ACTIVITY.test(lead(i)))
  if (own.length !== 1) return undefined
  // "I sat down", "in the sun": the short forms of the weekend are English
  // words too, so on their own they are not a day.
  if (own[0].days.every(d => (d === 'Sat' || d === 'Sun') && /^(sat|sun)$/i.test(hits.find(h => dayOf(h[0]) === d)?.[0] ?? ''))) return undefined
  const days = new Set(own[0].days)
  return WEEK_ORDER.filter(d => days.has(d))
}

const COUNT_WORDS: Record<string, 2 | 3 | 4> = { '2': 2, two: 2, '3': 3, three: 3, '4': 4, four: 4 }

/**
 * A stated number of meals — only when the message names exactly one.
 * "2 meals, sometimes 3 meals" is two numbers and so is not taken.
 */
export function mealCountIn(text: string): 2 | 3 | 4 | undefined {
  const found = new Set<2 | 3 | 4>()
  for (const m of text.matchAll(/\b([234]|two|three|four)\s+(?:main |proper |square |big )?meals?\b/gi)) {
    found.add(COUNT_WORDS[m[1].toLowerCase()])
  }
  return found.size === 1 ? [...found][0] : undefined
}

/**
 * What each session-length setting spans, in minutes. The ENGINE owns these
 * numbers (SESSION_MINIMUM_SECONDS / SESSION_MAXIMUM_SECONDS in
 * session-duration.ts); they are restated here only because importing that
 * module drags the whole exercise catalogue into the onboarding chunk. The
 * gate compares the two tables, so a drift is a red check, not a wrong claim.
 */
export const SESSION_BAND_MINUTES: Record<SessionDuration, readonly [number, number]> = {
  '20-30': [20, 30],
  '30-45': [30, 45],
  '45-60': [45, 60],
  '60-90': [60, 90],
  '90+': [90, 120],
}

/**
 * When someone gave ONE exact length ("40 minutes tops") and it was recorded
 * as a setting that is not that number, the words that say so. Undefined when
 * there is nothing to add: no figure, several figures, or a figure that is
 * exactly the setting's upper limit (nothing runs past what they said). A
 * range is read by its top — "35-40 minutes" is a limit of 40.
 */
export function sessionLengthNote(setting: SessionDuration, userText: string): string | undefined {
  const band = SESSION_BAND_MINUTES[setting]
  if (!band) return undefined
  const text = userText.toLowerCase()
  const stated = new Set<number>()
  for (const m of text.matchAll(/\b(\d{1,3})\s*(?:min|mins|minutes)\b/g)) stated.add(Number(m[1]))
  if (/\bhalf an hour\b/.test(text)) stated.add(30)
  else if (/\b(an|1|one) hour\b/.test(text)) stated.add(60)
  if (stated.size !== 1) return undefined
  const n = [...stated][0]
  const [lo, hi] = band
  if (n === hi) return undefined
  return n >= lo && n < hi
    ? `the closest setting to ${n} minutes — sessions can run to ${hi}`
    : `the closest setting to ${n} minutes — sessions here run ${lo} to ${hi}`
}

// Words that carry no meaning of their own in a goal ("get to", "reach", "my").
const GOAL_FILLER = new Set(['a', 'an', 'the', 'to', 'my', 'i', 'want', 'get', 'reach', 'be', 'at', 'down', 'up', 'of', 'and', 'around', 'about', 'hit', 'from'])
const wordsOf = (s: string) =>
  new Set(s.toLowerCase().replace(/[^a-z0-9%. ]+/g, ' ').split(/\s+/).filter(w => w && !GOAL_FILLER.has(w)))
/** How much of the SMALLER set is also in the other: 1 when one says nothing the other does not. */
const shared = (a: Set<string>, b: Set<string>) => {
  if (a.size === 0 || b.size === 0) return 0
  let both = 0
  for (const w of a) if (b.has(w)) both++
  return both / Math.min(a.size, b.size)
}
const sharesANumber = (a: Set<string>, b: Set<string>) => [...a].some(w => /\d/.test(w) && b.has(w))
/** A goal the app can measure progress against beats one that only names a direction. */
const measurable = (g: PendingGoal) => g.metric === 'body_weight_kg' && typeof g.targetValue === 'number'

/**
 * Add a goal the coach noted, without saving the same goal twice.
 *
 * Two goals are the same goal when one says almost nothing the other does
 * not. The bar is lower when both came from the same sentence — which is how
 * one remark about body fat became two rows — and there a shared figure
 * ("80kg", "12%") is enough. A person has one target weight, so a second
 * measurable weight goal replaces the first.
 *
 * Of a matching pair the better record is kept: measurable over directional,
 * otherwise whichever says more. Two genuinely different goals from one
 * sentence ("lose 6kg and run a 5k", "build muscle and build endurance") do
 * not match and are both kept.
 */
export function mergePendingGoal(existing: readonly PendingGoal[], incoming: PendingGoal): PendingGoal[] {
  const words = wordsOf(incoming.displayText)
  const twin = existing.findIndex(g => {
    if (measurable(g) && measurable(incoming)) return true
    const theirs = wordsOf(g.displayText)
    const alike = shared(theirs, words)
    if (alike >= 0.8) return true
    const oneSentence = shared(wordsOf(g.rawPhrase), wordsOf(incoming.rawPhrase)) >= 0.8
    return oneSentence && (alike > 0.5 || sharesANumber(theirs, words))
  })
  if (twin === -1) return [...existing, incoming]
  const kept = existing[twin]
  const incomingIsBetter = measurable(incoming)
    || (!measurable(kept) && words.size > wordsOf(kept.displayText).size)
  if (!incomingIsBetter) return [...existing]
  const next = [...existing]
  next[twin] = incoming
  return next
}

// ---------------------------------------------------------------------------
// DAILY STEPS ANSWER "HOW ACTIVE ARE YOUR DAYS?" (his fresh setup, 21 Dec 2026): he typed "I do roughly 13k steps a
// day", the coach saved it as a note, and the activity question was asked again, options and all. A step count is a
// better answer than any of the four words, so the app reads it.
//
// CSCS, mine, basis: Tudor-Locke's step bands (under 5,000 sedentary; 5,000-7,499 low; 7,500-9,999 somewhat active;
// 10,000-12,499 active; 12,500+ highly active), mapped onto the app's four levels, conservatively, because a stated
// daily count is an average that usually runs high and the level sets the calorie target: under 5,000 Sedentary,
// 5,000-7,499 Lightly active, 7,500-12,499 Moderately active, 12,500+ Very active. Only a count that is plainly steps
// a day (1,000 to 60,000, with the word "steps"); a weekly figure or a goal ("I want to hit 10k steps") is not read.
// ---------------------------------------------------------------------------
export function activityFromSteps(text: string): 'sedentary' | 'light' | 'moderate' | 'active' | undefined {
  const t = text.toLowerCase()
  if (/\b(?:a|per|each|every)\s+week\b|\bweekly\b|\b(?:want|aim|aiming|goal|target|hope|trying)\b/.test(t)) return undefined
  const m = t.match(/(\d{1,3}(?:[,.]\d{3})+|\d+(?:\.\d+)?)\s*(k|thousand|000)?\s*(?:steps?)\b/)
  if (!m) return undefined
  let n = Number(m[1].replace(/,/g, '').replace(/\.(?=\d{3}\b)/, ''))
  if (m[2] === 'k' || m[2] === 'thousand') n *= 1000
  else if (m[2] === '000') n = n * 1000
  if (!Number.isFinite(n) || n < 1000 || n > 60000) return undefined
  if (n < 5000) return 'sedentary'
  if (n < 7500) return 'light'
  if (n < 12500) return 'moderate'
  return 'active'
}

// ---------------------------------------------------------------------------
// ONE NOTE, SAID TWICE, IS KEPT ONCE (his fresh setup, 21 Dec 2026): "averages around 13k steps a day" and "averages
// around 13,000 steps a day" were both kept. Two notes are the same when they read the same with numbers written one
// way ("13k", "13,000" and "13 thousand" are 13000) and the hedges ("about", "around", "roughly") left out. Never by
// the words he said alone: one sentence can hold two different notes ("I work nights and have two kids").
// ---------------------------------------------------------------------------
function noteKey(text: string): string {
  return text.toLowerCase()
    .replace(/(\d)[,](?=\d{3}\b)/g, '$1')
    .replace(/(\d+(?:\.\d+)?)\s*(?:k|thousand)\b/g, (_m, n: string) => String(Math.round(Number(n) * 1000)))
    .replace(/\b(?:about|around|roughly|approximately|approx|some|averages?|averaging|usually|typically|normally|on average)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
export function sameContextNote(a: { displayText: string }, b: { displayText: string }): boolean {
  return noteKey(a.displayText) === noteKey(b.displayText)
}
