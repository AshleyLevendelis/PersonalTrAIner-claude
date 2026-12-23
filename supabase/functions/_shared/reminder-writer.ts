// ---------------------------------------------------------------------------
// THE COACH WRITES THE REMINDER; THE APP CHECKS IT.
//
// Ashley's ruling, 6 Nov 2026, "Coach writes, app checks" (over warmer fixed
// sentences and over leaving them): a reminder is written fresh by the coach
// from her real day, in its warm voice with a why, so it is never the same
// twice. The app checks it says nothing untrue and sends a warm fixed sentence
// (coach-moments.ts `coachMessage`) when it does not pass.
//
// WHAT THE COACH IS GIVEN: only facts the app holds about this moment, the
// same ones the fixed sentence is built from. It is never given her meals,
// her diet or her allergies, so it may never NAME A FOOD: a reminder that
// suggested almonds to someone with a nut allergy would be a safety defect in
// a message nobody reviewed.
//
// THE CHECKS (checkReminder), each a reason a written message is refused:
//   - empty, over 240 characters, or more than three sentences;
//   - formatting, a list, or an app marker;
//   - a number the fixed sentence does not carry (the coach never invents one);
//   - a food named;
//   - a wrong claim about her day: that she trained when nothing is logged,
//     or the wrong part of the day (today-claim.ts, the chat's own check);
//   - talk about being an AI;
//   - more than one emoji;
//   - not opening with a greeting: her WhatsApp shape ("Hey Ashley, are you ready..."), widened 25 Nov 2026 to
//     the time of day ("Morning Ashley, ...") so every reminder does not start with the same word;
//   - a message carrying one-tap answers that does not end on a question;
//   - an exercise, kit, body part or session type that today's plan does not hold, a physiology reason the app never
//     gave ("plateau", "nervous system"), or praise with no fact behind it (3 Dec 2026, plan-names-claim.ts).
// Any refusal, a slow or failed call, or no key: the fixed sentence goes.
//
// Everything that touches the world is handed in (`call`), so
// test:reminder-writer drives this exact code with a fake.
// ---------------------------------------------------------------------------
import type { CoachMoment, MomentFacts } from './coach-moments.ts'
import { detectTodayClaim } from './today-claim.ts'
import { strayTrainingWord, unfoundedPraise, type TrainingFacts } from './plan-names-claim.ts'
import { namesInventedCause } from './dose-claim.ts'
import { stallBrief } from './stall-words.ts'
import { planPromiseReason } from './plan-promise.ts'
import { coachButtons, coachParts, coachSays, type FactData, type Parts, type SaidFinding } from './coach-says.ts'

export const MAX_REMINDER_CHARS = 240

/**
 * WHO IS WRITING (Ashley's brief, 25 Nov 2026: "still robotic, still no personality, still not enthusiastic"): the same
 * coach as the chat (chat-gemini §0), so a reminder and a reply sound like one person.
 */
export const COACH_PERSONA = "You are this person's coach and training partner: sharp, upbeat, grounded and genuinely invested in them. You know your stuff, you have been watching their week, you know what is coming next, and you talk like a real person: contractions, everyday words, real energy about real progress, no fake hype, no corporate filler."

/** A reminder opens with a greeting (her 6 Nov "Hey Ashley" shape, widened 25 Nov 2026 to fit the time of day). */
export const GREETING = /^(?:hey|hi|morning|good morning|afternoon|good afternoon|evening|good evening)\b/i

/** The part of the day on her clock, in the today-claim check's words. */
export function partOfDayFor(hour: number): 'morning' | 'afternoon' | 'evening' {
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
}

/** What this moment is for, said to the coach. Only what the app knows. */
function purpose(moment: CoachMoment, f: MomentFacts): string {
  switch (moment.key) {
    case 'workout_today': {
      const t = f.todaySession
      return t
        ? `Today's session is ${t.name}${t.lift && t.weight ? `, built around ${t.lift} at ${t.weight}` : ''}, and nothing is logged yet. Name the session, and get them keen for it.`
        : 'Today is a training day and nothing is logged yet. Get them ready and keen for it.'
    }
    case 'load_clash': {
      const c = f.clash
      const t = f.todaySession
      return `Today's session is ${t?.name ?? 'a training session'}${c?.lift ? `, built around ${c.lift}` : ''}, a heavy leg day, and they have ${c?.activity ?? 'a hard class'} ${c?.when === 'yesterday' ? 'yesterday, so their legs may be tired' : 'on the same day'}. Say the clash in a line${c?.when === 'today' ? ', tell them to lift first' : ''}, and offer to trim the extra exercises today while keeping ${c?.lift ?? 'the main lift'} as planned. End on that offer as one short question.`
    }
    case 'pattern_spotted': {
      const p = f.pattern
      // THE FINDING AND ITS ONE OPTION IN ONE MESSAGE (Builder E15, progression-options.ts), never a teaser to ask about.
      if (p?.kind === 'stuck_lift') return stallBrief(p)
      if (p?.kind === 'too_hard') return `They have answered "too hard" on ${p.times} lifts in the last week. Say tiredness is building, and offer a lighter next session so they recover. End on that offer as one short question.`
      return `Their protein has been under target on ${p?.days ?? 3} days running. Say so, and that a protein snack in the evening would close most of the gap; offer to add one to their day, as one short question. Never name a food.`
    }
    case 'session_feel': return `They finished a session ${f.finishedWhen ?? 'earlier'}. Ask how it felt; their answer helps you adjust the next one.`
    case 'session_not_logged': return "Today's planned session is still waiting and the day is getting on. Encourage a session, even a shorter one, without guilt."
    case 'missed_yesterday': return "Yesterday's planned session did not happen. Be kind, no guilt, and ask whether to move it or let it go."
    case 'comeback': return 'Nothing has been logged for three days. Do NOT mention what was missed. Offer one small, easy next step for today, warmly, with no guilt.'
    case 'door_open': return 'Nothing has been logged for two weeks. Say, warmly and with no pressure, that the door is open whenever they want to start again, and that it will start gently. Ask nothing of them.'
    case 'week_review': {
      // WHAT MOVED AND WHAT DRAGGED (25 Nov 2026): the week's bests by name and number, and the one thing to change.
      const bests = (f.weekBests ?? []).map(b => `${b.lift} ${b.best}`).join(' and ')
      const p = f.pattern
      const drag = !p ? '' : p.kind === 'stuck_lift' ? ` What dragged, said with its one fix in the same message: ${stallBrief({ ...p, sessions: 3 })}`
        : p.kind === 'too_hard' ? ` What dragged: ${p.times} lifts marked too hard; offer to make their next session lighter.`
          : ` What dragged: protein under target ${p.days} days running; a protein snack in the evening would close most of it, so offer to add one.`
      return `It is Saturday. This week so far: ${f.weekSessionsDone ?? 0} of ${f.weekSessionsPlanned ?? 0} planned sessions done.${bests ? ` What moved: a new best on ${bests}; name it with its number and sound pleased about it.` : ''}${drag}${drag ? '' : ' Offer to adjust next week.'} No guilt, and end on the one offer as a short question.`
    }
    case 'plan_week': return 'It is Sunday. Offer to plan next week together: which days suit training, and any meals out. One short question.'
    case 'meal_not_logged': return (f.mealsAccountedToday ?? 0) >= 1
      ? 'Only one meal is logged on Nutrition today. Encourage adding the rest so the day adds up.'
      : 'Nothing is logged on Nutrition yet today. Encourage adding what they have eaten.'
    case 'protein_short': return 'They are behind on their protein target today. Encourage closing the gap this evening, with one short why. Never name a food.'
    case 'block_review': return 'A training block just finished. Be glad, and offer to look at what moved.'
    case 'beat_target': return 'They have been beating the weights you set. Say what that means, and offer to raise them.'
    default: return moment.text
  }
}

/** The brief the coach writes from. */
export function reminderPrompt(moment: CoachMoment, f: MomentFacts): string {
  const name = (f.name ?? '').trim()
  return [
    COACH_PERSONA,
    'Write ONE text message to them, the way a coach who has been watching their week texts. It must give them something: a heads-up, the session, a fix or an offer. Never a message that only checks in.',
    `What it is for: ${purpose(moment, f)}`,
    `It is ${partOfDayFor(f.localHour)} for them.${f.loggedToday ? '' : ' Nothing has been trained or logged today.'}`,
    `Start with a greeting that fits the time of day ("Hey", ${f.localHour < 12 ? '"Morning"' : f.localHour >= 17 ? '"Evening"' : '"Afternoon"'})${name ? `, then "${name}"` : ''}, and keep it to one or two short sentences, under 200 characters. Lead with the thing that matters, not with small talk.`,
    'Where it fits, add one short why in plain words, so they learn something.',
    (moment.chips ?? []).length > 0 ? `It offers something: end on ONE short question, and the app puts these answers under it: ${moment.chips.map(c => `"${c}"`).join(' / ')}. Make the question one those answer.` : '',
    'Rules: no number unless it is one given above; never name an exercise, a piece of kit, a body part or a kind of session that is not named above (if no session is named, name none); never praise them for something the facts above do not say; never name a food or a drink; never say they trained, ate or did anything the facts above do not say; no lists, no formatting; at most one emoji; never mention being an AI.',
    `For reference, a plain version: "${moment.text}" Write your own, warmer and more natural; do not copy it.`,
    'Reply with the message only.',
  ].filter(Boolean).join('\n')
}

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
  /** Reminders open "Hey" (her WhatsApp shape); the chat opener greets as it likes. */
  mustOpenHey: boolean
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
  if (r.mustOpenHey && !GREETING.test(text)) return { ok: false, why: 'does not open with a greeting' }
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

/** The moments about today's card: its exercises are their facts. Every other moment is allowed only its own subject. */
const ABOUT_TODAY = new Set(['workout_today', 'session_not_logged', 'load_clash', 'session_feel'])

/** What the line may name, by the moment it is for (the lead's review of 3 Dec 2026, M1-M4). */
export function trainingFacts(moment: CoachMoment, f: MomentFacts): TrainingFacts {
  const p = f.pattern
  if (ABOUT_TODAY.has(moment.key)) {
    const t = f.todaySession
    return { session: t?.name ?? null, exercises: t?.exercises ?? (t?.lift ? [{ name: t.lift }] : []), extra: [f.clash?.activity] }
  }
  if (moment.key === 'pattern_spotted') return { extra: [p && p.kind === 'stuck_lift' ? p.lift : null] }
  if (moment.key === 'week_review') return { extra: [...(f.weekBests ?? []).map(b => b.lift), p && p.kind === 'stuck_lift' ? p.lift : null] }
  return {}
}

/** The win a moment is about, as the words praise must name; null when it is none (EARNED PRAISE, M5). */
export function winOf(moment: CoachMoment, f: MomentFacts): string[] | null {
  switch (moment.key) {
    case 'week_review': {
      const bests = (f.weekBests ?? []).map(b => b.lift)
      // ON PLAN SO FAR, the weeks-on-plan rule (three quarters of the sessions, rounded up); "1 of 4" is no win.
      const planned = f.weekSessionsPlanned ?? 0
      const onPlan = planned > 0 && (f.weekSessionsDone ?? 0) >= Math.ceil(planned * 0.75)
      return bests.length > 0 || onPlan ? [...bests, ...(bests.length ? ['best'] : []), ...(onPlan ? ['week', 'session'] : [])] : null
    }
    case 'beat_target': return ['target', 'weight']
    case 'block_review': return ['block']
    case 'session_feel': return ['session']
    default: return null
  }
}

/** Is this written reminder safe to send in place of the fixed sentence? */
export function checkReminder(raw: string | null | undefined, moment: CoachMoment, f: MomentFacts): ReminderCheck {
  return checkCoachLine(raw, { fixed: moment.text, partOfDay: partOfDayFor(f.localHour), trainedToday: f.loggedToday, mustOpenHey: true, mustEndQuestion: (moment.chips ?? []).length > 0, training: trainingFacts(moment, f), win: winOf(moment, f) })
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

/**
 * THE MESSAGE TO SEND: the coach's own words when they pass, else the fixed
 * sentence. `call` returns the model's text, or says why there is none; it is
 * never trusted further than checkReminder.
 */
export async function writeReminder(
  moment: CoachMoment,
  f: MomentFacts,
  call: ((prompt: string) => Promise<WriterReply>) | null,
): Promise<WrittenReminder> {
  if (!call) return { text: moment.text, by: 'fixed', why: 'no writer' }
  const raw = await ask(call, reminderPrompt(moment, f))
  const checked = checkReminder(raw.text, moment, f)
  return checked.ok ? { text: checked.text, by: 'coach' } : { text: moment.text, by: 'fixed', why: raw.why ?? checked.why }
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
    fixed: a.fixed, partOfDay: a.partOfDay, trainedToday: a.trainedToday, mustOpenHey: false,
    mustEndWith: a.question, training: a.training ?? {}, win: a.win ?? null,
  })
  return checked.ok ? { text: checked.text, by: 'coach' } : { text: a.fixed, by: 'fixed', why: raw.why ?? checked.why }
}

// ---------------------------------------------------------------------------
// A MESSAGE ABOUT A FACT (his brief of 22 Dec 2026, "Coach messages that actually coach"; docs/plans/coach-messages-that-
// coach.md step 4). It will take the place of the reminders above on both surfaces: the coach writes from the finding's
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
    `Say all of it, in that order, the way you would text someone you know. It is ${a.partOfDay ?? 'daytime'} for them.${name ? ` You may use their name, ${name}, or not.` : ''} A greeting is optional; go straight in where you can.`,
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
    fixed: `${fixed} ${[...given.all].join(' ')}`, partOfDay: a.partOfDay, trainedToday: a.trainedToday, mustOpenHey: false, mustEndQuestion: asks,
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
