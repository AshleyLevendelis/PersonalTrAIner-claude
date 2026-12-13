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
import { isExternallyLoaded, loadingMode, getEquipmentFloorKg } from '../../src/lib/load-prescription'
import { todaysCardWeights, liveRowExercise } from '../../src/lib/todays-card-weights'
import { layoffStatus } from '../../src/lib/layoff'
import { getLastWorkingSessionDate } from '../../src/lib/set-log-store'
import { setNudgeFor, repRange } from '../../src/lib/set-nudge'
import { EFFORT_RPE, PROBE_RPE, type LiftEffort } from '../../src/lib/lift-effort'
import { planCalibrationAnchors } from '../../src/lib/calibration-anchor'
import { getReplacementCandidates, swapExerciseInMesocycle } from '../../src/lib/mesocycle-edit'
import { sessionForDate, dayNameOf, type SessionMove } from '../../src/lib/session-move'
import { checkForBeatTargetOffer, patchBlockFromLiftedKg } from '../../src/lib/beat-target-offer'
import type { MesocycleWeek, UserProfile, ExerciseSetLog, Exercise } from '../../src/lib/types'
import { FakeDb, installMemoryStorage } from './fake-db'
import { setDevClockOverride } from '../../src/lib/dev-clock'
import { Lifter } from './truth'
import { SIM_START, addDays, type SimPerson } from './people'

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
  /** His true weight for ten reps (card units), at that session: the first-weight view reads it. */
  true10Kg: number | null
  /** The drop he did after the last set, and whether a set was added after Finish. */
  dropKg: number | null
  afterFinish: boolean
  /** A bodyweight lift's step from his log (B3): its kind, the added weight offered, whether he took it. */
  bwKind: string | null
  bwOffer: number | null
  tookOffer: boolean
  /** What his numbers count: reps, or seconds for a timed hold. */
  unit: 'reps' | 'seconds'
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
  /** Run on another day than its own (a move). */
  moved?: boolean
}

export interface SimRecord {
  person: SimPerson
  plan: MesocycleWeek[]
  /** The plan as generated, before any testing-week rewrite or swap. */
  generated: MesocycleWeek[]
  sessions: SessionRec[]
  missed: string[]
  swaps: { week: number; day: string; slot: number; from: string; to: string }[]
  /** Sessions he moved a day later (the day menu's Move), workouts of his own, and the block offers he took. */
  moves: { week: number; fromDate: string; toDate: string }[]
  own: { date: string; week: number; lift: string; kg: number; reps: number[] }[]
  offers: { week: number; lift: string; plannedKg: number; liftedKg: number; applied: boolean }[]
  crash?: string
  weeks: number
}

export const quiet = async <T,>(fn: () => Promise<T> | T): Promise<T> => {
  const d = console.debug, w = console.warn, l = console.log, i = console.info, e = console.error
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}; console.info = () => {}; console.error = () => {}
  try { return await fn() } finally { console.debug = d; console.warn = w; console.log = l; console.info = i; console.error = e }
}

/** "30-45s" -> [30, 45]; "60s" -> [60, 60]; "1 min" -> [60, 60]; null for anything else. */
export function secondsRange(label: string | null | undefined): [number, number] | null {
  const t = (label ?? '').trim().toLowerCase()
  const m = /^(\d+)(?:\s*[-–]\s*(\d+))?\s*(s|sec|secs|seconds|min|mins)\b/.exec(t)
  if (!m) return null
  const f = m[3].startsWith('min') ? 60 : 1
  const lo = Number(m[1]) * f, hi = (m[2] != null ? Number(m[2]) : Number(m[1])) * f
  return lo > 0 && hi >= lo ? [lo, hi] : null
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
  const rec: SimRecord = { person, plan, generated, sessions: [], missed: [], swaps: [], moves: [], own: [], offers: [], weeks: Math.min(person.weeks, generated.length) }
  const planCreatedAt = `${SIM_START}T12:00:00`
  const rows = db.table('exercise_set_logs')
  let minute = 0

  const habits = new Set(person.habits)
  const hrng = seededRngFromKey(`${key}|habits-run`)
  const moves: SessionMove[] = []
  const offeredBlocks = new Set<number>()
  const nextMinute = () => String(minute++ % 60).padStart(2, '0')

  for (let w = 1; w <= rec.weeks; w++) {
    let trainedThisWeek = false
    const week0 = plan.find(x => x.week_number === w)
    if (!week0) break
    const weekStart = addDays(SIM_START, (w - 1) * 7)
    const has = (d: { exercises: unknown[] } | null | undefined) => !!d && d.exercises.length > 0
    // MOVES (the day menu's Move): one session a day later, onto a day with nothing on it, inside the week.
    if (habits.has('moves_sessions') && hrng() < 0.6) {
      for (let k = 0; k < 6; k++) {
        const from = addDays(weekStart, k), to = addDays(weekStart, k + 1)
        if (has(week0.days.find(d => d.day === dayNameOf(from))) && !has(week0.days.find(d => d.day === dayNameOf(to)))) { moves.push({ fromDate: from, toDate: to }); rec.moves.push({ week: w, fromDate: from, toDate: to }); break }
      }
    }
    let ownDone = false
    for (let k = 0; k < 7; k++) {
      const date = addDays(weekStart, k)
      // Re-read: a testing-week rewrite, a swap or a taken offer earlier this week changed the plan.
      const week = plan.find(x => x.week_number === w)!
      const resolved = sessionForDate({ date, plan: week.days, moves })
      const d = resolved.day
      if (!has(d)) {
        // A WORKOUT OF HIS OWN on a free day (his 25 Nov request): two lifts from his plan, lighter than his last.
        if (habits.has('own_workouts') && !ownDone && w >= 2 && !resolved.movedTo && rec.sessions.length > 0) { ownDone = true; trainedThisWeek = await ownWorkout(date, w) || trainedThisWeek }
        continue
      }
      if ((person.persona === 'misses_week' && w === 6) || (person.persona === 'misses_days' && rng() < 0.25)) { rec.missed.push(date); continue }

      // THE SWAP, through the app's own swap: a machine or cable lift, for the rest of the block, at the start of week 2.
      if (person.persona === 'swaps_machine' && w === 2 && rec.swaps.length === 0) {
        const slot = d!.exercises.findIndex(e => { const en = getExerciseEntry(e.name); return !!en && en.mechanics_tier !== 'primer' && isExternallyLoaded(en) && loadingMode(en) === 'stack' })
        if (slot >= 0) {
          const from = d!.exercises[slot].name
          const cands = await quiet(() => getReplacementCandidates(from, profile as UserProfile, []))
          const to = cands.find(c => isExternallyLoaded(c.exercise) && loadingMode(c.exercise) !== 'stack') ?? cands[0]
          if (to) {
            plan = await quiet(() => swapExerciseInMesocycle({ mesocycle: plan, profile: profile as UserProfile, currentWeekNumber: w, dayName: d!.day, exIndex: slot, newExercise: to.exercise, scope: 'permanent' }))
            rec.swaps.push({ week: w, day: d!.day, slot, from, to: to.exercise.name })
          }
        }
      }
      setDevClockOverride(pid, date)
      // THE NEW BLOCK'S OFFER (his 10 Oct "Offer it"): asked by the app's own check at a block's first session; he says
      // yes, and the plan is patched by the same function the confirm runs after its claim.
      const blockNow = plan.find(x => x.week_number === w)!
      if (habits.has('takes_offers') && (blockNow.block_number ?? 1) > 1 && blockNow.week_in_block === 1 && !offeredBlocks.has(blockNow.block_number!)) {
        offeredBlocks.add(blockNow.block_number!)
        const offer = await quiet(() => checkForBeatTargetOffer({ profileId: pid, mesocycle: plan, planCreatedAt, now: new Date(`${date}T12:00:00`), profile: profile as UserProfile }))
        if (offer) {
          const p = offer.payload
          const r = await quiet(() => patchBlockFromLiftedKg(plan, profile as UserProfile, { blockNumber: p.blockNumber, dayName: p.dayName, exIndex: p.exIndex, exerciseName: p.exerciseName, liftedKg: p.liftedKg }))
          if (r.patched) plan = r.next
          rec.offers.push({ week: w, lift: p.exerciseName, plannedKg: p.plannedKg, liftedKg: p.liftedKg, applied: r.patched })
        }
      }
      const weekNow = plan.find(x => x.week_number === w)!
      const day = weekNow.days.find(x => x.day === d!.day)!

      const lastDate = await getLastWorkingSessionDate(pid, date)
      const layoff = layoffStatus(lastDate, date)
      const card = await quiet(() => todaysCardWeights({
        profileId: pid, today: date, liveWeek: w, workout: day, liveWeekPlan: weekNow.days, mesocycle: plan,
        planCreatedAt, currentWeek: weekNow, profile: profile as UserProfile, layoff,
      }))
      const session: SessionRec = { date, week: w, block: weekNow.block_number ?? 1, day: day.day, focus: day.focus ?? '', isDeload: !!weekNow.is_deload, isCalib: !!weekNow.isCalibrationWeek, layoff: layoff.band, lifts: [], moved: !!resolved.movedFrom }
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
          loggedKg: [], loggedReps: [], loggedAdded: [], effort: null, trueCapAtCard: null, trueKgForLo: null, typCapAtCard: null, true10Kg: null,
          tested: rec.sessions.some(x => x.isCalib && x.lifts.some(y => y.name === ex.name && y.loggedReps.length > 0)),
          swappedIn: rec.swaps.some(s => s.to === ex.name), dropKg: null, afterFinish: false,
          bwKind: note?.bodyweight?.kind ?? null, bwOffer: note?.bodyweight?.offerKg ?? null, tookOffer: false, unit: 'reps',
        }
        session.lifts.push(lr)
        // A TIMED HOLD, logged in seconds as the set row logs it (prescriptionUnit): he holds what he can, up to a little
        // past the top of the range, and the plan's own weeks move the target.
        const secs = kind === 'timed' && entry ? secondsRange(rowEx.reps) : null
        if (secs && entry && !(person.persona === 'skips_accessories' && liftsDone >= 2)) {
          liftsDone++
          lr.unit = 'seconds'; lr.lo = secs[0]; lr.hi = secs[1]
          for (let s = 0; s < (rowEx.sets ?? 2); s++) {
            const cap = Math.max(5, Math.min(240, 3 * lifter.capacity(entry, null, null, s)))
            const held = Math.max(1, Math.round(Math.min(cap - 3, secs[1] + 10)))
            const row = { ...setRow(ex.name, date, s + 1, null, held, null, `${date}T18:${nextMinute()}:00Z`), unit: 'seconds' } as ExerciseSetLog
            lr.loggedKg.push(0); lr.loggedReps.push(held); lr.loggedAdded.push(null)
            pushRow(sessionId, w, day.day, row)
          }
          continue
        }
        if (!entry || !range || !['loaded', 'bodyweight', 'added', 'assisted'].includes(kind)) continue
        if (person.persona === 'skips_accessories' && liftsDone >= 2) continue
        liftsDone++
        const lo = range[0], hi = range[1]
        // A bodyweight lift he logs without the belt the card offers: the persona's whole point.
        // He takes the app's added-weight offer on a bodyweight lift (one tap), unless he never wears the belt.
        const takes = kind === 'bodyweight' && lr.bwKind === 'add_load' && lr.bwOffer != null && person.persona !== 'bodyweight_no_belt'
        if (takes) lr.tookOffer = true
        const added = person.persona === 'bodyweight_no_belt' && kind !== 'added' ? null : takes ? lr.bwOffer : (rowEx.suggested_added_load_kg ?? null)
        if (takes) lr.cardAdded = lr.bwOffer
        lr.trueCapAtCard = lifter.capacity(entry, lr.cardKg, added, 0)
        lr.trueKgForLo = lifter.loadFor(entry, lo)
        lr.typCapAtCard = lifter.capacity(entry, lr.cardKg, added, 0, true)
        lr.true10Kg = lifter.loadFor(entry, 10)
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
          const reps = repsFor(entry, perSetKg, added, s, hi, session.isCalib ? 6 : person.persona === 'overshoots' ? 8 : null)
          const row = setRow(ex.name, date, s + 1, perSetKg, reps, added, `${date}T18:${nextMinute()}:00Z`)
          logged.push(row)
          lr.loggedKg.push(perSetKg ?? 0); lr.loggedReps.push(reps); lr.loggedAdded.push(added)
        }
        // HOW IT FELT: honest from the reps left in the tank on the last set, unless he always says "Too easy".
        const last = logged[logged.length - 1]
        const left = lifter.capacity(entry, last.weight_kg || null, added, logged.length - 1) - last.reps_completed
        const honest: LiftEffort = last.reps_completed < lo || left <= 0.5 ? 'hard' : left >= 4 ? 'easy' : 'right'
        const effort: LiftEffort = person.persona === 'always_easy' ? 'easy' : honest
        if (session.isCalib) { logged[0].rpe = PROBE_RPE[effort]; lr.effort = effort }
        // The effort question: every loaded lift, and every bodyweight rep lift since 4 Dec 2026 (B3).
        else if (!session.isDeload && (kind === 'loaded' || kind === 'bodyweight')) { last.rpe = EFFORT_RPE[effort]; lr.effort = effort }
        const extra: ExerciseSetLog[] = []
        const firstLoaded = !session.lifts.slice(0, -1).some(x => x.kind === 'loaded' && x.loggedReps.length > 0)
        // A DROP SET (his 19 Sep ruling: a marked drop, never a working set) after the last set of the day's first loaded lift.
        if (habits.has('drop_sets') && kind === 'loaded' && firstLoaded && !session.isDeload && !session.isCalib && last.weight_kg > 0 && entry) {
          const dropKg = Math.max(getEquipmentFloorKg(entry), Math.round((last.weight_kg * 0.75) / 2.5) * 2.5)
          if (dropKg < last.weight_kg) {
            const reps = repsFor(entry, dropKg, added, logged.length, 30, 0)
            extra.push({ ...setRow(ex.name, date, last.set_number, dropKg, reps, added, `${date}T18:${nextMinute()}:30Z`), drop_index: 1 } as ExerciseSetLog)
            lr.dropKg = dropKg
          }
        }
        // ONE MORE SET AFTER FINISH (his 8 Nov "Add to it"): hours later, at the last weight, on the first loaded lift.
        if (habits.has('logs_after_finish') && kind === 'loaded' && firstLoaded && !session.isDeload && !session.isCalib && last.weight_kg > 0) {
          const reps = repsFor(entry, last.weight_kg, added, logged.length, hi, null)
          const row = setRow(ex.name, date, last.set_number + 1, last.weight_kg, reps, added, `${date}T21:${nextMinute()}:00Z`)
          logged.push(row)
          lr.loggedKg.push(row.weight_kg); lr.loggedReps.push(reps); lr.loggedAdded.push(added); lr.afterFinish = true
        }
        for (const l of [...logged, ...extra]) {
          pushRow(sessionId, w, day.day, l)
          if (!(l.drop_index ?? 0)) daySets.push(l)
        }
      }
      if (liftsDone > 0) trainedThisWeek = true
      rec.sessions.push(session)
      // THE TESTING WEEK REWRITES THE PLAN FROM WHAT HE LIFTED (the Finish button's rule).
      if (weekNow.isCalibrationWeek && daySets.length > 0) {
        const r = await quiet(() => planCalibrationAnchors(plan, profile as UserProfile, w, day.day, daySets, { liftEased: () => false, adaptationsKnown: true }))
        plan = r.next
      }
    }
    lifter.endWeek(trainedThisWeek)
  }

  function repsFor(entry: ExerciseEntry, kg: number | null, added: number | null, setIndex: number, hi: number, over: number | null): number {
    const cap = lifter.capacity(entry, kg, added, setIndex)
    const jitter = Math.round((lifter.noise() - 0.5) * 2) // -1, 0, +1
    let reps = over != null ? Math.min(Math.floor(cap - 1), hi + over) : Math.min(Math.floor(cap - 1), cap - 1 >= hi + 4 ? hi + 2 : hi)
    reps = Math.max(0, reps + (reps > 0 ? jitter : 0))
    if (reps <= 0) reps = Math.max(0, Math.floor(cap)) // ground it out: a failed set still counts the reps he got
    return reps
  }
  function setRow(name: string, date: string, setNumber: number, kg: number | null, reps: number, added: number | null, at: string): ExerciseSetLog {
    return { user_id: pid, date, exercise_name: name, exercise_id: getExerciseId(name), set_number: setNumber, weight_kg: kg ?? 0, reps_completed: reps,
      is_bodyweight: kg == null, is_warmup: false, drop_index: 0, unit: 'reps', rpe: null, added_load_kg: added, completed_at: at } as ExerciseSetLog
  }
  function pushRow(sessionId: string, w: number, dayName: string, l: ExerciseSetLog): void {
    rows.push({ session_id: sessionId, user_id: pid, exercise_id: l.exercise_id, exercise_name: l.exercise_name, week_number: w, day: dayName,
      set_number: l.set_number, weight_kg: l.weight_kg, reps_completed: l.reps_completed, rpe: l.rpe ?? null, is_bodyweight: l.is_bodyweight,
      is_warmup: false, drop_index: l.drop_index ?? 0, added_load_kg: l.added_load_kg ?? null, completed_at: l.completed_at, unit: l.unit ?? 'reps' })
  }
  async function ownWorkout(date: string, w: number): Promise<boolean> {
    // Two loaded lifts he has done on the plan, at about 80% of the heaviest he last lifted, three sets of what he can.
    const recent = new Map<string, number>()
    for (const s of rec.sessions) for (const l of s.lifts) if (l.kind === 'loaded' && l.loggedKg.length && !s.isDeload) recent.set(l.name, Math.max(...l.loggedKg))
    const picks = [...recent].slice(0, 2)
    if (!picks.length) return false
    const sessionId = `${pid}|${date}|own`
    for (const [name, lastKg] of picks) {
      const entry = getExerciseEntry(name)!
      const kg = Math.max(getEquipmentFloorKg(entry), Math.round((lastKg * 0.8) / 2.5) * 2.5)
      const reps: number[] = []
      for (let s = 0; s < 3; s++) {
        const r = Math.max(1, Math.min(15, Math.floor(lifter.capacity(entry, kg, null, s) - 2)))
        reps.push(r)
        pushRow(sessionId, w, dayNameOf(date), setRow(name, date, s + 1, kg, r, null, `${date}T10:${nextMinute()}:00Z`))
      }
      rec.own.push({ date, week: w, lift: name, kg, reps })
    }
    return true
  }
  rec.plan = plan
  return rec
}
