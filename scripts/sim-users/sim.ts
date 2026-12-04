// ---------------------------------------------------------------------------
// ONE SIMULATED PERSON, WEEK BY WEEK, THROUGH THE APP'S OWN FUNCTIONS (sim:users, 4 Dec 2026).
//
// Generation: generateMesocycle (seeded). Each training day: the break status (layoffStatus over the log), today's card
// (todaysCardWeights + liveRowExercise, the functions TodayPanel reads), the set-to-set nudge (setNudgeFor), the effort
// answer (EFFORT_RPE / PROBE_RPE on the set, where SetGrid keeps it), the testing week's rewrite of the plan
// (planCalibrationAnchors), a swap (getReplacementCandidates + swapExerciseInMesocycle). The lifter (truth.ts) decides
// only what a person decides: how many reps he got and how it felt.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../../src/lib/exercise-plan'
import { seededRngFromKey } from '../../src/lib/seeded-random'
import { getExerciseEntry, getExerciseId, type ExerciseEntry } from '../../src/lib/exercise-db'
import { isExternallyLoaded, loadingMode } from '../../src/lib/load-prescription'
import { todaysCardWeights, liveRowExercise } from '../../src/lib/todays-card-weights'
import { layoffStatus } from '../../src/lib/layoff'
import { getLastWorkingSessionDate } from '../../src/lib/set-log-store'
import { setNudgeFor, repRange } from '../../src/lib/set-nudge'
import { EFFORT_RPE, PROBE_RPE, type LiftEffort } from '../../src/lib/lift-effort'
import { planCalibrationAnchors } from '../../src/lib/calibration-anchor'
import { getReplacementCandidates, swapExerciseInMesocycle } from '../../src/lib/mesocycle-edit'
import type { MesocycleWeek, UserProfile, ExerciseSetLog, Exercise } from '../../src/lib/types'
import { FakeDb, installMemoryStorage } from './fake-db'
import { setDevClockOverride } from '../../src/lib/dev-clock'
import { Lifter } from './truth'
import { SIM_START, ALL_DAYS, addDays, type SimPerson } from './people'

export type LiftKind = 'loaded' | 'bodyweight' | 'added' | 'assisted' | 'timed' | 'primer' | 'other'

export interface LiftRec {
  name: string
  slot: number
  kind: LiftKind
  /** What the card showed: the working weight (card units), the belt, its note. */
  cardKg: number | null
  cardAdded: number | null
  note: string | null
  didProgress: boolean
  findWeight: boolean
  /** The card answered this lift from his log at all (a note was written for it). */
  readFromLog: boolean
  repsLabel: string
  lo: number | null
  hi: number | null
  sets: number
  display: string | null
  perSet: (number | null)[]
  rest: string | null
  /** What he did. */
  loggedKg: number[]
  loggedReps: number[]
  loggedAdded: (number | null)[]
  effort: LiftEffort | null
  /** His true capacity, fresh, at the card's weight; and the heaviest he could lift for the bottom of the range. */
  trueCapAtCard: number | null
  trueKgForLo: number | null
  /** A typical person with his answers (no individual spread), fresh, at the card's weight: what the app can know. */
  typCapAtCard: number | null
  /** The lift was lifted in the testing week (week 1), so the card after it has evidence. */
  tested: boolean
  swappedIn: boolean
}

export interface SessionRec {
  date: string
  week: number
  block: number
  day: string
  focus: string
  isDeload: boolean
  isCalib: boolean
  layoff: string
  lifts: LiftRec[]
}

export interface SimRecord {
  person: SimPerson
  plan: MesocycleWeek[]
  /** The plan as generated, before any testing-week rewrite or swap. */
  generated: MesocycleWeek[]
  sessions: SessionRec[]
  missed: string[]
  swaps: { week: number; day: string; slot: number; from: string; to: string }[]
  crash?: string
  weeks: number
}

export const quiet = async <T,>(fn: () => Promise<T> | T): Promise<T> => {
  const d = console.debug, w = console.warn, l = console.log, i = console.info, e = console.error
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}; console.info = () => {}; console.error = () => {}
  try { return await fn() } finally { console.debug = d; console.warn = w; console.log = l; console.info = i; console.error = e }
}

export function liftKind(ex: Exercise, entry: ExerciseEntry | undefined): LiftKind {
  if (!entry) return 'other'
  if (entry.mechanics_tier === 'primer') return 'primer'
  if (entry.prescription_type === 'time' || entry.prescription_type === 'distance') return 'timed'
  if (entry.movement_pattern === 'cardio' || entry.mechanics_tier === 'cardio') return 'other'
  if (ex.suggested_assistance_kg != null) return 'assisted'
  if (ex.suggested_added_load_kg != null) return 'added'
  if (ex.suggested_load_kg != null) return 'loaded'
  // A band is resistance that can be raised, not bodyweight: left out of the bodyweight rules (as the app does).
  if (!isExternallyLoaded(entry) && repRange(ex.reps) && !entry.equipment.some(e => /band/i.test(e))) return 'bodyweight'
  return 'other'
}

const dayIndex = (d: string) => ALL_DAYS.indexOf(d as typeof ALL_DAYS[number])

export async function simulate(person: SimPerson, db: FakeDb): Promise<SimRecord> {
  const { profile, key } = person
  const pid = profile.id!
  const lifter = new Lifter(person)
  const rng = seededRngFromKey(`${key}|behaviour`)
  installMemoryStorage()
  localStorage.clear()
  // The app's "now" is the simulated day: generation dates the plan from it (setDevClockOverride, the dev clock).
  setDevClockOverride(pid, SIM_START)
  const generated = await quiet(() => { setRandomSource(seededRngFromKey(key)); try { return generateMesocycle(profile as UserProfile) } finally { resetRandomSource() } })
  let plan = generated
  const rec: SimRecord = { person, plan, generated, sessions: [], missed: [], swaps: [], weeks: Math.min(person.weeks, generated.length) }
  const planCreatedAt = `${SIM_START}T12:00:00`
  const rows = db.table('exercise_set_logs')
  let minute = 0

  for (let w = 1; w <= rec.weeks; w++) {
    let trainedThisWeek = false
    const week0 = plan.find(x => x.week_number === w)
    if (!week0) break
    const days = [...week0.days].sort((a, b) => dayIndex(a.day) - dayIndex(b.day))
    for (const d0 of days) {
      // Re-read: a testing-week rewrite or a swap earlier this week changed the plan.
      const week = plan.find(x => x.week_number === w)!
      const d = week.days.find(x => x.day === d0.day)!
      if (!d || d.exercises.length === 0) continue
      const date = addDays(SIM_START, (w - 1) * 7 + dayIndex(d.day))
      if ((person.persona === 'misses_week' && w === 6) || (person.persona === 'misses_days' && rng() < 0.25)) { rec.missed.push(date); continue }

      // THE SWAP, through the app's own swap: a machine or cable lift, for the rest of the block, at the start of week 2.
      if (person.persona === 'swaps_machine' && w === 2 && rec.swaps.length === 0) {
        const slot = d.exercises.findIndex(e => { const en = getExerciseEntry(e.name); return !!en && en.mechanics_tier !== 'primer' && isExternallyLoaded(en) && loadingMode(en) === 'stack' })
        if (slot >= 0) {
          const from = d.exercises[slot].name
          const cands = await quiet(() => getReplacementCandidates(from, profile as UserProfile, []))
          const to = cands.find(c => isExternallyLoaded(c.exercise) && loadingMode(c.exercise) !== 'stack') ?? cands[0]
          if (to) {
            plan = await quiet(() => swapExerciseInMesocycle({ mesocycle: plan, profile: profile as UserProfile, currentWeekNumber: w, dayName: d.day, exIndex: slot, newExercise: to.exercise, scope: 'permanent' }))
            rec.swaps.push({ week: w, day: d.day, slot, from, to: to.exercise.name })
          }
        }
      }
      const weekNow = plan.find(x => x.week_number === w)!
      const day = weekNow.days.find(x => x.day === d.day)!

      setDevClockOverride(pid, date)
      const lastDate = await getLastWorkingSessionDate(pid, date)
      const layoff = layoffStatus(lastDate, date)
      const card = await quiet(() => todaysCardWeights({
        profileId: pid, today: date, liveWeek: w, workout: day, liveWeekPlan: weekNow.days, mesocycle: plan,
        planCreatedAt, currentWeek: weekNow, profile: profile as UserProfile, layoff,
      }))
      const session: SessionRec = { date, week: w, block: weekNow.block_number ?? 1, day: day.day, focus: day.focus ?? '', isDeload: !!weekNow.is_deload, isCalib: !!weekNow.isCalibrationWeek, layoff: layoff.band, lifts: [] }
      const sessionId = `${pid}|${date}`
      const daySets: ExerciseSetLog[] = []
      let liftsDone = 0
      for (let slot = 0; slot < day.exercises.length; slot++) {
        const ex = day.exercises[slot]
        const entry = getExerciseEntry(ex.name)
        const kind = liftKind(ex, entry)
        const { rowEx } = liveRowExercise(ex, { progressedLoads: card.loads, progressedAddedLoads: card.added, layoff, profile: profile as UserProfile, notes: card.notes })
        const range = repRange(rowEx.reps)
        const note = card.notes[ex.name]
        const lr: LiftRec = {
          name: ex.name, slot, kind,
          cardKg: rowEx.suggested_load_kg ?? null, cardAdded: rowEx.suggested_added_load_kg ?? null,
          note: note?.note ?? null, didProgress: !!note?.didProgress, findWeight: !!note?.findWeight, readFromLog: !!note,
          repsLabel: String(rowEx.reps ?? ''), lo: range?.[0] ?? null, hi: range?.[1] ?? null, sets: rowEx.sets ?? 0,
          display: rowEx.suggested_load ?? null, perSet: (rowEx.per_set_load ?? []).map(s => s.load_kg ?? null), rest: rowEx.rest != null ? String(rowEx.rest) : null,
          loggedKg: [], loggedReps: [], loggedAdded: [], effort: null, trueCapAtCard: null, trueKgForLo: null, typCapAtCard: null,
          tested: rec.sessions.some(x => x.isCalib && x.lifts.some(y => y.name === ex.name && y.loggedReps.length > 0)),
          swappedIn: rec.swaps.some(s => s.to === ex.name),
        }
        session.lifts.push(lr)
        if (!entry || !range || !['loaded', 'bodyweight', 'added', 'assisted'].includes(kind)) continue
        if (person.persona === 'skips_accessories' && liftsDone >= 2) continue
        liftsDone++
        const lo = range[0], hi = range[1]
        // A bodyweight lift he logs without the belt the card offers: the persona's whole point.
        const added = person.persona === 'bodyweight_no_belt' && kind !== 'added' ? null : (rowEx.suggested_added_load_kg ?? null)
        lr.trueCapAtCard = lifter.capacity(entry, lr.cardKg, added, 0)
        lr.trueKgForLo = lifter.loadFor(entry, lo)
        lr.typCapAtCard = lifter.capacity(entry, lr.cardKg, added, 0, true)
        const setsToDo = (rowEx.sets ?? 3) + (person.persona === 'adds_set' && !session.isCalib ? 1 : 0)
        // The row's own per-set numbers (a ramp climbs set by set); a nudge replaces the rest of the session's.
        let nudged: number | null = null
        const logged: ExerciseSetLog[] = []
        const nudgeOn = !session.isDeload && !session.isCalib && layoff.band === 'none' && kind === 'loaded' && !!entry && isExternallyLoaded(entry)
        for (let s = 0; s < setsToDo; s++) {
          if (s > 0 && lr.cardKg != null && nudgeOn) {
            const n = setNudgeFor({ setNumber: s + 1, loggedWorkingSets: logged, prescribedReps: rowEx.reps, perSetLoadKg: lr.perSet, entry, profile: profile as UserProfile, enabled: true })
            if (n) nudged = n.kg
          }
          const perSetKg = lr.cardKg == null ? null : (nudged ?? lr.perSet[s] ?? lr.cardKg)
          const cap = lifter.capacity(entry, perSetKg, added, s)
          const jitter = Math.round((lifter.noise() - 0.5) * 2) // -1, 0, +1
          let reps: number
          if (session.isCalib) reps = Math.min(Math.floor(cap - 1), hi + 6)
          else if (person.persona === 'overshoots') reps = Math.min(Math.floor(cap - 1), hi + 8)
          else reps = Math.min(Math.floor(cap - 1), cap - 1 >= hi + 4 ? hi + 2 : hi)
          reps = Math.max(0, reps + (reps > 0 ? jitter : 0))
          if (reps <= 0) reps = Math.max(0, Math.floor(cap)) // ground it out: a failed set still counts the reps he got
          const row: ExerciseSetLog = {
            user_id: pid, date, exercise_name: ex.name, exercise_id: getExerciseId(ex.name), set_number: s + 1,
            weight_kg: perSetKg ?? 0, reps_completed: reps, is_bodyweight: perSetKg == null, is_warmup: false, drop_index: 0,
            unit: 'reps', rpe: null, added_load_kg: added, completed_at: `${date}T18:${String(minute % 60).padStart(2, '0')}:00Z`,
          } as ExerciseSetLog
          minute++
          logged.push(row)
          lr.loggedKg.push(perSetKg ?? 0); lr.loggedReps.push(reps); lr.loggedAdded.push(added)
        }
        // HOW IT FELT: honest from the reps left in the tank on the last set, unless he always says "Too easy".
        const last = logged[logged.length - 1]
        const left = lifter.capacity(entry, last.weight_kg || null, added, logged.length - 1) - last.reps_completed
        const honest: LiftEffort = last.reps_completed < lo || left <= 0.5 ? 'hard' : left >= 4 ? 'easy' : 'right'
        const effort: LiftEffort = person.persona === 'always_easy' ? 'easy' : honest
        if (session.isCalib) { logged[0].rpe = PROBE_RPE[effort]; lr.effort = effort }
        else if (!session.isDeload && kind === 'loaded') { last.rpe = EFFORT_RPE[effort]; lr.effort = effort }
        for (const l of logged) {
          rows.push({ session_id: sessionId, user_id: pid, exercise_id: l.exercise_id, exercise_name: l.exercise_name, week_number: w, day: day.day,
            set_number: l.set_number, weight_kg: l.weight_kg, reps_completed: l.reps_completed, rpe: l.rpe ?? null, unit: 'reps', is_bodyweight: l.is_bodyweight,
            is_warmup: false, drop_index: 0, added_load_kg: l.added_load_kg ?? null, completed_at: l.completed_at })
          daySets.push(l)
        }
      }
      if (liftsDone > 0) trainedThisWeek = true
      rec.sessions.push(session)
      // THE TESTING WEEK REWRITES THE PLAN FROM WHAT HE LIFTED (the Finish button's rule).
      if (weekNow.isCalibrationWeek && daySets.length > 0) {
        const r = await quiet(() => planCalibrationAnchors(plan, profile as UserProfile, w, day.day, daySets))
        plan = r.next
      }
    }
    lifter.endWeek(trainedThisWeek)
  }
  rec.plan = plan
  return rec
}
