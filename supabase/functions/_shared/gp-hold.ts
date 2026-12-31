// ===========================================================================
// GENERATED FILE — DO NOT EDIT.
//
// This is src/lib/gp-hold.ts, copied here by scripts/sync-shared-code.mjs so the edge
// functions (Deno, which cannot import from src/) run the SAME code the app
// does. Change the source, then run:
//
//     npm run sync:shared
//
// A hand edit here is overwritten by the next sync, and test:food-db-parity
// fails for as long as this file differs from what the script would write.
// ===========================================================================

// ---------------------------------------------------------------------------
// WAITING FOR A GP (his rulings 25 and 27 Dec 2026; docs/plans/setup-health-and-training-screen.md). Setup asks "Do you ever
// get any of these?" (chest pain, dizzy spells, out of breath). While one is ticked and he has not said his GP is happy
// for him to train, NO ROAD MAY PRESCRIBE strength work, intervals or hard cardio: the plan is easy walks.
//
// THIS IS THE ONE READER. Every road asks `waitsForGp` (generation, every rebuild, swaps, adds, own workouts, the
// designer, the watch, the coach's cards); test:gp-hold walks them all. No imports, so any of them can.
//
//   not_asked  the column is empty or not there yet: an existing user. NOT held; nothing changes for him.
//   clear      he answered "None of these".
//   held       a symptom ticked, and no clearance since. (A code this version does not know counts: it is a tick.)
//   cleared    ticked, then "My GP says I'm fine to train".
//   not_known  an answer is there and could not be read, or there is no profile. HELD, and said so: never read as "none".
// ---------------------------------------------------------------------------

export const NONE_OF_THESE = 'none'
export const SYMPTOM_OPTIONS: { value: string; icon: string; label: string }[] = [
  { value: 'chest_pain', icon: '', label: 'Chest pain or tightness' },
  { value: 'dizzy', icon: '', label: 'Dizzy spells or fainting' },
  { value: 'breathless', icon: '', label: 'Out of breath more than the effort explains' },
]
export const SYMPTOM_CARD_OPTIONS = [...SYMPTOM_OPTIONS, { value: NONE_OF_THESE, icon: '', label: 'None of these' }]

export type CurrentTraining = 'none' | 'one_two' | 'three_plus'
export const CURRENT_TRAINING_OPTIONS: { value: CurrentTraining; icon: string; label: string }[] = [
  { value: 'none', icon: '', label: 'Not at the moment' },
  { value: 'one_two', icon: '', label: 'Once or twice a week' },
  { value: 'three_plus', icon: '', label: 'Three times or more' },
]

/** On a profile whose stored answer came back unreadable: spreads keep it, JSON and the database never see it. */
export const SYMPTOMS_NOT_READ: unique symbol = Symbol('symptoms-not-read')

export interface GpFields {
  health_symptoms?: string[] | null
  /** The day this hold began (ticking another sign while held keeps it), or the day of any other answer. */
  health_symptoms_on?: string | null
  /** The moment this answer was made, for telling which of two phones' answers is the newer (gp-hold-store.ts). */
  health_symptoms_at?: string | null
  gp_cleared_on?: string | null
  /**
   * The day his easy walks began, kept until he says yes to the training plan offered after his GP is happy. It is his own
   * history, never read off what the stored weeks hold (a save that failed, or an older app, may have left lifting in them).
   */
  gp_walks_since?: string | null
}
export type HealthScreenRow = GpFields & { current_training?: CurrentTraining | null; current_training_at?: string | null }
export type GpHoldState = 'not_asked' | 'clear' | 'held' | 'cleared' | 'not_known'
type Asked = GpFields | null | undefined

const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)

export function gpHoldState(p: Asked): GpHoldState {
  if (!p || (p as { [SYMPTOMS_NOT_READ]?: boolean })[SYMPTOMS_NOT_READ]) return 'not_known'
  const s: unknown = p.health_symptoms
  if (s === undefined || s === null) return 'not_asked'
  if (!Array.isArray(s)) return 'not_known'
  if (s.filter(c => c !== NONE_OF_THESE).length === 0) return 'clear'
  // Cleared on or after the day it was ticked. A clearance older than the tick, or one that is not a date, clears nothing.
  const on = p.health_symptoms_on, cleared = p.gp_cleared_on
  return isDate(cleared) && (on == null || (isDate(on) && cleared.slice(0, 10) >= on.slice(0, 10))) ? 'cleared' : 'held'
}

/** THE READER EVERY ROAD ASKS: easy walks only, until his GP is happy (or until the answer can be read). */
export function waitsForGp(p: Asked): boolean {
  const s = gpHoldState(p)
  return s === 'held' || s === 'not_known'
}

/** ON EASY WALKS: waiting, or cleared and the training plan not said yes to yet. What the plan he is shown is built from. */
export const onEasyWalks = (p: Asked): boolean => waitsForGp(p) || (!!p && !!p.gp_walks_since)
/** His yes to the training plan, once nothing holds: the walks end here. */
export const planTakenPatch = (): GpFields => ({ gp_walks_since: null })

/** A moment as milliseconds, or null: a time that cannot be read never makes an answer the newer one. */
export const answeredAtMs = (v: unknown): number | null => {
  const t = isDate(v) ? Date.parse(v) : NaN
  return Number.isFinite(t) ? t : null
}

/** The health columns off a database row (`select('*')`), with the mark when one is there and cannot be read. */
export function gpFieldsFromRow(row: Record<string, unknown>): Required<HealthScreenRow> {
  const s = row.health_symptoms
  const out: Required<HealthScreenRow> = {
    health_symptoms: Array.isArray(s) ? s.map(String) : null,
    health_symptoms_on: isDate(row.health_symptoms_on) ? row.health_symptoms_on : null,
    health_symptoms_at: answeredAtMs(row.health_symptoms_at) != null ? String(row.health_symptoms_at) : null,
    gp_cleared_on: isDate(row.gp_cleared_on) ? row.gp_cleared_on : null,
    gp_walks_since: isDate(row.gp_walks_since) ? row.gp_walks_since : null,
    current_training_at: answeredAtMs(row.current_training_at) != null ? String(row.current_training_at) : null,
    current_training: CURRENT_TRAINING_OPTIONS.find(o => o.value === row.current_training)?.value ?? null,
  }
  if (s !== undefined && s !== null && !Array.isArray(s)) (out as { [SYMPTOMS_NOT_READ]?: boolean })[SYMPTOMS_NOT_READ] = true
  return out
}

/** These answers on this profile; an answer to the first question takes the could-not-read mark off. */
export function withHealthAnswers<T extends HealthScreenRow>(p: T, patch: HealthScreenRow): T {
  const next = { ...p, ...patch } as T & { [SYMPTOMS_NOT_READ]?: boolean }
  if (Array.isArray(patch.health_symptoms)) delete next[SYMPTOMS_NOT_READ]
  if ((patch as { [SYMPTOMS_NOT_READ]?: boolean })[SYMPTOMS_NOT_READ]) next[SYMPTOMS_NOT_READ] = true
  return next
}

/**
 * What an answer to the first question writes: a tick starts the hold again (any earlier clearance goes). Ticking another sign
 * while he is already waiting keeps the day the wait began (`before`).
 */
export function symptomPatch(picked: readonly string[], today: string, at: string, before?: Asked): Required<GpFields> {
  const codes = picked.filter(c => c !== NONE_OF_THESE)
  const held = gpHoldState(before) === 'held', since = codes.length > 0 && held ? before?.health_symptoms_on : null
  // Taking the tick off ends the wait, not the walks: those end with his yes to the plan.
  const walks = before?.gp_walks_since ?? (held ? before?.health_symptoms_on : null) ?? (codes.length > 0 ? today : null)
  return { health_symptoms: codes, health_symptoms_on: since ?? today, health_symptoms_at: at, gp_cleared_on: null, gp_walks_since: walks }
}
/** What "My GP says I'm fine to train" writes: never a day before the tick it answers (he may have flown west since). */
export function clearancePatch(today: string, before: Asked): GpFields {
  const on = before?.health_symptoms_on
  // His GP's yes ends the wait, not the walks: a hold with no note of when they began gets one here.
  return { gp_cleared_on: isDate(on) && on.slice(0, 10) > today ? on.slice(0, 10) : today, gp_walks_since: before?.gp_walks_since ?? on ?? today }
}
/** Taking a clearance back: the same signs, waiting since the same day, answered now. */
export const clearanceUndoPatch = (p: GpFields, at: string): Required<GpFields> =>
  ({ health_symptoms: p.health_symptoms ?? null, health_symptoms_on: p.health_symptoms_on ?? null, health_symptoms_at: at, gp_cleared_on: null, gp_walks_since: p.gp_walks_since ?? p.health_symptoms_on ?? null })

/** Held for three weeks or more, or since setup: training starts again from week 1 rather than part-way up the plan (CSCS). */
export const LONG_HOLD_DAYS = 21
export function heldLong(p: GpFields, clearedOn: string, signedUpOn: string | null | undefined): boolean {
  // The earlier of the two days: a second tick is dated later than the walks it did not begin.
  const on = [p.gp_walks_since, p.health_symptoms_on].filter(isDate).map(d => d.slice(0, 10)).sort()[0]
  if (!on) return true
  if (signedUpOn && on <= signedUpOn) return true
  return Date.parse(`${clearedOn.slice(0, 10)}T12:00:00Z`) - Date.parse(`${on}T12:00:00Z`) >= LONG_HOLD_DAYS * 86_400_000
}

/**
 * One of the three signs in his own typed words, on the health screen: the approved message is shown at once and nothing is recorded
 * (his taps are the answer). "No chest pain" names one only to say he has not got it.
 */
const SIGN = String.raw`(?:chest (?:pains?|tight\w*|pressure|hurts?|aches?)|(?:pains?|tight\w*|pressure) (?:in|across) (?:my |the )?chest|tight chest|dizz\w*|light-?headed\w*|faint\w*|pass(?:ed|ing)? out|black(?:ed|ing)? out|out of breath|short(?:ness)? of breath|breathless\w*|can'?t (?:breathe|catch my breath)|hard to breathe)`
const DENIED = new RegExp(String.raw`\b(?:no|never|without|not|don'?t|haven'?t)\b(?: (?:get|got|have|had|had any|any|ever|really|been|feel|felt|get any|have any))*(?: any)? ${SIGN}(?:(?:,| or| and| nor) (?:any |no )?${SIGN})*`, 'gi')
export function namesASign(typed: string): boolean {
  return new RegExp(SIGN, 'i').test(typed.replace(/[\u2018\u2019]/g, "'").replace(DENIED, ' '))
}

/** One tap on the card: "None of these" and the symptoms never stand together. */
export function toggleSymptom(picked: readonly string[], value: string): string[] {
  if (value === NONE_OF_THESE) return picked.includes(value) ? [] : [NONE_OF_THESE]
  const rest = picked.filter(c => c !== NONE_OF_THESE)
  return rest.includes(value) ? rest.filter(c => c !== value) : [...rest, value]
}

/** For the coach: an old profile was never asked, and one that could not be read is not known; neither may be told it was. */
export function healthCheckFact(p: Asked): 'answered' | 'not_answered' | 'not_known' {
  const s = gpHoldState(p)
  return s === 'not_asked' ? 'not_answered' : s === 'not_known' ? 'not_known' : 'answered'
}
/** Asked whether the app checked their health: his approved words, exactly (31 Dec 2026, "Yes, use that wording"). */
export const HEALTH_CHECK_SAY = "When you set up, I asked a few health questions. They tell me if you should see your GP before training. They're not a medical check-up, so if anything has changed or worries you, speak to your GP."
/** A reply holding his words is those words and nothing after them. */
export const onlyHealthCheckWords = (reply: string): string => reply.replace(/\s+/g, ' ').includes(HEALTH_CHECK_SAY) ? HEALTH_CHECK_SAY : reply
/** The coach's fact line. The words are in it only once they are true, so nobody who was never asked can be told he was. */
export const healthCheckLine = (fact: unknown): string => fact === 'answered'
  ? `- HEALTH CHECK: answered. Asked whether the app checked or screened their health, say exactly this and nothing else: "${HEALTH_CHECK_SAY}"`
  : `- HEALTH CHECK: ${fact === 'not_answered' ? 'NOT answered' : 'not known'}. Never say or imply they were asked anything about their health. Asked whether the app checked it, say you have no answers to the health questions from them, and that they can do Health check on Profile, which is not a medical check-up.`
export function symptomsInWords(p: Asked): string {
  const s = gpHoldState(p)
  if (s === 'not_asked') return 'Not answered'
  if (s === 'not_known') return "Couldn't check"
  if (s === 'clear') return 'None of these'
  return signNames(p).join(' · ') || 'Answered'
}
/** The signs he ticked, in the chips' own words. */
export const signNames = (p: Asked): string[] => SYMPTOM_OPTIONS.filter(o => p?.health_symptoms?.includes(o.value)).map(o => o.label)
export const currentTrainingInWords = (v: unknown): string => CURRENT_TRAINING_OPTIONS.find(o => o.value === v)?.label ?? 'Not answered'

/** Not training at the moment: the first block starts with fewer sets and its hard cardio waits (exercise-plan.ts). */
export const startsLower = (p: { current_training?: string | null } | null | undefined): boolean => p?.current_training === 'none'

// ---------------------------------------------------------------------------
// THE WORDS (the phrasebook, coach-voice.ts, hands them on; they live here so the coach's server reads the same copy).
// ---------------------------------------------------------------------------
/** APPROVED WORD FOR WORD, his ruling 27 Dec 2026. Two paragraphs on screen, one sentence order everywhere. */
export const GP_FIRST_MESSAGE = [
  "Please see your GP before you start training, and don't push through any of these. If you get chest pain that doesn't go away, call 999.",
  "Until your GP has said you're fine to train, I'll start you with easy walks.",
] as const
/** THE HOLD'S WORDS. The medical-adjacent ones are approved (28 Dec 2026). Nothing medical may be added beside them unasked. */
export const GP_WORDS = {
  // Medical-adjacent, APPROVED WORD FOR WORD: his ruling, 28 Dec 2026, "Yes happy" (these four, with "Yes, note it" / "Not yet").
  clearTap: "My GP says I'm fine to train",
  clearAsk: "\"My GP says I'm fine to train\": shall I note that, and offer your training plan?",
  notKnown: "I couldn't read your health answers, so it's easy walks until I can. Close the app and open it again in a moment.",
  notSaved: "Your health answers couldn't be saved to your account yet. I've kept them on this phone, your plan follows them, and I'll save them when I can.",
  // Not medical: the lead's.
  notKept: "Your health answers couldn't be saved, to your account or on this phone. Your plan follows them while the app is open. Check your signal, then save them again on Profile, under Health check.",
  clearYes: 'Yes, note it',
  clearNo: 'Not yet',
  clearedOn: (day: string) => `You said this on ${day}.`,
  clearUndo: 'Undo, keep me on easy walks',
  buildLine: "You're still on easy walks.",
  buildTap: 'Build me a training plan',
  planFirst: 'You\'re still on easy walks. Tap "Build me a training plan" on Exercise first, then I can change it.',
  builtElsewhere: "Your training plan was already built on another phone, so that's the plan here now. Make your change again and I'll build it in.",
  trainingBack: (days: string) => `Training comes back on ${days}.`,
  restartDetail: "You've been on easy walks, so I'll start you from week 1, with a first week to find your weights. Everything you have already logged stays exactly as it is.",
} as const

/** Why a card or a pick is refused: the approved sentence itself, or that the answer could not be read. Null when nothing is held. */
export function gpHoldSay(p: Asked): string | null {
  const s = gpHoldState(p)
  return s === 'held' ? GP_FIRST_MESSAGE[1] : s === 'not_known' ? GP_WORDS.notKnown : null
}
/**
 * ...and for a change to the PLAN, also while he is on easy walks with his GP happy: the training plan comes first (its own offer),
 * and a change written now would land in weeks he is not shown.
 */
export const gpPlanSay = (p: Asked): string | null => gpHoldSay(p) ?? (onEasyWalks(p) ? GP_WORDS.planFirst : null)
/** Is this refusal the hold's own sentence? Said whole wherever it is shown, never reworded into "can't be picked". */
export const isGpHoldSay = (said: string): boolean => said === GP_FIRST_MESSAGE[1] || said === GP_WORDS.notKnown
/**
 * AN EASY WALK, BY A CLOSED LIST (the review of 27 Dec 2026: "Walk with sprints" and "Yoke walk" passed a list of words to leave
 * out). The whole name must be one of these; anything else he types is not known to be an easy walk.
 */
const WALK_NAMES = new Set(['walk', 'walks', 'walking', 'a walk', 'easy walk', 'easy walking', 'gentle walk', 'short walk', 'long walk', 'slow walk', 'morning walk',
  'lunchtime walk', 'afternoon walk', 'evening walk', 'daily walk', 'dog walk', 'dog walking', 'walk the dog', 'walking the dog', 'outdoor walk', 'park walk',
  'treadmill walk', 'walk outside', 'walk outdoors', 'recovery walk', 'rest day walk'])
export const isWalkName = (name: string | null | undefined): boolean =>
  WALK_NAMES.has((name ?? '').toLowerCase().replace(/[\u2018\u2019'.!]/g, '').replace(/[-\s]+/g, ' ').trim())
/** ...at an easy effort: an effort he or the coach gave above 4 of 10 (cardio-effort.ts "Easy"), or as Steady or Hard, is not one. */
export const isEasyWalk = (name: string | null | undefined, effort?: number | string | null): boolean =>
  isWalkName(name) && (effort == null || effort === '' || effort === 'easy' || (typeof effort === 'number' && effort <= 4))
