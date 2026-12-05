// ---------------------------------------------------------------------------
// EVERY "WHY IS X IN MY PLAN?" GETS THE FOUR-PART ANSWER (the lead's ruling, 5 Dec 2026, generalising Builder E9's
// cardio answer; Builder E13). Cardio had it (why-in-plan-answer.ts cardioWhyLines); an exercise, a set and rep scheme,
// a rest, a deload or testing week, a session's order, the calorie or protein target, or a meal did not, so "why only 8
// reps on squats?" could still get a story. The answer, for every plan element:
//   1. the app's REAL reason, from what the coach is handed (the exercise's own reason, HOW THE APP DECIDES, the phase
//      brief, the targets), and where none covers it, "I can't see the app's reason for that one" — never invented;
//   2. one accurate line on what it does for him (CSCS basis per element below; no mechanism that is not real);
//   3. the link to his goal or his sport, only when real (from his profile, never assumed);
//   4. one practical anchor he can use today (a cue, the talk test, "last set should feel like 2 left").
// Never a number he did not get from the app, and never a story (a past session, an injury he has not told the app,
// "flushing", "blood flow"). The same symptom gate as the cardio answer: a why with pain, a symptom or "out of breath"
// in this message or the one before is the coach's safety reading, never this explainer.
//
// CSCS basis for the lines (the lead's delegation): a deload drops accumulated fatigue so the adaptations of the heavy
// weeks show (supercompensation), at a load that keeps the skill; 6-8 reps sit at the heavy end of the hypertrophy
// range, building strength and size, 10-15 more local endurance and volume at lighter loads; longer rests on big lifts
// keep the reps and load of the next set (short rests cost reps on compounds); the heaviest, most skilled lift goes
// first while fresh; a testing week finds working weights from what he actually lifts so later weeks are set right;
// protein supplies the amino acids that repair and build muscle and keeps it in a deficit, and keeps him fuller; a
// calorie target is maintenance moved by the goal. Zero imports beyond the cardio file's shared gate.
// ---------------------------------------------------------------------------

import { aboutHisBody } from './why-in-plan-answer.ts'

export type WhyElement = 'deload' | 'testing' | 'reps' | 'sets' | 'rest' | 'order' | 'protein' | 'calories' | 'macros' | 'meal' | 'phase' | 'weight' | 'exercise'

const ASKS_WHY = /\b(?:why|how come|what(?:'?s| is) the (?:point|reason|purpose))\b/i

/** Which part of his plan a why question is about, most specific first; null when it is not a why about his plan. */
export function whyElementOf(message: string): WhyElement | null {
  const t = (message ?? '').toLowerCase().replace(/[’]/g, "'")
  if (!ASKS_WHY.test(t)) return null
  if (/\bdeload\b|\blighter week\b|\beasy week\b/.test(t)) return 'deload'
  if (/\b(?:calibration|testing|test) week\b|\bfind(?:ing)? (?:my|the) weights?\b/.test(t)) return 'testing'
  if (/\bprotein\b/.test(t)) return 'protein'
  if (/\bcalories?\b|\bkcal\b|\bcalorie target\b/.test(t)) return 'calories'
  if (/\b(?:carbs?|fats?|macros?)\b/.test(t)) return 'macros'
  if (/\breps?\b|\brep range\b/.test(t)) return 'reps'
  if (/\bsets?\b/.test(t)) return 'sets'
  if (/\brest(?:s|ing)?\b|\bbreaks? between\b/.test(t)) return 'rest'
  if (/\b(?:first|last|before|after|order|start with|end with)\b/.test(t)) return 'order'
  if (/\b(?:block|phase|adaptation|peak|baseline|building)\b/.test(t)) return 'phase'
  if (/\b(?:kg|kilos?|weight|heavy|heavier|light|lighter)\b/.test(t)) return 'weight'
  if (/\b(?:breakfast|lunch|dinner|snack|meals?|dish|eat(?:ing)?|food)\b/.test(t)) return 'meal'
  if (/\b(?:in|on|part of)\b[^?.!]*\b(?:plan|session|day|workout|warm ?-?up|program(?:me)?|routine|today)\b|\b(?:doing|point|purpose)\b/.test(t)) return 'exercise'
  return null
}

/** A why about his plan, and nothing in this message or the one before about his body. */
export function asksWhyAboutPlan(message: string, previousUserMessage: string | null = null): boolean {
  return whyElementOf(message) !== null && !aboutHisBody(message) && !aboutHisBody(previousUserMessage)
}

/** Where the app's reason for each element is in what the coach is handed. */
const SOURCE: Record<WhyElement, string> = {
  deload: 'HOW THE APP DECIDES (the deload entries) and his phase brief (THIS BLOCK)',
  testing: 'HOW THE APP DECIDES (the testing-week entries) and his phase brief',
  reps: 'his phase brief (what this block is for) and HOW THE APP DECIDES (rep ranges, the main lift)',
  sets: 'HOW THE APP DECIDES (set counts, recovery, session length) and his phase brief',
  rest: 'HOW THE APP DECIDES (the rest entries) and the rest printed in his plan',
  order: 'HOW THE APP DECIDES (the order entries) and the session as his plan lists it',
  protein: 'HOW THE APP DECIDES (the protein entry) and his targets',
  calories: 'HOW THE APP DECIDES (the calorie entries) and his targets',
  macros: 'HOW THE APP DECIDES (the macro split) and his targets',
  meal: 'his meals as listed and HOW THE APP DECIDES (the meal entries)',
  phase: 'his phase brief (THIS BLOCK, what it is for)',
  weight: 'WHERE THE WEIGHTS COME FROM and HOW THE APP DECIDES (load entries)',
  exercise: 'the app\'s own reason for that exercise (WHY ... IS IN HIS PLAN, when given) and HOW THE APP DECIDES',
}

/** One accurate line on what it does (CSCS basis in the header). */
const DOES: Record<WhyElement, string> = {
  deload: 'a lighter week lets the fatigue of the heavy weeks drop so the strength and muscle they built can show, while the movements stay practised',
  testing: 'the testing week finds his real working weights from what he lifts, so the weeks after it are set from him rather than from a guess',
  reps: 'lower reps at a heavier load build strength and size; higher reps at a lighter load build more volume and local endurance',
  sets: 'the number of sets is the week\'s training volume for that muscle, set against how much he can recover from',
  rest: 'a longer rest on a big lift lets him hit the same reps at the same weight on the next set; short rests cost reps on heavy compounds',
  order: 'the heaviest, most technical lift goes first while he is fresh, so it gets his best effort; smaller work follows',
  protein: 'protein gives the building blocks to repair and build muscle after training, helps keep muscle when eating less, and keeps him fuller',
  calories: 'the calorie target is his maintenance moved by his goal: below it to lose fat, above it to build muscle',
  macros: 'protein is set first for muscle, fat as a share for health, and carbs fill the rest to fuel training',
  meal: 'the meal is sized to its share of his day so the day lands on his targets',
  phase: 'each block has one job, and its reps, loads and rests are set for that job',
  weight: 'the weight is set so the target reps are hard but done with good form, and it moves with what he logs',
  exercise: 'say what the exercise trains, in one plain line (the muscles or movement it works), nothing more',
}

/** One practical anchor he can use today. */
const ANCHOR: Record<WhyElement, string> = {
  deload: 'it should feel easy: finish every set with plenty left, no grinding',
  testing: 'stop each set with about 2 good reps left, and log what he really did',
  reps: 'the last set should feel like about 2 reps left in the tank',
  sets: 'every set counts only if the last couple of reps are hard but clean',
  rest: 'start the next set once his breathing has settled and he feels ready to hit the same reps',
  order: 'give the first lift his full focus and warm up into it properly',
  protein: 'a palm-sized portion of protein at every meal gets most of the way there',
  calories: 'judge it by the week\'s average weigh-ins, not one day',
  macros: 'hit protein first; the rest evens out across the week',
  meal: 'eat it as written, and swap it if he would rather something else',
  phase: 'one plain cue for this block, from its brief',
  weight: 'if the last reps are easy, the weight goes up next time as he logs it',
  exercise: 'one form cue for that exercise',
}

export interface WhyFacts { goal?: string | null; sports?: readonly string[]; previousUserMessage?: string | null }

/** The prompt block for this message, or '' when it is not a why about his plan. */
export function whyAnswerRule(message: unknown, facts: WhyFacts = {}): string {
  if (typeof message !== 'string' || !asksWhyAboutPlan(message, facts.previousUserMessage ?? null)) return ''
  const el = whyElementOf(message)!
  const goal = typeof facts.goal === 'string' && facts.goal.trim() ? facts.goal.trim().replace(/_/g, ' ').slice(0, 40) : null
  const sports = (facts.sports ?? []).filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 40)).slice(0, 3)
  const link = goal || sports.length
    ? `tie it to ${[goal ? `his goal (${goal})` : '', sports.length ? `his ${sports.join(' and ')}` : ''].filter(Boolean).join(' and ')}, only where the link is real`
    : 'he has no goal or sport on record: do not bring one in'
  return `\n=== WHY-IN-PLAN ANSWER (the four parts, every plan element) ===
He is asking why something is in his plan (${el}). Answer in at most four short lines, no headers or lists:
1. The app's REAL reason, from ${SOURCE[el]}, in your words. If none of those gives the reason, say plainly you can't see the app's reason for that one (and offer to change it if he likes); never invent one.
2. One accurate line on what it does for him: ${DOES[el]}.
3. ${link[0].toUpperCase()}${link.slice(1)}.
4. One practical anchor: ${ANCHOR[el]}.
NEVER a number he did not get from the app (his plan, his targets, the entries above), and NEVER a story: no past session, no injury he has not told the app about, nothing about flushing, blood flow or clearing fatigue.`
}
