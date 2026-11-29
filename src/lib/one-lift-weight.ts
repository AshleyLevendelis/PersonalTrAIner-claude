// ---------------------------------------------------------------------------
// ONE LIFT'S WEIGHT IS NOT A DAY'S VOLUME (his device test, 29 Nov 2026, B7). "Can I go heavier on deadlifts on
// Tuesday?" reached the whole-day volume card (Tuesday 12 -> 15 sets): the tool's own words said "you say lighter or
// heavier". He asked about the weight on ONE lift, which is the dose card's (propose_exercise_dose, its weight half).
// This reads his words: a weight word ("heavier", "more weight", "add weight", "go up in kg") beside a lift that is on
// the day. When it finds one, the volume card is not built and the app says what the dose card needs: the weight.
// ---------------------------------------------------------------------------

const WEIGHT_WORDS = /\b(more weight|less weight|add (some )?weight|drop the weight|increase the weight|go up in weight|up the weight|weight on|kgs?|kilos?|lbs?|pounds)\b/i
/** "Heavier" and "lighter" say weight only about a lift; about a DAY they are its volume (the lead's review S3). */
const COMPARATIVE = /\b(heavier|lighter)\b/i
const DAY_IS_THE_SUBJECT = /\b(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|day|session|workout|it)\s+(?:be\s+|is\s+|a\s+(?:bit|little)\s+|any\s+)*(?:lighter|heavier)\b|\b(?:lighter|heavier)\s+(?:day|session|workout|week)\b/i
/** Words in an exercise's name that say how, never which: they never pick a lift out on their own. */
const GENERIC = new Set(['barbell', 'dumbbell', 'dumbbells', 'machine', 'cable', 'smith', 'single', 'standing', 'seated', 'incline', 'decline', 'weighted', 'assisted', 'bodyweight', 'single-arm', 'single-leg', 'alternating', 'kettlebell'])

const root = (w: string) => w.toLowerCase().replace(/[^a-z-]/g, '').replace(/(es|s)$/, '')

/** The lift on the day his words ask the weight of, or null (no weight word, no lift, or two lifts). */
export function oneLiftWeightAsk(said: string, dayExercises: readonly string[]): string | null {
  // A DAY MADE LIGHTER IS THE DAY'S VOLUME: "can Tuesday be lighter, deadlifts wrecked me" names a lift as the reason,
  // not as the thing to change, so "lighter" counts as a weight word only when the day is not its subject.
  if (!WEIGHT_WORDS.test(said) && !(COMPARATIVE.test(said) && !DAY_IS_THE_SUBJECT.test(said))) return null
  const words = new Set(said.toLowerCase().split(/[^a-z-]+/).filter(Boolean).map(root))
  // Each lift scores the words of its own name he used ("leg press": leg and press; "bench press": press). The one clear
  // best is the lift; a tie (two lifts named, or one word shared) is not one lift.
  const scored = dayExercises
    .map(name => ({ name, score: name.split(/\s+/).map(root).filter(w => w.length >= 3 && !GENERIC.has(w) && words.has(w)).length }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
  if (scored.length === 0 || (scored.length > 1 && scored[1].score === scored[0].score)) return null
  return scored[0].name
}

/** The app's words when it declines the day's volume card for a one-lift weight question. */
export function oneLiftWeightReply(lift: string, sayDay: string): string {
  return `That's the weight on ${lift}, not the whole of ${sayDay}'s session. Tell me the weight you want (say "100 kg") and I'll set it for ${sayDay}, with what it costs. If you meant more sets across the day, say so.`
}
