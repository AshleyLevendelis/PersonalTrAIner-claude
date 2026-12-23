// ---------------------------------------------------------------------------
// THE WATCH'S SETS FROM AN EARLIER DAY, SAVED TO THAT DAY (23 Dec 2026, the lead's decision). A whole session done on the
// watch with the phone app closed reached this phone the next day, and each set was read out to be typed in again (W9, 21 Dec);
// on Home, or on a rest day, nothing even said so. They are saved now, once, by themselves, and one line says it, with Undo.
//
// WHAT W9's "NEVER ONTO ANOTHER DAY" KEPT SAFE IS KEPT: another profile's or person's never get this far (watch-bridge.ts);
// a set goes to the day it was done, in that day's plan week, never onto today's list; a lift that day's session no longer
// holds (a swap, a rebuild, a new plan) is kept and said, never guessed; what is logged on the day already is never written
// over, and a lift with all its sets logged there takes no more by itself; and each set is written once, under its own id
// (watch-placed.ts), however often this runs or is cut short. The day must be readable first: with no signal it waits.
// ---------------------------------------------------------------------------
import type { ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { supabase } from './supabase'
import { getActiveMesocycleWeek } from './calculations'
import { logDayFor } from './chat-log-date'
import { getSessionMovesInRangeChecked, markSessionCompleted } from './daily-tracking'
import { getExerciseEntry, getExerciseId } from './exercise-db'
import { EFFORT_RPE } from './lift-effort'
import { isExternallyLoaded } from './load-prescription'
import { loadOwnWorkouts, saveOwnWorkout } from './own-workout'
import { ownPlans } from './own-workout-plans'
import { sessionForDate } from './session-move'
import { tickedRepsFor } from './set-row'
import { parseRestSeconds } from './session-duration'
import { deleteSet, flushPending, getSetsForDates, prescriptionUnit, saveSet, type SaveSetInput } from './set-log-store'
import { isOwnWatchSet, ownWatchSetStep, type OwnWatchCtx } from './watch-own-sets'
import { liftRows, onItsRow, placedWatchSet, placeWatchSet, rowToUndo } from './watch-placed'
import { watchRampFor } from './watch-ramp'
import { dropWatchSets, noteWatchFinish, pendingWatchFinish, waitingWatchSets, type WatchSet } from './watch-session'
import { noteWatchSaved } from './watch-sync'

export interface LateContext {
  profileId: string
  today: string
  profile: UserProfile | null | undefined
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
}

/** One day's sets, saved: what the line says, and what its Undo takes back. */
export interface LateDay { date: string; count: number; keys: { exerciseId: string; setNumber: number; warmup: boolean }[]; own: WatchSet[]; created: boolean; /** When it was finished before this, if it was. */ doneAt?: string }
/** A day's sets that could not be saved for one reason: `say` it. */
export interface LateLeft { key: string; ids: string[]; names: string[]; date: string; say: string }
export interface LateRun { days: LateDay[]; left: LateLeft[]; /** Sets waiting for the day to be readable (no signal). */ waiting: number }

/** "Monday", or "Monday 7 Dec" from a week back: the words every past-day log uses. */
export const lateDayWords = (date: string, today: string): string => { const d = logDayFor(date, today); return d.kind === 'past' ? d.words : date }
const many = (n: number) => (n === 1 ? '1 set' : `${n} sets`)
export const lateSavedLine = (d: Pick<LateDay, 'date' | 'count'>, today: string): string => `${many(d.count)} from your watch saved to ${lateDayWords(d.date, today)}`

type Why = 'gone' | 'full' | 'weight' | 'refused' | 'own'
const WHY: Record<Exclude<Why, 'own'>, (day: string) => string> = {
  gone: day => `not in ${day}'s session any more. Tell the coach what you did and it can log it.`,
  full: day => `every set was already logged on ${day}.`,
  weight: day => `no weight came through. Tell the coach what you lifted on ${day}.`,
  refused: () => `that isn't a weight anyone lifts.`,
}
/** "3 sets from your watch weren't saved (Barbell Squats): not in Monday's session any more. ..." */
function leftLine(why: Exclude<Why, 'own'>, l: Pick<LateLeft, 'ids' | 'names'>, day: string): string {
  const more = l.names.length - 2
  return `${many(l.ids.length)} from your watch ${l.ids.length === 1 ? "wasn't" : "weren't"} saved (${l.names.slice(0, 2).join(', ')}${more > 0 ? ` and ${more} more` : ''}): ${WHY[why](day)}`
}

const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** The session row of a day, or null. Throws when it could not be read. */
interface Row { id: string; is_completed?: boolean; finished_at?: string | null }
async function sessionRow(userId: string, date: string): Promise<Row | null> {
  const { data, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', userId).eq('date', date).maybeSingle()
  if (error) throw error
  return data as Row | null
}

/** What a set is written as on its row, or why it cannot be. An older watch sends no numbers for a set done as planned: the plan's. */
function lateInput(s: WatchSet, ex: WorkoutDay['exercises'][number] | null, setNumber: number, ctx: LateContext, week: number, day: string): SaveSetInput | null {
  const entry = getExerciseEntry(s.name)
  const ramp = s.warmup && ex ? watchRampFor(ex, [], s.exerciseId, parseRestSeconds(ex.rest ?? '60s')).warmups?.find(w => w.n === s.setNumber) : undefined
  const reps = s.reps ?? s.saw?.reps ?? (s.warmup ? ramp?.reps : Number(tickedRepsFor(ex?.reps)))
  const kg = s.kg ?? s.saw?.kg ?? (s.saw ? null : s.warmup ? ramp?.kg : ex?.per_set_load?.find(p => p.set_number === setNumber)?.load_kg ?? ex?.suggested_load_kg) ?? null
  const loaded = !!entry && isExternallyLoaded(entry)
  if (!reps || (loaded && !(Number(kg) > 0))) return null
  const added = !loaded ? (Number(kg) > 0 ? Number(kg) : s.warmup ? 0 : ex?.suggested_added_load_kg ?? 0) : 0
  // Within its own day, however far past midnight he went on: "last time" is read by the moment, and the day is this one.
  const end = new Date(`${s.date}T23:59:59`).getTime()
  return {
    userId: ctx.profileId, date: s.date, weekNumber: week, day, exerciseId: s.exerciseId || ex?.id || getExerciseId(s.name), exerciseName: s.name, setNumber,
    weightKg: loaded ? Number(kg) : 0, repsCompleted: reps, unit: prescriptionUnit(ex?.prescription_type), isBodyweight: !loaded, addedLoadKg: added > 0 ? added : null,
    isWarmup: !!s.warmup, completedAtIso: new Date(Math.min(s.at, end)).toISOString(),
  }
}

/** The day's row closed as of `at`; one closed before these sets were in is closed again, its minutes counting them. */
async function closeDay(ctx: LateContext, date: string, at: number, more: boolean): Promise<void> {
  const row = await sessionRow(ctx.profileId, date)
  if (row && (more || !row.is_completed)) await markSessionCompleted(row.id, new Date(Math.max(at, Date.parse(row.finished_at ?? '') || 0)))
}

/** A session on the watch with no End yet and a set this recent may still be going on (past midnight). */
const STILL_ON_MS = 3 * 3600_000

let running: Promise<LateRun> | null = null
/** Saves what the watch left from earlier days. One at a time; safe to run again at any moment. */
export function saveLateWatchSets(ctx: LateContext): Promise<LateRun> {
  running ??= run(ctx).finally(() => { running = null })
  return running
}

async function run(ctx: LateContext): Promise<LateRun> {
  const out: LateRun = { days: [], left: [], waiting: 0 }
  const late = waitingWatchSets().filter(s => s.date < ctx.today)
  const finish = pendingWatchFinish()
  const dates = [...new Set([...late.map(s => s.date), ...(finish && finish.date < ctx.today ? [finish.date] : [])])].sort()
  for (const date of dates) {
    const sets = late.filter(s => s.date === date)
    try { await saveDay(ctx, date, sets, out) } catch (e) {
      console.error('[watch-late] tried again later:', e)
      const still = new Set(waitingWatchSets().map(s => s.id))
      out.waiting += sets.filter(s => still.has(s.id) && !s.undo && !s.effort && !s.warmup).length
    }
  }
  return out
}

async function saveDay(ctx: LateContext, date: string, sets: WatchSet[], out: LateRun): Promise<void> {
  const { profileId } = ctx
  // THE DAY AS IT STANDS, from the server: numbering after sets this phone has not seen would write over them.
  const before = (await getSetsForDates(profileId, [date], { throwOnFail: true })).get(date) ?? []
  const row = await sessionRow(profileId, date)
  const { moves, failed } = await getSessionMovesInRangeChecked(profileId, date, date)
  if (failed) throw new Error('moves')
  const week = getActiveMesocycleWeek(ctx.planCreatedAt, new Date(`${date}T12:00:00`), ctx.mesocycle.length)
  const inPlan = !!ctx.planCreatedAt && date >= localDay(ctx.planCreatedAt)
  const session = inPlan ? sessionForDate({ date, plan: ctx.mesocycle.find(w => w.week_number === week)?.days ?? [], moves }).day : null
  const day = new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })
  const when = lateDayWords(date, ctx.today)

  const rows: ExerciseSetLog[] = [...before]
  const saved: LateDay = { date, count: 0, keys: [], own: [], created: !row, ...(row?.is_completed && row.finished_at ? { doneAt: row.finished_at } : {}) }
  const settled: string[] = []
  const left = new Map<string, LateLeft>()
  const leave = (s: WatchSet, why: Exclude<Why, 'own'>, say?: string) => {
    const key = say ? s.id : `${date}|${why}`
    const l = left.get(key) ?? { key, ids: [], names: [], date, say: '' }
    l.ids.push(s.id)
    if (!l.names.includes(s.name)) l.names.push(s.name)
    l.say = say ?? leftLine(why, l, when)
    left.set(key, l)
  }
  const takeOff = (exerciseId: string, setNumber: number, warmup: boolean) => {
    deleteSet({ userId: profileId, date, exerciseId, setNumber, isWarmup: warmup, dropIndex: 0 })
    const i = rows.findIndex(r => r.exercise_id === exerciseId && r.set_number === setNumber && !!r.is_warmup === warmup)
    if (i >= 0) rows.splice(i, 1)
  }
  const written: SaveSetInput[] = []
  const write = (input: SaveSetInput): ExerciseSetLog | null => {
    const log = saveSet(input)
    if (!log) return null
    written.push(input)
    rows.push(log)
    saved.keys.push({ exerciseId: input.exerciseId, setNumber: input.setNumber, warmup: !!input.isWarmup })
    if (!input.isWarmup) saved.count++
    return log
  }
  const ownCtx = (at: number): OwnWatchCtx => ({
    profileId, today: date, nowIso: new Date(at).toISOString(), workouts: loadOwnWorkouts(profileId), plans: ownPlans(profileId), profile: ctx.profile, weekNumber: week, day,
    logOwnSet: input => write({ ...input, completedAtIso: new Date(at).toISOString() }), deleteSet: p => takeOff(p.exerciseId, p.setNumber, false),
    taken: id => rows.filter(r => r.exercise_id === id).map(r => r.set_number),
  })

  for (const s of sets) {
    if (settled.includes(s.id) || s.effort) continue
    // Taken back before it got here: the two go together.
    const undo = !s.undo && sets.find(u => u.undo && !!u.warmup === !!s.warmup && u.exerciseId === s.exerciseId && (u.undoes ? u.undoes === s.id : u.at >= s.at && u.setNumber === s.setNumber))
    if (undo) { settled.push(s.id, undo.id); continue }
    if (isOwnWatchSet(s)) {
      const step = ownWatchSetStep(s, ownCtx(s.at))
      if (!step.done) { leave(s, 'gone', step.say); continue }
      if (step.workout) { if (!s.undo) saved.own.push(s); saveOwnWorkout(profileId, step.workout) }
      settled.push(s.id)
      continue
    }
    const at = placedWatchSet(s.id)
    if (at && !at.undo && onItsRow(at, rows)) { settled.push(s.id); continue } // written the last time this ran, or on the day
    if (s.undo) {
      const n = rowToUndo(s, rows)
      if (n != null) takeOff(liftRows(rows, s).find(r => r.set_number === n)?.exercise_id ?? s.exerciseId, n, !!s.warmup)
      settled.push(s.id)
      continue
    }
    const ex = session?.exercises.find(e => (e.id ?? getExerciseId(e.name)) === s.exerciseId || e.name === s.name) ?? null
    const there = liftRows(rows, s).map(r => r.set_number)
    if (!ex && there.length === 0) { leave(s, 'gone'); continue }
    let n = at?.setNumber || s.setNumber
    if (there.includes(n)) {
      if (s.warmup) { settled.push(s.id); continue } // that build-up row is ticked
      n = 1
      while (there.includes(n)) n++
    }
    if (!s.warmup && ex && n > Math.max(ex.sets, 1)) { leave(s, 'full'); continue }
    const input = lateInput(s, ex, n, ctx, week, day)
    if (!input) { leave(s, 'weight'); continue }
    placeWatchSet(s, n)
    if (write(input)) settled.push(s.id); else leave(s, 'refused')
  }
  // HOW A LIFT FELT, on its last working set, once all of its sets are in: with a set written here, or that column alone.
  const felt: { row: ExerciseSetLog; rpe: number }[] = []
  for (const s of sets) {
    if (!s.effort || [...left.values()].some(l => l.names.includes(s.name))) continue
    const last = liftRows(rows, s).pop()
    const mine = last && written.find(i => i.exerciseId === last.exercise_id && i.setNumber === last.set_number && !i.isWarmup)
    if (mine) saveSet({ ...mine, rpe: EFFORT_RPE[s.effort] })
    else if (last) felt.push({ row: last, rpe: EFFORT_RPE[s.effort] })
    settled.push(s.id)
  }
  noteWatchSaved(date, settled)
  dropWatchSets(settled)

  // THE DAY IS DONE once the watch ended it, or long after its last set; one still going on past midnight stays open.
  const finish = pendingWatchFinish()
  const ended = finish?.date === date ? finish.endedAt : null
  const lastAt = Math.max(0, ...sets.filter(s => !s.undo).map(s => s.at))
  // Said as soon as they are kept on the phone: a signal lost from here on costs only the day's own row, tried again.
  if (saved.keys.length) out.days.push(saved)
  out.left.push(...left.values())
  await flushPending()
  for (const { row: r, rpe } of felt) if (row) await supabase.from('exercise_set_logs').update({ rpe }).eq('session_id', row.id).eq('user_id', profileId).eq('exercise_id', r.exercise_id).eq('set_number', r.set_number).eq('is_warmup', false).eq('drop_index', 0)
  if (ended == null && Date.now() - lastAt <= STILL_ON_MS) return
  // An own workout beside a plan's session he never touched does not make that session done (his own Finish's rule).
  const planned = session?.exercises ?? []
  const trained = rows.some(r => !r.is_warmup && (!planned.length || planned.some(e => (e.id ?? getExerciseId(e.name)) === r.exercise_id || e.name === r.exercise_name)))
  if (trained) await closeDay(ctx, date, ended ?? lastAt, saved.keys.length > 0)
  if (ended == null) return
  for (const w of loadOwnWorkouts(profileId)) if (w.date === date && !w.finishedAtIso && saved.own.length) saveOwnWorkout(profileId, { ...w, finishedAtIso: new Date(ended).toISOString() })
  noteWatchFinish(null)
}

/** Takes a late day back: exactly the sets it wrote, and the day as it stood. False when some of it could not be. */
export async function undoLateDay(ctx: LateContext, d: LateDay): Promise<boolean> {
  const { profileId } = ctx
  for (const s of d.own) {
    const step = ownWatchSetStep({ ...s, undo: true }, {
      profileId, today: d.date, nowIso: '', workouts: loadOwnWorkouts(profileId), plans: [], profile: null, weekNumber: null, day: '',
      logOwnSet: () => null, deleteSet: () => undefined, taken: () => [],
    })
    if (step.done && step.workout) saveOwnWorkout(profileId, step.workout)
  }
  for (const k of d.keys) deleteSet({ userId: profileId, date: d.date, exerciseId: k.exerciseId, setNumber: k.setNumber, isWarmup: k.warmup, dropIndex: 0 })
  try {
    await flushPending()
    const row = await sessionRow(profileId, d.date)
    if (!row) return true
    const kept = (await getSetsForDates(profileId, [d.date], { throwOnFail: true })).get(d.date) ?? []
    if (d.doneAt) await markSessionCompleted(row.id, new Date(d.doneAt))
    const q = d.created && kept.length === 0 ? supabase.from('workout_sessions').delete().eq('id', row.id)
      : d.doneAt || kept.length > 0 ? null : supabase.from('workout_sessions').update({ is_completed: false, finished_at: null }).eq('id', row.id)
    return !q || !(await q).error
  } catch { return false }
}
