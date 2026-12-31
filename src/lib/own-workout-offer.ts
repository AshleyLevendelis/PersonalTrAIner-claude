// ---------------------------------------------------------------------------
// A WORKOUT OF HIS OWN, FROM THE CHAT (advise-then-allow fix 13, 28 Nov 2026).
//
// His ruling: "if somebody wants to train on the day they weren't supposed to, they should be able to add it and log
// it in the app", and his 25 Nov own-workout request ("on a blank day ... you should just be able to start
// exercising", and "Both": saved workouts in a list AND on a day). The screen has had it since 25 Nov; the coach could
// not. This works out the coach's offer, and Apply goes through the screen's own store functions (own-workout.ts,
// own-workout-plans.ts), so the screen shows exactly what the chat made:
//   start  today: his workout, started now, each exercise's sets in the boxes; nothing is logged until he ticks a set
//          (the screen's Start, from a saved workout).
//   plan   a day ahead, or no day: saved to "My workouts", on that day when one is named, with a Start there.
// A day already gone is not this card: what he DID is logged on that day by the chat's session log.
//
// Advice, not refusal: a move outside his kit, style or level goes in with the screen's own warning. The hard stops
// (his, 28 Nov) refuse: a move his injuries or a running ease-off rule out, the pregnancy rules, his never-again list
// (swapHardStop, one reader for the coach's swap and this). His numbers are his: the sets, reps and weight he gave are
// kept as he gave them (the screen does the same); none given, 3 sets of 8-10, the screen's own default (CSCS, mine:
// the middle of the road for a lift nobody has given numbers to).
//
// Pure: names are resolved by the caller's function, the store is touched only on Apply.
// ---------------------------------------------------------------------------
import { gpHoldSay, isEasyWalk } from './gp-hold'
import { getExerciseEntry, type ExerciseEntry } from './exercise-db'
import type { UserProfile } from './types'
import { swapHardStop, swapFitWarnings } from './swap-advice'
import { plannedWeightCeiling } from './weight-ceiling'
import { isPregnant } from './health-conditions'
import { PREGNANCY_REP_FLOOR } from './pregnancy-rules'
import { saveOwnPlan, deleteOwnPlan, ownPlans, workoutFromPlan, newPlanLift, newPlanCardio, type OwnPlan } from './own-workout-plans'
import { type OwnCircuitShape, saveOwnWorkout, removeOwnWorkout, loadOwnWorkouts } from './own-workout'
import { workoutWhen, whenWords } from './workout-when'
import { designerStopParts, kitFits } from './workout-designer'
import { DESIGNER_WORDS } from './designer-words'

/**
 * THE STOPS ON EVERY DAY IT GOES ON (the lead's review, 18 Dec 2026, H3: a weekly one was checked on its first date
 * only, so a pregnancy crossing 28 weeks inside its eight weeks kept moves the later weeks rule out). A design (the app
 * chose the moves) meets every stop the designer has; his own list meets the hard stops, and the designer's choices
 * (from 65 no landing jump, a beginner from 60's safer list) are said beside it (advise, then allow: his 28 Nov ruling).
 */
function stopsOn(entry: ExerciseEntry, profile: UserProfile, exclusions: readonly string[], dates: readonly string[], designed: boolean): { stop: string | null; advice: string | null } {
  let advice: string | null = null
  for (const d of dates) {
    const parts = designerStopParts(profile, exclusions, d)
    const hard = parts.hard(entry)
    if (hard) return { stop: hard, advice: null }
    const a = parts.advice(entry)
    if (a && designed) return { stop: a.left, advice: null }
    advice = advice ?? a?.kept ?? null
  }
  return { stop: null, advice }
}

/** One thing he named, as the coach passes it. */
export interface OwnWorkoutItemArg {
  exercise?: string
  sets?: number
  reps?: string | number
  weight_kg?: number
  cardio?: string
  minutes?: number
  /** A designed lift's rest, by the app's rules (workout-designer.ts designedRestSeconds); his own list leaves it out. */
  rest_seconds?: number
}

export interface OwnWorkoutOfferLift { kind: 'lift'; name: string; sets: number; reps: string; weight: string; rest?: number }
export interface OwnWorkoutOfferCardio { kind: 'cardio'; activity: string; minutes: string }
export type OwnWorkoutOfferItem = OwnWorkoutOfferLift | OwnWorkoutOfferCardio

export interface OwnWorkoutPayload {
  /** The id the workout (start) or the saved workout (plan) is written under, so Undo finds exactly it. */
  id: string
  mode: 'start' | 'plan'
  /** YYYY-MM-DD: today for start; the day it goes on for plan, or null for the list only. */
  date: string | null
  name: string
  items: OwnWorkoutOfferItem[]
  /** The plan session on its day, when it holds one: "Instead of tomorrow's <focus>" swaps it out (Builder E15). */
  replaces?: { date: string; dayName: string; focus: string }
  /** Both on one day: the later day this session came from, made a rest day so it is not owed twice. */
  restOn?: string
  /** A designed circuit (workout-designer.ts): what the round timer runs, station by station. */
  circuit?: OwnCircuitShape
  /** Designed for a place with no gym (workout-designer.ts designHasNoGym). */
  noGym?: boolean
  /** Every week on the days he named (own-workout-repeat.ts): every date it goes on, written out. */
  repeatDates?: string[]
  /** The plan sessions on those days, swapped out for it when he taps "Instead" (asked once, at setup). */
  replacesAll?: { date: string; dayName: string; focus: string }[]
  /** The app chose the moves (workout-designer.ts): every designer stop holds at Apply too. */
  designed?: boolean
  /**
   * THE MOVES HIS WORDS DID NOT NAME (H6, the lead's third review N7): the card held them to the designer's stops, so
   * Apply does too, by the same "named by him" test, never only by `designed`.
   */
  notHis?: string[]
}

export type OwnWorkoutOffer =
  | { ok: true; payload: OwnWorkoutPayload; lines: string[]; warnings: string[]; notes: string[]; lead: string }
  | { ok: false; reason: string }

const MAX_ITEMS = 12
const DEFAULT_NAME = 'My workout'

const words = (s: string) => s.replace("so I won't swap it in", "so I won't put it in").replace('and I can swap it in', 'and I can put it in')

/**
 * HIS OWN NUMBERS MEET THE PLAN'S HARD STOPS TOO (his ruling 28 Nov 2026, "Same hard stop as the plan", over
 * warn-then-allow and over no check): a weight over the kit's ceiling for that lift (ONE function with the screen's
 * sheets, plannedWeightCeiling: the plan's own ceiling, a stated limit and a bag's strap limit; an exercise the app
 * cannot price takes no weight at all, never a guessed maximum), and, while
 * pregnant, a rep count under the plan's 8-rep floor, are refused with the reason. A rep count that is not a number
 * ("AMRAP", "45s") has no floor to read and is kept.
 */
function ownLiftNumbersStop(entry: ExerciseEntry, lift: Pick<OwnWorkoutOfferLift, 'reps' | 'weight'>, profile: UserProfile): string | null {
  const kg = lift.weight ? Number(lift.weight) : null
  if (kg != null && Number.isFinite(kg) && kg > 0) {
    const c = plannedWeightCeiling(entry.name, profile)
    // An exercise the app cannot price has no weight it can check (A's re-review: never a guessed maximum). The card
    // takes it without the weight and says so (the lead's second review, L2), never refused whole: see unpricedWeight.
    if (!c.known) return null
    if (kg > c.kg) return `${entry.name} at ${kg} kg is over the ${c.kg} kg your plan allows for it with your kit, so I won't put it in. Tell me a weight up to ${c.kg} kg.`
  }
  const lowest = /^(\d{1,3})(?:-\d{1,3})?$/.exec(lift.reps.trim())
  if (isPregnant(profile) && lowest && Number(lowest[1]) < PREGNANCY_REP_FLOOR) {
    return `While you're pregnant your plan keeps every set at ${PREGNANCY_REP_FLOOR} reps or more, so I won't put ${entry.name} in at ${lift.reps}. Want it at ${PREGNANCY_REP_FLOOR}?`
  }
  return null
}

/**
 * A WEIGHT THE APP CANNOT PRICE (the lead's second review, 19 Dec 2026, L2): the lift goes in without it, and the card
 * says so, never a whole-card refusal and never a guessed maximum (A's re-review). True when the weight is dropped.
 */
function unpricedWeight(entry: ExerciseEntry, weight: string, profile: UserProfile): boolean {
  const kg = weight ? Number(weight) : null
  return kg != null && Number.isFinite(kg) && kg > 0 && !plannedWeightCeiling(entry.name, profile).known
}

/** "Bench Press · 3 × 8 at 60 kg", "Run · 20 min". */
export function ownItemLine(i: OwnWorkoutOfferItem): string {
  if (i.kind === 'cardio') return i.minutes ? `${i.activity} · ${i.minutes} min` : i.activity
  return `${i.name} · ${i.sets} × ${i.reps}${i.weight ? ` at ${i.weight} kg` : ''}`
}

export function planOwnWorkoutOffer(input: {
  mode: unknown
  name: unknown
  date: unknown
  items: unknown
  today: string
  /** "Thursday" for a date: how the card names the day. */
  dayName: (date: string) => string
  /** The chat's own name lookup: an entry, the few it could be, or nothing. */
  resolve: (said: string) => ExerciseEntry | { ambiguous: string[] } | null
  profile: UserProfile
  exclusions: readonly string[]
  /** A fresh id for what Apply writes. */
  newId: () => string
  /** HIS message this turn: a time he names there is the time the workout is for (workout-when.ts). */
  said?: string | null
  /** Every day it goes on (a weekly one's dates), each checked against the stops; none, its own day. */
  checkDates?: readonly string[]
  /** The app designed it: the designer's stops refuse, never only advise. */
  designed?: boolean
  /**
   * HIS WORDS NAMED THIS EXERCISE (the lead's second review, 19 Dec 2026, N7): "It's in because you asked for it" only
   * then. A move the coach chose (his words did not name it) meets every designer stop, as a design does. Not given: every
   * move is his (the screen's own list).
   */
  namedByHim?: (exercise: string) => boolean
  /**
   * THE KIT OF THE PLACE HE SAID HE IS (N6): a hotel, home, or the kit he named. Applied to his own list too: a move that
   * needs something he did not say he has there is asked about, never put in.
   */
  placeAllows?: ((eq: string) => boolean) | null
}): OwnWorkoutOffer {
  const raw = Array.isArray(input.items) ? (input.items as OwnWorkoutItemArg[]) : []
  if (raw.length === 0) return { ok: false, reason: 'What do you want in it? Name the exercises (and sets and reps if you have them) and I\'ll set it up.' }
  if (raw.length > MAX_ITEMS) return { ok: false, reason: `That's ${raw.length} things; I can set up ${MAX_ITEMS} at most in one go. Which ones matter most?` }
  // A day he named comes as a date; anything else is asked about, never dropped (a lost day reads as "saved, no day").
  if (input.date != null && input.date !== '' && !(typeof input.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.date))) {
    return { ok: false, reason: 'Which day do you want it on?' }
  }
  // HIS TIME WINS OVER THE COACH'S MODE (Builder E15, 10 Dec 2026: "tomorrow morning" offered as "start ... now"). A day or
  // a later time he named is the date it is saved for, never started now; "next week" with no day is asked about.
  const when = input.said != null ? workoutWhen(input.said, input.today) : null
  const coachDate = typeof input.date === 'string' && input.date ? input.date : null
  if (when?.kind === 'next_week' && !(coachDate && coachDate > input.today)) return { ok: false, reason: 'Which day next week do you want it on?' }
  const date = when && (when.kind === 'day' || when.kind === 'later') ? when.date : coachDate
  if (date && date < input.today) {
    return { ok: false, reason: "That day has been, so there's nothing to start. Tell me the sets you did and I'll log them on that day." }
  }
  const later = !!when && when.kind !== 'now'
  const mode: 'start' | 'plan' = input.mode === 'start' && !later && (!date || date === input.today) ? 'start' : 'plan'

  // The hard stops are read on the day it is FOR (a workout saved for a day past 28 weeks pregnant meets those rules).
  const onDay = date ?? input.today
  const days = input.checkDates && input.checkDates.length > 0 ? input.checkDates : [onDay]
  const designed = !!input.designed
  const items: OwnWorkoutOfferItem[] = []
  const warnings: string[] = []
  const notes: string[] = []
  const lookUp = (said: string): ExerciseEntry | OwnWorkoutOffer => {
    const found = input.resolve(said)
    if (!found) return { ok: false, reason: `I couldn't find "${said}" in the exercise list. What's it called, or what does it work?` }
    if ('ambiguous' in found) return { ok: false, reason: `Which "${said}" do you mean: ${found.ambiguous.join(', ')}?` }
    return found
  }
  const notHis: string[] = []
  for (const r of raw) {
    const cardio = typeof r.cardio === 'string' ? r.cardio.trim() : ''
    const said = typeof r.exercise === 'string' ? r.exercise.trim() : ''
    // A MOVE THE COACH CHOSE meets the designer's stops (N7); his own keeps "it's in because you asked for it".
    const strict = (name: string) => designed || (!!input.namedByHim && !input.namedByHim(name))
    if (cardio) {
      // Cardio is his words, but a known conditioning move (box jumps, burpees) is held to the same stops.
      const known = input.resolve(cardio)
      if (known && !('ambiguous' in known)) {
        const { stop, advice } = stopsOn(known, input.profile, input.exclusions, days, strict(cardio))
        if (!stop && input.placeAllows && !kitFits(known, input.placeAllows)) return { ok: false, reason: DESIGNER_WORDS.placeKit(known.name, known.equipment.find(q => !input.placeAllows!(q)) ?? 'kit') }
        if (stop) return { ok: false, reason: words(stop) }
        if (advice) warnings.push(words(advice))
      } else if (known && 'ambiguous' in known) {
        // "Jumps" could be several moves; if any of them is one he may not do, it is asked about, as a lift is.
        const blocked = known.ambiguous.some(n => { const e = getExerciseEntry(n); return !!e && !!stopsOn(e, input.profile, input.exclusions, days, designed).stop })
        if (blocked) return { ok: false, reason: `Which "${cardio}" do you mean: ${known.ambiguous.join(', ')}?` }
      }
      const m = r.minutes == null ? null : Number(r.minutes)
      if (m != null && (!Number.isFinite(m) || m <= 0 || m > 600)) return { ok: false, reason: `How many minutes of ${cardio}?` }
      items.push({ kind: 'cardio', activity: cardio.replace(/^\w/, c => c.toUpperCase()), minutes: m == null ? '' : String(Math.round(m)) })
      if (strict(cardio) && !designed) notHis.push(cardio.replace(/^\w/, c => c.toUpperCase()))
      continue
    }
    if (!said) return { ok: false, reason: "I couldn't tell what one of those was. Which exercises do you want in it?" }
    const entry = lookUp(said)
    if ('ok' in entry) return entry
    const { stop, advice } = stopsOn(entry, input.profile, input.exclusions, days, strict(said))
    if (stop) return { ok: false, reason: words(stop) }
    if (input.placeAllows && !kitFits(entry, input.placeAllows)) return { ok: false, reason: DESIGNER_WORDS.placeKit(entry.name, entry.equipment.find(q => !input.placeAllows!(q)) ?? 'kit') }
    if (advice) warnings.push(words(advice))
    // A NEAR-COPY GOES IN, WITH A NOTE (his ruling 28 Nov 2026, "Yes, with a note"): a version of a plan lift, which
    // the plan itself would not pick.
    if (entry.log_only) notes.push(`${entry.name}: a version of ${entry.parent ?? 'a plan lift'}; your plan's own pick is ${entry.parent ?? 'that lift'}.`)
    for (const w of swapFitWarnings(entry, input.profile, input.exclusions)) (/^Good for /.test(w) ? notes : warnings).push(`${entry.name}: ${w}`)
    // HIS NUMBERS AS HE GAVE THEM (the screen keeps reps as typed: "8", "8-10", "AMRAP", "45s"). Only an absent number
    // takes the default; a number that cannot be right is asked about, never replaced.
    const setsN = r.sets == null ? 3 : Math.round(Number(r.sets))
    if (!Number.isFinite(setsN) || setsN < 1 || setsN > 10) return { ok: false, reason: `How many sets of ${entry.name}? I can put in 1 to 10.` }
    const repsRaw = r.reps == null ? '' : String(r.reps).trim()
    if (repsRaw.length > 20) return { ok: false, reason: `How many reps of ${entry.name}?` }
    const reps = repsRaw || '8-10'
    const kg = r.weight_kg == null ? null : Number(r.weight_kg)
    if (kg != null && (!Number.isFinite(kg) || kg <= 0 || kg > 500)) return { ok: false, reason: `What weight for ${entry.name}, in kg?` }
    const typed = kg == null ? '' : String(Math.round(kg * 4) / 4)
    const unpriced = unpricedWeight(entry, typed, input.profile)
    if (unpriced) notes.push(DESIGNER_WORDS.unpricedWeight(entry.name, typed))
    const weight = unpriced ? '' : typed
    const numbersStop = ownLiftNumbersStop(entry, { reps, weight }, input.profile)
    if (numbersStop) return { ok: false, reason: numbersStop }
    const rest = typeof r.rest_seconds === 'number' && r.rest_seconds >= 0 && r.rest_seconds <= 600 ? Math.round(r.rest_seconds) : undefined
    items.push({ kind: 'lift', name: entry.name, sets: setsN, reps, weight, ...(rest != null ? { rest } : {}) })
    if (strict(said) && !designed) notHis.push(entry.name)
  }
  if (items.length === 0) return { ok: false, reason: 'What do you want in it? Name the exercises and I\'ll set it up.' }
  const name = typeof input.name === 'string' && input.name.trim() ? input.name.trim().slice(0, 60) : DEFAULT_NAME
  const on = date && date !== input.today ? input.dayName(date) : date ? 'today' : null
  const lead = mode === 'start'
    ? `start **${name}** now`
    : when && (when.kind === 'day' || when.kind === 'later') && date === when.date ? `set up **${name}** for ${whenWords(when)}`
      : on ? `save **${name}** to your workouts and put it on ${on}` : `save **${name}** to your workouts`
  return { ok: true, payload: { id: input.newId(), mode, date: mode === 'start' ? input.today : date, name, items, ...(designed ? { designed: true } : {}), ...(notHis.length > 0 ? { notHis } : {}) }, lines: items.map(ownItemLine), warnings, notes, lead }
}

// ---------------------------------------------------------------------------
// APPLY AND UNDO, through the screen's own store (the same functions its Start and "My workouts" call).
// ---------------------------------------------------------------------------

function asPlan(p: OwnWorkoutPayload, nowIso: string): OwnPlan {
  return {
    id: p.id,
    name: p.name,
    items: p.items.map(i => i.kind === 'cardio'
      ? newPlanCardio(i.activity, i.minutes)
      : { ...newPlanLift(i.name), sets: i.sets, reps: i.reps, weight: i.weight, ...(i.rest != null ? { restSeconds: i.rest } : {}) }),
    onDates: p.mode === 'plan' && p.repeatDates && p.repeatDates.length > 0 ? [...p.repeatDates] : p.mode === 'plan' && p.date ? [p.date] : [],
    updatedAt: nowIso,
    // THE WATCH STARTS THE PHONE'S ROUND TIMER AT THESE NUMBERS (WA1): the shape the card's Start runs.
    ...(p.circuit ? { circuit: { ...p.circuit } } : {}),
    ...(p.noGym ? { noGym: true } : {}),
  }
}

/**
 * What a saved workout holds, for "is it still as the card left it". A weekly one is read without its days (the lead's
 * review, M9): a day taken off or moved is his, done with the screen's own control (which puts that day's plan session
 * back), and is no reason to refuse the Undo of the rest.
 */
function planFingerprint(p: OwnPlan, withDates = true): string {
  return JSON.stringify([p.name, withDates ? [...p.onDates].sort() : [], p.items.map(i => i.kind === 'cardio' ? ['c', i.activity, i.minutes] : ['l', i.name, i.sets, i.reps, i.weight])])
}

/** Writes it. `taken` gives the set numbers already used today for an exercise, so his never write over the plan's. */
/** The hard stops again at Apply (the card may have sat while his injuries or the date changed): a sentence, or null. */
export function ownWorkoutStopAtApply(p: OwnWorkoutPayload, profile: UserProfile, exclusions: readonly string[], today: string): string | null {
  if (!p.items.every(i => i.kind === 'cardio' && isEasyWalk(i.activity))) {
    const waiting = gpHoldSay(profile)
    if (waiting) return waiting
  }
  // EVERY DAY IT GOES ON, by the same rule the card used (the lead's review, H3): a weekly one's every date.
  const days = p.repeatDates && p.repeatDates.length > 0 ? p.repeatDates : [p.date ?? today]
  for (const i of p.items) {
    const e = getExerciseEntry(i.kind === 'lift' ? i.name : i.activity)
    // A LIFT THE APP CANNOT FIND NOW FAILS CLOSED (the lead's review, 28 Nov 2026): its stops and ceiling cannot be read,
    // so nothing is written and he is told why. Cardio that is not a catalogue move (a run) has no stops to read.
    if (!e && i.kind === 'lift') return `I can't find ${i.name} in the exercise list right now, so I can't check it against your injuries and kit. Nothing was saved; try again in a moment.`
    // The card's own "named by him" test (N7): a move he did not name meets the designer's stops here as on the card.
    const stop = e ? stopsOn(e, profile, exclusions, days, !!p.designed || (p.notHis ?? []).includes(i.kind === 'lift' ? i.name : i.activity)).stop : null
    if (stop) return words(stop)
    const numbers = e && i.kind === 'lift' ? ownLiftNumbersStop(e, i, profile) : null
    if (numbers) return numbers
  }
  return null
}

export function applyOwnWorkout(profileId: string, p: OwnWorkoutPayload, nowIso: string, taken: (exerciseId: string) => number[]): boolean {
  if (p.mode === 'plan') {
    if (!saveOwnPlan(profileId, asPlan(p, nowIso), nowIso)) return false
    return ownPlans(profileId).some(x => x.id === p.id)
  }
  const started = workoutFromPlan(asPlan(p, nowIso), p.date!, 'live', nowIso, taken)
  // Not started FROM a saved workout: nothing in "My workouts" was made, so it names none.
  const { planId: _none, ...rest } = started
  void _none
  if (!saveOwnWorkout(profileId, { ...rest, id: p.id })) return false
  return loadOwnWorkouts(profileId).some(w => w.id === p.id)
}

/**
 * Takes it back. A started workout only while nothing in it is saved (a ticked set or cardio is his record, and stays:
 * the screen offers removal on the same terms); a saved workout is removed everywhere.
 */
export function undoOwnWorkout(profileId: string, p: OwnWorkoutPayload, nowIso: string): { ok: true } | { ok: false; kept: string } {
  if (p.mode === 'plan') {
    // ONLY WHILE IT IS AS THE CARD LEFT IT (his 29 Oct rule for every Undo): changed since, it is his, and stays.
    const saved = ownPlans(profileId).find(x => x.id === p.id)
    if (!saved) return { ok: true }
    const weekly = !!p.repeatDates && p.repeatDates.length > 0
    if (planFingerprint(saved, !weekly) !== planFingerprint(asPlan(p, nowIso), !weekly)) return { ok: false, kept: "You've changed it since, so it stays in your workouts." }
    deleteOwnPlan(profileId, p.id, nowIso)
    return ownPlans(profileId).some(x => x.id === p.id) ? { ok: false, kept: '' } : { ok: true }
  }
  const w = loadOwnWorkouts(profileId).find(x => x.id === p.id)
  if (!w) return { ok: true }
  const anythingSaved = w.items.some(i => i.kind === 'cardio' ? i.done : i.sets.some(s => s.done))
  if (anythingSaved) return { ok: false, kept: "You've logged some of it, so it stays. Your sets are kept." }
  removeOwnWorkout(profileId, p.id)
  return loadOwnWorkouts(profileId).some(x => x.id === p.id) ? { ok: false, kept: '' } : { ok: true }
}
