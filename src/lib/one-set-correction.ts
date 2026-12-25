// ---------------------------------------------------------------------------
// "THAT'S WRONG, I DID 8 NOT 5" (23 Dec 2026, step 9 of docs/plans/coach-messages-that-coach.md).
//
// The coach's messages now quote a set ("Your last bench set fell to 5"), so this is what a wrong log sounds like. Walked
// on the real screen it asked which exercise, then how many sets and reps, and then replaced the lift's WHOLE session with
// the one line he typed. It names one set: the one logged with the number he says is wrong. So exactly that set changes,
// to the number he said, and its weight and everything else stay.
//
// Both numbers come from HIS words and the set from the app's OWN log, never from the coach; two that fit are asked about.
// Pure: his words and the day's log in, the set and the question out.
// ---------------------------------------------------------------------------
import type { ExerciseSetLog } from './types'
import { liftsSpokenOf } from './coach-routes/lift-effort'
import { isOwnNumber, saidSet, saidSetNumber } from './circuit-sets'

/** "8 not 5", "it was 8, not 5", "8 reps instead of 5", "not 5, 8". A weight or a count of sets is another correction. */
export function repsSaidNot(said: string): { now: number; was: number } | null {
  const t = said.toLowerCase().replace(/’/g, "'")
  const N = String.raw`(\d{1,3})(?!\s*(?:\.\d|kg|kilos?|lbs?|pounds|sets?\b|x\b|min))(?:\s*reps?)?`
  const m = t.match(new RegExp(String.raw`\b${N}\s*,?\s*(?:and\s+)?(?:not|instead\s+of|rather\s+than)\s+(?:the\s+)?${N}`))
  const back = m ? null : t.match(new RegExp(String.raw`\bnot\s+${N}\s*[,.;:-]?\s*(?:it\s+was\s+|i\s+(?:did|got)\s+|but\s+)?${N}`))
  const [now, was] = m ? [Number(m[1]), Number(m[2])] : back ? [Number(back[2]), Number(back[1])] : [0, 0]
  return now >= 1 && was >= 0 && now <= 100 && now !== was && (m || back) ? { now, was } : null
}

/** Words a correction is made of that name no lift. Any other word may be one, so the coach's message no longer speaks for him. */
const FILLER = new Set(('a actually again and but by coach correct did do for from get got had has hey hi i im instead is it its last logged me mistake mistyped my no nope not of oh on one oops own rather rep reps right set sets so sorry than thats that the think this thought typed typo um up was well were workout workouts wrong yeah yep yes you your').split(' '))

type Set1 = ExerciseSetLog
export type OneSet = { ok: true; set: Set1; reps: number } | { ok: false; ask: string }

/**
 * The one set he means, or null when his words are not this kind of correction (the ordinary route then reads them).
 * `answering` is the coach message he is replying to: it names the lift when he does not.
 */
export function oneSetCorrection(said: string, logs: readonly Set1[], answering: string): OneSet | null {
  const reps = repsSaidNot(said)
  if (!reps) return null
  const working = logs.filter(l => !l.is_warmup && !l.circuit && (l.drop_index ?? 0) === 0 && (l.unit ?? 'reps') === 'reps' && l.reps_completed === reps.was)
  if (working.length === 0) return null
  const names = [...new Set(logs.map(l => l.exercise_name))]
  const words = said.toLowerCase().replace(/['’]/g, '').split(/[^a-z]+/).filter(w => w.length > 0 && !FILLER.has(w))
  const spoken = liftsSpokenOf(said, names)
  // The lift is his to name; only when he names nothing at all does the message he is answering name it.
  const his = spoken.length > 0 ? spoken : names.filter(n => words.some(w => w.length >= 4 && ` ${n.toLowerCase()}`.includes(` ${w.replace(/s$/, '')}`)))
  if (words.length > 0 && his.length === 0) return null
  const named = his.length > 0 ? his : liftsSpokenOf(answering, names)
  const fits = named.length > 0 ? working.filter(l => named.includes(l.exercise_name)) : working
  if (fits.length === 0) return null
  // "SET 2" IS THE SECOND AS HE COUNTS THEM: his own workout's are numbered apart (25 Dec 2026). Where the plan's and his own
  // both fit, his words say which ("of your own workout", as the buttons do), else it is the plan's; and "last" is the last
  // of whichever he logged later.
  const isOwn = (l: Set1) => !!l.own || isOwnNumber(l.set_number)
  const pick = (all: Set1[], own: boolean) => { const some = all.filter(l => isOwn(l) === own); return some.length > 0 ? some : all }
  const saysOwn = /\bown\s+workout/i.test(said)
  const doneAt = (l: Set1) => Date.parse(l.completed_at ?? '') || 0
  const n = said.match(/\bset\s*(\d{1,2})\b/i)?.[1]
  const sameLift = new Set(fits.map(l => l.exercise_name)).size === 1
  const one = fits.length === 1 ? fits[0]
    : !sameLift ? undefined
      : n ? pick(fits.filter(l => saidSetNumber(l.set_number) === Number(n)), saysOwn)[0]
        : /\blast\b/i.test(said) ? pick(fits, saysOwn || isOwn(fits.reduce((a, b) => (doneAt(b) > doneAt(a) ? b : a)))).reduce((a, b) => (b.set_number > a.set_number ? b : a)) : undefined
  if (one) return { ok: true, set: one, reps: reps.now }
  // Each answer names its lift and its set, so the tap is a whole correction by itself.
  return { ok: false, ask: `Which set was ${reps.now}?\n[QUICK_REPLIES: ${fits.slice(0, 4).map(l => `"${l.exercise_name} ${saidSet(l.set_number).toLowerCase()} was ${reps.now}, not ${reps.was}"`).join(' | ')}]` }
}
