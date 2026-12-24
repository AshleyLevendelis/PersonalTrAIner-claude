// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/coach-says.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// WHAT THE COACH SAYS ABOUT A FACT, IN PLAIN WORDS (his brief of 22 Dec 2026, "Coach messages that actually coach";
// docs/plans/coach-messages-that-coach.md step 4).
//
// One sentence set per finding, built from its fact: what was noticed, what it means, one thing to do, in two or three
// short sentences. It is the message that goes when the coach's own words are not used, and the only source the coach's
// words are checked against (reminder-writer.ts). A FACT WITH A PART MISSING HAS NO SENTENCE (null), and coach-decide.ts
// cannot send a finding with no sentence. So "are you ready for it?" with nothing behind it cannot be written here.
//
// NUMBERS: this file works none out. Every weight and rep arrives in the finding's data, read off the screens' own
// readers by coach-findings.ts, with the weight already in words ("24kg per hand").
//
// The words never comment on form, name a cause the log does not show, name an illness, name a food, or blame. Rest is
// named only where the data holds the gap the log measured. PURE: no imports, no clock; synced to _shared/ for the server.
// ---------------------------------------------------------------------------

/** A lift in words: `name` as the catalogue has it, `set` before the word "set" ("squat"), `on` after "on" ("squats"). */
export interface LiftSaid { name: string; set: string; on: string }

/** What is on a lift, in words with its unit. `body`: bodyweight; `help`: an assisted machine's help; `band`: no number. */
export interface WeightSaid { k: 'load' | 'belt' | 'help' | 'body' | 'band'; words: string }

/** The next card for a lift, as it will read. */
export interface NextSaid {
  w: WeightSaid
  /** Against the weight just lifted: the same, heavier (or less help), lighter (or more help). */
  way: 'same' | 'up' | 'down'
  /** The next one is in a deload week: lighter on purpose. */
  lighterWeek?: boolean
  /** ...and that week is the one straight after this. */
  nextWeek?: boolean
  /** ...and it has been told already: only what is news is said. */
  lighterSaid?: boolean
  /** The first of a new block: another range on purpose, so the weight is not compared with the last one. */
  newBlock?: boolean
  /** That a new block has begun was already said (the block's own message, or another day's heads-up). */
  blockSaid?: boolean
  /** After a session: the lift next comes up for other reps (its other day, a new block), so nothing about today's weight follows from it. */
  otherReps?: boolean
  /** The sets climb to it. */
  climbs?: boolean
  /** The row's reps. */
  low: number
  high: number
  /** `high` on every set is what moves the weight, by the card's own line. */
  promise?: boolean
  /** The card will ask which of two steps to take. */
  choose?: [string, string]
  /** A belt the card offers, never applies. */
  offer?: string
}

/** Each finding's facts. */
export interface FactData {
  short_nights: { nights: number; lift?: LiftSaid | null }
  raised_rhr: { above: number; usual: number; mornings: number; lift?: LiftSaid | null }
  class_clash: { activity: string; when: 'day_before' | 'same_day'; lift: LiftSaid }
  /** `lifts`: up to three of them, in words; `more`: there were others. `sessions`: how many days the marks came from. */
  too_hard: { from: 'lifts'; times: number; sessions: number; lifts: string[]; more?: boolean } | { from: 'sessions'; rough: number }
  /** `fell`: the sets before it were in the range. No set of `reps` in it: the weight is the matter; `lighter`: the app's
   *  own step down; `swap`: so far under that another version of the lift is the answer. `rest`: only where the log shows a short one, in seconds. */
  short_set: { lift: LiftSaid; last: number; short: number; low: number; reps: number[]; fell: boolean; lighter?: string; swap?: boolean; rest?: { gap: number; want: number } | null; next?: NextSaid | null; careful?: boolean }
  easy_ran_hard: { line: string }
  stuck_lift: StuckSaid
  /** `weights`: it holds lifts, so logging it moves the next weights (never said of a walk). */
  not_logged: { session?: string | null; weights?: boolean }
  new_best: { lift: LiftSaid; best: BestSaid; next?: NextSaid | null; own?: boolean; /** The weight the card asked for, where he went past it. */ asked?: string; /** Held back on this lift: the card's number, and nothing to beat. */ careful?: boolean }
  /** `best`: those sets were a best too, at the weight it names. `since`: where the block's first session had it. */
  all_top: { lift: LiftSaid; sets: number; top: number; past?: boolean; careful?: boolean; next: NextSaid; effortKnown: boolean; w?: WeightSaid; since?: { words: string } | null; best?: { k: BestSaid['k']; words: string } | null }
  /** `far`: last time's last set was a long way under the range, so the aim is one more on it. `toGo`: reps still to find before the weight moves. */
  before_session: { session: string; lift: LiftSaid; sets: number; last: LastSaid; next: NextSaid; gentle?: boolean; far?: { got: number; fell: boolean; proven?: boolean; restWant?: number } | null; toGo?: number; /** Not the day's main lift. */ beside?: boolean; since?: { words: string } | null }
  /** `stretch`: a walk-run's rounds, `was` the plan's stretch the week before; `ran`: the log has it. Else the minutes, against the longest run in thirty days. */
  run_ahead: { session: string; stretch: { rounds: number; run: string; walk: string }; was: string; ran?: true } | { session: string; minutes: number; effort: 'easy' | 'steady' | 'hard'; longest: number; taper?: boolean } | { session: string; minutes: number; first: true; was: string; ran?: true }
  run_done: { minutes: number; longest: number; next?: { on: string; minutes: number; easy: boolean } }
  /** `finished`: most of its sessions were done; without it the plan is only over. */
  plan_done: { weeks: number; finished?: true; lift?: LiftSaid; was?: string; now?: string }
  week: { monday: string; done: number; planned: number; onPlan: boolean; bests: { on: string; words: string; count?: number; unit?: 'reps' | 'seconds' | 'metres' }[]; act: { k: 'stuck'; stuck: StuckSaid } | { k: 'near'; lift: LiftSaid; reps: number; goal: number } }
  block_done: { from: string; until: string; lift: LiftSaid; was: { words: string; reps: number }; now: { words: string; reps: number }; /** `lift`: the close variation the new block does in its place. */ next: { lift?: LiftSaid; words: string; low: number; high: number; about?: boolean } }
  /** `noSnack`: their plan has no snack to add one to, so nothing is offered that the app would then refuse. */
  protein_low: { noSnack?: true }
}
export interface BestSaid { k: 'heaviest' | 'set' | 'belt' | 'reps' | 'hold'; words: string; count?: number; unit?: 'reps' | 'seconds' | 'metres' }
export interface StuckSaid { lift: LiftSaid; weight: string; sessions: number; option: 'tell_effort' | 'add_a_rep' | 'step_down' | 'swap'; repsTop?: number | null; lighter?: string | null; easy?: 'search' | 'step' | 'reps_first' | 'hold' | null }
export interface LastSaid { when: 'last' | 'testing' | 'before_deload' | 'these_reps'; w: WeightSaid; reps: number[]; top?: { words: string; reps: number } | null }

/** The parts of coach-decide.ts Finding these words need (that file and this one may not import each other). */
export interface SaidFinding { id: string; kind?: string; subject?: string; state?: string; forDate?: string; data?: Record<string, unknown>; /** Which of its shapes (coach-decide.ts picks): 0, the parts in order, when absent. */ shape?: number }
export interface SayContext { today: string }

/** A message in its parts, and what the coach's own version of it must hold (reminder-writer.ts). */
export interface Parts {
  noticed: string
  means?: string
  action: string
  /** One of these must be in the coach's version: what it is about. */
  names: string[]
  /** One of these must be in it: the one thing to do. */
  keys: string[]
  /** Which way the weight goes, where the message is about one. */
  way?: 'same' | 'up' | 'down'
  /** What may be praised, by name; absent: nothing here is a win. */
  win?: string[]
  /** THE SAME FACTS IN OTHER SHAPES: whole messages, so one kind of message need not read the same twice running. */
  shapes?: string[]
}

// ---- small words -------------------------------------------------------------

const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const count = (n: number) => COUNTS[n] ?? String(n)
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const low1 = (s: string) => (/^[A-Z][a-z' ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s)
const whole = (v: unknown, min = 1, max = 999): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const said = (v: unknown, max = 60): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\n[\]*_#`]/.test(v)
const list = (xs: (string | number)[]) => (xs.length < 2 ? String(xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const everySet = (n: number) => (n === 1 ? 'your set' : n === 2 ? 'both sets' : `all ${count(n)} sets`)
/** A range wide enough to say nothing (a card climbing "6 to 19") is said by its bottom. */
const WIDE = 6
const range = (low: number, high: number) => (low === high ? `${low}` : high - low > WIDE ? `at least ${low}` : `${low} to ${high}`)
const reps = (n: number) => `${n} ${n === 1 ? 'rep' : 'reps'}`
const few = (n: number) => `${count(n)} ${n === 1 ? 'rep' : 'reps'}`

function seconds(s: number): string {
  if (s >= 120 && s % 60 === 0) return `${s / 60} minutes`
  if (s === 150) return '2 and a half minutes'
  if (s === 60) return 'a minute'
  return `${s} seconds`
}

/** "2 minutes' rest", "90 seconds' rest". */
const restWords = (s: number) => (s === 60 ? "minute's rest" : `${seconds(Math.round(s / 5) * 5)}' rest`)

function dayAfter(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}
const weekday = (date: string) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${date}T12:00:00Z`).getUTCDay()]

const liftOk = (l: unknown): l is LiftSaid => !!l && typeof l === 'object' && said((l as LiftSaid).name) && said((l as LiftSaid).set) && said((l as LiftSaid).on)
const weightOk = (w: unknown): w is WeightSaid => {
  const v = w as WeightSaid | null
  return !!v && typeof v === 'object' && (v.k === 'body' || v.k === 'band' || ((v.k === 'load' || v.k === 'belt' || v.k === 'help') && said(v.words, 40)))
}
const nextOk = (n: unknown): n is NextSaid => {
  const v = n as NextSaid | null
  return !!v && typeof v === 'object' && weightOk(v.w) && (v.way === 'same' || v.way === 'up' || v.way === 'down') && whole(v.low, 1, 100) && whole(v.high, 1, 100) && v.high >= v.low
    && (v.choose === undefined || (Array.isArray(v.choose) && v.choose.length === 2 && v.choose.every(c => said(c, 40)))) && (v.offer === undefined || said(v.offer, 40))
}
const liftNames = (l: LiftSaid) => [l.set, l.on, l.name]

/** Where the weight goes next time, as a clause that can start a sentence: "We stay at 80kg next time". */
function weightNext(n: NextSaid): string {
  if (n.choose) return `Next time you pick the step: ${n.choose[0]} or ${n.choose[1]}`
  const { k, words } = n.w
  if (n.way === 'same') {
    if (k === 'load') return `We stay at ${words} next time`
    if (k === 'belt') return `We keep the ${words} next time`
    if (k === 'help') return `We keep the ${words} next time`
    return 'Same again next time'
  }
  if (n.way === 'up') {
    if (k === 'help') return `The help comes down to ${words.replace(/ of help$/, '')} next time`
    if (k === 'body') return 'Next time it is with no help at all'
    return `We go to ${words} next time`
  }
  if (k === 'help') return `You get ${words} next time`
  if (k === 'body') return 'Next time it is just bodyweight'
  return `We drop to ${words} next time`
}
/** The clause's own key words, for the check on the coach's version. */
function weightKeys(n: NextSaid): string[] {
  const num = n.w.words.match(/\d+(?:\.\d+)?/)?.[0]
  const way = n.way === 'same' ? ['stay', 'same', 'keep', 'again', 'hold'] : num ? [num] : ['bodyweight', 'no help']
  return n.choose ? ['pick', 'choose', 'choice'] : way
}

// ---- the findings ------------------------------------------------------------

type Build<K extends keyof FactData> = (d: FactData[K], f: SaidFinding, ctx: SayContext) => Parts | null

/** A lighter week coming, and the weight it brings: "Next week is lighter, so it's 42.5kg". */
function lighter(n: NextSaid): string {
  const head = n.nextWeek ? 'Next week is lighter' : 'Next time is in your lighter week'
  return n.w.k === 'load' || n.w.k === 'belt' ? `${head}, so it's ${n.w.words}` : head
}
const EASY = ['light', 'lighter', 'easy']

/** The lighter week said another way, for a shape of its own. */
const lighterToo = (n: NextSaid): string[] => {
  const w = n.w.k === 'load' || n.w.k === 'belt' ? n.w.words : null, when = n.nextWeek ? 'next week' : 'next time'
  return [w ? `The lighter week comes ${n.nextWeek ? 'next' : 'before you do it again'}: ${w}, and take it easy.` : `It's your lighter week ${when}, so take it easy.`, w ? `Now ease off: it's ${w} ${when}, in your lighter week.` : `Now ease off for your lighter week.`, w ? `${cap(when)} it drops to ${w} for your lighter week, so enjoy that one.` : `${cap(when)} is lighter, so enjoy that one.`]
}

/** After a best, when the lighter week has been told already. */
const EASY_AFTER_THAT = ['A good one to finish on before the easy week.', 'Enjoy the easy week after that one.']

/** No set got to the range at all: read off the sets, so the words and the buttons cannot disagree. */
const noneReached = (d: { reps?: unknown; low?: unknown }) => Array.isArray(d.reps) && d.reps.length > 0 && d.reps.every(r => Number(r) < Number(d.low))

const shortSet: Build<'short_set'> = d => {
  if (!liftOk(d.lift) || !whole(d.last, 1, 99) || !whole(d.short) || !whole(d.low) || d.last + d.short !== d.low || !Array.isArray(d.reps) || d.reps.length === 0 || d.reps.length > 12 || !d.reps.every(r => whole(r, 0, 200))) return null
  const names = liftNames(d.lift)
  const noticed = `Your last ${d.lift.set} set ${d.fell ? 'fell to' : 'came in at'} ${d.last}, ${count(d.short)} short of the ${d.low} on your card.`
  const other = `That last ${d.lift.set} set stopped at ${d.last}, ${count(d.short)} under the ${d.low} on your card.`
  if (d.rest) {
    if (!d.fell || !whole(d.rest.gap, 1, 600) || !whole(d.rest.want, 1, 600) || d.rest.gap >= d.rest.want) return null
    const had = `${d.rest.gap === 60 ? 'a ' : ''}${restWords(d.rest.gap)}`
    return { noticed, means: `It came about ${seconds(d.rest.gap)} after the one before.`, action: `Take the full ${restWords(d.rest.want)} before it next time.`, names, keys: ['rest', 'minutes', "minutes'", 'seconds'], way: 'same',
      shapes: [`${other} It had about ${had}. Next time give it the full ${restWords(d.rest.want)}${d.careful ? '' : " and see what's there"}.`,
        `${cap(list(d.reps))} on ${d.lift.on}, so one set to put right. It had about ${had}: give it the full ${restWords(d.rest.want)} next time.`] }
  }
  // No short rest in the log, so no cause is named: the next card's own answer is the thing to do.
  if (!nextOk(d.next)) return null
  const n = d.next, kilos = n.w.k === 'load' || n.w.k === 'belt' ? n.w.words : null
  if (n.lighterSaid) return null
  // NO SET REACHED THE RANGE: the weight is the matter, so it is a lighter one or another version of the lift, never "one
  // more rep" (1, 1 and 1 on a set of 13 was told to "go one better ... on the way back to 13").
  if (noneReached(d)) {
    const all = list(d.reps), saw = `You got ${all} on ${d.lift.on}, and the card asks for ${d.low}.`, saw2 = `${cap(d.lift.on)} came to ${all} today, short of ${d.low} on every set.`
    if (n.lighterWeek && kilos) return { noticed: saw, action: `Your lighter week brings it down to ${kilos}: use that to get your reps back.`, names, keys: EASY, way: 'down', shapes: [`${saw2} It's ${kilos} ${n.nextWeek ? 'next week' : 'next time'}, in your lighter week, so build them back there.`] }
    if (n.lighterWeek) return { noticed: saw, action: `${lighter(n)}: keep that one easy.`, names, keys: EASY, way: 'down' }
    if (n.way === 'down' && !n.otherReps && d.lighter !== undefined && said(d.lighter, 40) && kilos) {
      return { noticed: saw, means: `The card drops it to ${kilos}, but ${d.lighter} is nearer the weight for ${d.low}s.`, action: 'Want it there next time?', names, keys: [String(d.lighter).match(/\d+(?:\.\d+)?/)?.[0] ?? 'lighter'], way: 'down',
        shapes: [`${saw2} It's coming down to ${kilos}, and I'd go further: ${d.lighter} is where the ${d.low}s are. Shall we?`] }
    }
    // A few kilos off a belt do not turn ones into sixes: the belt comes down, and the easier version is offered beside it.
    if (n.way === 'down' && !n.otherReps && d.swap && (n.w.k === 'body' || n.w.k === 'belt')) {
      const to = n.w.k === 'body' ? "It's just bodyweight next time" : `It's down to ${n.w.words} next time`
      return { noticed: saw, means: `${to}, and an easier version would build the ${n.low}s sooner.`, action: 'Want me to find you one?', names, keys: ['easier', 'version', 'swap'], way: 'down',
        shapes: [`${saw2} ${to}, but an easier version would get you to ${n.low}s sooner. Shall I find one?`] }
    }
    if (n.way === 'down' && !n.otherReps) {
      // A little off a belt is a rep or so, not the whole range: the target is the next rep, not a number he was well short of.
      const best = Math.max(...d.reps)
      if (n.w.k === 'belt' && best + 1 < n.low && d.careful) return null
      if (n.w.k === 'belt' && best + 1 < n.low) return { noticed: saw, means: `It's down to ${n.w.words} next time.`, action: `Go for ${best + 1} on your first set, and build from there.`, names, keys: weightKeys(n), way: 'down',
        shapes: [`${saw2} Next time it's down to ${n.w.words}: ${best + 1} on the first set is the one to get.`] }
      const to = n.w.k === 'body' ? 'just bodyweight' : n.w.k === 'help' ? n.w.words : `down to ${n.w.words}`
      return { noticed: saw, means: `That's too heavy for now.`, action: `It's ${to} next time, so go for ${n.low} on each set.`, names, keys: weightKeys(n), way: 'down',
        shapes: [`${saw2} Next time it's ${to}: get your ${n.low}s there first.`, `${cap(d.lift.on)} asked for ${d.low} a set and it came to ${all}. It's ${to} next time, so aim for ${n.low} a set.`] }
    }
    if (n.way === 'up' || n.otherReps || n.choose) return null
    if (d.lighter !== undefined) {
      if (!said(d.lighter, 40)) return null
      const key = [String(d.lighter).match(/\d+(?:\.\d+)?/)?.[0] ?? 'lighter']
      return { noticed: saw, means: 'A step lighter would put those reps in reach.', action: `Want it at ${d.lighter} next time?`, names, keys: key, way: 'down',
        shapes: [`${saw2} Shall we take it to ${d.lighter} next time, so you can get them?`] }
    }
    if (d.swap) return { noticed: saw, means: 'An easier version of it would let you do the reps and build up.', action: 'Want me to find you one?', names, keys: ['easier', 'version', 'swap'], shapes: [`${saw2} An easier version would do you more good for now. Shall I find one?`] }
    if (d.careful) return null
    const best = Math.max(...d.reps)
    return { noticed: `Every ${d.lift.set} set was under the ${d.low} on your card, with ${best} the best of them.`, action: 'One more rep on your first set is the thing to go after next time.', names, keys: ['more', 'rep', 'first set'], way: 'same',
      shapes: [`${saw2} Next time put it all into the first set: ${best + (d.reps[0] < best ? 0 : 1)} there is the one to get.`] }
  }
  if (n.lighterWeek) return { noticed, action: `${lighter(n)}: keep that one easy and go again after it.`, names, keys: EASY, way: 'down', shapes: lighterToo(n).slice(0, 2).map(x => `${other} ${x}`) }
  if (n.way === 'up' || n.otherReps || n.choose) return null
  const then = weightNext(n)
  if (d.careful) return { noticed, action: `${then}, and there's no need to push it.`, names, keys: weightKeys(n), way: n.way }
  // THE NEXT STEP IS ONE REP ON THAT SET. "Back to 8" only at the weight he has just done 8 with (some set reached it).
  const back = n.way === 'same' && n.low === d.low
  return { noticed, action: back ? `${then}: go one better on that set, on the way back to ${n.low}.` : `${then}: go one better on that set.`, names, keys: weightKeys(n), way: n.way,
    shapes: [`${other} ${then}. One more rep on it is the job${back ? `, then build back to ${n.low}` : ''}.`,
      `${cap(list(d.reps))} on ${d.lift.on} today. ${then}, and that last set is the one to go after: ${d.last + 1} beats it.`] }
}

const allTop: Build<'all_top'> = d => {
  if (!liftOk(d.lift) || !whole(d.sets, 2, 20) || !whole(d.top) || !nextOk(d.next) || d.next.otherReps) return null
  if (d.best && !said(d.best.words, 40)) return null
  const yet = d.best ? { heaviest: 'your heaviest yet', set: 'your best yet', belt: "the most you've added yet", reps: 'your best yet', hold: 'your best yet' }[d.best.k] : ''
  if (d.best && !yet) return null
  // At a weight, or on its own feet: "at 60kg, your heaviest yet".
  const best = !d.best ? '' : d.best.k === 'reps' || d.best.k === 'hold' ? `, ${yet}` : ` at ${d.best.words}, ${yet}`
  const noticed = `Every ${d.lift.set} set ${d.past ? `went past ${d.top}` : `hit ${d.top}`}${best}.`
  const names = liftNames(d.lift)
  const win = [...names, 'set', ...(d.best ? ['best', 'heaviest', 'most'] : [])]
  const all = everySet(d.sets).replace(/sets$/, `${d.lift.set} sets`)
  // WHERE IT HAS COME FROM, when the block has moved it: a fact he has not been told, so it leads its own shape.
  const at = d.w && (d.w.k === 'load' || d.w.k === 'belt') ? d.w.words : null
  const rise = d.since && said(d.since.words, 40) && at && !d.best ? `Up from ${d.since.words} to ${at} on ${d.lift.on} since this block began, and ${d.past ? `past ${d.top}` : d.top} on every set today.` : null
  const openings = [`${d.past ? `Past ${d.top}` : `${d.top}`} on ${all}${best}.`, `You got ${d.past ? `more than ${d.top}` : d.top} on every ${d.lift.set} set${best}.`,
    rise ?? `${cap(count(d.sets))} sets of ${d.lift.on}, ${d.past ? `past ${d.top}` : d.top} on every one${best}.`,
    `That's ${d.past ? `past the top` : 'the top'} of the range on every ${d.lift.set} set${best || (at ? ` at ${at}` : '')}.`,
    ...(rise ? [`${cap(count(d.sets))} sets of ${d.lift.on}, ${d.past ? `past ${d.top}` : d.top} on every one.`] : [])]
  /** `ends[0]` goes with the first form; each other opening takes the next ending. */
  const say = (ends: string[], more: Omit<Parts, 'noticed' | 'action' | 'names' | 'win'>, parts?: { means?: string; action: string }): Parts =>
    ({ noticed, ...(parts?.means ? { means: parts.means } : {}), action: parts?.action ?? ends[0], names, win, ...more, shapes: openings.map((o, i) => `${o} ${ends[(i + 1) % ends.length]}`) })
  const n = d.next
  if (n.lighterWeek && n.lighterSaid) return d.best ? say(EASY_AFTER_THAT, { keys: ['easy'], way: 'down' }) : null
  if (n.lighterWeek) return say([`${lighter(n)}: keep that one easy.`, ...lighterToo(n)], { keys: [...EASY, 'ease'], way: 'down' })
  // Held back on this lift: the card's own number and a comfortable effort, never a harder version or a rep more.
  if (d.careful && (n.offer || n.choose || n.w.k === 'body')) return null
  if (n.offer) return say([`That earns you a harder version. Next time, try ${n.offer} or go for one more rep on each set.`, `You could add ${n.offer} next time, or find one more rep on each set.`], { keys: ['try', 'add', 'rep'], way: 'up' }, { means: 'That earns you a harder version.', action: `Next time, try ${n.offer} or go for one more rep on each set.` })
  if (n.way !== 'up' && !(n.w.k === 'body' && n.high > d.top)) return null
  if (n.w.k === 'body' && n.high > d.top) return say([`Next time, aim for ${n.high} on every set.`, `So ${n.high} is the one to go for next time.`, `Go after ${n.high} next time.`], { keys: [String(n.high)], way: 'up' })
  const then = weightNext(n)
  const kilos = !n.choose && (n.w.k === 'load' || n.w.k === 'belt') ? n.w.words : null
  if (d.careful && d.effortKnown) return kilos ? say([`${then}: keep the effort comfortable.`, `Next time it's ${kilos}, and keep the effort comfortable.`], { keys: weightKeys(n), way: 'up' }) : null
  if (d.effortKnown || n.choose) return say(kilos ? [`${then}.`, `That earns you ${kilos} next time.`, `Next time it's ${kilos}.`, `${cap(kilos)} is next, and ${n.low} a set there is a good start.`, `So it's up to ${kilos} next time.`]
    : n.choose ? [`${then}.`, `So it's your pick next time: ${n.choose[0]} or ${n.choose[1]}.`] : [`${then}.`], { keys: weightKeys(n), way: 'up' })
  // Not answered yet, and "Too hard" would hold it: so it is said as the condition it is.
  return say([`If the last one felt comfortable, ${low1(then)}. How did it feel?`, ...(kilos ? [`It's ${kilos} next time if that last one felt comfortable. How did it feel?`, `${cap(kilos)} is next, unless the last one felt too hard. How did it feel?`, `Comfortable means ${kilos} next time, so how did the last one feel?`] : [])],
    { keys: ['feel', 'felt'], way: 'up' }, { means: `If the last one felt comfortable, ${low1(then)}.`, action: 'How did it feel?' })
}

/** "82.5kg for 8 on bench" / "14 reps in one set of push-ups". */
function bestWords(on: string, words: string, n?: number, unit?: 'reps' | 'seconds' | 'metres'): string {
  return `${bestSet(words, n, unit)} on ${on}`
}
const bestSet = (words: string, n?: number, unit?: 'reps' | 'seconds' | 'metres') => (whole(n) ? `${words} for ${n}${unit === 'seconds' ? ' seconds' : unit === 'metres' ? ' metres' : ''}` : words)

const newBest: Build<'new_best'> = d => {
  if (!liftOk(d.lift) || !d.best || !said(d.best.words, 40) || (d.asked !== undefined && !said(d.asked, 40))) return null
  const { k, words, count: n, unit } = d.best
  const yet = { heaviest: 'your heaviest yet', set: 'your best set yet', belt: "the most you've added yet", reps: 'your best yet', hold: 'your longest yet' }[k]
  if (typeof yet !== 'string') return null
  const what = k === 'reps' ? `${words} in one set` : k === 'hold' ? words : bestSet(words, n, unit)
  const names = liftNames(d.lift), win = [...names, 'best', 'heaviest', 'most', 'longest']
  // He went past what the card asked: that is the news in it.
  const noticed = d.asked ? `Your card asked for ${d.asked} on ${d.lift.on} and you did ${what}, ${yet}.` : `${what} on ${d.lift.on} is ${yet}.`
  const others = d.asked ? [`${what} on ${d.lift.on}, over the ${d.asked} your card asked for, is ${yet}.`, `The card said ${d.asked} on ${d.lift.on}. You did ${what}, and that's ${yet}.`]
    : [`You've got a new best on ${d.lift.on}: ${what}.`, `That's ${what} on ${d.lift.on}, ${yet}.`, `New best on ${d.lift.on} today: ${what}.`]
  const say = (ends: string[], more: Omit<Parts, 'noticed' | 'action' | 'names' | 'win'>): Parts => ({ noticed, action: ends[0], names, win, ...more, shapes: others.map((o, i) => `${o} ${ends[(i + 1) % ends.length]}`) })
  // A workout of his own holds no next card: the number itself is the thing to go after.
  if (d.own && d.careful) return null
  if (d.own) return say(["That's the number to beat when you do it again."], { keys: ['beat', 'next'] })
  if (!nextOk(d.next)) return null
  const next = d.next, kilos = next.w.k === 'load' || next.w.k === 'belt' ? next.w.words : null
  if (next.lighterWeek && next.lighterSaid) return say(EASY_AFTER_THAT, { keys: ['easy'], way: 'down' })
  if (next.lighterWeek) return say([`${lighter(next)}: keep that one easy.`, ...lighterToo(next)], { keys: [...EASY, 'ease'], way: 'down' })
  if (d.careful) return kilos && !next.choose ? say([`Next time it's ${kilos}: keep the effort comfortable.`, `It's ${kilos} next time, and keep the effort comfortable.`], { keys: weightKeys(next), way: next.way }) : null
  if (next.choose || next.way === 'up') return say([`${weightNext(next)}.`, ...(kilos && !next.choose ? [`Next time it's ${kilos}.`, `It goes to ${kilos} next time.`] : [])], { keys: weightKeys(next), way: 'up' })
  // The best was one set, so every set at the top is not what follows from it: the card's own range is.
  const goal = `go for ${range(next.low, next.high)} on every set`, keys = ['go for', 'every', String(next.low), String(next.high)]
  if (kilos) return say([`Next time it's ${kilos}${next.way === 'same' ? ' again' : ''}: ${goal}.`, `${next.way === 'same' ? `You keep the ${kilos}` : `It's ${kilos}`} next time, so ${goal}.`], { keys, way: next.way })
  return say([`Next time, ${goal}.`], { keys, way: next.way })
}

/** "8, 8 and 7 at 80kg on bench", or the top set of a session that climbed; `short` leaves the lift to the rest of the message, and `weightSaid` the weight. */
function lastTime(l: LastSaid, lift: LiftSaid, short = false, weightSaid = false): string | null {
  if (!weightOk(l.w) || !Array.isArray(l.reps) || l.reps.length === 0 || l.reps.length > 12 || !l.reps.every(r => whole(r, 0, 200))) return null
  const when = { last: 'Last time', testing: 'In your testing week', before_deload: 'Before your lighter week', these_reps: 'Last time at these reps' }[l.when]
  if (typeof when !== 'string') return null
  if (l.top) return said(l.top.words, 40) && whole(l.top.reps) ? `${when} your top ${short ? '' : `${lift.set} `}set was ${l.top.words} for ${l.top.reps}.` : null
  const alike = l.reps.length > 1 && l.reps.every(r => r === l.reps[0])
  const at = !weightSaid && (l.w.k === 'load' || l.w.k === 'belt') ? ` at ${l.w.words}` : ''
  return alike ? `${when} you got ${l.reps[0]} on ${everySet(l.reps.length).replace(/sets$/, `${short ? '' : `${lift.set} `}sets`)}${at}.` : `${when} you got ${list(l.reps)}${at}${short ? '' : ` on ${lift.on}`}.`
}

/** This many reps under the top of the range, the range is where they are going, not what to ask for this time. */
const FAR_OFF = 4

const beforeSession: Build<'before_session'> = (d, f, ctx) => {
  if (!said(d.session) || !liftOk(d.lift) || !whole(d.sets, 1, 12) || !nextOk(d.next) || !d.last) return null
  const today = f.forDate === ctx.today
  if (!today && f.forDate !== dayAfter(ctx.today, 1)) return null
  const last = lastTime(d.last, d.lift), lastShort = lastTime(d.last, d.lift, true, d.last.w.words === d.next.w.words)
  if (!last || !lastShort) return null
  const n = d.next, on = d.lift.on, w = n.w.words
  const day = today ? 'today' : 'tomorrow', head = `${d.session} ${day}`, dayS = `${cap(day)}'s ${d.session}`
  const names = [...liftNames(d.lift), d.session]
  const weighed = n.w.k === 'load' || n.w.k === 'belt' || n.w.k === 'help'
  const a = range(n.low, n.high), aReps = `${a} reps`
  /** Last time's weight, where it was one weight and in kilos: the number this one is set against. */
  const from = !d.last.top && (d.last.w.k === 'load' || d.last.w.k === 'belt') ? d.last.w.words : null
  const since = d.since && said(d.since.words, 40) && from ? d.since.words : null
  const then = { last: 'last time', testing: 'in your testing week', before_deload: 'before your lighter week', these_reps: 'last time at these reps' }[d.last.when]
  const parts = (action: string, keys: string[], way: Parts['way'], shapes: (string | null | false)[]): Parts =>
    ({ noticed: `${head}.`, means: last, action, names, keys, way, shapes: shapes.filter((x): x is string => !!x) })

  if (n.lighterWeek) {
    if (!weighed) return null
    const down = n.way === 'down' && d.last.w.k === n.w.k && !!from
    if (!down) return { noticed: `${head}, and it's your lighter week.`, means: last, action: `It's ${w} this time: keep it easy.`, names, keys: EASY, way: 'down' }
    return { noticed: `${head}, and it's your lighter week.`, action: `It's ${w} on ${on}, down from ${from}: keep it easy, that's the point of it.`, names, keys: EASY, way: 'down',
      shapes: [...(since ? [`You took ${on} from ${since} to ${from} this block. This week is lighter so that work can sink in: ${w} ${day}, nice and easy.`] : []),
        `Your lighter week starts with ${d.session} ${day}: ${w} on ${on} in place of ${from}. Finish feeling you could have done more.`,
        `${w} on ${on} ${day}, after ${from} last time. It's the lighter week, so every set is meant to feel easy.`,
        `Easy one ${day}. ${d.session} has ${on} at ${w}, not ${from}: this is the week you recover for the next block.`,
        `No chasing numbers in ${day}'s ${d.session}. It's the lighter week: ${w} on ${on}, down from ${from}.`] }
  }
  // Pregnant, or held back on this lift: the card's number and its own "comfortable", nothing to beat, and nothing about a set that came in short.
  if (d.gentle) {
    const ask = weighed ? `It's ${w} this time: ${a} a set, and keep the effort comfortable.` : `${cap(on)}: do ${a} a set, and keep the effort comfortable.`
    const well = d.last.reps.every(r => r >= n.low)
    return { ...parts(ask, ['comfortable'], n.way, [weighed && `${w} on ${on} ${day}, ${aReps} a set. Keep every set comfortable.`, `${dayS} has ${on} in it${weighed ? `, at ${w}` : ''}. Do ${a} a set and keep the effort comfortable.`]), ...(well ? {} : { means: undefined, ...(weighed ? { action: `It's ${w} on ${on} this time: ${a} a set, and keep the effort comfortable.` } : {}) }) }
  }
  if (n.offer) return parts(`Try ${n.offer} this time, or go for one more rep on each set.`, ['try', 'add', 'rep'], 'up', [`${last} That's enough to add ${n.offer} ${day} if you want it, or go for one more rep on each set.`])
  if (n.choose) return parts(`That looked easy, so pick your step: ${n.choose[0]} or ${n.choose[1]}.`, ['pick', 'choose', 'step'], 'up', [
    `${last} That looked easy, so ${day} you pick your step: ${n.choose[0]} or ${n.choose[1]}.`,
    `You've got a choice on ${on} ${day}: ${n.choose[0]} or ${n.choose[1]}. ${lastShort} Pick the step you fancy.`])
  if (n.newBlock) {
    const keys = ['block', 'start', String(n.low), String(n.high)], ask = weighed ? `${w}, ${aReps} a set` : `${aReps} a set`
    if (n.blockSaid) return parts(`This block it's ${ask}.`, keys, undefined, [
      weighed && `${w} on ${on} ${day}, ${aReps} a set for this block. ${lastShort}`,
      `${last} ${dayS} asks for ${weighed ? `${w} and ${aReps}` : aReps} a set in this block.`,
      weighed && `First ${on} of the block ${day}: ${w} for ${aReps} a set. ${lastShort}`])
    return { ...parts(`This one ${weighed ? 'starts at' : 'asks for'} ${ask}.`, keys, undefined, [
      `${last} ${d.session} ${day} opens a new block: ${ask}.`,
      weighed && `A new block starts ${day} with ${d.session}: ${w} on ${on}, ${aReps} a set. ${lastShort}`,
      weighed && n.way === 'up' && from ? `New block ${day}, new numbers. ${cap(on)} ${/s$/.test(on) ? 'go' : 'goes'} to ${w} for ${aReps} a set, from ${from} ${then}.` : null]), noticed: `${head}, the first of a new block.` }
  }
  // LAST TIME'S LAST SET WAS A LONG WAY UNDER: one more rep on that set, as the message after it said. The weight is the card's.
  if (d.far && n.way !== 'up') {
    const { got, fell, restWant, proven } = d.far
    if (!whole(got, 1, 99) || (restWant !== undefined && !whole(restWant, 30, 600))) return null
    const set = `final ${d.lift.set} set`, at = from ? ` at ${from}` : ''
    const keys = ['one better', 'more', 'rest', 'beat', 'a rep', 'one rep']
    const weight = !weighed ? '' : n.way === 'same' ? `Same ${w} ${day}` : `It's ${w} ${day}`
    if (restWant !== undefined) return { noticed: `${head}.`, means: `Last time your ${set} fell to ${got}${at}, after a short rest.`, action: `Take the full ${restWords(restWant)} before it this time and go one better.`, names, keys, way: n.way,
      shapes: [`Your ${set} fell to ${got}${at} last time, after a short rest. In ${day}'s ${d.session}, take the full ${restWords(restWant)} before it and go one better.`] }
    const back = proven && n.way === 'same' ? ` and you're on the way back to ${n.low}` : ''
    const act = `beat that by a rep${back}.`
    return { noticed: `${head}.`, means: `Last time your ${set} ${fell ? 'fell to' : 'was'} ${got}${at}.`, action: weight ? `${weight}: ${act}` : cap(act), names, keys, way: n.way,
      shapes: [`Your ${set} was ${got}${at} last time. ${weight || `${d.session} is ${day}`}: add one rep to that set${back ? `, on the way back to ${n.low}` : ''}.`] }
  }
  const every = everySet(d.sets)
  if (n.w.k === 'help') return parts(`It's ${w} this time: aim for ${n.high} on ${every}.`, ['aim', String(n.high)], n.way, [`${last} ${dayS} gives you ${w}: aim for ${n.high} on ${every}.`])
  const top = Math.max(...d.last.reps), bottom = Math.min(...d.last.reps)
  if (n.way === 'same' && n.high <= bottom) return parts(`${weighed ? `Same ${w} this time: match` : 'Match'} those and leave it there.`, ['match', 'same'], 'same', [`${last} The same again ${day} will do: match it and leave it there.`])
  if (n.way === 'same' && n.high - top >= FAR_OFF) return parts('See if you can beat one of those.', ['beat', 'more'], 'same', [
    `${last} See if you can beat one of those in ${day}'s ${d.session}.`, `${dayS}: one more rep on your first ${d.lift.set} set is the target. ${last}`])
  if (n.way === 'same') {
    const lead = weighed ? `${w} on ${on} again ${day}` : `${cap(on)} ${day}`
    // One set behind the others is worth naming: it is the whole of what is left to do.
    const behind = d.last.reps.filter(r => r < n.high), oneBehind = behind.length === 1 && d.last.reps.length > 2 && d.last.when === 'last'
    if (n.promise) {
      const go = whole(d.toGo, 1, 6) ? d.toGo : null
      return parts(`Get ${n.high} on ${every} and the weight goes up.`, ['get', 'every', String(n.high)], 'up', [
        `${lead}: get ${n.high} on ${every} and the weight goes up. ${lastShort}`,
        go ? `${last} That's ${few(go)} off going up, so go and find ${go === 1 ? 'it' : 'them'} ${day}: ${n.high} on ${every}.` : `${last} In ${day}'s ${d.session}, get ${n.high} on ${every} and the weight goes up.`,
        oneBehind && `One set is holding ${on} back: you got ${list(d.last.reps)}${from ? ` at ${from}` : ''}. Bring that ${behind[0]} up to ${n.high} ${day} and the weight goes up.`,
        go !== null && `${cap(few(go))} to go on ${on} before the weight moves. It was ${list(d.last.reps)} last time${from ? ` at ${from}` : ''}, so ${day} get ${n.high} on ${every}.`,
        since && `Up from ${since} to ${from} on ${on} since this block began. Get ${n.high} on ${every} ${day} and it goes up again.`])
    }
    return parts(`${weighed ? `Same ${w}: aim` : 'Aim'} for ${n.high} on ${every}.`, ['aim', 'every', String(n.high)], 'same', [
      `${lead}: aim for ${n.high} on ${every}. ${lastShort}`, `${last} In ${day}'s ${d.session}, aim for ${n.high} on ${every}.`,
      oneBehind && `You got ${list(d.last.reps)} on ${on} last time. The ${behind[0]} is the one to bring up ${day}: aim for ${n.high} on ${every}.`,
      since && `Up from ${since} to ${from} on ${on} since this block began. It stays there ${day}: aim for ${n.high} on ${every}.`])
  }
  if (n.way === 'up') return weighed
    ? parts(`It ${n.climbs ? 'builds' : 'goes'} up to ${w} this time: go for ${a} a set.`, ['go', w, 'up'], 'up', [
      !n.climbs && `${w} on ${on} ${day}: go for ${a} a set. ${lastShort}`,
      `${last} ${dayS} ${n.climbs ? 'builds' : 'takes it'} up to ${w}: go for ${a} a set.`,
      !n.climbs && since && `Up from ${since} to ${from} on ${on} since this block began, and it's ${w} ${day}. ${cap(range(n.low, n.high))} reps a set is what you want.`,
      !n.climbs && `The step up to ${w} on ${on} is ${day}. Get ${n.low} on every set and you've got it${n.high > n.low && n.high - n.low <= WIDE ? `; the ${n.high}s can come later` : ''}.`,
      !n.climbs && from ? `${head}, and the weight goes up on ${on}: ${w}, from ${from} ${then}. Look for ${a} a set.` : null,
      !n.climbs && `You've earned ${w} on ${on} ${day}. ${lastShort} ${n.low} a set at the new weight is a good start.`])
    : parts(`No help this time: go for ${a} a set.`, ['go', 'no help'], 'up', [`${dayS} is your first go at ${on} with no help. ${n.low} a set is a good start.`])
  return parts(weighed ? `It's ${w} this time, a step down: aim for ${n.low} on every set.` : `Just bodyweight this time: aim for ${n.low} on every set.`, ['aim', 'every', String(n.low)], 'down', [
    weighed && `${w} on ${on} ${day}, a step down: aim for ${n.low} on every set. ${lastShort}`,
    weighed && `${last} A step down to ${w} ${day} gets those reps back: aim for ${n.low} on every set.`])
}

const runAhead: Build<'run_ahead'> = (d, f, ctx) => {
  const today = f.forDate === ctx.today
  if (!said(d.session) || (!today && f.forDate !== dayAfter(ctx.today, 1))) return null
  const day = today ? 'today' : 'tomorrow', names = [d.session, 'run', 'runs', 'running']
  if ('stretch' in d) {
    const { rounds, run, walk } = d.stretch
    if (!whole(rounds, 1, 30) || !said(run, 20) || !said(walk, 20) || !said(d.was, 20)) return null
    return { noticed: `${d.session} ${day}: ${rounds} rounds of ${run} running and ${walk} walking.`, means: d.ran ? `Last week you ran ${d.was} at a time.` : `On your plan that's a step up from ${d.was} at a time.`, action: 'Keep it slow enough to talk.', names, keys: ['talk', 'slow'],
      shapes: [`${d.ran ? `Your running stretches go to ${run} ${day}, from ${d.was} last week.` : `Your plan's running stretches go to ${run} ${day}, up from ${d.was}.`} ${cap(count(rounds))} rounds, ${walk} walking between, slow enough to talk.`] }
  }
  // The run with no walking in it, after weeks of walk-runs: the one thing about it he has been working towards.
  if ('first' in d) {
    if (!whole(d.minutes, 1, 400) || !said(d.was, 20)) return null
    return { noticed: `${d.session} ${day} is your plan's first with no walking: ${d.minutes} minutes straight.`, means: d.ran ? `Last week you ran ${d.was} at a time.` : `On your plan that's a step up from ${d.was} at a time.`, action: 'Start slower than you think and keep it slow enough to talk.', names, keys: ['talk', 'slow'],
      shapes: [`No walk breaks ${day}, the first time your plan has had none: ${d.minutes} minutes of running${d.ran ? `, from ${d.was} at a time last week` : ''}. Start slow and stay slow enough to talk.`] }
  }
  if (!whole(d.minutes, 1, 400) || !whole(d.longest, 1, 400) || !['easy', 'steady', 'hard'].includes(d.effort)) return null
  if (d.taper) return { noticed: `${d.session} ${day} is ${d.minutes} minutes.`, means: 'It is shorter on purpose, with your race close.', action: 'Leave it feeling fresh.', names, keys: ['fresh', 'easy'] }
  if (d.effort === 'easy') {
    if (d.minutes <= d.longest) return null
    return { noticed: `${d.session} ${day}: ${d.minutes} minutes, and your longest in the last month is ${d.longest}.`, action: 'Keep it slow enough to talk the whole way.', names, keys: ['talk', 'slow', 'easy'],
      shapes: [`${d.minutes} minutes ${day} would be your longest run in a month, past the ${d.longest} you've done. Start slow and stay slow enough to talk.`] }
  }
  return { noticed: `${d.session} ${day}, ${d.minutes} minutes: this is the harder one of the week.`, action: `Keep the easy parts easy, so the ${d.effort} part is where the work goes.`, names, keys: ['easy'],
    shapes: [`The harder run of your week is ${day}: ${d.session}, ${d.minutes} minutes. Hold back in the easy parts and put the work into the ${d.effort} one.`] }
}

const runDone: Build<'run_done'> = d => {
  if (!whole(d.minutes, 1, 400) || !whole(d.longest, 1, 400) || d.minutes <= d.longest) return null
  const names = ['run', 'running'], win = ['run', 'longest', 'minutes']
  const n = d.next && whole(d.next.minutes, 1, 400) && said(d.next.on, 10) ? d.next : null
  if (!n) return null
  const next = `${n.on}'s is ${n.minutes} minutes${n.easy ? ', and easy is right for it' : ''}.`
  return { noticed: `${d.minutes} minutes is your longest run in the last month, past ${d.longest}.`, action: next, names, keys: [String(n.minutes), n.on], win,
    shapes: [`Your longest run in a month: ${d.minutes} minutes, up from ${d.longest}. ${next}`] }
}

const planDone: Build<'plan_done'> = d => {
  if (!whole(d.weeks, 1, 60)) return null
  const next = { means: 'The next one starts with a week that finds your weights again.', action: 'Shall I set it up?', names: ['plan', 'weeks'], keys: ['next', 'new', 'set it up', 'start'] }
  if (d.finished !== true) return { noticed: `Your ${d.weeks}-week plan has come to its end.`, ...next }
  const lift = liftOk(d.lift) && said(d.was, 40) && said(d.now, 40) ? d.lift : null
  return { noticed: `That's all ${d.weeks} weeks of your plan done${lift ? `, with ${lift.on} going from ${d.was} to ${d.now}` : ''}.`, ...next, win: ['plan', 'weeks', ...(lift ? liftNames(lift) : [])] }
}

/** What "Too easy" will do, as stall-words.ts says it (held equal by test:coach-says). */
function easyThen(move: StuckSaid['easy']): string {
  if (move === 'hold') return 'the next session stays at this weight, since from 28 weeks your weights hold'
  if (move === 'step') return 'the next session goes up one step'
  if (move === 'reps_first') return 'the next session adds reps first, since one step is a big jump at this weight'
  return 'the next session starts about 10% heavier to find your real weight'
}

const stuckOk = (s: unknown): s is StuckSaid => { const v = s as StuckSaid | null; return !!v && liftOk(v.lift) && said(v.weight, 40) && whole(v.sessions, 3, 99) }

const stuckLift: Build<'stuck_lift'> = d => {
  if (!stuckOk(d)) return null
  const noticed = `You've been at ${d.weight} on ${d.lift.on} for ${count(d.sessions)} sessions.`
  const names = liftNames(d.lift)
  const long = `${cap(count(d.sessions))} sessions at ${d.weight} on ${d.lift.on} now.`
  if (d.option === 'step_down' && said(d.lighter, 40)) return { noticed, means: `Dropping to ${d.lighter} for a session or two lets you build the reps back before going again.`, action: `Want it at ${d.lighter}?`, names, keys: [String(d.lighter).match(/\d+(?:\.\d+)?/)?.[0] ?? 'drop'], way: 'down',
    shapes: [`${long} A session or two at ${d.lighter} would get the reps moving again. Shall we do that?`] }
  if (d.option === 'add_a_rep' || d.option === 'step_down') return { noticed, means: whole(d.repsTop) ? `The weight goes up once every set reaches ${d.repsTop} reps.` : 'More reps at the same weight is progress, and the weight follows.', action: 'Can you find one more rep on each set next time?', names, keys: ['rep'], way: 'up',
    shapes: [`${long} ${whole(d.repsTop) ? `It takes ${d.repsTop} reps on every set to move it.` : 'Reps are what move it.'} Is there one more rep in each set next time?`] }
  return { noticed, means: `If it's felt easy, tell me and ${easyThen(d.easy)}.`, action: 'How has it felt?', names, keys: ['felt', 'feel'], way: d.easy === 'hold' ? 'same' : 'up',
    shapes: [`${long} If that's felt easy, say so and ${easyThen(d.easy)}. How has it felt?`] }
}

const week: Build<'week'> = (d, f, ctx) => {
  if (!said(d.monday, 10) || ctx.today < d.monday || ctx.today > dayAfter(d.monday, 6) || !whole(d.done, 0, 14) || !whole(d.planned, 1, 14) || !Array.isArray(d.bests)) return null
  const bests = d.bests.slice(0, 2)
  if (!bests.every(b => said(b.on) && said(b.words, 40)) || !d.act) return null
  // Never a bare "2 of 4": the week on plan, or a best.
  if (!d.onPlan && bests.length === 0) return null
  const sessions = d.done >= d.planned ? `${d.planned === 1 ? 'Your one session' : d.planned === 2 ? 'Both sessions' : `All ${count(d.planned)} sessions`} done this week` : `${cap(count(d.done))} of ${count(d.planned)} sessions done this week`
  const best = bests.map(b => bestWords(b.on, b.words, b.count, b.unit)).join(' and ')
  const news = bests.length ? `${bests.length > 1 ? 'new bests' : 'a new best'}: ${best}` : ''
  const noticed = d.onPlan && news ? `${sessions}, with ${news}.` : d.onPlan ? `${sessions}.` : `${cap(news.replace(':', ' this week:'))}.`
  const other = d.onPlan && news ? `${cap(news.replace(':', ' this week:'))}. ${sessions.replace(' done this week', ' done')} too.` : d.onPlan ? `${sessions.replace(' done this week', ' in the bag')}.` : `${cap(best)} was your best of the week.`
  const win = [...bests.map(b => b.on), ...(bests.length ? ['best'] : []), ...(d.onPlan ? ['week', 'session'] : [])]
  if (d.act.k === 'near') {
    const { lift, reps: gap, goal } = d.act
    if (!liftOk(lift) || !whole(gap, 1, 20) || !whole(goal)) return null
    return { noticed, means: `You're ${few(gap)} off going up on ${lift.on}.`, action: `Get ${goal} on every set next time.`, names: [...liftNames(lift), 'week', 'session'], keys: [String(goal), 'rep'], way: 'up', win,
      shapes: [`${noticed} The one to go after next is ${lift.on}: ${few(gap)} off going up, so get ${goal} on every set.`,
        `${other} Next week, look at ${lift.on}: ${goal} on every set and the weight goes up, and you're ${few(gap)} away.`,
        `${other} ${cap(few(gap))} more on ${lift.on} and the weight moves, so go for ${goal} on every set.`] }
  }
  const s = d.act.stuck
  const parts = stuckOk(s) ? stuckLift(s, f, ctx) : null
  if (!parts) return null
  const action = parts.action === `Want it at ${s.lighter}?` ? `Want it at ${s.lighter} next week to build the reps back?` : parts.action
  return { ...parts, noticed, means: `You've been at ${s.weight} on ${s.lift.on} for ${count(s.sessions)} sessions, though.`, action, names: [...parts.names, 'week', 'session'], win, shapes: undefined }
}

const blockDone: Build<'block_done'> = (d, _f, ctx) => {
  if (!said(d.from, 10) || !said(d.until, 10) || ctx.today < dayAfter(d.from, -2) || ctx.today > d.until || !liftOk(d.lift)) return null
  if (!d.was || !d.now || !d.next || !said(d.was.words, 40) || !said(d.now.words, 40) || !said(d.next.words, 40)) return null
  if (d.next.lift !== undefined && !liftOk(d.next.lift)) return null
  if (![d.was.reps, d.now.reps, d.next.low, d.next.high].every(n => whole(n))) return null
  const up = d.was.words !== d.now.words
  // From the weekend before it: the lighter week is where a block ends, so its loading weeks are all in.
  const ahead = ctx.today < d.from
  const from = up ? `${d.was.words} to ${d.now.words}` : `${d.was.reps} to ${reps(d.now.reps)} at ${d.now.words}`
  const noticed = `${ahead ? 'This block took you' : 'Over the last block you went'} from ${from} on ${d.lift.on}.`
  const a = `${range(d.next.low, d.next.high)} reps a set`, starts = ahead ? ` on ${weekday(d.from)}` : ''
  const what = d.next.lift ? d.next.lift.on : d.lift.on, about = d.next.about ? `building up to about ${d.next.words}` : `starting at ${d.next.words}`
  return { noticed, means: `The new one ${ahead ? `starts on ${weekday(d.from)} and ` : ''}${d.next.lift ? `moves you to ${d.next.lift.on}, ` : 'asks for '}${a}.`, action: `${d.next.about ? 'Build up to about' : 'Start it at'} ${d.next.words}.`,
    names: [...liftNames(d.lift), ...(d.next.lift ? liftNames(d.next.lift) : []), 'block'], keys: [d.next.words.match(/\d+(?:\.\d+)?/)?.[0] ?? 'start'], win: [...liftNames(d.lift), 'block'],
    shapes: [`${cap(d.lift.on)}: ${from} in one block. The next begins${starts} with ${d.next.lift ? `${what}, ` : ''}${a}, ${about}.`,
      `That block did its job on ${d.lift.on}, ${from}. Next up${starts ? ` ${starts.trim()}` : ''}: ${d.next.lift ? `${what} for ` : ''}${a}, ${about}.`,
      `A new block${ahead ? ` starts${starts}` : ' is under way'}: ${what} for ${a}, ${about}. The last one took ${d.lift.on} from ${from}.`] }
}

const classClash: Build<'class_clash'> = (d, f, ctx) => {
  if (!said(d.activity, 40) || !liftOk(d.lift) || (d.when !== 'day_before' && d.when !== 'same_day')) return null
  const today = f.forDate === ctx.today
  if (!today && f.forDate !== dayAfter(ctx.today, 1)) return null
  const names = [d.activity, ...liftNames(d.lift)]
  const a = cap(d.activity)
  if (today) return d.when === 'same_day'
    ? { noticed: `${a} and ${d.lift.on} land on the same day today.`, means: 'Lift first, while your legs are fresh.', action: `Want me to trim the extras and keep the ${d.lift.on} as planned?`, names, keys: ['trim', 'extras'] }
    : { noticed: `${a} yesterday and ${d.lift.on} today, so your legs may be tired.`, action: `Want me to trim the extras and keep the ${d.lift.on} as planned?`, names, keys: ['trim', 'extras'] }
  // The evening before, nothing can be changed with a tap (trimming is for the day itself), so it is a plain heads-up.
  return d.when === 'same_day'
    ? { noticed: `${a} and ${d.lift.on} land on the same day tomorrow.`, action: "Lift first if you can, and drop the extras if you're flat.", names, keys: ['first', 'extras'] }
    : { noticed: `${a} today and ${d.lift.on} tomorrow, so your legs may be tired.`, action: `Keep the ${d.lift.on} and drop the extras if you're flat.`, names, keys: ['keep', 'extras'],
      shapes: [`Tomorrow's ${d.lift.on} come${/s$/.test(d.lift.on) ? '' : 's'} the day after ${d.activity}. If your legs are flat, do the ${d.lift.on} and leave the extras.`] }
}

const BUILD: { [K in keyof FactData]: Build<K> } = {
  short_nights: (d, f, ctx) => {
    if (!whole(d.nights, 2, 30) || f.forDate !== ctx.today || (d.lift && !liftOk(d.lift))) return null
    return { noticed: `${cap(count(d.nights))} short nights in a row, so today may feel harder than usual.`, action: `Keep the ${d.lift ? d.lift.on : 'main lift'} and drop the extras if you're flat. Want the shortest version?`, names: ['night', 'nights', 'sleep', 'slept'], keys: ['extras', 'short', 'shorter', 'shortest', 'lighter', 'easier'],
      shapes: [`You've had ${count(d.nights)} short nights running. If today feels heavy, do the ${d.lift ? d.lift.on : 'main lift'} and call it there. Shall I cut it down to that?`] }
  },
  raised_rhr: (d, f, ctx) => {
    if (!whole(d.above, 1, 60) || !whole(d.usual, 25, 120) || !whole(d.mornings, 3, 30) || f.forDate !== ctx.today || (d.lift && !liftOk(d.lift))) return null
    return { noticed: `Your resting heart rate has been about ${d.above} above your usual ${d.usual} for ${count(d.mornings)} mornings.`, action: `Want the shortest version today, with the ${d.lift ? d.lift.on : 'main lift'} kept?`, names: ['heart rate'], keys: ['short', 'shorter', 'shortest', 'lighter', 'easier'],
      shapes: [`${cap(count(d.mornings))} mornings with your resting heart rate about ${d.above} over your usual ${d.usual}. A shorter session today would be the easy call. Shall I cut it down?`] }
  },
  class_clash: classClash,
  too_hard: d => {
    const names = ['hard', 'rough'], keys = ['lighter', 'easier']
    if (d.from === 'sessions') {
      const noticed = whole(d.rough, 0, 3) ? (d.rough >= 2 ? `${d.rough === 3 ? 'Your last three sessions have all' : 'Two of your last three sessions have'} felt rough.` : 'Your last three sessions have all felt hard.') : null
      return noticed ? { noticed, action: 'Want the next session lighter so you recover?', names, keys, way: 'down', shapes: [`${noticed} A lighter one next would let you catch up. Shall I set that?`] } : null
    }
    // Named, and from two sessions or more: one hard evening is not a pattern.
    if (d.from !== 'lifts' || !whole(d.times, 3, 60) || !whole(d.sessions, 2, 7) || !Array.isArray(d.lifts) || d.lifts.length === 0 || !d.lifts.every(l => said(l))) return null
    const what = d.more ? `${d.lifts.join(', ')} and more` : list(d.lifts)
    return { noticed: `You've marked ${what} too hard in ${count(d.sessions)} sessions this last week.`, action: 'Want the next session lighter so you recover?', names: [...names, ...d.lifts], keys, way: 'down',
      shapes: [`${cap(what)}: all marked too hard inside a week. Shall I make the next session a lighter one?`,
        `That's ${count(d.times)} times "too hard" in a week, on ${what}. A lighter session next would help you recover. Shall I set one up?`] }
  },
  short_set: shortSet,
  easy_ran_hard: d => (said(d.line, 200) ? { noticed: d.line, action: 'Want the next one slower, or was that on purpose?', names: ['easy'], keys: ['slower', 'easier'] } : null),
  stuck_lift: stuckLift,
  not_logged: (d, f, ctx) => {
    const today = f.forDate === ctx.today
    if (!f.forDate || (!today && f.forDate !== dayAfter(ctx.today, -1)) || (d.session != null && !said(d.session))) return null
    const name = d.session || 'session', whose = today ? "today's" : `${weekday(f.forDate)}'s`
    // The weights follow what he lifts; a walk or a run moves none.
    const then = d.weights ? 'tell me and your next weights follow' : "tell me and I'll log it"
    return { noticed: `${cap(whose)} ${name} isn't logged${today ? ' yet' : ''}.`, means: `If you did it, ${then}.`, action: 'If not, shall we move it?', names: [name, 'session'], keys: ['move'],
      shapes: [`I've got nothing down for ${whose} ${name}${today ? ' yet' : ''}. If it's done, ${then}. Or shall we move it?`, `${cap(whose)} ${name} is still open. Did you do it, or shall we move it?`] }
  },
  new_best: newBest,
  all_top: allTop,
  before_session: beforeSession,
  run_ahead: runAhead, run_done: runDone, plan_done: planDone,
  week,
  block_done: blockDone,
  protein_low: d => {
    const noticed = 'Protein has come in under your target on the last three days you logged.', other = 'Three logged days running, protein has landed under your target.', names = ['protein']
    return d.noSnack ? { noticed, means: 'One bigger protein portion a day is an easy way to close the gap.', action: "Make it tonight's dinner.", names, keys: ['bigger', 'dinner', 'portion', 'tonight'], shapes: [`${other} A bigger protein portion at dinner tonight is the easy fix.`] }
      : { noticed, means: 'A protein snack in the evening is an easy way to close the gap.', action: 'Want one added to your day?', names, keys: ['snack', 'evening', 'add'], shapes: [`${other} A protein snack in the evening would cover it. Shall I add one?`] }
  },
}

/** The comeback, once in a lapse; somebody who comes and goes gets several in a month, so it has ways of being said, like a fact has. */
const COMEBACKS = [
  'How about a ten-minute walk today? Small still counts, and your plan is ready when you are.',
  'Got ten minutes today? A short walk is a good way back in, and your plan will be here when you want it.',
  'Fancy something small today? Ten easy minutes of walking is plenty to start with.',
  "If today's a busy one, ten minutes of walking still counts. Pick your plan back up whenever it suits you.",
  "A ten-minute walk would do nicely today. Your plan can wait until you're ready for it.",
]

/** The messages that are not about a fact in the log (his 13 Nov lapse, 9 Nov birthday, 8 Oct welcome back). */
const FIXED: Record<string, (f: SaidFinding) => string | null> = {
  comeback: f => COMEBACKS[f.shape ?? 0] ?? null,
  door_open: () => "No pressure at all. Whenever you want to pick things back up, I'm here, and we'll start gently.",
  ask_time: () => "When do you usually train? I'll time my messages around it.",
  birthday: () => "Happy birthday! Hope it's a good one.",
  welcome_back: f => {
    const days = f.data?.days
    if (!whole(days, 1, 5000)) return null
    const long = days < 14 ? `${days} days` : days < 84 ? `${count(Math.round(days / 7))} weeks` : `${count(Math.round(days / 30))} months`
    return [`Good to see you, it's been ${long}. Your first session back starts a bit easier and climbs from there.`,
      `Good to have you back after ${long}. We'll start a bit easier and build up again from your first session.`,
      `Welcome back. It's been ${long}, so your first session is a bit easier and climbs from there.`][f.shape ?? 0] ?? null
  },
  // The red flag's own words are his (red-flag.ts RED_FLAG_WORDS): the app hands them in.
  red_flag_checkin: f => (said(f.data?.text, 240) ? String(f.data!.text) : null),
}

/** The message in its parts, or null when its facts do not make one. */
export function coachParts(f: SaidFinding, ctx: SayContext): Parts | null {
  const build = (BUILD as Record<string, Build<keyof FactData> | undefined>)[f.id]
  if (!build || !Object.prototype.hasOwnProperty.call(BUILD, f.id)) return null
  // The data may be what a phone wrote: anything malformed is no fact, never a throw.
  try { return build((f.data ?? {}) as never, f, ctx) } catch { return null }
}

/** THE SENTENCE FOR A FINDING, in the shape asked for, or null: with none in any shape it cannot be sent (coach-decide.ts `say`). */
export function coachSays(f: SaidFinding, ctx: SayContext): string | null {
  if (Object.prototype.hasOwnProperty.call(FIXED, f.id)) return FIXED[f.id](f)
  const p = coachParts(f, ctx)
  if (!p) return null
  const shape = f.shape ?? 0
  return shape === 0 ? [p.noticed, p.means, p.action].filter(Boolean).join(' ') : p.shapes?.[shape - 1] ?? null
}

// ---- the buttons -------------------------------------------------------------

export interface Dressed { chips: string[]; shortcut: 'exercise' | 'nutrition' | null; asks: boolean }

const NOTE: Dressed = { chips: ['Got it'], shortcut: null, asks: false }
const stuckChips = (s: StuckSaid) => (s.option === 'step_down' && s.lighter ? [`Drop it to ${s.lighter}`, 'Keep it as it is'] : s.option === 'add_a_rep' || s.option === 'step_down' ? ['I can', 'It feels too heavy'] : ["It's felt easy", 'About right', "It's been hard"])

/** The buttons under a message. Every one but "Got it" and the time answers is sent as their own words. */
export function coachButtons(f: SaidFinding, ctx: SayContext): Dressed {
  const d = (f.data ?? {}) as Record<string, unknown>
  const ask = (chips: string[], shortcut: Dressed['shortcut'] = null): Dressed => ({ chips, shortcut, asks: true })
  switch (f.id) {
    case 'short_nights': case 'raised_rhr': return ask(['Give me the shortest version today', 'I feel fine, keep it as it is'], 'exercise')
    case 'class_clash': return f.forDate === ctx.today ? ask(["Trim today's session", 'Keep it as is'], 'exercise') : { ...NOTE, chips: ['Got it', "Can't tomorrow"] }
    case 'too_hard': return ask(['Lighten my next session', "I'm fine"])
    case 'easy_ran_hard': return ask(['Yes, help me keep the next one easy', 'It was on purpose'])
    case 'stuck_lift': return stuckOk(d) ? ask(stuckChips(d as unknown as StuckSaid)) : NOTE
    case 'week': { const act = d.act as FactData['week']['act'] | undefined; return act?.k === 'stuck' && stuckOk(act.stuck) ? ask(stuckChips(act.stuck)) : NOTE }
    case 'not_logged': return ask(['I did it', 'Move it', 'Let it go'], 'exercise')
    case 'all_top': return d.effortKnown === false && !(d.next as NextSaid | undefined)?.choose && !(d.next as NextSaid | undefined)?.offer && (d.next as NextSaid | undefined)?.w?.k !== 'body' ? ask(['It felt easy', 'About right', 'It was too hard']) : NOTE
    // A weight too heavy to do the reps with: his to drop, or to swap. Every other short set only says what the plan does next.
    case 'short_set': {
      const n = d.next as NextSaid | undefined, stays = noneReached(d) && !d.rest && !n?.lighterWeek && !n?.otherReps && !n?.choose
      return stays && n?.way !== 'up' && d.lighter ? ask([`Drop it to ${d.lighter}`, 'Keep it as it is']) : stays && (n?.way === 'same' || n?.w?.k === 'body' || n?.w?.k === 'belt') && d.swap && liftOk(d.lift) ? ask([`Swap ${d.lift.on} for something easier`, 'Keep it as it is']) : NOTE
    }
    case 'plan_done': return ask(['Set up my next plan', 'Not yet']) // both taken by the app (ChatAssistant): the yes opens the restart card
    case 'run_ahead': return f.forDate === ctx.today ? { chips: ['Short on time', 'Something hurts', "Can't today"], shortcut: 'exercise', asks: false } : { ...NOTE, chips: ['Got it', "Can't tomorrow"] }
    case 'protein_low': return d.noSnack ? { ...NOTE, shortcut: 'nutrition' } : ask(['Add a protein snack', 'Leave it'], 'nutrition')
    case 'before_session': return f.forDate === ctx.today ? { chips: ['Short on time', 'Something hurts', "Can't today"], shortcut: 'exercise', asks: false } : { ...NOTE, chips: ['Got it', "Can't tomorrow"] }
    case 'comeback': return { ...NOTE, shortcut: 'exercise' }
    default: return NOTE
  }
}

// ---- what the server knows by itself, and what a phone sent it -----------------

/** A session that is not logged. The server makes this one from its own live reads. */
export function notLoggedFinding(forDate: string, session: string | null, weights = false): { id: 'not_logged'; kind: 'other'; subject: string; state: string; forDate: string; data: FactData['not_logged'] } {
  return { id: 'not_logged', kind: 'other', subject: 'session', state: forDate, forDate, data: { session, ...(weights ? { weights: true } : {}) } }
}

/** The facts that may travel to the server. Sleep, heart rate and an easy session's heart rate never leave the open app. */
export const PACKET_FACTS = ['class_clash', 'too_hard', 'short_set', 'stuck_lift', 'new_best', 'all_top', 'before_session', 'run_ahead', 'run_done', 'week', 'block_done', 'protein_low', 'plan_done'] as const
export type PacketFact = typeof PACKET_FACTS[number]
const KINDS_OF: Record<PacketFact, readonly string[]> = {
  class_clash: ['before'], too_hard: ['before', 'other'], short_set: ['after'], stuck_lift: ['after', 'other'], new_best: ['after'], all_top: ['after'],
  before_session: ['before'], run_ahead: ['before'], run_done: ['after'], plan_done: ['plan_done'], week: ['other'], block_done: ['other'], protein_low: ['other'],
}

export interface PacketFinding { id: PacketFact; kind: 'before' | 'after' | 'other' | 'plan_done'; subject: string; state: string; forDate?: string; at?: number; data: Record<string, unknown>; also?: { point: string; state: string }[]; small?: boolean }
export interface PacketRead {
  at: number
  zone: string
  zoneSince: string | null
  /** As coach-decide.ts UsualByDay. */
  usual: Record<string, { min: number; basis: 'learnt' | 'answer'; unsettled?: boolean } | null>
  /** The session planned on each date as they left it, by name; null on a day with none. `weights`: it holds loaded lifts. */
  days: Record<string, { session: string | null; weights?: boolean }>
  findings: PacketFinding[]
  foodQuiet: boolean
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const short = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max

/**
 * WHAT A PHONE SENT AHEAD (coach-packet.ts writes it), read strictly: anything malformed is dropped, and a packet that is
 * not one is null (the server then says only what it can read for itself). A finding's words are checked again by
 * coachSays, which builds none from a bad fact.
 */
export function readPacket(daysAhead: unknown): PacketRead | null {
  const c = (daysAhead as { coach?: unknown } | null)?.coach as Record<string, unknown> | undefined
  if (!c || typeof c !== 'object' || c.v !== 2) return null
  const at = typeof c.at === 'string' ? Date.parse(c.at) : NaN
  if (!Number.isFinite(at) || !short(c.zone, 60)) return null
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
  const usual: PacketRead['usual'] = {}
  for (const [day, v] of Object.entries(obj(c.usual))) {
    const u = v as { min?: unknown; basis?: unknown; unsettled?: unknown } | null
    usual[day] = u && whole(u.min, 0, 1439) && (u.basis === 'learnt' || u.basis === 'answer') ? { min: u.min, basis: u.basis, ...(u.unsettled === true ? { unsettled: true } : {}) } : null
  }
  const days: PacketRead['days'] = {}
  for (const [date, v] of Object.entries(obj(c.days))) if (DATE.test(date)) { const s = obj(v).session; days[date] = { session: said(s) ? s : null, ...(obj(v).weights === true ? { weights: true } : {}) } }
  const findings: PacketFinding[] = []
  for (const raw of Array.isArray(c.findings) ? c.findings.slice(0, 60) : []) {
    const f = obj(raw)
    const id = f.id as PacketFact
    if (!PACKET_FACTS.includes(id) || !KINDS_OF[id].includes(f.kind as string) || !short(f.subject, 80) || !short(f.state, 200)) continue
    const also = Array.isArray(f.also) ? f.also.map(obj).filter(a => short(a.point, 120) && short(a.state, 200)).slice(0, 5).map(a => ({ point: a.point as string, state: a.state as string })) : []
    findings.push({
      id, kind: f.kind as PacketFinding['kind'], subject: f.subject, state: f.state, data: obj(f.data),
      ...(typeof f.forDate === 'string' && DATE.test(f.forDate) ? { forDate: f.forDate } : {}),
      ...(typeof f.at === 'number' && Number.isFinite(f.at) ? { at: f.at } : {}), ...(also.length ? { also } : {}), ...(f.small === true ? { small: true } : {}),
    })
  }
  return { at, zone: c.zone, zoneSince: typeof c.zoneSince === 'string' && DATE.test(c.zoneSince) ? c.zoneSince : null, usual, days, findings, foodQuiet: c.foodQuiet === true }
}
