// ---------------------------------------------------------------------------
// HIS OWN WORKOUT ON THE WATCH (builder WA1, 19 Dec 2026; his request "build watch support for home and hotel
// workouts"). Before this, the watch had only the plan's session: on a day he did a hotel workout instead, the wrist
// showed the plan's session or nothing.
//
// WHAT THE WATCH GETS TODAY (the lead's design; the watch is the phone's remote, W7):
//  - a workout of his own that is RUNNING on the phone (started, not finished) is what the watch follows, alone;
//  - else a workout of his put on today, when the plan's session is not on today (swapped "instead", moved, a rest
//    day): his workout, alone;
//  - else one put on today beside the plan's session ("as well as"): the plan's session first, then his;
//  - else, when the plan's session is not on today, a workout of his finished today (the watch shows it done).
// Every row is drawn from what the phone holds for that workout, never anything new: the workout's own sets, reps,
// weights and rests (the designer's stops already applied when it was made). A bodyweight move shows no kg, a band
// move reads "Band" (the plan's own words, unloadedLoadLabel).
//
// A DESIGNED CIRCUIT is not sent as lifts: the phone's round timer runs it (as the chat's Start does). The watch gets
// its name, its warm-up line and a Start that starts the PHONE's round timer at the design's numbers, tagged with the
// workout's name and day, so its end logs it in one tap under that name (planned-rounds.ts).
//
// A set from the watch names its row `own:<workout>:<item>`; the phone saves it through the own workout's own tick
// (own-workout-tick.ts), never onto the plan's session.
// ---------------------------------------------------------------------------
import { getExerciseEntry } from './exercise-db'
import { isExternallyLoaded, loadingMode, plateStepKg, unloadedLoadLabel } from './load-prescription'
import { ownSetUnit, readReps, readWeight, type OwnWorkout, type OwnLift } from './own-workout'
import type { OwnPlan, PlanLift } from './own-workout-plans'
import type { RoundConfig } from './timer-engine'
import { circuitCardLine } from './own-circuit-line'
import { ownCircuitView } from './own-circuit'
import { circuitRoundConfig } from './circuit-score'
import type { WatchRow } from './watch-session'
import type { ExerciseSetLog } from './types'
import { renameRows } from './watch-placed'

const OWN_ROW_PREFIX = 'own:'
const CIRCUIT_KEY_PREFIX = 'circuit:'

/** A designed circuit, for the watch: what its Start sends (`key`), its name and its two lines. */
export interface WatchCircuit { key: string; name: string; line: string; warmUp: string }

export interface WatchOwnToday {
  mode: 'none' | 'alongside' | 'instead'
  /** The workout's reference (the saved workout's id, or the started workout's own id when it came from none). */
  ref: string | null
  name: string
  rows: WatchRow[]
  circuit: WatchCircuit | null
  /** The phone's start of it, ms, while it runs; null otherwise. */
  started: number | null
  finished: boolean
  /** Its done sets, as the rows a watch set is looked for on (watch-placed.ts). */
  done?: ExerciseSetLog[]
}

const NONE: WatchOwnToday = { mode: 'none', ref: null, name: '', rows: [], circuit: null, started: null, finished: false }

/** The notch the watch's − / + moves a weight by: the phone's own rule (TodayPanel's plan rows). */
function watchStepKg(name: string): number | undefined {
  const entry = getExerciseEntry(name)
  if (!entry) return undefined
  const mode = loadingMode(entry)
  return mode === 'dumbbell' || mode === 'single_implement' ? 1 : plateStepKg(mode)
}

/** The row's weight as the plan would print it: "20kg", "BW", "Band", or null ("by feel" on kit that takes one). */
function loadFor(name: string, weight: string): string | null {
  const kg = Number(String(weight).replace(',', '.').trim())
  if (String(weight).trim() && Number.isFinite(kg) && kg > 0) return `${kg}kg`
  const entry = getExerciseEntry(name)
  if (entry && isExternallyLoaded(entry)) return null
  const label = entry ? unloadedLoadLabel(entry) : 'Bodyweight'
  return label === 'Band' ? 'Band' : 'BW'
}

/** "own:<ref>:<item>": the row a watch set names. */
export function ownRowId(ref: string, itemIndex: number): string { return `${OWN_ROW_PREFIX}${ref}:${itemIndex}` }

/** The workout and item a watch set names, or null when it is not one of his own. */
export function readOwnRowId(id: string | null | undefined): { ref: string; itemIndex: number } | null {
  const m = /^own:(.+):(\d+)$/.exec(String(id ?? ''))
  return m ? { ref: m[1], itemIndex: Number(m[2]) } : null
}

const refOf = (w: Pick<OwnWorkout, 'id' | 'planId'>) => w.planId ?? w.id

/** AN EXERCISE TAKEN OUT OF HIS WORKOUT (25 Dec 2026): a row is named by its place, so the watch's sets already saved below it move up one. */
export function ownItemRemoved(w: Pick<OwnWorkout, 'id' | 'planId' | 'date'>, itemIndex: number): void {
  renameRows(w.date, id => {
    const at = readOwnRowId(id)
    return !at || at.ref !== refOf(w) || at.itemIndex < itemIndex ? id : at.itemIndex === itemIndex ? null : ownRowId(at.ref, at.itemIndex - 1)
  })
}

/** The place a watch set's lift is at now: where it names, else (one above it was taken out) the only lift of that name. -1: neither. */
export function ownItemIndex(w: OwnWorkout, itemIndex: number, name: string): number {
  const at = w.items.flatMap((it, i) => (it.kind === 'lift' && it.name === name ? [i] : []))
  return at.includes(itemIndex) ? itemIndex : at.length === 1 ? at[0] : -1
}

/** His own workouts' done sets on a day, as the rows the shared rules read (watch-placed.ts), each named by its watch row. */
export const ownRowsDone = (workouts: readonly OwnWorkout[], date: string): ExerciseSetLog[] =>
  workouts.filter(w => w.date === date).flatMap(w => w.items.flatMap((it, i) => (it.kind !== 'lift' ? [] : it.sets.flatMap((x, j) => (x.done
    ? [{ exercise_id: ownRowId(refOf(w), i), exercise_name: '', set_number: j + 1, reps_completed: readReps(x.reps) ?? 0, weight_kg: readWeight(x.weight) ?? 0 } as ExerciseSetLog] : [])))))

function rowFromLift(ref: string, i: number, lift: OwnLift, part: string): WatchRow {
  const next = lift.sets.find(s => !s.done) ?? lift.sets[lift.sets.length - 1]
  const timed = ownSetUnit(lift.name).unit === 'seconds'
  return {
    id: ownRowId(ref, i), name: lift.name, sets: Math.max(1, lift.sets.length), reps: next?.reps ?? '',
    suggestedLoad: loadFor(lift.name, next?.weight ?? ''), restSeconds: lift.restSeconds,
    done: lift.sets.filter(s => s.done).length, stepKg: watchStepKg(lift.name), part,
    ...(timed ? { timed: true } : {}),
  }
}

function rowFromPlanLift(ref: string, i: number, lift: PlanLift, part: string): WatchRow {
  const timed = ownSetUnit(lift.name).unit === 'seconds'
  return {
    id: ownRowId(ref, i), name: lift.name, sets: Math.max(1, lift.sets), reps: /\d+/.exec(lift.reps)?.[0] ?? '',
    suggestedLoad: loadFor(lift.name, lift.weight), restSeconds: lift.restSeconds, done: 0, stepKg: watchStepKg(lift.name), part,
    ...(timed ? { timed: true } : {}),
  }
}

type Circuitish = { name: string; circuit?: OwnPlan['circuit']; items: ReadonlyArray<{ kind: string; activity?: string; minutes?: string }> }

/** The warm-up the design put first (its own cardio line, "Warm-up: march, ..."), with its minutes, for the watch. */
function circuitOf(ref: string, w: Circuitish): WatchCircuit | null {
  const c = w.circuit
  if (!c || !(c.stations > 0 && c.rounds > 0 && c.workSeconds > 0)) return null
  const warm = w.items.find(i => i.kind === 'cardio' && /^warm-?up/i.test(i.activity ?? ''))
  const mins = Number(warm?.minutes)
  return {
    key: `${CIRCUIT_KEY_PREFIX}${ref}`,
    name: w.name || 'Circuit',
    // An AMRAP, EMOM or For Time by its own shape; it read as "1 round of 1,200 seconds".
    line: (c.scored ? circuitCardLine(w) : null) ?? `${c.stations} moves × ${c.rounds} · ${c.workSeconds}s on, ${c.restSeconds}s off`,
    warmUp: warm ? `Warm up first${mins > 0 ? `, ${mins} min` : ''}` : '',
  }
}

function fromWorkout(w: OwnWorkout, mode: 'alongside' | 'instead'): WatchOwnToday {
  const ref = refOf(w)
  const circuit = circuitOf(ref, w)
  const rows = circuit ? [] : w.items.flatMap((it, i) => (it.kind === 'lift' ? [rowFromLift(ref, i, it, w.name || 'My workout')] : []))
  const t = new Date(w.startedAtIso).getTime()
  return { mode, ref, name: w.name || 'My workout', rows, circuit, started: !w.finishedAtIso && w.mode === 'live' && Number.isFinite(t) ? t : null, finished: !!w.finishedAtIso, done: ownRowsDone([w], w.date) }
}

function fromPlan(p: OwnPlan, mode: 'alongside' | 'instead'): WatchOwnToday {
  const circuit = circuitOf(p.id, p)
  const rows = circuit ? [] : p.items.flatMap((it, i) => (it.kind === 'lift' ? [rowFromPlanLift(p.id, i, it, p.name)] : []))
  return { mode, ref: p.id, name: p.name, rows, circuit, started: null, finished: false }
}

const hasWork = (o: WatchOwnToday) => o.rows.length > 0 || !!o.circuit

/**
 * What the watch gets of his own workouts today (the rules at the top). `planShown`: today's plan session is on today
 * (not swapped, moved or a rest day) with something in it.
 */
export function watchOwnToday(input: { today: string; planShown: boolean; workouts: readonly OwnWorkout[]; plans: readonly OwnPlan[] }): WatchOwnToday {
  const todays = input.workouts.filter(w => w.date === input.today)
  const running = todays.filter(w => w.mode === 'live' && !w.finishedAtIso).sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso))
  for (const w of running) { const o = fromWorkout(w, 'instead'); if (hasWork(o)) return o }
  const begun = new Set(todays.map(refOf))
  const waiting = input.plans.filter(p => !p.deleted && p.onDates.includes(input.today) && !begun.has(p.id))
  for (const p of waiting) { const o = fromPlan(p, input.planShown ? 'alongside' : 'instead'); if (hasWork(o)) return o }
  if (!input.planShown) {
    const finished = todays.filter(w => !!w.finishedAtIso).sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso))
    for (const w of finished) { const o = fromWorkout(w, 'instead'); if (hasWork(o)) return o }
  }
  return NONE
}

/** The workouts of his put on a day ahead, for the watch's week: each one's rows (or its circuit), named. */
export function watchOwnDay(date: string, plans: readonly OwnPlan[]): { name: string; rows: WatchRow[]; circuit: WatchCircuit | null }[] {
  return plans.filter(p => !p.deleted && p.onDates.includes(date)).map(p => fromPlan(p, 'instead')).filter(hasWork)
    .map(o => ({ name: o.name, rows: o.rows, circuit: o.circuit }))
}

/**
 * THE ROUND THE WATCH'S CIRCUIT START RUNS ON THE PHONE (WA1): read from what the phone holds for that workout today,
 * never from numbers the watch sends, the same config the chat's Start builds (circuitRoundConfig),
 * tagged with the workout's name and day. Null when the key names nothing on today.
 */
export function circuitRoundFor(key: string, today: string, workouts: readonly OwnWorkout[], plans: readonly OwnPlan[]): RoundConfig | null {
  if (!key.startsWith(CIRCUIT_KEY_PREFIX)) return null
  const ref = key.slice(CIRCUIT_KEY_PREFIX.length)
  const w = workouts.find(x => x.date === today && refOf(x) === ref && x.circuit)
  const p = w ? null : plans.find(x => !x.deleted && x.id === ref && x.onDates.includes(today) && x.circuit)
  const src = w ?? p
  const c = src?.circuit
  if (!src || !c) return null
  // The phone's own reading of the workout (own-circuit.ts), so an AMRAP, EMOM or For Time runs as itself and the timer
  // names every move, whichever wrist or screen started it (22 Dec 2026).
  const view = ownCircuitView({ ...(w ?? {}), id: ref, date: today, name: src.name || 'Circuit', mode: 'live', startedAtIso: '', finishedAtIso: null, items: src.items as OwnWorkout['items'], circuit: c })
  if (!view) return null
  return circuitRoundConfig(view.onDay, 0)
}
