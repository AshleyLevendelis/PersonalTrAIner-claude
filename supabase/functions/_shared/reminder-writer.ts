// ---------------------------------------------------------------------------
// THE COACH WRITES THE MESSAGE; THE APP CHECKS IT.
//
// Ashley's ruling, 6 Nov 2026, "Coach writes, app checks" (over warmer fixed
// sentences and over leaving them). Since his brief of 22 Dec 2026, "Coach
// messages that actually coach", a message is written about ONE FACT
// (coach-says.ts) and the app's own sentence about the same fact goes when a
// check fails (writeMoment below). The chat opener is written the same way.
//
// The coach is never given her meals, her diet or her allergies, so it may
// never NAME A FOOD: a message that suggested almonds to someone with a nut
// allergy would be a safety defect in words nobody reviewed.
//
// THE CHECKS (checkCoachLine), each a reason a written line is refused:
//   - empty, over 240 characters, or more than three sentences;
//   - formatting, a list, or an app marker;
//   - a number the fixed sentence does not carry (the coach never invents one);
//   - a food named;
//   - a wrong claim about her day (today-claim.ts, the chat's own check);
//   - talk about being an AI;
//   - more than one emoji;
//   - a message carrying one-tap answers that does not end on a question;
//   - an exercise, kit, body part or session type that today's plan does not hold, a physiology reason the app never
//     gave ("plateau", "nervous system"), or praise with no fact behind it (3 Dec 2026, plan-names-claim.ts).
// Any refusal, a slow or failed call, or no key: the app's own sentence goes.
//
// Everything that touches the world is handed in (`call`), so
// test:reminder-writer drives this exact code with a fake.
// ---------------------------------------------------------------------------
import { detectTodayClaim } from './today-claim.ts'
import { strayTrainingWord, unfoundedPraise, type TrainingFacts } from './plan-names-claim.ts'
import { namesInventedCause } from './dose-claim.ts'
import { planPromiseReason } from './plan-promise.ts'
import { coachButtons, coachParts, coachSays, type FactData, type Parts, type SaidFinding } from './coach-says.ts'

export const MAX_REMINDER_CHARS = 240

/**
 * WHO IS WRITING (Ashley's brief, 25 Nov 2026: "still robotic, still no personality, still not enthusiastic"): the same
 * coach as the chat (chat-gemini §0), so a reminder and a reply sound like one person.
 */
export const COACH_PERSONA = "You are this person's coach and training partner: sharp, upbeat, grounded and genuinely invested in them. You know your stuff, you have been watching their week, you know what is coming next, and you talk like a real person: contractions, everyday words, real energy about real progress, no fake hype, no corporate filler."

/** Words that name a food or a drink. A reminder never knows her allergies, so it never names one. */
export const FOOD = /\b(?:nuts?|peanuts?|almonds?|cashews?|walnuts?|milk|yog(?:h)?urts?|cheese|eggs?|fish|salmon|tuna|prawns?|shrimp|shellfish|soy|soya|tofu|wheat|bread|toast|oats?|porridge|rice|pasta|potato(?:es)?|chicken|beef|pork|turkey|ham|bacon|steak|lentils?|beans?|chickpeas?|hummus|banana|apples?|berries|fruit|shakes?|whey|protein\s+bars?|bars?|smoothies?|coffee|tea|juice|sesame|quark|skyr|cottage)\b/i
const AI_TALK = /\b(?:as an ai|i'?m an ai|language model|i am an ai)\b/i
const EMOJI = /\p{Extended_Pictographic}/gu

function sentenceCount(t: string): number {
  return t.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean).length
}

export type ReminderCheck = { ok: true; text: string } | { ok: false; why: string }

/** What a coach-written line is checked against: the fixed sentence it replaces, and her day. */
export interface LineRules {
  /** The app's own sentence: the only source of numbers the coach may use. */
  fixed: string
  partOfDay: 'morning' | 'afternoon' | 'evening' | null
  trainedToday: boolean | null
  /** When buttons answer a question, the message must END on exactly that question. */
  mustEndWith?: string | null
  /** The message carries one-tap answers (25 Nov 2026): it must end on a question. */
  mustEndQuestion?: boolean
  /**
   * TODAY'S CARD AS SHOWN, or what else the moment is about (3 Dec 2026, "heavy squats" on a pull day): the only
   * exercises, kit, body parts and session types the line may name (plan-names-claim.ts). Absent: it may name none.
   */
  training?: TrainingFacts
  /** The win this moment is about, by the words it can be named in; null when the moment is no win (no praise). */
  win?: string[] | null
}

/** Is this coach-written line safe to show in place of the fixed sentence? */
export function checkCoachLine(raw: string | null | undefined, r: LineRules): ReminderCheck {
  const text = (raw ?? '').replace(/^["“]|["”]$/g, '').trim()
  if (!text) return { ok: false, why: 'empty' }
  if (text.length > MAX_REMINDER_CHARS) return { ok: false, why: 'too long' }
  if (sentenceCount(text) > 3) return { ok: false, why: 'too many sentences' }
  if (/[\n#*_`[\]]|^\s*[-•\d]+[.)]\s/m.test(text)) return { ok: false, why: 'formatting or a list' }
  if (r.mustEndQuestion && !text.trimEnd().endsWith('?')) return { ok: false, why: 'offers something but does not end on the question its buttons answer' }
  if (r.mustEndWith && !text.toLowerCase().endsWith(r.mustEndWith.toLowerCase())) return { ok: false, why: 'does not end on the question its buttons answer' }
  const allowed = new Set(r.fixed.match(/\d+/g) ?? [])
  const stray = (text.match(/\d+/g) ?? []).filter(n => !allowed.has(n))
  if (stray.length > 0) return { ok: false, why: `a number it was not given (${stray.join(', ')})` }
  // "On the bar" is the barbell.
  const food = text.replace(/\bon the bar\b/gi, ' ').match(FOOD)
  if (food && !new RegExp(`\\b${food[0]}\\b`, 'i').test(r.fixed)) return { ok: false, why: `names a food (${food[0]})` }
  if (AI_TALK.test(text)) return { ok: false, why: 'talks about being an AI' }
  if ((text.match(EMOJI) ?? []).length > 1) return { ok: false, why: 'more than one emoji' }
  const claim = detectTodayClaim(text, { partOfDay: r.partOfDay, trainedToday: r.trainedToday })
  if (claim) return { ok: false, why: `a wrong claim about her day (${claim.kind})` }
  // The app's own sentence names only what the moment is about, so its words count as names (never as muscles).
  const strayWord = strayTrainingWord(text, { ...(r.training ?? {}), extra: [...(r.training?.extra ?? []), r.fixed] })
  if (strayWord) return { ok: false, why: `names training today's plan does not hold (${strayWord})` }
  if (namesInventedCause(text)) return { ok: false, why: 'gives a physiology reason the app never gave' }
  // A PROMISE OR A SCHEME THE APP CANNOT CARRY OUT (Builder E15): "next week we'll lock it in", "a 3-week rep cycle".
  const promise = planPromiseReason(text)
  if (promise) return { ok: false, why: `promises what the app cannot do (${promise.kind})` }
  // A FIX HELD BACK FOR THEM TO ASK FOR (Builder E15, "Normal, and there's a fix. Want it?"): say the fix.
  if (/\b(?:there'?s|i'?ve got|i have)\s+(?:a|an easy|a simple|one)\s+fix\b|\bwant (?:a|the|my) (?:fix|tip|trick)\b|\bwant it\?\s*$/i.test(text)) return { ok: false, why: 'holds the fix back for them to ask for' }
  const praise = unfoundedPraise(text, r.win ?? null)
  if (praise) return { ok: false, why: `praise with no win behind it (${praise})` }
  return { ok: true, text }
}

export interface WrittenReminder {
  text: string
  by: 'coach' | 'fixed'
  /** Why the coach's version was not used, when it was not. */
  why?: string
}

/**
 * What a writer may answer: the text, null, or the text with why there is none
 * (gemini.ts coachMessageLine). A bare null reads as "empty".
 */
export type WriterReply = string | null | { text: string | null; why?: string }

async function ask(call: (prompt: string) => Promise<WriterReply>, prompt: string): Promise<{ text: string | null; why?: string }> {
  try {
    const r = await call(prompt)
    return r !== null && typeof r === 'object' ? r : { text: r }
  } catch {
    return { text: null, why: 'error' }
  }
}

/**
 * WHAT IS KEPT ABOUT WHO WROTE IT (22 Dec 2026): by, and the reason with its
 * particulars cut off, so the same reason counts as one ("a number it was not
 * given (3)" and "(5)").
 */
export function writtenDetail(w: { by: 'coach' | 'fixed'; why?: string }): { by: 'coach' | 'fixed'; why?: string } {
  const why = w.why?.replace(/\s*\(.*\)\s*$/, '')
  return { by: w.by, ...(why ? { why } : {}) }
}

// ---------------------------------------------------------------------------
// THE CHAT OPENER, the same way (her ruling covered "reminders, the chat
// opener, check-ins"). The app still decides WHAT the opener is about
// (coach-opener.ts picks one thing from real data); the coach only says it in
// its own words. The app sends its fixed opener; nothing else about her is
// sent or needed, so the coach can only restate what the app already chose.
// ---------------------------------------------------------------------------

export interface OpenerAsk {
  /** The app's fixed opener, greeting included: the facts, and the fallback. */
  fixed: string
  partOfDay: 'morning' | 'afternoon' | 'evening' | null
  trainedToday: boolean | null
  /** The question its tap-buttons answer, when it has buttons: the message must end on it, word for word. */
  question: string | null
  /** Today's card as the chat shows it (3 Dec 2026): the only training the opener may name. */
  training?: TrainingFacts
  /** The win the opener is about, when it is one (a best); null: no praise. */
  win?: string[] | null
}

export function openerPrompt(a: OpenerAsk): string {
  return [
    COACH_PERSONA,
    'They have just opened the chat. Write the first message, the way a coach who has been watching their week texts.',
    `What the app wants said, plainly: "${a.fixed}"`,
    'Say the same thing in your own warm, natural words. Keep every fact exactly as given and add none: no new exercise, session, body part, day, number or food, and no praise the app did not give.',
    a.question ? `End with exactly this question, word for word: "${a.question}"` : 'If it asks a question, end on a question.',
    `It is ${a.partOfDay ?? 'today'} for them.${a.trainedToday === false ? ' Nothing has been trained or logged today.' : ''}`,
    'One or two short sentences, under 200 characters. No lists, no formatting, at most one emoji, never mention being an AI.',
    'Reply with the message only.',
  ].join('\n')
}

export async function writeOpener(a: OpenerAsk, call: ((prompt: string) => Promise<WriterReply>) | null): Promise<WrittenReminder> {
  if (!call) return { text: a.fixed, by: 'fixed', why: 'no writer' }
  const raw = await ask(call, openerPrompt(a))
  const checked = checkCoachLine(raw.text, {
    fixed: a.fixed, partOfDay: a.partOfDay, trainedToday: a.trainedToday,
    mustEndWith: a.question, training: a.training ?? {}, win: a.win ?? null,
  })
  return checked.ok ? { text: checked.text, by: 'coach' } : { text: a.fixed, by: 'fixed', why: raw.why ?? checked.why }
}

// ---------------------------------------------------------------------------
// A MESSAGE ABOUT A FACT (his brief of 22 Dec 2026, "Coach messages that actually coach"; docs/plans/coach-messages-that-
// coach.md step 4). It takes the place of the old reminders on the server now and in the app at step 7: the coach writes from the finding's
// three parts (coach-says.ts: what was noticed, what it means, the one thing to do), and the app's own sentence, which
// carries the same fact, goes when a check fails. A finding with no sentence is not written about at all.
//
// CHECKED BEYOND THE REMINDERS' CHECKS, each a reason a line is refused:
//   - it does not say what it is about, leaves out the fact's numbers, or leaves out the one thing to do;
//   - a number with a decimal is read whole, a number in words counts, and kilos and reps are never swapped;
//   - the weight goes the other way from the app's ("time to go up" over a weight that holds);
//   - form or technique (the app cannot see a set), a method the app does not run, a cause the log does not show (rest,
//     sleep, tiredness, food, unless the fact is that), an illness or a diagnosis, or anything that blames;
//   - a question when nothing is asked, or more than one, or one the buttons do not answer.
// A greeting is optional: "Hey" on every message is part of what read as preset.
// ---------------------------------------------------------------------------

export interface MomentAsk {
  finding: SaidFinding
  /** Their local date and part of the day. */
  today: string
  partOfDay: 'morning' | 'afternoon' | 'evening' | null
  trainedToday: boolean | null
  name?: string | null
}

/** Each a family of words, refused unless the app's own sentence uses the same word. */
const NOT_ITS_OWN: { why: string; re: RegExp }[] = [
  { why: 'comments on form', re: /\b(?:form|technique|posture|brac(?:e|ing)|elbows?|knees|depth|deeper|tempo|range of motion|lock(?:ed|ing)? ?out|bar path|full range|squeez(?:e|ing)|controlled|control the|chest up|back (?:flat|straight)|core tight|slow(?:er)? (?:reps?|on the way)|grip)\b/gi },
  { why: 'names an illness', re: /\b(?:ill|illness|sick|sickness|infections?|virus|flu|overtrain(?:ed|ing)|over-trained|hormon(?:es?|al)|cortisol|testosterone|stress(?:ed)?|anxi(?:ety|ous)|depress(?:ed|ion)|insomnia|apnoea|burn(?:ed|t)?[ -]?out|run[ -]down|immune|inflammation|dehydrat(?:ed|ion)|injur(?:y|ed|ies)|strain(?:ed)?|doctor|medical|symptoms?|condition)\b/gi },
  { why: 'blames', re: /\b(?:miss(?:ed|ing)?|skip(?:ped|ping)?|should(?:'ve| have|n't have)|only|just \d+|behind|fell off|falling off|let (?:me|us|yourself|the team|anyone) down|let ?down|excuses?|lazy|slack(?:ed|ing)?|fail(?:ed|ure|ing)?|disappoint(?:ed|ing)|poor|bad|weak(?:er)?|no good|guilt(?:y)?|slipp(?:ed|ing))\b/gi },
  { why: 'gives a cause the log does not show', re: /\b(?:rest(?:s|ed|ing)?(?! of\b)|tired(?:ness)?|fatigued?|sle(?:ep|eping|pt)|recover(?:y|ed|ing)?|fuel(?:led|ling)?|hydrat(?:e|ed|ion)|eat(?:en|ing)?|ate|food|warm(?:ed|ing)?[ -]?up|rush(?:ed|ing)?|too fast|energy|because)\b/gi },
  { why: 'offers a method the app does not run', re: /\b(?:drop ?sets?|super ?sets?|rest[ -]pause|paus(?:e|ed) reps?|back[ -]?off sets?|amrap|1 ?rm|one[ -]rep max|percent|negatives|eccentrics?|partials?|cluster|wave|cycle|programme|program|deload|to failure|spotter|chalk|belt up|straps?)\b|%/gi },
]
const UPWARD = /\b(?:go(?:es|ing)? up|mov(?:e|es|ing) up|step(?:s|ping)? up|heavier|increas(?:e|es|ing)|bump(?:s|ing)?|add(?:s|ing)? (?:some |more |a (?:little|bit) )?(?:weight|kilos?|kg|load|plates?))\b/i
const DOWNWARD = /\b(?:go(?:es|ing)? down|com(?:e|es|ing) down|step(?:s|ping)? down|drop(?:s|ping)? (?:to|the weight|it|back)|lighter|lighten|back(?:ing)? off|reduc(?:e|es|ing)|less weight|take (?:some |a bit of )?weight off)\b/i
/** MORE ASKED OF THEM, refused on a lift the app holds them back on (`gentle`, `careful`); "no need to push it" is not asking. */
const PUSH = /\b(?:push(?:es|ing)?|beat(?:s|ing)?|one better|one more|(?:more|extra|another) reps?|reps? more|harder|all[ -]out|go(?:ing)? (?:hard|for it|after)|chas(?:e|ing)|smash(?:ing)?|crush(?:ing)?|max(?:ing)? out)\b/i
const NOT_PUSHING = /\b(?:no need to|no point|don'?t|do not|never|without|not) (?:push|beat|chas)\w*/gi
/** The plan called done, refused where most of it was not; and a run said of last week, refused where the log holds none. */
const PLAN_DONE = /\b(?:finish(?:ed|ing)?|complet(?:e|ed|ing|ion)|done|got through|made it|all (?:of )?(?:your |the )?(?:\d+|four|eight|twelve|sixteen) weeks)\b/i
const RAN_LAST_WEEK = /\blast week\b|\byou(?:'ve| have)? (?:ran|run|did|done|managed)\b/i
const WORD_NUMBERS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, twice: 2, couple: 2, dozen: 12 }

/** Every number in a line, whole ("82.5"), words included; and those said of kilos or of reps and sets. */
function numbersIn(t: string): { all: Set<number>; kg: Set<number>; reps: Set<number> } {
  const plain = t.toLowerCase().replace(new RegExp(`\\b(${Object.keys(WORD_NUMBERS).join('|')})\\b`, 'g'), w => String(WORD_NUMBERS[w]))
  const of = (re: RegExp) => new Set([...plain.matchAll(re)].map(m => Number(m[1])))
  return { all: of(/(\d+(?:\.\d+)?)/g), kg: of(/(\d+(?:\.\d+)?) ?(?:kg|kilos?)\b/g), reps: of(/(\d+(?:\.\d+)?) (?:more |clean |good |solid )?(?:reps?|sets?)\b/g) }
}
/** Is one of these words in the text, whole? A number may carry its unit ("77.5kg"). */
const has = (text: string, words: readonly string[]) => words.some(w => new RegExp(`(?<![\\w.])${w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!${/^\d/.test(w) ? '\\d' : '\\w'}|\\.\\d)`, 'i').test(text))
/** What the message is about, by any word it may be said with: the lift's own words, never just its kit. */
const KIT_WORDS = /\b(?:barbell|dumbbell|machine|cable|smith|band|kettlebell|single|arm|leg|close|grip|seated|incline|the|and|of)\b/gi
function aboutWords(p: Parts): string[] {
  return [...new Set(p.names.flatMap(n => [n, ...n.replace(KIT_WORDS, ' ').split(/[^A-Za-z-]+/).filter(w => w.length > 2)]).flatMap(w => [w, w.replace(/s$/i, ''), `${w}s`]))].filter(w => w.length > 2)
}

/** The brief the coach writes from, or null when the finding has no sentence. */
export function momentBrief(a: MomentAsk): string | null {
  const parts = coachParts(a.finding, { today: a.today }), fixed = coachSays(a.finding, { today: a.today })
  if (!parts || !fixed) return null
  const { chips, asks } = coachButtons(a.finding, { today: a.today })
  const name = (a.name ?? '').trim()
  return [
    COACH_PERSONA,
    'Write ONE text message to them about something real in their training. Two or three short sentences, under 220 characters, UK English.',
    `WHAT YOU NOTICED: ${parts.noticed}`,
    parts.means ? `WHAT IT MEANS: ${parts.means}` : '',
    `THE ONE THING TO DO: ${parts.action}`,
    `Say all of it, in the order the plain version below has it, the way you would text someone you know. It is ${a.partOfDay ?? 'daytime'} for them.${name ? ` You may use their name, ${name}, or not.` : ''} A greeting is optional; go straight in where you can.`,
    asks ? `End on ONE short question that these buttons answer: ${chips.map(c => `"${c}"`).join(' / ')}.` : 'Ask nothing: no question at all.',
    'Every number exactly as given, with its unit, and no other number. Add no other advice and no reason that is not above. Never comment on form or technique (you cannot see it), never name an illness, never name a food, never blame them or mention what they did not do. Praise only what is above, by name. No lists, no formatting, at most one emoji, never mention being an AI.',
    `A plain version, for the facts: "${fixed}" Say it your own way.`,
    'Reply with the message only.',
  ].filter(Boolean).join('\n')
}

/** Is this coach-written message safe to send in place of the app's own sentence? */
export function checkMoment(raw: string | null | undefined, a: MomentAsk): ReminderCheck {
  const parts = coachParts(a.finding, { today: a.today }), fixed = coachSays(a.finding, { today: a.today })
  if (!parts || !fixed) return { ok: false, why: 'no fact to say' }
  const { asks } = coachButtons(a.finding, { today: a.today })
  const lift = (a.finding.data as Partial<FactData['short_set']> | undefined)?.lift
  const given = numbersIn(fixed)
  // "Three" in the app's sentence allows "3" here; the check below reads every number whole.
  const base = checkCoachLine(raw, {
    fixed: `${fixed} ${[...given.all].join(' ')}`, partOfDay: a.partOfDay, trainedToday: a.trainedToday, mustEndQuestion: asks,
    training: { extra: [fixed, ...parts.names, lift?.name] }, win: parts.win ?? null,
  })
  if (!base.ok) return base
  const text = base.text

  // "Morning Sam" in the evening: the day check below the greeting reads only "Morning," and "Good morning".
  const greets = /^(?:good )?(morning|afternoon|evening)\b/i.exec(text)?.[1].toLowerCase()
  if (greets && a.partOfDay && greets !== a.partOfDay) return { ok: false, why: `a wrong claim about their day (${greets})` }

  const said = numbersIn(text)
  const stray = [...said.all].filter(n => !given.all.has(n))
  if (stray.length > 0) return { ok: false, why: `a number it was not given (${stray.join(', ')})` }
  if ([...said.kg].some(n => !given.kg.has(n)) || [...said.reps].some(n => given.kg.has(n) && !given.reps.has(n))) return { ok: false, why: 'a number said of the wrong thing' }
  if (given.all.size > 0 && said.all.size === 0) return { ok: false, why: "leaves out the fact's number" }
  if (!has(text, aboutWords(parts))) return { ok: false, why: 'does not say what it is about' }
  if (!has(text, parts.keys)) return { ok: false, why: 'leaves out the one thing to do' }
  const questions = (text.match(/\?/g) ?? []).length
  if (questions > (asks ? 1 : 0)) return { ok: false, why: asks ? 'more than one question' : 'asks something with nothing to answer it' }

  // A lift's own words are never the coach's comment ("close-grip bench", "band row").
  const bare = [...parts.names].sort((x, y) => y.length - x.length).reduce((t, n) => t.split(n.toLowerCase()).join(' '), text.toLowerCase())
  for (const { why, re } of NOT_ITS_OWN) {
    const own = new Set((fixed.toLowerCase().match(re) ?? []).map(w => w.trim()))
    const word = (bare.match(re) ?? []).find(w => !own.has(w.trim()))
    if (word) return { ok: false, why: `${why} (${word.trim()})` }
  }
  // WHAT THE FACT LEAVES OUT IS NOT PUT BACK (24 Dec 2026): the app's own sentences stopped saying each of these, so the coach's do.
  const d = (a.finding.data ?? {}) as { gentle?: boolean; careful?: boolean; finished?: boolean; ran?: boolean; stretch?: unknown; first?: boolean }
  if ((d.gentle || d.careful) && PUSH.test(bare.replace(NOT_PUSHING, ' '))) return { ok: false, why: 'asks for more on a lift held back' }
  if (a.finding.id === 'plan_done' && !d.finished && PLAN_DONE.test(text)) return { ok: false, why: 'says the plan was done' }
  if (a.finding.id === 'run_ahead' && (d.stretch || d.first) && !d.ran && RAN_LAST_WEEK.test(text)) return { ok: false, why: 'says a run the log does not hold' }
  if (parts.way !== 'up' && UPWARD.test(bare) && !UPWARD.test(fixed)) return { ok: false, why: 'sends the weight the wrong way' }
  if (parts.way !== 'down' && DOWNWARD.test(bare) && !DOWNWARD.test(fixed)) return { ok: false, why: 'sends the weight the wrong way' }
  return { ok: true, text }
}

/** THE MESSAGE TO SEND: the coach's words when they pass, else the app's sentence; null when the finding has none. */
export async function writeMoment(a: MomentAsk, call: ((prompt: string) => Promise<WriterReply>) | null): Promise<WrittenReminder | null> {
  const fixed = coachSays(a.finding, { today: a.today })
  if (!fixed) return null
  const brief = momentBrief(a)
  // The lapse, birthday and time messages are the app's own words as they stand.
  if (!brief) return { text: fixed, by: 'fixed', why: 'as written' }
  if (!call) return { text: fixed, by: 'fixed', why: 'no writer' }
  const raw = await ask(call, brief)
  const checked = checkMoment(raw.text, a)
  return checked.ok ? { text: checked.text, by: 'coach' } : { text: fixed, by: 'fixed', why: raw.why ?? checked.why }
}
