import { questionAsksSlot, questionPartOf } from './onboarding-chip-match'
import { ONBOARDING_SLOTS, numericGroupFor, type SlotKey } from './onboarding-slots'
import { hasSafetyWording } from './setup-reply-clean'

// ---------------------------------------------------------------------------
// ONE QUESTION AT A TIME (his setup, 13 Nov 2026: "it started asking multiple questions at once which broke the
// process"). Three screenshots, one cause: the app's step-in (the "Up to 3, then back" counter and the dead-end
// guard) put its own question, with its own card, UNDER a coach reply that had already asked a setup question with a
// card. The counter had been tripped by a question he could not answer (a bare "110kg" nothing kept), so from then on
// EVERY turn carried two questions: recovery and male/female, training style and cardio.
//
// The rules this file holds, so the component and a gate ask the same thing:
//   1. A coach reply that asks a SETUP question (it carries a card, names its question, or its question sentence
//      asks something setup has not got yet) is never given a second one. The app steps aside.
//   2. When the app must step in over a coach question that is NOT a setup question (his "Up to 3, then back", the
//      fourth follow-up on something he volunteered), the app's question REPLACES the coach's, rather than sitting
//      under it. The coach's reaction stays; only its question goes.
// ---------------------------------------------------------------------------

export interface TurnMessage {
  role: 'user' | 'assistant'
  content: string
  slotCard?: string
  asksSlot?: string
  isReceipt?: boolean
}

/** Does this message ask a question at all (a card counts: the card IS a question)? */
function asksSomething(m: TurnMessage): boolean {
  return m.role === 'assistant' && !m.isReceipt && (!!m.slotCard || !!m.asksSlot || m.content.includes('?'))
}

/**
 * Does this coach turn already ask a setup question? A card or a named question counts; so does a question sentence
 * that asks for something setup has not been told yet (open or not yet reached: "was that 110kg for your squat, bench
 * or deadlift?" asks about lifts whose boxes are not on screen yet).
 */
export function coachAskedSetupQuestion(newMessages: readonly TurnMessage[], confirmed: ReadonlySet<string>): boolean {
  for (const m of newMessages) {
    if (m.role !== 'assistant' || m.isReceipt) continue
    if (m.slotCard || m.asksSlot) return true
    if (!m.content.includes('?')) continue
    const q = questionPartOf(m.content)
    if (ONBOARDING_SLOTS.some(s => !confirmed.has(s.key) && questionAsksSlot(s.key as SlotKey, q))) return true
  }
  return false
}

/**
 * The text with its question sentences taken out: what the coach said, without what it asked. Empty when the message
 * was nothing but a question.
 */
export function withoutQuestions(text: string): string {
  const sentences = (text.match(/[^.!?]+[.!?]*/g) ?? []).map(s => s.trim()).filter(Boolean)
  return sentences.filter(s => !s.includes('?')).join(' ').trim()
}

/**
 * Take the questions out of this turn's coach messages, in place, so the app's own question can be the only one.
 * Cards are left to the caller (a card is a question too; the callers decide which card stays). A message left with
 * no words is dropped.
 */
export function dropCoachQuestions<M extends TurnMessage>(newMessages: M[]): M[] {
  const out: M[] = []
  for (const m of newMessages) {
    if (m.role !== 'assistant' || m.isReceipt || m.slotCard || m.asksSlot || !m.content.includes('?')) { out.push(m); continue }
    const kept = withoutQuestions(m.content)
    if (kept) out.push({ ...m, content: kept })
  }
  return out
}

/** How many questions does this turn put in front of him? The invariant the gate and the driver hold to one. */
export function questionsInTurn(newMessages: readonly TurnMessage[]): number {
  return newMessages.filter(asksSomething).length
}

// ---------------------------------------------------------------------------
// A WEIGHT WITH NO SET BEHIND IT (the same setup: he typed "110kg", the coach said "Got it." and asked for all three
// lifts, nothing was kept, and when he asked "Which exercise did I mean?" the app moved on). His 11 Nov ruling
// "Weight and reps" already refuses to keep a weight with no reps; what was missing is the APP asking which lift and
// how many reps, with the boxes, at the moment he gives one.
// ---------------------------------------------------------------------------

const LIFT_NAMES: Array<[RegExp, string]> = [
  [/\bsquat/i, 'squat'],
  [/\bbench|\bpress\b/i, 'bench press'],
  [/\bdead\s?lift|\bdeads?\b/i, 'deadlift'],
]

/**
 * The weight in a message that gives one and nothing that makes it a set: "110kg", "about 110", "I squat 110". Returns
 * the weight as it should be said back ("110 kg") and the lift he named, if exactly one. Undefined for a set ("100 x 5",
 * "100 for 5", "5 reps"), for more than one number, and for anything that is not about a weight.
 */
export function bareLiftWeight(text: string): { weight: string; lift?: string } | undefined {
  const t = text.trim()
  // A question ("was it 110kg?") is never an answer: its question mark is left over below and turns it away.
  if (!t) return undefined
  // A set ("110 x 5", "100 for 5", "5 reps at 100") always has a second number or a word that is not filler, so the
  // two checks below turn it away. A separate set test measured as doing nothing (a MISSED mutation) and was deleted.
  // Two numbers ("100, 150") are never bare: the second is left over below and turns it away (a separate count of the
  // numbers measured as doing nothing, a MISSED mutation, and was deleted).
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilos?|lbs?|pounds?)?\b/i)
  if (!m) return undefined
  const value = Number(m[1].replace(',', '.'))
  const unit = m[2] ? (/^(lb|lbs|pound|pounds)$/i.test(m[2]) ? 'lb' : 'kg') : 'kg'
  // A barbell lift with a plate on it, up to well past a world record: anything outside is not a lift weight.
  const plausible = unit === 'kg' ? value >= 20 && value <= 500 : value >= 45 && value <= 1100
  if (!plausible) return undefined
  // Nothing but the weight, a unit, and at most a lift name and a few filler words.
  const rest = t.replace(m[0], ' ').replace(/\b(i|i'm|im|my|on|the|about|around|roughly|maybe|probably|do|did|can|lift|lifting|is|was|it|its|it's|ish|approx|approximately|barbell|back)\b/gi, ' ')
  const named = LIFT_NAMES.filter(([re]) => re.test(t))
  const restWithoutLifts = named.reduce((s, [re]) => s.replace(new RegExp(re.source, 'gi'), ' '), rest)
  if (restWithoutLifts.replace(/[\s,.!-]+/g, '').replace(/s\b/g, '').length > 0) return undefined
  return { weight: `${m[1].replace(',', '.')} ${unit}`, lift: named.length === 1 ? named[0][1] : undefined }
}

// ---------------------------------------------------------------------------
// LIFTS TYPED AS SETS, EACH NAMED (the setup walk, 14 Nov 2026): "squat 110 for 5, bench 80 for 8, deadlift 140 for
// 5" typed under the lift boxes saved nothing unless the coach recorded it, and a coach that did not left the boxes
// asked again and again. The app reads typed days and usual meals itself; it reads named sets the same way. Only a
// part of the message naming exactly ONE lift with a weight AND reps counts ("Weight and reps", his 11 Nov ruling):
// a bare number, or a number between two lift names, is never assigned.
// ---------------------------------------------------------------------------
const LIFT_KEYS: Array<[RegExp, 'knownSquatKg' | 'knownBenchKg' | 'knownDeadliftKg']> = [
  [/\bsquat/i, 'knownSquatKg'],
  [/\bbench/i, 'knownBenchKg'],
  [/\bdead\s?lift|\bdeads?\b/i, 'knownDeadliftKg'],
]

/** The sets he typed, by lift, as "110 kg x 5" / "225 lb x 3". Empty when nothing is plainly a named set. */
export function namedLiftSets(text: string): Partial<Record<'knownSquatKg' | 'knownBenchKg' | 'knownDeadliftKg', string>> {
  const out: Partial<Record<'knownSquatKg' | 'knownBenchKg' | 'knownDeadliftKg', string>> = {}
  for (const part of text.split(/[,;\n]|\band\b/i)) {
    const lifts = LIFT_KEYS.filter(([re]) => re.test(part))
    if (lifts.length !== 1) continue
    const m = part.match(/(\d+(?:\.\d+)?)\s*(kg|kgs|kilos?|lbs?|pounds?)?\s*(?:x|×|\*|for)\s*(\d{1,2})\b/i)
    if (!m) continue
    const unit = m[2] && /^(lb|lbs|pound|pounds)$/i.test(m[2]) ? 'lb' : 'kg'
    out[lifts[0][1]] = `${m[1]} ${unit} x ${m[3]}`
  }
  return out
}

// ---------------------------------------------------------------------------
// ONE QUESTION INSIDE ONE SENTENCE (his fresh setup, 21 Dec 2026): "how many meals a day works for you, and do you
// have any dietary preferences or allergies?" is one sentence with two setup questions in it, so a rule counting
// question marks (setup-reply-clean.ts) lets it through. Where a question sentence asks two or more setup questions
// still open, the app keeps ONE: the part of the sentence asking the question the coach put a card under, else the
// first part that asks one. Where the sentence cannot be cut cleanly, the app's own wording for that question replaces
// it. The rest of the message (what the coach said before the question) stays.
// ---------------------------------------------------------------------------

/** Where a run-on question can be cut: ", and do you ...", " and are you ...", "; also ...". */
const JOIN = /\s*(?:,|;)?\s+(?:and|also|plus|or)\s+(?=(?:do|does|did|are|is|any|anything|what|which|how|have|has|can|could|would|should|will|when|where)\b)|\s*;\s*/i

export function oneSetupQuestion(
  text: string,
  open: ReadonlySet<string>,
  preferred?: string,
  canonical?: (key: SlotKey) => string,
): { text: string; slot?: SlotKey; cut: boolean } {
  const q = questionPartOf(text)
  if (!q || !q.includes('?')) return { text, cut: false }
  // Date of birth, height and weight are ONE card, so one question: a group counts once, by its first slot.
  const groupOf = (k: SlotKey) => (numericGroupFor(k)[0] ?? k) as SlotKey
  const asked = [...new Set(ONBOARDING_SLOTS.filter(s => open.has(s.key) && questionAsksSlot(s.key as SlotKey, q)).map(s => groupOf(s.key as SlotKey)))]
  if (asked.length < 2) return { text, slot: asked[0], cut: false }
  const want = preferred && asked.includes(groupOf(preferred as SlotKey)) ? groupOf(preferred as SlotKey) : undefined
  const pieces = q.replace(/\?\s*$/, '').split(JOIN).map(p => p.trim()).filter(Boolean)
  const asksIn = (p: string) => [...new Set(ONBOARDING_SLOTS.filter(s => open.has(s.key) && questionAsksSlot(s.key as SlotKey, `${p}?`)).map(s => groupOf(s.key as SlotKey)))]
  const asking = (p: string) => asksIn(p)[0]
  const pick = want ? pieces.find(p => { const ks = asksIn(p); return ks.length === 1 && ks[0] === want })
    : pieces.find(p => asksIn(p).length === 1)
  const at = text.lastIndexOf(q)
  // Two questions with something said between them cannot be cut by position: left whole rather than doubled.
  if (at < 0) return { text, slot: asked[0], cut: false }
  const before = text.slice(0, at).trimEnd()
  // A warning said after the question is kept (22 Dec 2026): the cut is about the question, never about advice.
  const after = (text.slice(at + q.length).match(/[^.!?]+[.!?]*/g) ?? []).map(x => x.trim()).filter(x => x && hasSafetyWording(x)).join(' ')
  if (pick) {
    const kept = `${pick.charAt(0).toUpperCase()}${pick.slice(1)}?`
    return { text: [before, kept, after].filter(Boolean).join(' '), slot: asking(pick), cut: true }
  }
  const slot = want ?? asked[0]
  const own = canonical ? canonical(slot) : (ONBOARDING_SLOTS.find(s => s.key === slot)?.question ?? q)
  return { text: [before, own, after].filter(Boolean).join(' '), slot, cut: true }
}
