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
//
// ASKED ONCE, AS ON THE DAY (the third round, his 14 Nov "Ask once, then save"): a set the day's own tick would have asked
// about (far over the lift, far off its weight, a count nobody does) is kept, said, and saved on his word (saveAnyway).
// ---------------------------------------------------------------------------
import type { ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { supabase } from './supabase'
import { getActiveMesocycleWeek } from './calculations'
import { logDayFor } from './chat-log-date'
import { getSessionMovesInRangeChecked, markSessionCompleted } from './daily-tracking'
import { getExerciseEntry, getExerciseId } from './exercise-db'
import { EFFORT_RPE } from './lift-effort'
import { isExternallyLoaded } from './load-prescription'
import { checkLoggedSetWeight, prescribedRepsHigh, repsLookImpossible, typedWeightQuestion } from './set-plausibility'
import { shortDateOf } from './day-labels'
import { asInput } from './move-logged-sets'
import { hasAnythingSaved, loadOwnWorkouts, removeOwnWorkout, saveOwnWorkout, tickOwnRecord, type OwnWorkout } from './own-workout'
import { ownPlans } from './own-workout-plans'
import { sessionForDate } from './session-move'
import { tickedRepsFor } from './set-row'
import { parseRestSeconds } from './session-duration'
import { deleteSet, flushPending, getLocalSetsForDate, getSetsForDates, prescriptionUnit, saveSet, sessionRowsChanged, type SaveSetInput } from './set-log-store'
import { isOwnNumber } from './circuit-sets'
import { isPlanSet, withOwnMarks } from './own-day'
import { endBudget, withinTime, type Within } from './time-limit'
import { isOwnWatchSet, ownWatchSetStep, type OwnWatchCtx } from './watch-own-sets'
import { ownRowsDone } from './watch-own'
import { noteLateRun } from './watch-caught-up'
import { heldAlready, liftRows, placedRowOf, placedWatchSet, placeWatchSet, rowForWatchSet, rowToUndo, takenBack, watchSetTime } from './watch-placed'
import { watchRampFor } from './watch-ramp'
import { doneNumbers, dropWatchSets, noteWatchFinish, pendingWatchFinish, waitingWatchSets, type WatchSet } from './watch-session'
import { noteWatchSaved } from './watch-saved'

export interface LateContext {
  profileId: string
  today: string
  profile: UserProfile | null | undefined
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
}

/** The session row of a day, as it matters here. */
interface Row { id: string; is_completed?: boolean; finished_at?: string | null; duration_minutes?: number | null }

/** One day's sets, saved: what the line says, and what its Undo takes back. */
export interface LateDay {
  date: string
  /** Working sets saved and still there; `warm`, the build-up rows. */
  count: number; warm: number
  /** `at`: when each was done, so its Undo takes off that set and never one he has logged on its row since. */
  keys: { exerciseId: string; setNumber: number; warmup: boolean; at?: string }[]; own: WatchSet[]
  /** THE DAY AS IT STOOD: its row (null: it had none), the sets an Undo on the watch took off it, and his own workouts of it. */
  row: Row | null; gone: SaveSetInput[]; workouts: Record<string, OwnWorkout>
  /** ...and each as these sets left it: one he has changed since is not put back whole. */
  left: Record<string, OwnWorkout>
  /** How a lift felt, written on a set that was there already: what it held before. */
  felt: { exerciseId: string; setNumber: number; rpe: number | null }[]
}
/** A day's sets that could not be saved for one reason: `say` it. `ask`: his word saves it (saveAnyway). */
export interface LateLeft { key: string; ids: string[]; names: string[]; date: string; say: string; ask?: true }
export interface LateRun { days: LateDay[]; left: LateLeft[]; /** Sets waiting for the day to be readable (no signal). */ waiting: number }

/** "Monday", or "Monday 7 Dec" from a week back: the words every past-day log uses. */
export const lateDayWords = (date: string, today: string): string => { const d = logDayFor(date, today); return d.kind === 'past' ? d.words : shortDateOf(new Date(`${date}T12:00:00`)) }
const many = (n: number) => (n === 1 ? '1 set' : `${n} sets`)
export const lateSavedLine = (d: Pick<LateDay, 'date' | 'count' | 'warm'>, today: string): string =>
  `${d.count ? many(d.count) : d.warm === 1 ? '1 warm-up' : `${d.warm} warm-ups`} from your watch saved to ${lateDayWords(d.date, today)}`

type Why = 'gone' | 'full' | 'extra' | 'weight' | 'refused'
const WHY: Record<Why, (day: string) => string> = {
  gone: day => `not in ${day}'s session any more. Tell the coach what you did and it can log it.`,
  full: day => `every set was already logged on ${day}.`,
  extra: day => `more sets than ${day}'s session had. Tell the coach what you did and it can log it.`,
  weight: day => `no weight came through. Tell the coach what you lifted on ${day}.`,
  refused: () => `that isn't a weight anyone lifts.`,
}
/** "3 sets from your watch weren't saved (Barbell Squats): not in Monday's session any more. ..." */
function leftLine(why: Why, l: Pick<LateLeft, 'ids' | 'names'>, day: string): string {
  const more = l.names.length - 2
  return `${many(l.ids.length)} from your watch ${l.ids.length === 1 ? "wasn't" : "weren't"} saved (${l.names.slice(0, 2).join(', ')}${more > 0 ? ` and ${more} more` : ''}): ${WHY[why](day)}`
}

const byId = (ws: OwnWorkout[]): Record<string, OwnWorkout> => Object.fromEntries(ws.map(w => [w.id, w]))
const sameRow = (k: LateDay['keys'][number], g: SaveSetInput) => k.exerciseId === g.exerciseId && k.setNumber === g.setNumber && k.warmup === !!g.isWarmup
/** More of the same day (he is still lifting past midnight): one line, counting up, its Undo taking back all of it. */
export function withMore(had: LateDay, d: LateDay): LateDay {
  const keys = [...had.keys.filter(k => !d.gone.some(g => sameRow(k, g))), ...d.keys], warm = keys.filter(k => k.warmup).length
  return { ...had, keys, warm, count: keys.length - warm, own: [...had.own, ...d.own], gone: [...had.gone, ...d.gone.filter(g => !had.keys.some(k => sameRow(k, g)))], left: d.left, felt: [...d.felt, ...had.felt] }
}

const localDay = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** That day's row, or null. Throws when it could not be read. */
async function sessionRow(userId: string, date: string): Promise<Row | null> {
  const { data, error } = await supabase.from('workout_sessions').select('*').eq('profile_id', userId).eq('date', date).maybeSingle()
  if (error) throw error
  return data ? { ...(data as Row) } : null
}

/** What a set is written as on its row, or why it cannot be. An older watch sends no numbers for a set done as planned: the plan's. */
function lateInput(s: WatchSet, ex: WorkoutDay['exercises'][number] | null, setNumber: number, ctx: LateContext, week: number, day: string): SaveSetInput | null {
  const entry = getExerciseEntry(s.name)
  const ramp = s.warmup && ex ? watchRampFor(ex, [], s.exerciseId, parseRestSeconds(ex.rest ?? '60s')).warmups?.find(w => w.n === s.setNumber) : undefined
  const did = doneNumbers(s)
  const reps = did.reps ?? (s.warmup ? ramp?.reps : Number(tickedRepsFor(ex?.reps)))
  // A bodyweight lift with its belt unsaid (a watch older than `added`): the plan's, below.
  const kg = did.kg ?? (s.saw ? null : s.warmup ? ramp?.kg : ex?.per_set_load?.find(p => p.set_number === setNumber)?.load_kg ?? ex?.suggested_load_kg) ?? null
  const loaded = !!entry && isExternallyLoaded(entry)
  if (!reps || (loaded && !(Number(kg) > 0))) return null
  const added = !loaded ? (did.kg != null ? Number(kg) : s.warmup ? 0 : ex?.suggested_added_load_kg ?? 0) : 0
  return {
    userId: ctx.profileId, date: s.date, weekNumber: week, day, exerciseId: s.exerciseId || ex?.id || getExerciseId(s.name), exerciseName: s.name, setNumber,
    weightKg: loaded ? Number(kg) : 0, repsCompleted: reps, unit: prescriptionUnit(ex?.prescription_type), isBodyweight: !loaded, addedLoadKg: added > 0 ? added : null,
    isWarmup: !!s.warmup, completedAtIso: watchSetTime(s),
  }
}

/** The weight of a set as he would say it: on the bar, or on the belt. */
const kgOf = (i: SaveSetInput): number => i.addedLoadKg || i.weightKg

/** Whether the day's own tick would have asked "is that right?" before it saved this set (SetGrid's three questions). */
function wouldAsk(s: WatchSet, i: SaveSetInput, ex: WorkoutDay['exercises'][number] | null, rows: readonly ExerciseSetLog[], ctx: LateContext): boolean {
  const kg = kgOf(i)
  if (i.unit === 'reps' && repsLookImpossible(i.repsCompleted, prescribedRepsHigh(ex?.reps), kg > 0)) return true
  if (!i.addedLoadKg && kg > 0 && checkLoggedSetWeight({ weightKg: kg, entry: getExerciseEntry(i.exerciseName), profile: ctx.profile }).verdict === 'above_ceiling') return true
  // Only a weight he CHANGED on the watch: one it showed him was this phone's own.
  return !s.warmup && s.kg != null && !!typedWeightQuestion({ typedKg: kg, exerciseName: i.exerciseName, added: !!i.addedLoadKg,
    todaysKg: i.addedLoadKg ? ex?.suggested_added_load_kg : ex?.per_set_load?.find(p => p.set_number === i.setNumber)?.load_kg ?? ex?.suggested_load_kg,
    loggedTodayKg: liftRows(rows, s).map(l => Number(l.added_load_kg ?? 0) || Number(l.weight_kg)) })
}
/** "From your watch: Barbell Squats, 145 kg × 8 on Monday. Is that right?" */
function askLine(i: SaveSetInput, day: string): string {
  const kg = kgOf(i), count = i.unit === 'seconds' ? `${i.repsCompleted} s` : i.unit === 'meters' ? `${i.repsCompleted} m` : kg > 0 ? `${i.repsCompleted}` : `${i.repsCompleted} reps`
  return `From your watch: ${i.exerciseName}, ${kg > 0 ? `${i.addedLoadKg ? '+' : ''}${kg} kg × ` : ''}${count} on ${day}. Is that right?`
}
/** The sets he has said yes to, until they are in. */
const sure = new Set<string>()
export const saveAnyway = (ids: readonly string[]): void => { for (const id of ids) sure.add(id) }

/** The day's row closed as of `at`; one closed before these sets were in is closed again, its minutes counting them. */
async function closeDay(ctx: LateContext, date: string, { at, more }: ToClose, within: Within): Promise<void> {
  const row = await within(sessionRow(ctx.profileId, date))
  if (!row) throw new Error('the day is not on the server yet') // its sets are still on this phone: closed once they are there
  if (more || !row.is_completed) await markSessionCompleted(row.id, new Date(Math.max(at, Date.parse(row.finished_at ?? '') || 0)), undefined, within)
}

/** A session on the watch with no End yet and a set this recent may still be going on (past midnight). */
const STILL_ON_MS = 3 * 3600_000

/**
 * THE DAYS STILL TO BE CLOSED, and from when: written down before the closing is tried, so a day whose sets are in is closed
 * another time if the signal goes in between, End or no End (it was forgotten with its last set).
 */
const CLOSE_KEY = 'fitplan_watch_close'
/** `more`: sets went in, so a day closed before them is closed again. */
interface ToClose { at: number; from: number; more: boolean }
function toClose(): Record<string, ToClose> {
  try { const v = JSON.parse(localStorage.getItem(CLOSE_KEY) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} }
}
function noteClose(date: string, c: ToClose | null): void {
  const all = toClose()
  if (c) all[date] = c; else delete all[date]
  try { if (Object.keys(all).length) localStorage.setItem(CLOSE_KEY, JSON.stringify(all)); else localStorage.removeItem(CLOSE_KEY) } catch { /* the sets are in; the day stays open */ }
}

let running: Promise<LateRun> | null = null
/** Saves what the watch left from earlier days. One at a time; safe to run again at any moment. */
export function saveLateWatchSets(ctx: LateContext): Promise<LateRun> {
  // One under way has read its list already: this one follows it, for what has come since.
  if (running) return running.then(() => saveLateWatchSets(ctx), () => saveLateWatchSets(ctx))
  running = run(ctx).finally(() => { running = null })
  return running
}

async function run(ctx: LateContext): Promise<LateRun> {
  const out: LateRun = { days: [], left: [], waiting: 0 }
  noteLateRun(null)
  const late = waitingWatchSets().filter(s => s.date < ctx.today)
  const finish = pendingWatchFinish(), now = Date.now()
  const dates = [...new Set([...late.map(s => s.date), ...(finish && finish.date < ctx.today ? [finish.date] : []), ...Object.entries(toClose()).filter(([d, c]) => d < ctx.today && now >= c.from).map(([d]) => d)])].sort()
  const looked: string[] = []
  for (const date of dates) {
    const sets = late.filter(s => s.date === date)
    try { await saveDay(ctx, date, sets, out); looked.push(...sets.map(s => s.id)) } catch (e) {
      console.error('[watch-late] tried again later:', e)
      const still = new Set(waitingWatchSets().map(s => s.id))
      out.waiting += sets.filter(s => still.has(s.id) && !s.undo && !s.effort && !s.warmup).length
    }
  }
  noteLateRun(looked)
  return out
}

async function saveDay(ctx: LateContext, date: string, sets: WatchSet[], out: LateRun): Promise<void> {
  const { profileId } = ctx
  // NO REQUEST HOLDS THIS UP (25 Dec 2026): one that never answered left it running for ever, so nothing late was saved and the
  // coach said nothing until the app was opened again. Past the limit the day is tried again later, like one that failed.
  const reads = endBudget()
  // THE DAY AS IT STANDS, from the server: numbering after sets this phone has not seen would write over them.
  const before = (await reads(getSetsForDates(profileId, [date], { throwOnFail: true }))).get(date) ?? []
  const row = await reads(sessionRow(profileId, date))
  const { moves, failed } = await reads(getSessionMovesInRangeChecked(profileId, date, date))
  if (failed) throw new Error('moves')
  const week = getActiveMesocycleWeek(ctx.planCreatedAt, new Date(`${date}T12:00:00`), ctx.mesocycle.length)
  const inPlan = !!ctx.planCreatedAt && date >= localDay(ctx.planCreatedAt)
  const session = inPlan ? sessionForDate({ date, plan: ctx.mesocycle.find(w => w.week_number === week)?.days ?? [], moves }).day : null
  const day = new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })
  const when = lateDayWords(date, ctx.today)
  const ownNow = () => loadOwnWorkouts(profileId).filter(w => w.date === date)

  const rows: ExerciseSetLog[] = [...before]
  const saved: LateDay = { date, count: 0, warm: 0, keys: [], own: [], row, gone: [], workouts: byId(ownNow()), left: {}, felt: [] }
  const settled: string[] = []
  const left = new Map<string, LateLeft>()
  const leave = (s: WatchSet, why: Why, say?: string, ask?: true) => {
    const key = say ? s.id : `${date}|${why}`
    const l = left.get(key) ?? { key, ids: [], names: [], date, say: '', ...(ask ? { ask } : {}) }
    l.ids.push(s.id)
    if (!l.names.includes(s.name)) l.names.push(s.name)
    l.say = say ?? leftLine(why, l, when)
    left.set(key, l)
  }
  const written: SaveSetInput[] = []
  const takeOff = (exerciseId: string, setNumber: number, warmup: boolean) => {
    deleteSet({ userId: profileId, date, exerciseId, setNumber, isWarmup: warmup, dropIndex: 0 })
    const i = rows.findIndex(r => r.exercise_id === exerciseId && r.set_number === setNumber && !!r.is_warmup === warmup)
    const [r] = i >= 0 ? rows.splice(i, 1) : []
    // One written a moment ago is neither said nor there to be undone; one that was there comes back with the line's Undo.
    const k = saved.keys.findIndex(x => x.exerciseId === exerciseId && x.setNumber === setNumber && x.warmup === warmup)
    if (k >= 0) saved.keys.splice(k, 1)
    else if (r) saved.gone.push({ ...asInput(r, { userId: profileId, date, weekNumber: week, day }, exerciseId, r.exercise_name, setNumber), completedAtIso: r.completed_at })
  }
  const write = (input: SaveSetInput): ExerciseSetLog | null => {
    const log = saveSet(input)
    if (!log) return null
    written.push(input)
    rows.push(log)
    saved.keys.push({ exerciseId: input.exerciseId, setNumber: input.setNumber, warmup: !!input.isWarmup, at: input.completedAtIso })
    return log
  }
  const ownCtx = (at: number): OwnWatchCtx => ({
    profileId, today: date, nowIso: new Date(at).toISOString(), workouts: loadOwnWorkouts(profileId), plans: ownPlans(profileId), profile: ctx.profile, weekNumber: week, day,
    logOwnSet: write, deleteSet: p => takeOff(p.exerciseId, p.setNumber, false),
    taken: id => rows.filter(r => r.exercise_id === id).map(r => r.set_number), logs: rows,
  })
  /** All its rows taken: by what the day held, or partly by the watch's own sets just now? */
  const noRow = (s: WatchSet) => leave(s, written.some(i => i.exerciseName === s.name && !i.isWarmup) ? 'extra' : 'full')

  for (const s of sets) {
    if (settled.includes(s.id) || s.effort) continue
    if (isOwnWatchSet(s)) {
      const step = ownWatchSetStep(s, ownCtx(s.at)), undo = step.done ? undefined : takenBack(s, sets)
      if (step.done) {
        if (step.workout) { if (s.undo) saved.own = saved.own.filter(o => o.id !== s.undoes); else saved.own.push(s); saveOwnWorkout(profileId, step.workout) }
        settled.push(s.id)
      } else if (undo) settled.push(s.id, undo.id)
      else if (step.why === 'full') noRow(s)
      else if (step.stop) leave(s, 'refused', `1 set from your watch wasn't saved. ${step.stop}`)
      else leave(s, step.why === 'typed' ? 'weight' : step.why === 'refused' ? 'refused' : 'gone')
      continue
    }
    if (s.undo) {
      const n = rowToUndo(s, rows)
      if (n != null) takeOff(liftRows(rows, s).find(r => r.set_number === n)?.exercise_id ?? s.exerciseId, n, !!s.warmup)
      settled.push(s.id)
      continue
    }
    const ex = session?.exercises.find(e => (e.id ?? getExerciseId(e.name)) === s.exerciseId || e.name === s.name) ?? null
    const there = liftRows(rows, s).map(r => r.set_number), at = placedWatchSet(s.id)
    // Written the last time this ran, or on the day.
    const first = lateInput(s, ex, s.setNumber, ctx, week, day)
    if (heldAlready(s, rows, first?.repsCompleted, first && kgOf(first))) { settled.push(s.id); continue }
    // Taken back before it got here: the two go together.
    const undo = takenBack(s, sets)
    if (undo) { settled.push(s.id, undo.id); continue }
    if (!ex && there.length === 0) { leave(s, 'gone'); continue }
    // THE ROWS THE LIFT HAD: the plan's, any he added on the day (one was logged there, or the watch's own number says so), and, for a lift the day
    // holds and the plan no longer does, as many as he did.
    const has = Math.max(ex ? ex.sets : there.length + 1, s.setNumber, 1, ...liftRows(before, s).map(r => r.set_number))
    const n = rowForWatchSet({ setNumber: at?.setNumber || s.setNumber, warmup: s.warmup }, Array.from({ length: has }, (_, i) => i + 1).filter(i => !there.includes(i)))
    if (n == null) { if (s.warmup) settled.push(s.id); else noRow(s); continue } // a build-up row that is ticked is that row
    const input = lateInput(s, ex, n, ctx, week, day)
    if (!input) { leave(s, 'weight'); continue }
    if (!sure.has(s.id) && wouldAsk(s, input, ex, rows, ctx)) { leave(s, 'weight', askLine(input, when), true); continue }
    placeWatchSet(s, n)
    if (write(input)) { settled.push(s.id); sure.delete(s.id) } else leave(s, 'refused')
  }
  // HOW A LIFT FELT, on its last working set, once all of its sets are in: with a set written here, or that column alone.
  const felt: { row: ExerciseSetLog; rpe: number }[] = []
  for (const s of sets) {
    if (!s.effort || [...left.values()].some(l => l.names.includes(s.name))) continue
    const last = liftRows(rows, s).pop()
    const mine = last && written.find(i => i.exerciseId === last.exercise_id && i.setNumber === last.set_number && !i.isWarmup)
    if (mine) saveSet({ ...mine, rpe: EFFORT_RPE[s.effort] })
    else if (last) { felt.push({ row: last, rpe: EFFORT_RPE[s.effort] }); saved.felt.push({ exerciseId: last.exercise_id ?? s.exerciseId, setNumber: last.set_number, rpe: last.rpe ?? null }) }
    settled.push(s.id)
  }
  saved.warm = saved.keys.filter(k => k.warmup).length
  saved.count = saved.keys.length - saved.warm

  // THE DAY IS DONE once the watch ended it, or long after its last set; one still going on past midnight stays open.
  const finish = pendingWatchFinish()
  const ended = finish?.date === date ? finish.endedAt : null
  const lastAt = Math.max(toClose()[date]?.at ?? 0, ...sets.filter(s => !s.undo).map(s => s.at))
  if (written.length || ended != null) noteClose(date, { at: ended ?? lastAt, from: ended != null ? 0 : lastAt + STILL_ON_MS, more: written.length > 0 || !!toClose()[date]?.more })
  noteWatchSaved(date, settled)
  dropWatchSets(settled)

  // Said as soon as they are kept on the phone: a signal lost from here on costs only the day's own row, tried again.
  saved.left = byId(ownNow())
  if (saved.keys.length || saved.gone.length) out.days.push(saved)
  out.left.push(...left.values())
  // THE SETS ARE THE PHONE'S OWN QUEUE'S BY NOW: a send given up on here goes on there, each set once under its row.
  const writes = endBudget()
  await writes(flushPending())
  for (const { row: r, rpe } of felt) if (row) await writes(feltOn(row.id, profileId, r.exercise_id ?? '', r.set_number, rpe))
  const close = toClose()[date]
  if (!close || Date.now() < close.from) return
  // An own workout beside a plan's session he never touched does not make that session done (his own Finish's rule).
  const planned = session?.exercises ?? []
  // ...nor one that holds a lift the plan has too: its sets are his own workout's (own-day.ts), not the plan's.
  const trained = withOwnMarks(profileId, rows).some(r => !r.is_warmup && (!planned.length || isPlanSet(r) && planned.some(e => (e.id ?? getExerciseId(e.name)) === r.exercise_id || e.name === r.exercise_name)))
  if (trained) await closeDay(ctx, date, close, writes)
  // His own workout is finished with it, when the watch's sets are in it.
  for (const w of ownNow()) if (!w.finishedAtIso && ownRowsDone([w], date).some(r => placedRowOf(date, r))) saveOwnWorkout(profileId, { ...w, finishedAtIso: new Date(close.at).toISOString() })
  saved.left = byId(ownNow())
  noteClose(date, null)
  if (ended != null) noteWatchFinish(null)
}

const feltOn = async (sessionId: string, userId: string, exerciseId: string, setNumber: number, rpe: number | null) => {
  const { error } = await supabase.from('exercise_set_logs').update({ rpe }).eq('session_id', sessionId).eq('user_id', userId).eq('exercise_id', exerciseId).eq('set_number', setNumber).eq('is_warmup', false).eq('drop_index', 0)
  if (error) throw error
}

/** Takes a late day back: exactly the sets it wrote, and the day as it stood. False when some of it could not be. */
export async function undoLateDay(ctx: LateContext, d: LateDay): Promise<boolean> {
  const { profileId } = ctx
  await running?.catch(() => undefined)
  // WHAT IS ON THOSE ROWS NOW: one he took off and logged again himself is his, and stays (25 Dec 2026).
  const now = (await withinTime(getSetsForDates(profileId, [d.date])).catch(() => null))?.get(d.date) ?? getLocalSetsForDate(profileId, d.date).rows
  const on = (k: { exerciseId: string; setNumber: number }, warmup: boolean) => now.find(r => r.exercise_id === k.exerciseId && r.set_number === k.setNumber && !!r.is_warmup === warmup && !(r.drop_index ?? 0))
  const his = (k: LateDay['keys'][number]) => { const r = on(k, k.warmup); return !!r && !!k.at && Date.parse(r.completed_at ?? '') !== Date.parse(k.at) }
  const [stay, go] = [d.keys.filter(his), d.keys.filter(k => !his(k))]
  // His own workouts as they were: whole where he has not touched them since; else only these sets' rows open again.
  const whole = loadOwnWorkouts(profileId).filter(w => d.workouts[w.id] && JSON.stringify(w.items) === JSON.stringify(d.left[w.id]?.items))
  for (const s of d.own) {
    const step = ownWatchSetStep({ ...s, id: `${s.id}:back`, undo: true, undoes: s.id }, {
      profileId, today: d.date, nowIso: '', workouts: loadOwnWorkouts(profileId), plans: [], profile: null, weekNumber: null, day: '',
      logOwnSet: () => null, deleteSet: () => undefined, taken: () => [],
    })
    if (step.done && step.workout) saveOwnWorkout(profileId, step.workout)
  }
  for (const w of whole) saveOwnWorkout(profileId, d.workouts[w.id])
  // One these sets began goes, one they finished is open again.
  for (const w of loadOwnWorkouts(profileId)) {
    if (w.date !== d.date) continue
    if (!(w.id in d.workouts)) { if (!hasAnythingSaved(w)) removeOwnWorkout(profileId, w.id) }
    else if (w.finishedAtIso !== d.workouts[w.id].finishedAtIso) saveOwnWorkout(profileId, { ...w, finishedAtIso: d.workouts[w.id].finishedAtIso })
  }
  for (const k of stay) if (isOwnNumber(k.setNumber)) tickOwnRecord(profileId, d.date, k.exerciseId, k.setNumber, true)
  for (const k of go) deleteSet({ userId: profileId, date: d.date, exerciseId: k.exerciseId, setNumber: k.setNumber, isWarmup: k.warmup, dropIndex: 0 })
  for (const g of d.gone) if (!on(g, !!g.isWarmup) || go.some(k => sameRow(k, g))) saveSet(g)
  noteClose(d.date, null)
  try {
    await flushPending()
    const row = await sessionRow(profileId, d.date)
    if (!row) return true
    if (d.row) {
      for (const f of d.felt) await feltOn(row.id, profileId, f.exerciseId, f.setNumber, f.rpe)
      const { is_completed = false, finished_at = null, duration_minutes } = d.row
      return !(await supabase.from('workout_sessions').update({ is_completed, finished_at, ...(duration_minutes !== undefined ? { duration_minutes } : {}) }).eq('id', row.id)).error
    }
    // A day that had no row: it goes with these sets, unless something else has been logged on it since.
    if (((await getSetsForDates(profileId, [d.date], { throwOnFail: true })).get(d.date) ?? []).length) return true
    if ((await supabase.from('workout_sessions').delete().eq('id', row.id)).error) return false
    sessionRowsChanged(profileId, d.date, 'forget')
    return true
  } catch { return false }
}
