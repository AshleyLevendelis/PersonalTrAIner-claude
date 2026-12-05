// ---------------------------------------------------------------------------
// "WHY IS X IN MY PLAN?" IS ANSWERED FROM THE APP'S OWN REASON (his live report, 4 Dec 2026, 06:50): "Why is ankle
// alphabet a warm up on my upper pull & Core day?" got "Your ankles took a beating from yesterday's heavy squats,
// lunges, and suitcase carries. Getting blood moving through your feet aids overall recovery...". None of it was the
// app's reason; the coach made up a body story.
//
// The client sends `why_in_plan`: each of this week's exercises with the app's own reason (src/lib/why-in-plan.ts) and
// whether that reason is about HIM (`specific`: his swap, the main lift, a joint on his list, balance for his age) or
// only says what kind of thing it is (a warm-up drill, the catalogue's description).
//   - A question about why an exercise he names is in his plan, whose reason is NOT specific (or missing), is answered
//     by the APP, before the model: it cannot see why the app chose it, and offers to swap it. Nothing to invent.
//   - A specific reason goes to the coach as the app's reason (whyInPlanLines), with the rule to give only that.
// Untrusted input: every field is checked and capped.
// ---------------------------------------------------------------------------

import { mustNotRewrite } from './voice-pass.ts'

export interface WhyEntry { name: string; day: string | null; focus: string | null; reason: string | null; specific: boolean; cardio: 'easy' | 'hard' | null }

const str = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.replace(/[\r\n]+/g, ' ').trim().slice(0, max) : null

export function readWhyInPlan(v: unknown): WhyEntry[] {
  if (!Array.isArray(v)) return []
  const out: WhyEntry[] = []
  for (const x of v.slice(0, 60)) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    const name = str(o.name, 80)
    if (!name) continue
    out.push({ name, day: str(o.day, 20), focus: str(o.focus, 60), reason: str(o.reason, 300), specific: o.specific === true, cardio: o.cardio === 'easy' || o.cardio === 'hard' ? o.cardio : null })
  }
  return out
}

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
/** Each word with a trailing plural "s" dropped, so "ankle alphabets" still finds Ankle Alphabet. */
const singular = (s: string) => s.replace(/(\w{3,})s\b/g, '$1')

/**
 * A CARDIO SESSION IS NAMED BY HIS WORDS, NOT ITS FULL NAME (the lead's ruling, 5 Dec 2026): the plan's "Zone 2 Aerobic
 * Base (walking, cycling, swimming)" is "zone 2 aerobic walk" to him. Among the cardio sessions, the one sharing the most
 * words with his message wins; with none shared, a message about cardio in general ("cardio", "conditioning") takes the
 * first. Only a message with a cardio word in it reaches this.
 */
const CARDIO_WORD = /\b(?:cardio|conditioning|aerobic|zone ?2|walk(?:ing)?|run(?:ning)?|jog(?:ging)?|cycl(?:e|ing)|bike|ride|swim(?:ming)?|row(?:ing)?|intervals?|hiit|liss|steady)\b/
const stem = (w: string) => w.replace(/(?:ing|s)$/, '')
const CARDIO_STOP = new Set(['the', 'and', 'my', 'is', 'in', 'why', 'plan', 'of', 'or', 'on', 'a', 'it', 'do', 'i', 'what', 'point', 'base', 'session', 'day'])
function cardioNamed(t: string, entries: readonly WhyEntry[]): string | undefined {
  if (!CARDIO_WORD.test(t)) return undefined
  const cardio = entries.filter(e => e.cardio)
  if (cardio.length === 0) return undefined
  const asked = new Set(t.replace(/zone 2/g, 'zone2').trim().split(' ').filter(w => !CARDIO_STOP.has(w)).map(stem))
  const score = (e: WhyEntry) => singular(norm(e.name)).replace(/zone 2/g, 'zone2').trim().split(' ').filter(w => !CARDIO_STOP.has(w)).map(stem).filter(w => asked.has(w)).length
  const best = [...cardio].sort((a, b) => score(b) - score(a))[0]
  if (score(best) > 0) return best.name
  return /\b(?:cardio|conditioning|aerobic)\b/.test(t) ? cardio[0].name : undefined
}

const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
/**
 * A WHOLE NAME, NOT PART OF A LONGER ONE (the lead's review): "side plank" must not be read as the plan's Plank. A name
 * counts only when the word before it is not another word of an exercise name (a lead-in word, or nothing).
 */
const LEAD_IN = new Set(['', 'is', 'are', 'the', 'my', 'a', 'an', 'doing', 'do', 'of', 'why', 'for', 'with', 'this', 'that', 'these', 'those', 'about', 'on', 'in', 'got', 'have', 'whats', 's', 'point', 'come', 'and', 'or', 'today', 'todays', 'there', 'has', 'was', 'were'])
function namedWhole(t: string, key: string): boolean {
  let at = t.indexOf(key)
  while (at >= 0) {
    const before = t.slice(0, at).trim().split(' ').pop() ?? ''
    if (LEAD_IN.has(before)) return true
    at = t.indexOf(key, at + 1)
  }
  return false
}

/**
 * The exercise of his plan this message names, the longest whole name winning, and WHICH DAY'S occurrence (the lead's
 * review: the same drill can be on two days for two reasons): the day he names, else today, else the next day it is on;
 * a reason about him wins over one that is not, whichever day it is on. Null when none.
 */
/**
 * WHICH DAY HE MEANS (the lead's second review): a weekday he names; "today", "this morning", "tonight" mean today;
 * "yesterday" and "tomorrow" the days either side. `onAskedDay` is false when the plan does not hold the exercise on the
 * day he named: then the app does not answer for him, and the coach is given every day it IS on.
 */
export function askedAbout(message: string, entries: readonly WhyEntry[], today: string | null = null): { entry: WhyEntry | null; askedDay: string | null; onAskedDay: boolean; all: WhyEntry[] } {
  const t = singular(norm(message))
  const name = [...entries].sort((a, b) => b.name.length - a.name.length).find(e => namedWhole(t, singular(norm(e.name))))?.name
    ?? cardioNamed(t, entries)
  if (!name) return { entry: null, askedDay: null, onAskedDay: false, all: [] }
  const all = entries.filter(e => e.name === name)
  const todayName = (today ?? '').toLowerCase()
  const known = WEEK.includes(todayName)
  const shift = (n: number) => (known ? WEEK[(WEEK.indexOf(todayName) + n + 7) % 7] : null)
  const asked = WEEK.find(d => new RegExp(`\\b${d}\\b`).test(t))
    ?? (/\b(?:today|this morning|this afternoon|this evening|tonight)\b/.test(t) ? shift(0)
      : /\byesterday\b/.test(t) ? shift(-1)
      : /\btomorrow\b/.test(t) ? shift(1) : null)
  const dayOf = (e: WhyEntry) => (e.day ?? '').toLowerCase()
  const onAskedDay = !!asked && all.some(e => dayOf(e) === asked)
  if (asked) {
    const there = all.filter(e => dayOf(e) === asked)
    return { entry: there.find(e => e.specific) ?? there[0] ?? null, askedDay: asked, onAskedDay, all }
  }
  const order = (e: WhyEntry) => (!known || !WEEK.includes(dayOf(e)) ? 7 : (WEEK.indexOf(dayOf(e)) - WEEK.indexOf(todayName) + 7) % 7)
  const byDay = [...all].sort((a, b) => order(a) - order(b))
  return { entry: byDay.find(e => e.specific) ?? byDay[0] ?? null, askedDay: null, onAskedDay: false, all }
}

/**
 * He is asking why something is THERE (in his plan, warm-up, session, day): "why is X a warm up on my Y day?", "why am
 * I doing X?", "what's the point of X?". Never a question about its dose (weight, reps, rest), how it feels or hurts,
 * its form, or why something is NOT there any more: those are the coach's. And never when his message names a symptom
 * (the lead's review, MUST 2: "with a swollen ankle", "I get dizzy"): the same safety reading the editor uses.
 */
const ASKS_WHY = /\b(?:why|how come|what(?:'?s| is) the (?:point|reason|purpose))\b/i
const ABOUT_ITS_PLACE = /\b(?:in|on|into|part of)\b[^?.!]*\b(?:plan|warm ?-?ups?|session|day|workout|program|programme|routine|today)\b|\b(?:doing|do i do|have i got|point|purpose|reason)\b/i
const NOT_ITS_PLACE = /\b(?:kg|kgs|kilos?|lbs?|weight|heavy|heavier|light|lighter|reps?|sets?|rest|seconds|minutes|tempo|pace|hurts?|hurting|pain|painful|sore|ache|aching|hard|harder|easy|easier|tough|difficult|feels?|felt|form|technique|arch|arching|grip|depth|isn'?t|aren'?t|not|no longer|any ?more|stopped|gone|removed|missing)\b|\bhow (?:do|should|can) i\b/i
export function asksWhyInPlan(message: string): boolean {
  return ASKS_WHY.test(message) && ABOUT_ITS_PLACE.test(message) && !NOT_ITS_PLACE.test(message) && !mustNotRewrite('', message)
}

/** The app's own answer, or null when this turn is the coach's (no such question, or a specific reason it may give). */
export function whyInPlanReply(message: unknown, whyInPlan: unknown, today: string | null = null): string | null {
  if (typeof message !== 'string' || !asksWhyInPlan(message)) return null
  // A day he named that does not hold it leaves no entry, so the coach answers with the days it is on.
  const { entry } = askedAbout(message, readWhyInPlan(whyInPlan), today)
  if (!entry || entry.specific) return null
  const where = entry.focus ? `your ${entry.focus} day` : 'your plan'
  const kind = entry.reason && /^Part of the warm-up/.test(entry.reason) ? 'It\'s there as part of your warm-up, but ' : ''
  const lead = kind ? `${kind}the app doesn't say why it picked ${entry.name} for ${where}` : `I can't see why the app put ${entry.name} in ${where}`
  console.log('why-in-plan app-answer=1')
  return `${lead}, so I won't guess at a reason. Want me to swap it for something else?\n[QUICK_REPLIES: "Swap ${entry.name}" | "Keep it"]`
}

/** What else he does and what a doctor has said to watch, for the cardio answer (both off the coach's own context). */
export interface CardioAnswerFacts { sports?: readonly string[]; healthConditions?: string | null }

/**
 * WHY A CARDIO SESSION IS IN HIS PLAN (the lead's CSCS ruling, 5 Dec 2026): at most four short lines, (1) the app's own
 * reason and no other, (2) one accurate line on what the work builds, (3) his other sport tied in when he has one, (4)
 * the talk test, never a heart-rate number. CSCS basis: easy aerobic work raises capillary and mitochondrial density in
 * the working muscle, stroke volume and fat use, and costs little recovery; "pumps nutrients to clear fatigue" is not
 * how it works. A combat sport is repeated hard efforts with short recoveries, and the speed of recovery between them
 * leans on the aerobic system. The talk test tracks the first ventilatory threshold without a heart-rate estimate that
 * can be ten beats out, and the app gives no heart-rate target anywhere.
 */
export function cardioWhyLines(entry: WhyEntry, facts: CardioAnswerFacts = {}): string {
  const easy = entry.cardio !== 'hard'
  const sports = (facts.sports ?? []).filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 40)).slice(0, 3)
  const health = !!(facts.healthConditions && String(facts.healthConditions).trim())
  const builds = easy
    ? 'One accurate line on what easy aerobic work builds: heart and muscle endurance (more capillaries and mitochondria in the working muscles, better use of fat for fuel), and recovery between hard sessions without adding fatigue of its own. Never say it pumps blood or nutrients into the muscles, flushes anything out, or clears fatigue or lactic acid.'
    : 'One accurate line on what hard intervals build: a higher aerobic ceiling and the ability to repeat hard efforts and recover between them faster. Never say it burns fat for hours afterwards.'
  const sport = sports.length > 0
    ? `He also does ${sports.join(' and ')}: one line tying it in, ${easy ? 'that a bigger aerobic base means he recovers faster between rounds and hard efforts, so he can repeat them' : 'that repeat-effort fitness is what keeps his output up in the later rounds'}.`
    : 'He has no other sport on his profile: do not bring one in.'
  const talk = easy
    ? 'The talk test as his guide: he should be able to talk in full sentences the whole way; if he can\'t, slow down.'
    : `The talk test as his guide: in the hard parts he can only get a word or two out${health ? ', hard but never all-out' : ''}; in the easy parts he gets back to full sentences before the next one.`
  return `\nWHY ${entry.name.toUpperCase()} IS IN HIS PLAN${entry.day ? ` (${entry.day})` : ''}, the app's own reason: "${(entry.reason ?? '').replace(/"/g, "'")}". If he asks why it is there, answer in at most four short lines, no headers or lists:
1. That reason in your words and no other: never a cause the app did not give (never "your recovery days" unless the reason says it sits on a rest day, never a past session or an injury).
2. ${builds}
3. ${sport}
4. ${talk} NEVER a heart-rate number, beats per minute, a percentage of maximum or a zone number, even where the session's name in his plan carries one.${health ? ' A doctor has said to watch something: keep to effort words, as the app already caps his cardio by effort.' : ''}`
}

/** The prompt's lines for this message: the app's specific reason for an exercise he named, or ''. */
export function whyInPlanLines(message: unknown, whyInPlan: unknown, today: string | null = null, facts: CardioAnswerFacts = {}): string {
  if (typeof message !== 'string') return ''
  const { entry, askedDay, onAskedDay, all } = askedAbout(message, readWhyInPlan(whyInPlan), today)
  // A CARDIO SESSION he asks why about, with the app's reason: the four-line answer (the lead's ruling, 5 Dec 2026).
  // Only on a WHY question, because a cardio session is found by his words ("walk"), not a whole name.
  if (entry?.cardio && entry.reason && entry.specific && !(askedDay && !onAskedDay)) {
    return ASKS_WHY.test(message) && !mustNotRewrite('', message) ? cardioWhyLines(entry, facts) : ''
  }
  // THE DAY HE NAMED DOES NOT HOLD IT: the coach is given every day it is on, with the app's reason for each.
  if (askedDay && !onAskedDay && all.length > 0) {
    const days = all.map(e => `${e.day ?? '?'}${e.reason ? ` ("${e.reason.replace(/"/g, "'")}"${e.specific ? '' : ', which says what it is, not why it was chosen'})` : ' (no reason recorded)'}`).join('; ')
    return `\nHE ASKED ABOUT ${all[0].name.toUpperCase()} ON ${askedDay.toUpperCase()}, BUT HIS PLAN DOES NOT HAVE IT THAT DAY. It is on: ${days}. Say which day it is on; give only a reason listed here, and where none is about him, say you can't see why the app chose it and offer to swap it.`
  }
  if (!entry || !entry.specific || !entry.reason) return ''
  return `\nWHY ${entry.name.toUpperCase()} IS IN HIS PLAN, the app's own reason: "${entry.reason.replace(/"/g, "'")}". If he asks why it is there, give this reason in your words and nothing else: no cause of your own (a past session, recovery, blood flow, an injury he has not told the app about).`
}
