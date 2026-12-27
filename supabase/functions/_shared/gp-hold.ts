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
  health_symptoms?: readonly string[] | null
  health_symptoms_on?: string | null
  gp_cleared_on?: string | null
}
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

/** The four columns off a database row (`select('*')`), with the mark when one is there and cannot be read. */
export function gpFieldsFromRow(row: Record<string, unknown>): GpFields & { current_training: CurrentTraining | null } {
  const s = row.health_symptoms
  const out: GpFields & { current_training: CurrentTraining | null } = {
    health_symptoms: Array.isArray(s) ? s.map(String) : null,
    health_symptoms_on: isDate(row.health_symptoms_on) ? row.health_symptoms_on : null,
    gp_cleared_on: isDate(row.gp_cleared_on) ? row.gp_cleared_on : null,
    current_training: CURRENT_TRAINING_OPTIONS.find(o => o.value === row.current_training)?.value ?? null,
  }
  if (s !== undefined && s !== null && !Array.isArray(s)) (out as { [SYMPTOMS_NOT_READ]?: boolean })[SYMPTOMS_NOT_READ] = true
  return out
}

/** What an answer to the first question writes: a tick starts the hold again (any earlier clearance goes). */
export function symptomPatch(picked: readonly string[], today: string): Required<GpFields> {
  return { health_symptoms: picked.filter(c => c !== NONE_OF_THESE), health_symptoms_on: today, gp_cleared_on: null }
}
/** What "My GP says I'm fine to train" writes. */
export const clearancePatch = (today: string): GpFields => ({ gp_cleared_on: today })

/** One tap on the card: "None of these" and the symptoms never stand together. */
export function toggleSymptom(picked: readonly string[], value: string): string[] {
  if (value === NONE_OF_THESE) return picked.includes(value) ? [] : [NONE_OF_THESE]
  const rest = picked.filter(c => c !== NONE_OF_THESE)
  return rest.includes(value) ? rest.filter(c => c !== value) : [...rest, value]
}

export function symptomsInWords(p: Asked): string {
  const s = gpHoldState(p)
  if (s === 'not_asked') return 'Not answered'
  if (s === 'not_known') return "Couldn't check"
  if (s === 'clear') return 'None of these'
  const names = SYMPTOM_OPTIONS.filter(o => p?.health_symptoms?.includes(o.value)).map(o => o.label)
  return names.join(' · ') || 'Answered'
}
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
/** AWAITING HIS SIGN-OFF (27 Dec 2026): proposed words, not approved. Nothing medical may be added beside them unasked. */
export const GP_WORDS_AWAITING_SIGN_OFF = {
  clearTap: "My GP says I'm fine to train",
  notKnown: "I couldn't read your health answers, so it's easy walks until I can. Close the app and open it again in a moment.",
} as const

/** Why a card or a pick is refused: the approved sentence itself, or that the answer could not be read. Null when nothing is held. */
export function gpHoldSay(p: Asked): string | null {
  const s = gpHoldState(p)
  return s === 'held' ? GP_FIRST_MESSAGE[1] : s === 'not_known' ? GP_WORDS_AWAITING_SIGN_OFF.notKnown : null
}
/** Is this refusal the hold's own sentence? Said whole wherever it is shown, never reworded into "can't be picked". */
export const isGpHoldSay = (said: string): boolean => said === GP_FIRST_MESSAGE[1] || said === GP_WORDS_AWAITING_SIGN_OFF.notKnown
/** A walk by any ordinary name ("Walk", "dog walk", "Easy walking"), never a walk-run or a loaded one. */
export const isWalkName = (name: string | null | undefined): boolean =>
  /\bwalk(?:s|ing)?\b/i.test(name ?? '') && !/run|jog|ruck|incline|hill|lunge|carry|farmer|weighted|interval/i.test(name ?? '')
