// ---------------------------------------------------------------------------
// TODAY'S SESSION FOR THE WATCH, AND THE SETS TICKED ON IT (27 Nov 2026; his vision: "On a weight workout see 'next
// exercise 3x10 bench press @100kg' then start rest from watch, start next set"; docs/plans/watch-app.md W3).
//
// WHAT THE WATCH SHOWS IS WHAT THE EXERCISE TAB SHOWS: the payload is built from the rows the tab draws (the same
// live row, with today's progressed weight), never from the plan alone, which can differ after a break or a progression.
//
// A SET TICKED ON THE WATCH IS SAVED BY THE TAB'S OWN TICK (TodayPanel presses it, as the "Log set 3" button does), so
// the weight, the checks, the rest and the record are the phone's. No weight is typed on the watch (decision 3). Sets
// wait here, on the phone, until the tab is open on that day; a set the tab cannot save in one tap (a weight still to
// be typed) waits and is said, never guessed.
// ---------------------------------------------------------------------------
import { splitLoadDisplay, isExternallyLoaded, drawnBarKg } from './load-prescription'
import { sessionFigure } from './session-muscles'
import type { WatchCardio } from './planned-rounds'
import { tracksSteps } from './cardio-kinds'
import { getExerciseEntry } from './exercise-db'

/**
 * A LIFT WITH NO NUMBER THAT STILL TAKES A WEIGHT (his watch report, 29 Nov 2026: a Dumbbell Woodchop "by feel" had no
 * way to set one). Decided by what the PHONE prescribes, never a second list (the lead's review the same day: a list
 * that took any one weighted item offered a weight to a lift whose kit also lists bodyweight). The phone's own rule,
 * isExternallyLoaded, is the one that prints "Choose by feel" in the first place, and a row the phone labels
 * bodyweight or band is never weighed, whatever the entry lists.
 */
function takesAWeight(row: Pick<WatchRow, 'name' | 'suggestedLoad'>): boolean {
  const label = (row.suggestedLoad ?? '').trim().replace(/^~/, '')
  if (/^(bw|bodyweight|band)\b/i.test(label)) return false
  const entry = getExerciseEntry(row.name)
  return !!entry && isExternallyLoaded(entry)
}

export interface WatchRow {
  id: string
  name: string
  sets: number
  reps: string
  /** The row's display weight ("~100kg", "~4kg per hand", "BW"), or null. */
  suggestedLoad: string | null | undefined
  addedLoadKg?: number | null
  restSeconds: number
  done: number
  /** The implement's notch in kg (plateStepKg): what one − / + on the watch moves the weight by. */
  stepKg?: number
  /** The live row the Exercise tab draws, for its build-up (WatchLink works it out with watch-ramp.ts, off the first load). */
  rampFrom?: import('./types').Exercise
  /** THE BUILD-UP (his gym report 1 Dec 2026, watch-ramp.ts): the phone's warm-up rows, how many are logged, and the rest after the last. */
  warmups?: import('./watch-ramp').WatchRampRow[]
  warmupsDone?: number
  warmupRestSeconds?: number
  /** Set 1's weight as he has said it on the phone (typed or logged), for the watch's Set 1 and rest screens. */
  set1Kg?: number
  /** The phone asks "How did that feel?" once this lift's sets are done (W-C 6): the watch asks the same. */
  askEffort?: boolean
  /** A hold in seconds (prescription_type 'time'), and whether it is held each side (a side plank). */
  timed?: boolean
  perSide?: boolean
  /** The answer the phone HOLDS for it (the last working set's effort), so the watch can say when its own has not landed. */
  felt?: 'easy' | 'right' | 'hard' | null
  /** WHOSE ROW (WA1): a workout of his own beside the plan's session ("as well as"), named on the watch's lift screen. */
  part?: string
}

/** The planned weight as a number for the watch's − / + ("~100kg" is 100), or null when there is none to change (BW). */
export function watchKg(row: Pick<WatchRow, 'suggestedLoad'>): number | null {
  const parts = splitLoadDisplay((row.suggestedLoad ?? '').trim())
  const n = parts ? Number(parts.value) : NaN
  return Number.isFinite(n) ? n : null
}

/** "100 kg", "4 kg per hand", "BW", "BW + 10 kg", or "" for none: the figure the row prints, without its "~". */
export function watchLoadText(row: Pick<WatchRow, 'suggestedLoad' | 'addedLoadKg'>): string {
  const raw = (row.suggestedLoad ?? '').trim()
  const parts = raw ? splitLoadDisplay(raw) : null
  if (parts) return `${parts.value} ${parts.unit}`.replace(/\s+/g, ' ').trim()
  if (/^(bw|bodyweight)$/i.test(raw)) return row.addedLoadKg ? `BW + ${row.addedLoadKg} kg` : 'BW'
  return raw.replace(/^~/, '')
}

/** A day ahead, as the strip holds it: its date, its session's name and its rows at the plan's own weights. */
export interface WatchDay { date: string; title: string; rows: WatchRow[]; cardio?: WatchCardio | null; circuit?: import('./watch-own').WatchCircuit | null }

/** The cardio as the watch reads it, with whether it is on foot (steps and distance, the phone's own rule). */
const watchCardio = (c: WatchCardio | null | undefined) => (c ? { ...c, onFoot: tracksSteps(c.activity) } : undefined)

/** The reps the watch is sent: a timed row's seconds always end in "s" ("40-55" becomes "40-55s"). */
function watchReps(r: Pick<WatchRow, 'reps' | 'timed'>): string {
  const reps = String(r.reps ?? '').trim()
  return r.timed && reps && !/s(ec\w*)?$/i.test(reps) ? `${reps}s` : reps
}

/** The bar a lift is loaded on, for the watch to draw (1 Jan 2027): the phone's own rule for its loaded bar (SetGrid's stepper). */
function watchBarKg(r: WatchRow): number | null {
  const entry = getExerciseEntry(r.name)
  return /^[\d.]+ kg$/.test(watchLoadText(r)) ? drawnBarKg(entry) : null
}

/**
 * THE FIGURE, AS HOME DRAWS IT (his "make the watch ui match the phone", 1 Jan 2027): which side, where it is cropped, what is
 * lit and what is dim, read by the phone's one reader (session-muscles.ts). Nothing lifted, no figure.
 */
function watchFigure(rows: readonly WatchRow[], sex: 'male' | 'female') {
  const f = sessionFigure(rows.map(r => r.rampFrom ?? { name: r.name, sets: r.sets }))
  if (f.resting) return {}
  const lit = Object.entries(f.lit[f.view])
  return { figure: { sex, view: f.view, region: f.region, lit: lit.filter(([, k]) => k === 'primary').map(([s]) => s), dim: lit.filter(([, k]) => k === 'secondary').map(([s]) => s) } }
}

const watchExercise = (r: WatchRow, done: number, warmDone: number) => ({
  id: r.id,
  name: r.name,
  sets: r.sets,
  // A HOLD IS SECONDS (his live session 4 Dec 2026: "40" read as reps): "40-55" goes as "40-55s", which the watch runs.
  reps: watchReps(r),
  ...(r.timed && r.perSide ? { perSide: true } : {}),
  load: watchLoadText(r),
  restSeconds: r.restSeconds,
  done: Math.min(done, r.sets),
  // His ruling 27 Nov 2026, "Adjust reps and weight": the watch steps the weight from here, a notch at a time.
  kg: watchKg(r),
  step: r.stepKg ?? 2.5,
  ...(watchBarKg(r) ? { bar: watchBarKg(r) } : {}),
  ...(r.askEffort ? { askEffort: true } : {}),
  ...(r.felt ? { felt: r.felt } : {}),
  ...(r.part ? { part: r.part } : {}),
  // WHAT HANGS FROM THE BELT, as the screen says it ("BW + 10 kg"; 0 for none): it comes back with the set (`saw`).
  ...(/^BW\b/.test(watchLoadText(r)) ? { added: r.addedLoadKg ?? 0 } : {}),
  // No number in the plan ("Choose by feel") on kit that takes one: the watch still lets him set the weight.
  ...(watchKg(r) == null && takesAWeight(r) ? { weighable: true } : {}),
  // THE BUILD-UP, before Set 1 (his gym report 1 Dec 2026: "deadlifts went straight to my working sets on the watch").
  // Labelled and never counted in "SET N OF M" on the watch; a day ahead carries it with none done.
  ...(r.warmups && r.warmups.length > 0 ? {
    // BY NUMBER, each with the weight and reps its tick will save and whether it is saved (the lead's review M1/S1):
    // the watch shows the phone's open rows, never a count, never the printed ladder.
    warmups: r.warmups.map(w => ({ n: w.n, reps: w.reps, ...(w.kg != null ? { kg: w.kg } : {}), ...(w.done ? { done: true } : {}) })),
    warmupsDone: Math.min(Math.max(0, warmDone), r.warmups.length),
    warmupRest: Math.max(0, r.warmupRestSeconds ?? 0),
    ...(r.set1Kg != null && r.set1Kg > 0 ? { set1Kg: r.set1Kg } : {}),
  } : {}),
})

/**
 * The JSON the watch reads (android/wear TodayStore). Null when there is nothing to send.
 *
 * THE WEEK AHEAD RIDES WITH TODAY (27 Nov 2026, the gym-floor review): the watch had a session only once Exercise was
 * opened that very day, so a phone left in the locker meant an empty watch. Every open now also sends the coming days'
 * sessions at the plan's own weights; the watch picks today's by its date. Today's own entry keeps today's exact
 * weights, and the watch sends a reps or weight number only where he changed it, so a number from days ago never
 * overrides the phone's own on the set it saves.
 */
/**
 * THE EXERCISE AND SET THE PHONE IS ON, for the watch (his gym report 27 Nov 2026: "the watch and phone disagree with
 * each other"). Read off the Exercise tab's own Log set button (`readNextSet`), so the watch names the lift, reps and
 * weight that button would log: the set just done copied, the set nudge, last time. A build-up set names the lift
 * only (the watch counts working sets). Null when the button offers nothing, or names a lift not on the watch's list.
 */
export function watchNowFrom(next: { set: string; name: string; weight: string; reps: string } | null, rows: readonly Pick<WatchRow, 'id' | 'name'>[]): { id: string; reps?: number; kg?: number } | null {
  if (!next || !next.name) return null
  const row = rows.find(r => r.name === next.name)
  if (!row) return null
  if (!/^Set \d/.test(next.set)) return { id: row.id }
  const reps = parseInt(next.reps, 10)
  const kg = Number(next.weight)
  return { id: row.id, ...(reps > 0 ? { reps } : {}), ...(next.weight && Number.isFinite(kg) && kg > 0 ? { kg } : {}) }
}

export function watchTodayPayload(p: { date: string; title: string
  /** The zone scale's maximum: a number, null for NO zones (off, a condition), or undefined when the phone has not read
   *  it (reading, or a failed read with nothing in memory): then the field is left out and the watch keeps its last good
   *  scale (the lead's review of batch 1, 1b: a blank sent mid-read blanked the watch's zones for the whole workout). */
  estimatedMax: number | null | undefined
  /** The one zone scale's resting rate (heart-series.ts zoneOf, B5): with it, the watch reads zones on the reserve. */
  restingBpm?: number | null; rows: WatchRow[]; cardio?: WatchCardio | null; days?: readonly WatchDay[]; now?: { id: string; reps?: number; kg?: number } | null; finished?: boolean
  /** The watch's sets this phone has saved today, by id (watch-sync.ts): the watch stops saying they are waiting. */
  acked?: readonly string[]
  /** The phone's running rest, its end on this phone's clock: the watch's rest runs to the same end. */
  rest?: { endsAt: number; totalMs: number; name: string } | null
  /** TODAY'S SESSION RUNNING ON THE PHONE, its start on this phone's clock (his report 13 Dec 2026): the watch starts its
   *  weights workout as of that moment. Null or absent when not running. */
  started?: number | null
  /** A DESIGNED CIRCUIT OF HIS TODAY (WA1, watch-own.ts): the watch's Start starts the phone's round timer by `key`. */
  circuit?: import('./watch-own').WatchCircuit | null
  /** THE PROFILE THIS SESSION IS FOR (W9, watch-account.ts): the watch stamps every set logged against it with this tag,
   *  so a set reaches only the profile whose session it was, whichever profile the phone has open when it arrives. */
  account?: string
  /** Whose body the watch draws (the profile's). */
  sex?: 'male' | 'female' }): string | null {
  const ahead = (p.days ?? []).filter(d => d.date > p.date && (d.rows.length > 0 || !!d.cardio || !!d.circuit))
  if (p.rows.length === 0 && !p.cardio && !p.circuit && ahead.length === 0) return null
  return JSON.stringify({
    v: 1,
    ...(p.account ? { account: p.account } : {}),
    date: p.date,
    title: p.title,
    ...(p.estimatedMax === undefined ? {} : { estimatedMax: p.estimatedMax ?? 0 }),
    ...(p.estimatedMax != null && p.restingBpm != null ? { restingBpm: p.restingBpm } : {}),
    exercises: p.rows.map(r => watchExercise(r, r.done, r.warmupsDone ?? 0)),
    ...watchFigure(p.rows, p.sex ?? 'male'),
    ...(p.now ? { now: p.now } : {}),
    // FINISHED ON THE PHONE: the watch ends its weights workout (27 Nov 2026, the battery).
    ...(p.finished ? { finished: true } : {}),
    // EVERY SET SAVED IS NAMED (23 Dec 2026): the watch believes the names, and a count that is only this phone's own sets
    // never stands for one of its.
    acks: 1,
    // THE PHONE IS THE SESSION (10 Dec 2026, his sync report): what it has saved of the watch's sets, and its rest.
    ...(p.acked && p.acked.length ? { acked: [...p.acked] } : {}),
    ...(p.rest ? { rest: p.rest } : {}),
    ...(p.started != null && Number.isFinite(p.started) && p.started > 0 && !p.finished ? { started: p.started } : {}),
    // A PLANNED CARDIO SESSION (27 Nov 2026): the watch runs its rounds or minutes and logs it under this exact name.
    ...(p.cardio ? { cardio: watchCardio(p.cardio) } : {}),
    ...(p.circuit ? { circuit: p.circuit } : {}),
    ...(ahead.length ? { days: ahead.map(d => ({ date: d.date, title: d.title, exercises: d.rows.map(r => watchExercise(r, 0, 0)), ...watchFigure(d.rows, p.sex ?? 'male'), ...(d.cardio ? { cardio: watchCardio(d.cardio) } : {}), ...(d.circuit ? { circuit: d.circuit } : {}) })) } : {}),
  })
}

// ---------------------------------------------------------------------------
// The sets ticked on the watch, waiting for the Exercise tab.
// ---------------------------------------------------------------------------
export interface WatchSet {
  id: string; date: string; exerciseId: string; name: string; setNumber: number; at: number
  /** What he did, from the watch (his "Adjust reps and weight"); absent from a watch before 27 Nov 2026. */
  reps?: number
  kg?: number
  /** The numbers on the watch's screen as he tapped, changed or not (23 Dec 2026): what is saved. Absent from an older watch. */
  saw?: { reps?: number; kg?: number; /** The belt's weight on a bodyweight lift; 0 for none. */ added?: number }
  /** "Undo set N" on the watch: the set comes off the queue, or off today's list if the phone already saved it. */
  undo?: boolean
  /** ...and the id of the set it takes back; absent from an older watch, which names it by number alone. */
  undoes?: string
  /**
   * A BUILD-UP ROW (his gym report 1 Dec 2026): saved by the row's "Warm-up N" tick, so it is stored as a warm-up and
   * never counts toward the weight going up, a best or volume (his 17 Sep ruling). setNumber is the warm-up's own number.
   */
  warmup?: boolean
  /** "How did that feel?" answered on the watch (W-C 6): pressed on that lift's own answer button. setNumber is 0. */
  effort?: 'easy' | 'right' | 'hard'
}

const KEY = 'fitplan_watch_sets'
const listeners = new Set<() => void>()

export function waitingWatchSets(): WatchSet[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as WatchSet[]
    return Array.isArray(raw) ? raw.filter(s => s && typeof s.id === 'string' && typeof s.name === 'string' && (s.setNumber >= 1 || !!s.effort)) : []
  } catch { return [] }
}

function write(sets: WatchSet[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(sets)) } catch { /* kept in memory for this open */ }
  for (const l of listeners) l()
}

/**
 * A set from the watch, kept once: the watch sends it again under the same id. BY ITS ID ALONE (23 Dec 2026): another set of
 * the same number is another set (one deleted here in between), and was dropped as a repeat. An UNDO is kept behind the set it undoes, whether or
 * not that set is still here: only the Exercise tab knows whether it already pressed the set's tick (WatchLink drops
 * an unpressed pair, and deletes a pressed one from the list). Taking the pair off here was a race: a set saved a
 * moment ago is still in this queue until its save is confirmed.
 */
export function queueWatchSet(s: WatchSet): void {
  const all = waitingWatchSets()
  if (all.some(x => x.id === s.id)) return
  write([...all, s].sort((a, b) => a.at - b.at))
}

/** THE NUMBERS A SET IS SAVED AT: what he changed, else what was on the watch's screen (an older watch sends only the first). */
export const doneNumbers = (s: WatchSet): { reps?: number; kg?: number } => ({ reps: s.reps ?? s.saw?.reps, kg: s.kg ?? s.saw?.kg ?? s.saw?.added })

/** Taken off once saved, or once he dismisses it. */
export function dropWatchSets(ids: readonly string[]): void {
  if (ids.length === 0) return
  write(waitingWatchSets().filter(s => !ids.includes(s.id)))
}

// ---------------------------------------------------------------------------
// A WEIGHTS WORKOUT ENDED ON THE WATCH (his live session 4 Dec 2026: the watch said "Session done" while the phone
// still read "IN PROGRESS · 14 of 14 sets"). Kept here until the phone's session for that day can be finished: after
// the watch's sets for it are saved (the summary counts them), by the Exercise tab's OWN Finish (TodayPanel's
// requestFinish: the "sets left?" question, the summary, the 1-10 question, the testing week), never a second one.
// ---------------------------------------------------------------------------
const FINISH_KEY = 'fitplan_watch_finish'

export interface WatchFinish { date: string; endedAt: number; startedAt?: number }

export function pendingWatchFinish(): WatchFinish | null {
  try {
    const f = JSON.parse(localStorage.getItem(FINISH_KEY) ?? 'null') as WatchFinish | null
    return f && typeof f.date === 'string' && typeof f.endedAt === 'number' ? f : null
  } catch { return null }
}

export function noteWatchFinish(f: WatchFinish | null): void {
  try { if (f) localStorage.setItem(FINISH_KEY, JSON.stringify(f)); else localStorage.removeItem(FINISH_KEY) } catch { /* kept for this open */ }
  for (const l of listeners) l()
}

/**
 * What the phone does with a watch's End now: 'wait' while a set from the watch for that day is still to be saved,
 * 'finish' when the phone's session for that day is running, 'drop' when there is nothing to finish (finished already,
 * never started, another day).
 */
export function watchFinishStep(f: WatchFinish | null, today: string, status: 'idle' | 'running' | 'finished', waiting: readonly WatchSet[]): 'none' | 'wait' | 'finish' | 'drop' {
  if (!f) return 'none'
  if (f.date !== today) return f.date < today ? 'none' : 'wait' // an earlier day's is finished with its late sets (watch-late.ts)
  if (waiting.some(s => s.date === f.date && !s.effort)) return 'wait'
  return status === 'running' ? 'finish' : 'drop'
}

/**
 * A WATCH WORKOUT STARTED AGAIN AFTER ITS END (the lead's re-review of W8, item 2: End on the watch, then Continue): the
 * newer start is a resume, so the End it follows no longer stands and must never end the resumed workout. Keyed by
 * time, both on this phone's clock: a start at or after the End's moment, the same day, supersedes it.
 */
export function watchFinishSuperseded(f: WatchFinish | null, start: { date: string; startedAt: number } | null): boolean {
  return !!f && !!start && f.date === start.date && start.startedAt >= f.endedAt
}

export function subscribeWatchSets(l: () => void): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** WHY A WATCH SET IS NOT HERE: it was logged for another profile's session (W9). Said plainly, never a silent drop. */
export function heldElsewhereLine(n: number): string {
  const sets = n === 1 ? '1 set' : `${n} sets`
  return `Your watch has ${sets} from another profile's session on this phone, so ${n === 1 ? "it wasn't" : "they weren't"} saved to this one. Open that profile today to save ${n === 1 ? 'it' : 'them'}.`
}
