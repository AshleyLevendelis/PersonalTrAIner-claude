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
  /** The first of a new block: another range on purpose, so the weight is not compared with the last one. */
  newBlock?: boolean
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
  too_hard: { from: 'lifts'; times: number } | { from: 'sessions'; rough: number }
  /** `fell`: the sets before it were in the range. `rest`: only where the log shows a short one, in seconds. */
  short_set: { lift: LiftSaid; last: number; short: number; low: number; fell: boolean; rest?: { gap: number; want: number } | null; next?: NextSaid | null; careful?: boolean }
  easy_ran_hard: { line: string }
  stuck_lift: StuckSaid
  not_logged: { session?: string | null }
  new_best: { lift: LiftSaid; best: { k: 'heaviest' | 'set' | 'belt' | 'reps' | 'hold'; words: string; count?: number; unit?: 'reps' | 'seconds' | 'metres' }; next?: NextSaid | null; own?: boolean }
  all_top: { lift: LiftSaid; sets: number; top: number; past?: boolean; next: NextSaid; effortKnown: boolean }
  before_session: { session: string; lift: LiftSaid; sets: number; last: LastSaid; next: NextSaid; gentle?: boolean }
  week: { monday: string; done: number; planned: number; onPlan: boolean; bests: { on: string; words: string; count?: number; unit?: 'reps' | 'seconds' | 'metres' }[]; act: { k: 'stuck'; stuck: StuckSaid } | { k: 'near'; lift: LiftSaid; reps: number; goal: number } }
  block_done: { from: string; until: string; lift: LiftSaid; was: { words: string; reps: number }; now: { words: string; reps: number }; next: { words: string; low: number; high: number; about?: boolean } }
  protein_low: Record<string, never>
}
export interface StuckSaid { lift: LiftSaid; weight: string; sessions: number; option: 'tell_effort' | 'add_a_rep' | 'step_down' | 'swap'; repsTop?: number | null; lighter?: string | null; easy?: 'search' | 'step' | 'reps_first' | 'hold' | null }
export interface LastSaid { when: 'last' | 'testing' | 'before_deload' | 'these_reps'; w: WeightSaid; reps: number[]; top?: { words: string; reps: number } | null }

/** The parts of coach-decide.ts Finding these words need (that file and this one may not import each other). */
export interface SaidFinding { id: string; kind?: string; subject?: string; state?: string; forDate?: string; data?: Record<string, unknown> }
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
}

// ---- small words -------------------------------------------------------------

const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const count = (n: number) => COUNTS[n] ?? String(n)
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const whole = (v: unknown, min = 1, max = 999): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
const said = (v: unknown, max = 60): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\n[\]*_#`]/.test(v)
const list = (xs: (string | number)[]) => (xs.length < 2 ? String(xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const everySet = (n: number) => (n === 1 ? 'your set' : n === 2 ? 'both sets' : `all ${count(n)} sets`)
const range = (low: number, high: number) => (low === high ? `${low}` : `${low} to ${high}`)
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

/** This many reps off, the card's range is where they are going, not what to ask for next time. */
const FAR_OFF = 4

const shortSet: Build<'short_set'> = d => {
  if (!liftOk(d.lift) || !whole(d.last, 1, 99) || !whole(d.short) || !whole(d.low) || d.last + d.short !== d.low) return null
  const names = liftNames(d.lift)
  const noticed = d.fell
    ? `Your last ${d.lift.set} set fell to ${d.last}, ${count(d.short)} short of the ${d.low} you were after`
    : `Your last ${d.lift.set} set came in at ${d.last}, ${count(d.short)} short of the ${d.low} you were after`
  if (d.rest) {
    if (!d.fell || !whole(d.rest.gap, 1, 600) || !whole(d.rest.want, 1, 600) || d.rest.gap >= d.rest.want) return null
    return { noticed: `${noticed}.`, means: `It came about ${seconds(d.rest.gap)} after the one before.`, action: `Take the full ${restWords(d.rest.want)} before it next time.`, names, keys: ['rest', 'minutes', "minutes'", 'seconds'], way: 'same' }
  }
  // No short rest in the log, so no cause is named: the next card's own answer is the thing to do.
  if (!nextOk(d.next)) return null
  if (d.next.lighterWeek) return { noticed: `${noticed}.`, action: `Next time is your lighter week${d.next.w.k === 'load' || d.next.w.k === 'belt' ? `, at ${d.next.w.words}` : ''}: keep that one easy and go again after it.`, names, keys: ['light', 'lighter', 'easy'], way: 'down' }
  if (d.next.way === 'up' || d.next.otherReps || d.next.choose) return null
  const then = weightNext(d.next)
  // A long way short with nothing coming off, the range is not the next step: one more rep is.
  const far = d.short >= FAR_OFF && d.next.way === 'same'
  const action = d.careful ? `${then}, and there's no need to push it.` : far ? `${then}: beat that by one rep.` : `${then}: aim for ${d.next.low} on every set.`
  return { noticed: `${noticed}.`, action, names, keys: weightKeys(d.next), way: d.next.way }
}

const allTop: Build<'all_top'> = d => {
  if (!liftOk(d.lift) || !whole(d.sets, 2, 20) || !whole(d.top) || !nextOk(d.next) || d.next.lighterWeek || d.next.otherReps) return null
  const noticed = `Every ${d.lift.set} set ${d.past ? `went past ${d.top}` : `hit ${d.top}`}.`
  const names = liftNames(d.lift)
  const win = [...names, 'set']
  if (d.next.offer) {
    return { noticed, means: 'That earns you a harder version.', action: `Next time, try ${d.next.offer} or go for one more rep on each set.`, names, keys: ['try', 'add', 'rep'], way: 'up', win }
  }
  if (d.next.way !== 'up' && !(d.next.w.k === 'body' && d.next.high > d.top)) return null
  if (d.next.w.k === 'body' && d.next.high > d.top) return { noticed, action: `Next time, aim for ${d.next.high} on every set.`, names, keys: [String(d.next.high)], way: 'up', win }
  const then = weightNext(d.next)
  if (d.effortKnown || d.next.choose) return { noticed, action: `${then}.`, names, keys: weightKeys(d.next), way: 'up', win }
  // Not answered yet, and "Too hard" would hold it: so it is said as the condition it is.
  const inner = then.charAt(0).toLowerCase() + then.slice(1)
  return { noticed, means: `If the last one felt comfortable, ${inner}.`, action: 'How did it feel?', names, keys: ['feel', 'felt'], way: 'up', win }
}

/** "82.5kg for 8 on bench" / "14 reps in one set of push-ups". */
function bestWords(on: string, words: string, n?: number, unit?: 'reps' | 'seconds' | 'metres'): string {
  if (!whole(n)) return `${words} on ${on}`
  return `${words} for ${n}${unit === 'seconds' ? ' seconds' : unit === 'metres' ? ' metres' : ''} on ${on}`
}

const newBest: Build<'new_best'> = d => {
  if (!liftOk(d.lift) || !d.best || !said(d.best.words, 40)) return null
  const { k, words } = d.best
  const noticed = k === 'reps' ? `${words} in one set is your best yet on ${d.lift.on}.`
    : k === 'hold' ? `${words} is your longest ${d.lift.set} yet.`
      : k === 'belt' ? `${bestWords(d.lift.on, words, d.best.count)} is the most you've added yet.`
        : k === 'heaviest' ? `${bestWords(d.lift.on, words, d.best.count, d.best.unit)} is your heaviest yet.`
          : `${bestWords(d.lift.on, words, d.best.count, d.best.unit)} is your best set yet.`
  const names = liftNames(d.lift), win = [...names, 'best', 'heaviest', 'most', 'longest']
  // A workout of his own holds no next card: the number itself is the thing to go after.
  if (d.own) return { noticed, action: "That's the number to beat when you do it again.", names, keys: ['beat', 'next'], win }
  if (!nextOk(d.next)) return null
  const n = d.next
  if (n.lighterWeek) return { noticed, means: 'Next time is your lighter week.', action: n.w.k === 'load' || n.w.k === 'belt' ? `Leave it at ${n.w.words} and enjoy the easy one.` : 'Enjoy the easy one.', names, keys: ['light', 'easy', 'easier'], way: 'down', win }
  if (n.choose || n.way === 'up') return { noticed, action: `${weightNext(n)}.`, names, keys: weightKeys(n), way: 'up', win }
  const goal = `aim for ${range(n.high, n.high)} on every set`
  if (n.w.k === 'load' || n.w.k === 'belt') return { noticed, action: `Next time it's ${n.w.words}${n.way === 'same' ? ' again' : ''}: ${goal}.`, names, keys: ['aim', 'every', String(n.high)], way: n.way, win }
  return { noticed, action: `Next time, ${goal}.`, names, keys: ['aim', 'every', String(n.high)], way: n.way, win }
}

/** "8, 8 and 7 at 80kg on bench", or the top set of a session that climbed. */
function lastTime(l: LastSaid, lift: LiftSaid, inLighterWeek: boolean): string | null {
  if (!weightOk(l.w) || !Array.isArray(l.reps) || l.reps.length === 0 || l.reps.length > 12 || !l.reps.every(r => whole(r, 0, 200))) return null
  const when = { last: 'Last time', testing: 'In your testing week', before_deload: inLighterWeek ? 'Before it' : 'Before your lighter week', these_reps: 'Last time at these reps' }[l.when]
  if (typeof when !== 'string') return null
  if (l.top) return said(l.top.words, 40) && whole(l.top.reps) ? `${when} your top ${lift.set} set was ${l.top.words} for ${l.top.reps}.` : null
  const alike = l.reps.length > 1 && l.reps.every(r => r === l.reps[0])
  const at = l.w.k === 'load' || l.w.k === 'belt' ? ` at ${l.w.words}` : ''
  return alike ? `${when} you got ${l.reps[0]} on ${everySet(l.reps.length).replace(/sets$/, `${lift.set} sets`)}${at}.` : `${when} you got ${list(l.reps)}${at} on ${lift.on}.`
}

const beforeSession: Build<'before_session'> = (d, f, ctx) => {
  if (!said(d.session) || !liftOk(d.lift) || !whole(d.sets, 1, 12) || !nextOk(d.next) || !d.last) return null
  const today = f.forDate === ctx.today
  if (!today && f.forDate !== dayAfter(ctx.today, 1)) return null
  const last = lastTime(d.last, d.lift, !!d.next.lighterWeek)
  if (!last) return null
  const n = d.next
  const head = today ? `${d.session} today` : `${d.session} tomorrow`
  const names = [...liftNames(d.lift), d.session]
  const weighed = n.w.k === 'load' || n.w.k === 'belt' || n.w.k === 'help'
  if (n.lighterWeek) {
    if (!weighed) return null
    return { noticed: `${head}, and it's your lighter week.`, means: last, action: `It's ${n.w.words} this time: keep it easy, that's the point of it.`, names, keys: ['easy', 'light', 'lighter'], way: 'down' }
  }
  if (d.gentle) {
    // Pregnant: the card's number and its own "comfortable", and nothing to beat.
    return { noticed: `${head}.`, means: last, action: weighed ? `It's ${n.w.words} this time: ${range(n.low, n.high)} a set, and keep the effort comfortable.` : `Do ${range(n.low, n.high)} a set, and keep the effort comfortable.`, names, keys: ['comfortable'], way: n.way }
  }
  const all = n.high === n.low || n.way === 'same' ? n.high : null
  if (n.offer) return { noticed: `${head}.`, means: last, action: `Try ${n.offer} this time, or go for one more rep on each set.`, names, keys: ['try', 'add', 'rep'], way: 'up' }
  if (n.choose) return { noticed: `${head}.`, means: last, action: `That looked easy, so pick your step: ${n.choose[0]} or ${n.choose[1]}.`, names, keys: ['pick', 'choose', 'step'], way: 'up' }
  if (n.newBlock) return { noticed: `${head}, the first of a new block.`, means: last, action: weighed ? `This one starts at ${n.w.words}, ${range(n.low, n.high)} reps a set.` : `This one asks for ${range(n.low, n.high)} reps a set.`, names, keys: ['start', String(n.low), String(n.high)] }
  let action: string
  if (n.w.k === 'help') action = `It's ${n.w.words} this time: aim for ${n.high} on ${everySet(d.sets)}.`
  else if (n.way === 'same' && n.high <= Math.min(...d.last.reps)) action = `${weighed ? `Same ${n.w.words} this time: match` : 'Match'} those and leave it there.`
  else if (n.way === 'same' && n.high - Math.max(...d.last.reps) >= FAR_OFF) action = 'See if you can beat one of those.'
  else if (n.way === 'same') action = n.promise ? `Get ${n.high} on ${everySet(d.sets)} and the weight goes up.` : `Aim for ${n.high} on ${everySet(d.sets)}.`
  else if (n.way === 'up') action = weighed ? `It ${n.climbs ? 'builds' : 'goes'} up to ${n.w.words} this time: go for ${range(n.low, n.high)} a set.` : `No help this time: go for ${range(n.low, n.high)} a set.`
  else action = weighed ? `It's ${n.w.words} this time, a step down: aim for ${n.low} on every set.` : `Just bodyweight this time: aim for ${n.low} on every set.`
  return { noticed: `${head}.`, means: last, action, names, keys: ['aim', 'get', 'go', 'every', 'match', 'beat', 'same', ...(all ? [String(all)] : [])], way: n.promise ? 'up' : n.way }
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
  if (d.option === 'step_down' && said(d.lighter, 40)) return { noticed, means: `Dropping to ${d.lighter} for a session or two lets you build the reps back before going again.`, action: `Want it at ${d.lighter}?`, names, keys: [String(d.lighter).match(/\d+(?:\.\d+)?/)?.[0] ?? 'drop'], way: 'down' }
  if (d.option === 'add_a_rep' || d.option === 'step_down') return { noticed, means: whole(d.repsTop) ? `The weight goes up once every set reaches ${d.repsTop} reps.` : 'More reps at the same weight is progress, and the weight follows.', action: 'Can you find one more rep on each set next time?', names, keys: ['rep'], way: 'up' }
  return { noticed, means: `If it's felt easy, tell me and ${easyThen(d.easy)}.`, action: 'How has it felt?', names, keys: ['felt', 'feel'], way: d.easy === 'hold' ? 'same' : 'up' }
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
  const win = [...bests.map(b => b.on), ...(bests.length ? ['best'] : []), ...(d.onPlan ? ['week', 'session'] : [])]
  if (d.act.k === 'near') {
    const { lift, reps: gap, goal } = d.act
    if (!liftOk(lift) || !whole(gap, 1, 20) || !whole(goal)) return null
    return { noticed, means: `You're ${few(gap)} off going up on ${lift.on}.`, action: `Get ${goal} on every set next time.`, names: [...liftNames(lift), 'week', 'session'], keys: [String(goal), 'rep'], way: 'up', win }
  }
  const s = d.act.stuck
  const parts = stuckOk(s) ? stuckLift(s, f, ctx) : null
  if (!parts) return null
  const action = parts.action === `Want it at ${s.lighter}?` ? `Want it at ${s.lighter} next week to build the reps back?` : parts.action
  return { ...parts, noticed, means: `You've been at ${s.weight} on ${s.lift.on} for ${count(s.sessions)} sessions, though.`, action, names: [...parts.names, 'week', 'session'], win }
}

const blockDone: Build<'block_done'> = (d, _f, ctx) => {
  if (!said(d.from, 10) || !said(d.until, 10) || ctx.today < d.from || ctx.today > d.until || !liftOk(d.lift)) return null
  if (!d.was || !d.now || !d.next || !said(d.was.words, 40) || !said(d.now.words, 40) || !said(d.next.words, 40)) return null
  if (![d.was.reps, d.now.reps, d.next.low, d.next.high].every(n => whole(n))) return null
  const up = d.was.words !== d.now.words
  const noticed = up ? `Over the last block you went from ${d.was.words} to ${d.now.words} on ${d.lift.on}.` : `Over the last block you went from ${d.was.reps} to ${reps(d.now.reps)} at ${d.now.words} on ${d.lift.on}.`
  return { noticed, means: `The new one asks for ${range(d.next.low, d.next.high)} reps a set.`, action: `${d.next.about ? 'Build up to about' : 'Start it at'} ${d.next.words}.`, names: [...liftNames(d.lift), 'block'], keys: [d.next.words.match(/\d+(?:\.\d+)?/)?.[0] ?? 'start'], win: [...liftNames(d.lift), 'block'] }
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
    : { noticed: `${a} today and ${d.lift.on} tomorrow, so your legs may be tired.`, action: `Keep the ${d.lift.on} and drop the extras if you're flat.`, names, keys: ['keep', 'extras'] }
}

const BUILD: { [K in keyof FactData]: Build<K> } = {
  short_nights: (d, f, ctx) => {
    if (!whole(d.nights, 2, 30) || f.forDate !== ctx.today || (d.lift && !liftOk(d.lift))) return null
    return { noticed: `${cap(count(d.nights))} short nights in a row, so today may feel harder than usual.`, action: `Keep the ${d.lift ? d.lift.on : 'main lift'} and drop the extras if you're flat. Want the shortest version?`, names: ['night', 'nights', 'sleep', 'slept'], keys: ['extras', 'short', 'shorter', 'shortest', 'lighter', 'easier'] }
  },
  raised_rhr: (d, f, ctx) => {
    if (!whole(d.above, 1, 60) || !whole(d.usual, 25, 120) || !whole(d.mornings, 3, 30) || f.forDate !== ctx.today || (d.lift && !liftOk(d.lift))) return null
    return { noticed: `Your resting heart rate has been about ${d.above} above your usual ${d.usual} for ${count(d.mornings)} mornings.`, action: `Want the shortest version today, with the ${d.lift ? d.lift.on : 'main lift'} kept?`, names: ['heart rate'], keys: ['short', 'shorter', 'shortest', 'lighter', 'easier'] }
  },
  class_clash: classClash,
  too_hard: d => {
    const noticed = d.from === 'lifts' ? (whole(d.times, 3, 30) ? `You've marked a lift too hard ${count(d.times)} times in the last week.` : null)
      : d.from === 'sessions' && whole(d.rough, 0, 3) ? (d.rough >= 2 ? `${d.rough === 3 ? 'Your last three sessions have all' : 'Two of your last three sessions have'} felt rough.` : 'Your last three sessions have all felt hard.') : null
    return noticed ? { noticed, action: 'Want the next session lighter so you recover?', names: ['hard', 'rough'], keys: ['lighter', 'easier'], way: 'down' } : null
  },
  short_set: shortSet,
  easy_ran_hard: d => (said(d.line, 200) ? { noticed: d.line, action: 'Want the next one slower, or was that on purpose?', names: ['easy'], keys: ['slower', 'easier'] } : null),
  stuck_lift: stuckLift,
  not_logged: (d, f, ctx) => {
    const today = f.forDate === ctx.today
    if (!f.forDate || (!today && f.forDate !== dayAfter(ctx.today, -1)) || (d.session != null && !said(d.session))) return null
    const name = d.session || 'session'
    return { noticed: `${today ? "Today's" : `${weekday(f.forDate)}'s`} ${name} isn't logged${today ? ' yet' : ''}.`, means: 'If you did it, tell me and your next weights follow.', action: 'If not, shall we move it?', names: [name, 'session'], keys: ['move'] }
  },
  new_best: newBest,
  all_top: allTop,
  before_session: beforeSession,
  week,
  block_done: blockDone,
  protein_low: () => ({ noticed: 'Protein has come in under your target on the last three days you logged.', means: 'A protein snack in the evening is an easy way to close the gap.', action: 'Want one added to your day?', names: ['protein'], keys: ['snack', 'evening', 'add'] }),
}

/** The messages that are not about a fact in the log (his 13 Nov lapse, 9 Nov birthday, 8 Oct welcome back). */
const FIXED: Record<string, (f: SaidFinding) => string | null> = {
  comeback: () => 'How about a ten-minute walk today? Small still counts, and your plan is ready when you are.',
  door_open: () => "No pressure at all. Whenever you want to pick things back up, I'm here, and we'll start gently.",
  ask_time: () => "When do you usually train? I'll time my messages around it.",
  birthday: () => "Happy birthday! Hope it's a good one.",
  welcome_back: f => {
    const days = f.data?.days
    if (!whole(days, 1, 5000)) return null
    const long = days < 14 ? `${days} days` : days < 84 ? `${count(Math.round(days / 7))} weeks` : `${count(Math.round(days / 30))} months`
    return `Good to see you, it's been ${long}. Your first session back starts a bit easier and climbs from there.`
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

/** THE SENTENCE FOR A FINDING, or null: then it cannot be sent (coach-decide.ts `say`). */
export function coachSays(f: SaidFinding, ctx: SayContext): string | null {
  if (Object.prototype.hasOwnProperty.call(FIXED, f.id)) return FIXED[f.id](f)
  const p = coachParts(f, ctx)
  return p ? [p.noticed, p.means, p.action].filter(Boolean).join(' ') : null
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
    case 'protein_low': return ask(['Add a protein snack', 'Leave it'], 'nutrition')
    case 'before_session': return f.forDate === ctx.today ? { chips: ['Short on time', 'Something hurts', "Can't today"], shortcut: 'exercise', asks: false } : { ...NOTE, chips: ['Got it', "Can't tomorrow"] }
    case 'comeback': return { ...NOTE, shortcut: 'exercise' }
    default: return NOTE
  }
}

// ---- what the server knows by itself, and what a phone sent it -----------------

/** A session that is not logged. The server makes this one from its own live reads. */
export function notLoggedFinding(forDate: string, session: string | null): { id: 'not_logged'; kind: 'other'; subject: string; state: string; forDate: string; data: FactData['not_logged'] } {
  return { id: 'not_logged', kind: 'other', subject: 'session', state: forDate, forDate, data: { session } }
}

/** The facts that may travel to the server. Sleep, heart rate and an easy session's heart rate never leave the open app. */
export const PACKET_FACTS = ['class_clash', 'too_hard', 'short_set', 'stuck_lift', 'new_best', 'all_top', 'before_session', 'week', 'block_done', 'protein_low'] as const
export type PacketFact = typeof PACKET_FACTS[number]
const KINDS_OF: Record<PacketFact, readonly string[]> = {
  class_clash: ['before'], too_hard: ['before', 'other'], short_set: ['after'], stuck_lift: ['after', 'other'], new_best: ['after'], all_top: ['after'],
  before_session: ['before'], week: ['other'], block_done: ['other'], protein_low: ['other'],
}

export interface PacketFinding { id: PacketFact; kind: 'before' | 'after' | 'other'; subject: string; state: string; forDate?: string; at?: number; data: Record<string, unknown>; also?: { point: string; state: string }[] }
export interface PacketRead {
  at: number
  zone: string
  zoneSince: string | null
  /** As coach-decide.ts UsualByDay. */
  usual: Record<string, { min: number; basis: 'learnt' | 'answer' } | null>
  /** The session planned on each date as they left it, by name; null on a day with none. */
  days: Record<string, { session: string | null }>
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
    const u = v as { min?: unknown; basis?: unknown } | null
    usual[day] = u && whole(u.min, 0, 1439) && (u.basis === 'learnt' || u.basis === 'answer') ? { min: u.min, basis: u.basis } : null
  }
  const days: PacketRead['days'] = {}
  for (const [date, v] of Object.entries(obj(c.days))) if (DATE.test(date)) { const s = obj(v).session; days[date] = { session: said(s) ? s : null } }
  const findings: PacketFinding[] = []
  for (const raw of Array.isArray(c.findings) ? c.findings.slice(0, 60) : []) {
    const f = obj(raw)
    const id = f.id as PacketFact
    if (!PACKET_FACTS.includes(id) || !KINDS_OF[id].includes(f.kind as string) || !short(f.subject, 80) || !short(f.state, 200)) continue
    const also = Array.isArray(f.also) ? f.also.map(obj).filter(a => short(a.point, 120) && short(a.state, 200)).slice(0, 5).map(a => ({ point: a.point as string, state: a.state as string })) : []
    findings.push({
      id, kind: f.kind as PacketFinding['kind'], subject: f.subject, state: f.state, data: obj(f.data),
      ...(typeof f.forDate === 'string' && DATE.test(f.forDate) ? { forDate: f.forDate } : {}),
      ...(typeof f.at === 'number' && Number.isFinite(f.at) ? { at: f.at } : {}), ...(also.length ? { also } : {}),
    })
  }
  return { at, zone: c.zone, zoneSince: typeof c.zoneSince === 'string' && DATE.test(c.zoneSince) ? c.zoneSince : null, usual, days, findings, foodQuiet: c.foodQuiet === true }
}
