/**
 * YOUR OWN WORKOUT (his request 25 Nov 2026): "on a blank day, on an empty day, you should just be able to start
 * exercising ... If you did an exercise machine, add it. If you did some cardio, add it. Put in the reps, put in the
 * time. After each set, because it's your own workout, you could put in your own rest ... Likewise, you can log it after
 * you've done it ... on a blank day, or even on a day that you've trained once."
 *
 * A WORKOUT OF ITS OWN, NOT SETS BOLTED ONTO THE PLAN'S (his words the same day: "The I also did button just adds sets
 * to the existing workout though rather than a separate workout"). It has a name, a start, a finish and its own list
 * of exercises. Its sets are ordinary sets in the ordinary table, so history, personal bests and the weight the plan
 * prescribes next time for that lift all read them (CSCS, mine: a set lifted is evidence of what the lift can do,
 * whichever screen logged it). Its sets have numbers of their own (circuit-sets.ts OWN_SET_FROM), so it can never write
 * over the plan's sets, nor the plan over its, and the plan's session never counts them (own-day.ts).
 *
 * STEP 1 KEEPS THE WORKOUT'S NAME AND LIST ON THE PHONE; THE SETS AND CARDIO ARE IN THE DATABASE. A second phone sees
 * the sets in history but not the grouping. Step 2 ("My workouts", with saving ahead) moves the record to the database.
 */
import type { EffortKey } from './cardio-effort'
import { getExerciseEntry } from './exercise-db'
import { OWN_SET_FROM, isOwnNumber } from './circuit-sets'
import { getAppNow } from './dev-clock'
import { isEasyWalk } from './gp-hold'
import { waitsForGpById } from './gp-hold-now'

export interface OwnSet {
  setNumber: number
  weight: string
  reps: string
  /** Saved to the database (live) or written by Save (after). */
  done: boolean
}

export interface OwnLift {
  kind: 'lift'
  key: string
  name: string
  exerciseId: string
  /** Seconds he rests after a set of this one: his to change, kept for the next set. */
  restSeconds: number
  sets: OwnSet[]
}

export interface OwnCardio {
  kind: 'cardio'
  key: string
  activity: string
  minutes: string
  distanceKm: string
  effort: EffortKey | null
  done: boolean
  /** The cardio log's id on this phone, so a live tick can be taken back within the store's Undo window. */
  clientId?: string
}

export type OwnItem = OwnLift | OwnCardio

export interface OwnWorkout {
  id: string
  /** YYYY-MM-DD, the day it was done. */
  date: string
  name: string
  /** live: started today, sets saved as they are ticked. after: told after the fact, written on Save. */
  mode: 'live' | 'after'
  startedAtIso: string
  finishedAtIso: string | null
  items: OwnItem[]
  /** The saved workout it was started from ("My workouts"), when it was. */
  planId?: string
  /** A designed circuit's shape, from the saved workout it was started from (own-workout-plans.ts OwnPlan.circuit). */
  circuit?: OwnCircuitShape
  /** A circuit's saved score ("3 of 3 rounds"), set when it is scored by any road and cleared when the score goes
   *  (circuit-day.ts): what its row on the day says, with nothing of the scoring loaded to say it. */
  scoreLine?: string
  /** Designed for a place with no gym (a hotel room, home with no kit): its cardio picks are the no-kit ones. */
  noGym?: boolean
}

/**
 * A DESIGNED CIRCUIT'S SHAPE (workout-designer.ts DesignedCircuit, as the chat's card hands it on): what the round timer
 * runs, and, where the phone that made it kept them, the stations by name, a weight per station and an AMRAP, EMOM or
 * For Time's targets. The names may be missing on a copy read back from the table (another phone); the logger then reads
 * them off the workout's own items, which are the stations in order after the warm-up.
 */
export interface OwnCircuitShape {
  stations: number
  rounds: number
  workSeconds: number
  restSeconds: number
  names?: string[]
  kg?: (number | null)[]
  scored?: { format: 'amrap' | 'emom' | 'fortime'; names: string[]; targets: string[]; blockMinutes: number }
}

/** The rests a lifter actually picks, 30 s to 5 min. CSCS, mine: 90 s is the default, a middle rest for most lifts. */
const OWN_REST_STEPS = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300] as const
export const OWN_DEFAULT_REST = 90

const OWN_DEFAULT_NAME = 'My workout'

const KEY = (profileId: string) => `fitplan_own_workouts_v1:${profileId}`
/** Enough for months of extra workouts; the sets themselves are in the database whatever this keeps. */
const KEEP = 120

function readAll(profileId: string): OwnWorkout[] {
  try {
    const raw = localStorage.getItem(KEY(profileId))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter(isOwnWorkout) : []
  } catch {
    return []
  }
}

function isOwnWorkout(w: unknown): w is OwnWorkout {
  const o = w as OwnWorkout
  return !!o && typeof o.id === 'string' && typeof o.date === 'string' && Array.isArray(o.items)
}

const listeners = new Set<() => void>()
export function subscribeOwnWorkouts(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function loadOwnWorkouts(profileId: string): OwnWorkout[] {
  return readAll(profileId)
}

export function ownWorkoutsOn(profileId: string, date: string): OwnWorkout[] {
  return readAll(profileId).filter(w => w.date === date)
}

/**
 * A WORKOUT OF HIS GOING ON NOW (his live report, 20 Dec 2026): started today and not finished. It is drawn at the TOP of
 * Exercise whatever day is showing, the way a cardio recording is, because the chat tells him "started, on Exercise" and
 * on a rest day the day's own list sat under the whole rest-day card, off the screen.
 */
export function isOwnWorkoutNow(w: OwnWorkout, today: string): boolean {
  return w.date === today && w.mode === 'live' && !w.finishedAtIso
}

/**
 * THE REST'S KEY for one lift of his own workout. It is how a card knows the running rest is its own and is never shown:
 * the words on a rest are the lift's name (RestNext), after "own:own-mxym3p..." reached every tab (22 Dec 2026).
 */
export function ownRestKey(workoutId: string, liftKey: string): string {
  return `own:${workoutId}:${liftKey}`
}
/** The workout a rest belongs to, or null when it is the plan's. */
export function ownRestWorkoutId(label: string | null | undefined): string | null {
  return label?.startsWith('own:') ? label.split(':')[1] || null : null
}

/** Nothing in it but easy walks: what may go on while he waits for a GP. */
export const isWalkingOnly = (w: Pick<OwnWorkout, 'items' | 'circuit'>): boolean =>
  !w.circuit && w.items.length > 0 && w.items.every(i => i.kind === 'cardio' && isEasyWalk(i.activity, i.effort))

/**
 * WAITING FOR A GP (gp-hold.ts): no workout of his is ever kept OPEN, whoever asks. One with something saved in it is kept as
 * finished where it stands; one with nothing in it is not started (null). Every road that starts one ends here.
 */
function asHeld(profileId: string, w: OwnWorkout): OwnWorkout | null {
  if (w.finishedAtIso || w.mode !== 'live' || isWalkingOnly(w) || !waitsForGpById(profileId)) return w
  return hasAnythingSaved(w) || w.scoreLine ? { ...w, finishedAtIso: getAppNow(profileId).toISOString() } : null
}
/** The workouts open when he ticked a sign: each one with sets in it is finished where it stands. */
export function closeOwnWorkoutsWhileHeld(profileId: string): void {
  for (const w of readAll(profileId)) {
    const next = asHeld(profileId, w)
    if (next && next !== w) saveOwnWorkout(profileId, next)
  }
}

/** Saves (adds or replaces by id). Returns false when the phone would not keep it, so the screen can say so. */
export function saveOwnWorkout(profileId: string, given: OwnWorkout): boolean {
  const workout = asHeld(profileId, given)
  if (!workout) return false
  const rest = readAll(profileId).filter(w => w.id !== workout.id)
  const next = [...rest, workout].sort((a, b) => a.startedAtIso.localeCompare(b.startedAtIso)).slice(-KEEP)
  try {
    localStorage.setItem(KEY(profileId), JSON.stringify(next))
  } catch {
    return false
  }
  listeners.forEach(fn => fn())
  return true
}

/** Takes a workout off the list. Only ever offered for one with nothing saved in it (see `hasAnythingSaved`). */
export function removeOwnWorkout(profileId: string, id: string): void {
  try {
    localStorage.setItem(KEY(profileId), JSON.stringify(readAll(profileId).filter(w => w.id !== id)))
  } catch { /* nothing to undo */ }
  listeners.forEach(fn => fn())
}

/** One of his sets came off the day, or went back on, by another road (the chat's delete and its Undo): its tick follows. */
export function tickOwnRecord(profileId: string, date: string, exerciseId: string, setNumber: number, done: boolean): void {
  const at = (i: OwnItem, s: OwnSet) => i.kind === 'lift' && i.exerciseId === exerciseId && s.setNumber === setNumber
  const w = ownWorkoutsOn(profileId, date).find(x => x.items.some(i => i.kind === 'lift' && i.sets.some(s => at(i, s))))
  if (w) saveOwnWorkout(profileId, { ...w, items: w.items.map(i => (i.kind === 'lift' ? { ...i, sets: i.sets.map(s => (at(i, s) ? { ...s, done } : s)) } : i)) })
}

/**
 * THE DAY'S SESSION WAS DELETED, HIS OWN WORKOUT'S SETS WITH IT (session-delete.ts): it said "done · 8 sets" over none of
 * them. A workout with nothing left in it goes; one with cardio logged keeps that, as the day does. Returns the records as
 * they stood, for the Undo that puts the sets back (saveOwnWorkout, one each).
 */
export function releaseOwnSets(profileId: string, date: string): OwnWorkout[] {
  const held = ownWorkoutsOn(profileId, date).filter(w => w.items.some(i => i.kind === 'lift' && i.sets.some(s => s.done)))
  for (const w of held) {
    const next = { ...w, items: w.items.map(i => (i.kind === 'lift' ? { ...i, sets: i.sets.map(s => ({ ...s, done: false })) } : i)) }
    if (hasAnythingSaved(next) || next.scoreLine) saveOwnWorkout(profileId, next)
    else removeOwnWorkout(profileId, w.id)
  }
  return held
}

let seq = 0
function ownKey(prefix: string): string {
  seq += 1
  return `${prefix}-${Date.now().toString(36)}-${seq}`
}

export function newOwnWorkout(date: string, mode: OwnWorkout['mode'], nowIso: string): OwnWorkout {
  return { id: ownKey('own'), date, name: OWN_DEFAULT_NAME, mode, startedAtIso: nowIso, finishedAtIso: null, items: [] }
}

/**
 * THE NEXT SET NUMBER FOR A LIFT ON THAT DATE: one past the highest his own workouts have used, from OWN_SET_FROM. Sets are
 * keyed by date, exercise and number, so starting again would write over an earlier workout's set; and the plan's rows are
 * 1, 2, 3 whether they are logged yet or not, so "after what is logged" was the plan's own set 1 on a day not started.
 */
export function nextOwnSetNumber(takenOnDate: readonly number[], lift: Pick<OwnLift, 'sets'>): number {
  return Math.max(OWN_SET_FROM - 1, ...[...takenOnDate, ...lift.sets.map(s => s.setNumber)].filter(isOwnNumber)) + 1
}

/** A new lift with one empty set, numbered after what is on that date already. */
export function newOwnLift(name: string, exerciseId: string, takenOnDate: readonly number[]): OwnLift {
  const lift: OwnLift = { kind: 'lift', key: ownKey('lift'), name, exerciseId, restSeconds: OWN_DEFAULT_REST, sets: [] }
  return { ...lift, sets: [{ setNumber: nextOwnSetNumber(takenOnDate, lift), weight: '', reps: '', done: false }] }
}

/** Another set, filled with the last one's numbers so a straight set is one tap. */
export function withAnotherSet(lift: OwnLift, takenOnDate: readonly number[]): OwnLift {
  const last = lift.sets[lift.sets.length - 1]
  return { ...lift, sets: [...lift.sets, { setNumber: nextOwnSetNumber(takenOnDate, lift), weight: last?.weight ?? '', reps: last?.reps ?? '', done: false }] }
}

export function newOwnCardio(activity = '', minutes = ''): OwnCardio {
  return { kind: 'cardio', key: ownKey('cardio'), activity, minutes, distanceKm: '', effort: null, done: false }
}

/** "62.5" -> 62.5; a blank weight is bodyweight (0). Null when the text is not a number he could have meant. */
export function readWeight(text: string): number | null {
  const t = text.trim().replace(',', '.')
  if (t === '') return 0
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export function readReps(text: string): number | null {
  const n = Number(text.trim())
  return Number.isInteger(n) && n > 0 && n <= 200 ? n : null
}

/**
 * WHAT HIS NUMBER IS, by the lift (QA walk Q3, 11 Dec 2026): a Farmer's Walk in his own workout asked for "reps" and
 * saved his 40 m as 40 reps, so his history read "24kg × 40". A carry is metres and a hold is seconds, as the plan's
 * own set row records them (the catalogue's prescription type); everything else is reps.
 */
export function ownSetUnit(exerciseName: string): { unit: 'reps' | 'seconds' | 'meters'; word: string; placeholder: string } {
  const type = getExerciseEntry(exerciseName)?.prescription_type
  if (type === 'time') return { unit: 'seconds', word: 'seconds', placeholder: 'secs' }
  if (type === 'distance_load') return { unit: 'meters', word: 'metres', placeholder: 'metres' }
  return { unit: 'reps', word: 'reps', placeholder: 'reps' }
}

/** A set that can be saved: reps he typed, a weight that reads (blank is bodyweight). */
export function setIsSavable(s: Pick<OwnSet, 'weight' | 'reps'>): boolean {
  return readReps(s.reps) != null && readWeight(s.weight) != null
}

export function cardioIsSavable(c: OwnCardio): boolean {
  const m = Number(c.minutes.trim())
  return c.activity.trim().length > 0 && Number.isFinite(m) && m > 0 && m <= 600 && c.effort != null
}

export function hasAnythingSaved(w: OwnWorkout): boolean {
  return w.items.some(i => (i.kind === 'lift' ? i.sets.some(s => s.done) : i.done))
}

/** "3 exercises · 9 sets · 1 cardio": what the day's card says about it. Counts what was saved, never what was typed. */
export function ownWorkoutSummary(w: OwnWorkout): string {
  const lifts = w.items.filter((i): i is OwnLift => i.kind === 'lift' && i.sets.some(s => s.done))
  const sets = lifts.reduce((n, l) => n + l.sets.filter(s => s.done).length, 0)
  const cardio = w.items.filter(i => i.kind === 'cardio' && i.done).length
  const parts = [
    lifts.length > 0 ? `${lifts.length} exercise${lifts.length === 1 ? '' : 's'}` : '',
    sets > 0 ? `${sets} set${sets === 1 ? '' : 's'}` : '',
    cardio > 0 ? `${cardio} cardio` : '',
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : 'Nothing logged yet'
}

/** The rest one step up or down the list, held at its ends. */
export function stepOwnRest(seconds: number, dir: 1 | -1): number {
  const steps = OWN_REST_STEPS as readonly number[]
  const at = steps.findIndex(s => s >= seconds)
  const i = at < 0 ? steps.length - 1 : at
  if (dir === 1) return steps[Math.min(steps.length - 1, steps[i] > seconds ? i : i + 1)]
  return steps[Math.max(0, i - 1)]
}

/** "1:30", "45s", "2 min". */
export function restWords(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  return seconds % 60 === 0 ? `${seconds / 60} min` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
