// ---------------------------------------------------------------------------
// MEASUREMENT (Auditor A1, 10 Dec 2026): DOES THE WEIGHT CATCH UP WITH A LIFTER WHO IS STRONGER THAN THE APP THINKS?
//
// Ashley: "the weights are too light, and even after I've logged sets in previous weeks I'm still finding it too
// light". This script BUILDS NOTHING and changes nothing in the engine. It trains simulated lifters through the app's
// OWN pipeline, the one sim:users drives (scripts/sim-users/sim.ts): generateMesocycle (seeded), todaysCardWeights +
// liveRowExercise (today's card), setNudgeFor (the set-to-set nudge), the effort answer stored on the last set as
// SetGrid stores it (EFFORT_RPE / PROBE_RPE), planCalibrationAnchors (the testing week's rewrite of the plan), and
// planReforecast (the weeks ahead follow his log, his 17 Dec "Update automatically"; applied in the 'offers' variant).
//
// THE LIFTER'S TRUTH IS DEFINED AGAINST THE APP'S OWN ESTIMATE, on purpose: for each lift, the app's estimate is the
// weight the GENERATED plan prints in that lift's first loading week (not a testing week, not a deload), read as the
// weight for the top of its rep range with 2 in reserve (RPE 8: what the plan's loading weeks aim at). The lifter's
// true one-rep max is that estimate's (Epley) one-rep max x (1 + X), X in {0, 10%, 20%, 35%}, and it grows each week he
// trains by sim:users' own WEEKLY_GAIN for his level. Gap = card weight / the weight he could lift for the top of
// today's range with 2 in reserve. "Caught up" = gap >= 0.95.
//
// BEHAVIOURS (what he types and taps; the app decides everything else):
//   top-easy   every set typed at the TOP of the range; taps "Too easy" when the last set left 3+ in reserve (the brief's
//              "top of the range with 3 reps in reserve"), else answers honestly
//   top-silent every set typed at the top of the range; never answers the effort question
//   ticks      ticks every set without typing: it logs what the BOX holds (set-row.ts blankWorkingRepsFor, the row's own
//              rule, last session's sets included), no effort answer. Until 22 Dec 2026 it logged the range's top by
//              assumption, which hid that the box offered last week's reps: ticks figures before then are not comparable
//   honest     types what he really got, stopping 2 short of failure (capped at top + 6); answers honestly
//   rpe8       X = 0 only: logs exactly as prescribed (top of range) and answers "About right"
// In the testing week every behaviour answers "How was set 1?" honestly and types its reps the same way.
//
//   npm run measure:load-progression                     Ashley's approximations, every behaviour, X in 0/10/20/35%
//   npm run measure:load-progression -- --grid           adds a full-gym intermediate/advanced grid sample
//   npm run measure:load-progression -- --trace base     one profile, every session of every main lift printed
//   ... -- --trace base --behaviour ticks                one behaviour only (W5)
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb, installMemoryStorage } from './sim-users/fake-db'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import { isExternallyLoaded } from '../src/lib/load-prescription'
import { todaysCardWeights, liveRowExercise } from '../src/lib/todays-card-weights'
import { layoffStatus } from '../src/lib/layoff'
import { getLastWorkingSessionDate, getLastSessionSets } from '../src/lib/set-log-store'
import { setNudgeFor, repRange } from '../src/lib/set-nudge'
import { blankWeightFor, blankWorkingRepsFor, carriedWeightFor } from '../src/lib/set-row'
import { EFFORT_RPE, PROBE_RPE, type LiftEffort } from '../src/lib/lift-effort'
import { planCalibrationAnchors } from '../src/lib/calibration-anchor'
import { planReforecast, liftsAhead } from '../src/lib/reforecast'
import { getExerciseHistory } from '../src/lib/exercise-history'
import { setDevClockOverride } from '../src/lib/dev-clock'
import type { MesocycleWeek, UserProfile, ExerciseSetLog } from '../src/lib/types'
import { WEEKLY_GAIN } from './sim-users/truth'
import { liftKind, quiet } from './sim-users/sim'
import { SIM_START, addDays } from './sim-users/people'
import { ashleyProfiles } from './measure-ashley-profiles'
import { buildProfile } from './quality-grid'

export type Behaviour = 'top-easy' | 'top-silent' | 'ticks' | 'honest' | 'rpe8'
const epley1rm = (kg: number, reps: number) => kg * (1 + reps / 30)
const loadForReps = (e1: number, reps: number) => e1 / (1 + reps / 30)

export interface CardRow {
  week: number; block: number; date: string; isCalib: boolean; isDeload: boolean; afterDeload: boolean
  lift: string; main: boolean; lo: number; hi: number; sets: number
  cardKg: number; targetKg: number; gap: number; lastKg: number | null
  move: 'first' | 'up' | 'same' | 'down'; note: string; findWeight: boolean; layoff: string
  loggedReps: number[]; loggedKg: number[]; effort: LiftEffort | null
}
export interface RunResult { label: string; behaviour: Behaviour; x: number; offers: boolean; rows: CardRow[]; offersTaken: number }

function genPlan(profile: UserProfile, key: string): MesocycleWeek[] {
  return quiet(() => { setRandomSource(seededRngFromKey(key)); try { return generateMesocycle(profile) } finally { resetRandomSource() } })
}

/** The app's own estimate per lift: the GENERATED plan's printed weight in its first loading week, at the top of the range, RPE 8. */
export function appEstimates(plan: MesocycleWeek[]): Map<string, { e1: number; week: number }> {
  const out = new Map<string, { e1: number; week: number }>()
  for (const w of plan) {
    if (w.isCalibrationWeek || w.is_deload) continue
    for (const d of w.days) for (const ex of d.exercises) {
      if (out.has(ex.name) || ex.suggested_load_kg == null || ex.suggested_load_kg <= 0) continue
      const r = repRange(ex.reps); if (!r) continue
      out.set(ex.name, { e1: epley1rm(ex.suggested_load_kg, r[1] + 2), week: w.week_number })
    }
  }
  return out
}

export async function run(profile: UserProfile, key: string, label: string, behaviour: Behaviour, x: number, takeOffers: boolean, db: FakeDb): Promise<RunResult> {
  db.reset(); installMemoryStorage(); localStorage.clear()
  const pid = profile.id!
  setDevClockOverride(pid, SIM_START)
  setRandomSource(seededRngFromKey(key)); let plan: MesocycleWeek[]
  try { plan = await quiet(() => generateMesocycle(profile)) } finally { resetRandomSource() }
  const est = appEstimates(plan)
  const truth = new Map<string, number>() // true one-rep max, card units
  const trueE1 = (name: string) => { if (!truth.has(name)) { const e = est.get(name); if (e) truth.set(name, e.e1 * (1 + x)) } return truth.get(name) ?? null }
  const gain = WEEKLY_GAIN[(profile.training_experience ?? 'intermediate') as keyof typeof WEEKLY_GAIN]
  const rows = db.table('exercise_set_logs')
  const planCreatedAt = `${SIM_START}T12:00:00`
  const result: RunResult = { label, behaviour, x, offers: takeOffers, rows: [], offersTaken: 0 }
  const lastKg = new Map<string, number>()
  let minute = 0
  let prevWeekDeload = false
  for (const w0 of plan) {
    const w = w0.week_number
    const weekStart = addDays(SIM_START, (w - 1) * 7)
    let trained = false
    for (let k = 0; k < 7; k++) {
      const date = addDays(weekStart, k)
      const weekNow = plan.find(x => x.week_number === w)!
      const dayName = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][k]
      const day = weekNow.days.find(d => d.day === dayName)
      if (!day || !day.exercises.length) continue
      setDevClockOverride(pid, date)
      if (takeOffers) {
        const yesterday = (() => { const x = new Date(`${date}T12:00:00Z`); x.setUTCDate(x.getUTCDate() - 1); return x.toISOString().slice(0, 10) })()
        const hist = new Map<string, Awaited<ReturnType<typeof getExerciseHistory>>>()
        for (const n of liftsAhead(plan, w)) hist.set(n, await quiet(() => getExerciseHistory(pid, getExerciseId(n), 60)))
        const rf = (await planReforecast({ mesocycle: plan, profile, planCreatedAt, liveWeek: w, today: date, throughDate: yesterday, historyFor: n => hist.get(n) ?? [] }))
        if (rf.changedWeeks.length) { plan = rf.next; result.offersTaken += rf.moves.length }
      }
      const wk = plan.find(x => x.week_number === w)!
      const dd = wk.days.find(d => d.day === dayName)!
      const lastDate = await getLastWorkingSessionDate(pid, date)
      const layoff = layoffStatus(lastDate, date)
      const card = await quiet(() => todaysCardWeights({ profileId: pid, today: date, liveWeek: w, workout: dd, liveWeekPlan: wk.days, mesocycle: plan, planCreatedAt, currentWeek: wk, profile, layoff }))
      const daySets: ExerciseSetLog[] = []
      for (const ex of dd.exercises) {
        const entry = getExerciseEntry(ex.name)
        if (!entry || liftKind(ex, entry) !== 'loaded' || !isExternallyLoaded(entry)) continue
        const { rowEx } = liveRowExercise(ex, { progressedLoads: card.loads, progressedAddedLoads: card.added, layoff, profile, notes: card.notes })
        const range = repRange(rowEx.reps); const kg = rowEx.suggested_load_kg
        const e1 = trueE1(ex.name)
        if (!range || kg == null || e1 == null) continue
        const [lo, hi] = range
        const note = card.notes[ex.name]
        const prev = lastKg.get(ex.name) ?? null
        const perSet = (rowEx.per_set_load ?? []).map(s => s.load_kg ?? null)
        const logged: ExerciseSetLog[] = []
        const lastTime = behaviour === 'ticks' ? await getLastSessionSets(pid, getExerciseId(ex.name), date) : []
        const nudgeOn = !wk.is_deload && !wk.isCalibrationWeek && layoff.band === 'none'
        let nudged: number | null = null
        const cardKg = kg
        for (let s = 0; s < (rowEx.sets ?? 3); s++) {
          if (s > 0 && nudgeOn) { const n = setNudgeFor({ setNumber: s + 1, loggedWorkingSets: logged, prescribedReps: rowEx.reps, perSetLoadKg: perSet, entry, profile, enabled: true }); if (n) nudged = n.kg }
          const setKg = nudged ?? perSet[s] ?? cardKg
          const cap = Math.max(0, 30 * (e1 / setKg - 1) - 0.5 * s) // reps to failure, fresh, minus set fatigue
          let reps: number
          // A TICK LOGS WHAT THE BOX HOLDS (set-row.ts blankWorkingRepsFor), whatever he really did: the app cannot see it.
          if (behaviour === 'ticks') {
            const ghost = lastTime.find(l => l.set_number === s + 1)
            const blank = blankWeightFor({ carry: carriedWeightFor(s + 1, logged, perSet), planKg: perSet[s] ?? cardKg, lastTimeKg: ghost ? Number(ghost.weight_kg) : null, fallback: '' })
            reps = Number(blankWorkingRepsFor({ setNumber: s + 1, blank, nudged: nudged != null, loggedWorkingSets: logged, lastTimeReps: ghost ? Number(ghost.reps_completed) : null, prescribedReps: rowEx.reps })) || lo
          }
          else if (behaviour === 'honest') reps = Math.max(1, Math.min(hi + 6, Math.floor(cap - 2)))
          else reps = Math.max(1, Math.min(hi, Math.floor(cap)))
          logged.push({ user_id: pid, date, exercise_name: ex.name, exercise_id: getExerciseId(ex.name), set_number: s + 1, weight_kg: setKg, reps_completed: reps, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', rpe: null, added_load_kg: null, completed_at: `${date}T18:${String(minute++ % 60).padStart(2, '0')}:00Z` } as ExerciseSetLog)
        }
        const last = logged[logged.length - 1]
        const left = Math.max(0, 30 * (e1 / last.weight_kg - 1) - 0.5 * (logged.length - 1)) - last.reps_completed
        const honest: LiftEffort = last.reps_completed < lo || left <= 0.5 ? 'hard' : left >= 3 ? 'easy' : 'right'
        let effort: LiftEffort | null = honest
        if (behaviour === 'top-silent' || behaviour === 'ticks') effort = null
        if (behaviour === 'rpe8') effort = 'right'
        if (wk.isCalibrationWeek) { logged[0].rpe = PROBE_RPE[honest]; effort = honest }
        else if (!wk.is_deload && effort) last.rpe = EFFORT_RPE[effort]
        for (const l of logged) {
          rows.push({ session_id: `${pid}|${date}`, user_id: pid, exercise_id: l.exercise_id, exercise_name: l.exercise_name, week_number: w, day: dayName, set_number: l.set_number, weight_kg: l.weight_kg, reps_completed: l.reps_completed, rpe: l.rpe ?? null, is_bodyweight: false, is_warmup: false, drop_index: 0, added_load_kg: null, completed_at: l.completed_at, unit: 'reps' })
          daySets.push(l)
        }
        trained = true
        const target = loadForReps(e1, hi + 2)
        result.rows.push({ week: w, block: wk.block_number ?? 1, date, isCalib: !!wk.isCalibrationWeek, isDeload: !!wk.is_deload, afterDeload: prevWeekDeload && !wk.is_deload,
          lift: ex.name, main: ex.tier === 'tier_1_primary', lo, hi, sets: rowEx.sets ?? 0, cardKg, targetKg: target, gap: cardKg / target, lastKg: prev,
          move: prev == null ? 'first' : cardKg > prev + 0.01 ? 'up' : cardKg < prev - 0.01 ? 'down' : 'same', note: note?.note ?? '', findWeight: !!note?.findWeight, layoff: layoff.band,
          loggedReps: logged.map(l => l.reps_completed), loggedKg: logged.map(l => l.weight_kg), effort })
        lastKg.set(ex.name, Math.max(...logged.map(l => l.weight_kg)))
      }
      if (wk.isCalibrationWeek && daySets.length) plan = (await quiet(() => planCalibrationAnchors(plan, profile, w, dd.day, daySets, { liftEased: () => false, adaptationsKnown: true }))).next
    }
    if (trained) for (const [n, v] of truth) truth.set(n, v * (1 + gain))
    prevWeekDeload = !!w0.is_deload
  }
  return result
}

// ---------------------------------------------------------------------------- reporting
const q = (xs: number[], p: number) => { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] }
const f2 = (x: number) => Number.isFinite(x) ? x.toFixed(2) : '  - '

/** Per lift: exposures (sessions of that lift, testing week excluded) until the card is within 5% of the 2-in-reserve target. */
export function catchUp(r: RunResult, main: boolean | null) {
  const byLift = new Map<string, CardRow[]>()
  for (const row of r.rows) if (main == null || row.main === main) { if (!byLift.has(row.lift)) byLift.set(row.lift, []); byLift.get(row.lift)!.push(row) }
  const res: { lift: string; exposures: number | null; weeks: number | null; startGap: number; n: number; stayed: boolean }[] = []
  for (const [lift, rs] of byLift) {
    const loading = rs.filter(x => !x.isCalib && !x.isDeload)
    if (!loading.length) continue
    const i = loading.findIndex(x => x.gap >= 0.95)
    const stayed = i >= 0 && loading.slice(i).filter(x => !x.afterDeload).every(x => x.gap >= 0.9)
    res.push({ lift, exposures: i < 0 ? null : i + 1, weeks: i < 0 ? null : loading[i].week, startGap: loading[0].gap, n: loading.length, stayed })
  }
  return res
}

function summaryLine(r: RunResult): string {
  const all = r.rows.filter(x => !x.isCalib && !x.isDeload)
  const parts = [true, false].map(main => {
    const xs = all.filter(x => x.main === main)
    const cu = catchUp(r, main)
    const never = cu.filter(c => c.exposures == null).length
    const exp = cu.filter(c => c.exposures != null).map(c => c.exposures!)
    const byWeek = (w: number) => xs.filter(x => x.week === w).map(x => x.gap)
    return `${main ? 'MAIN' : 'ACC '} lifts ${String(cu.length).padStart(2)} | gap wk2 ${f2(q(byWeek(2), 0.5))} wk3 ${f2(q(byWeek(3), 0.5))} wk5 ${f2(q(byWeek(5), 0.5))} wk7 ${f2(q(byWeek(7), 0.5))} wk9 ${f2(q(byWeek(9), 0.5))} wk11 ${f2(q(byWeek(11), 0.5))} wk13 ${f2(q(byWeek(13), 0.5))} wk15 ${f2(q(byWeek(15), 0.5))} | <0.90 ${(100 * xs.filter(x => x.gap < 0.9).length / Math.max(1, xs.length)).toFixed(0)}% of ${xs.length} | all-loading median ${f2(q(xs.map(x => x.gap), 0.5))} | caught up ${cu.length - never}/${cu.length}, median exposures ${Number.isFinite(q(exp, 0.5)) ? q(exp, 0.5) : '-'}`
  })
  return `  ${r.label.padEnd(18)} ${r.behaviour.padEnd(10)} X=${String(Math.round(r.x * 100)).padStart(2)}% offers=${r.offers ? 'y' : 'n'}${r.offersTaken ? `(${r.offersTaken})` : '   '}\n      ${parts[0]}\n      ${parts[1]}`
}

/** Which card moves happened, by kind of session, so the holding rules can be counted. */
function moveTally(results: RunResult[]): string[] {
  const t = new Map<string, number>()
  const add = (k: string) => t.set(k, (t.get(k) ?? 0) + 1)
  let n = 0
  for (const r of results) for (const x of r.rows) {
    if (x.isCalib || x.move === 'first') continue
    n++
    const ctx = x.isDeload ? 'deload' : x.afterDeload ? 'after-deload' : x.layoff !== 'none' ? `layoff:${x.layoff}` : x.week === 2 ? 'week2(after test)' : 'loading'
    const kind = x.move === 'up' ? (x.findWeight ? 'up(find-weight +10%)' : 'up') : x.move
    add(`${ctx.padEnd(18)} ${kind.padEnd(22)} ${(x.note || '(no note)').replace(/\d+(\.\d+)?/g, 'N').slice(0, 70)}`)
  }
  return [`  ${n} cards after a lift's first (testing week excluded):`, ...[...t].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `  ${String(v).padStart(6)}  ${k}`)]
}

async function main() {
  const db = new FakeDb(); setSupabaseClient(db.client() as never)
  const traceLabel = (() => { const i = process.argv.indexOf('--trace'); return i >= 0 ? process.argv[i + 1] : null })()
  const subjects = ashleyProfiles().map(a => ({ ...a }))
  if (process.argv.includes('--grid')) {
    for (const experience of ['intermediate', 'advanced'] as const) for (const goal of ['fat_loss', 'hypertrophy'] as const) for (const style of ['hybrid', 'bodybuilding', 'functional'] as const) for (const duration of ['45-60', '60-90'] as const) {
      const p = buildProfile({ equipment: 'full_gym', injuries: [], duration, style, experience, goal, recovery: 'moderate', conditioningPref: 'tolerate' }); p.id = 'grid'
      subjects.push({ label: `grid ${experience.slice(0, 3)} ${goal.slice(0, 3)} ${style.slice(0, 3)} ${duration}`, key: `prog|${experience}|${goal}|${style}|${duration}`, profile: p })
    }
  }
  if (traceLabel) {
    const s = subjects.find(x => x.label === traceLabel)!
    const only = (() => { const i = process.argv.indexOf('--behaviour'); return i >= 0 ? process.argv[i + 1] as Behaviour : null })()
    for (const [b, x] of (only ? [[only, 0.2]] : [['top-easy', 0.2], ['honest', 0.2]]) as [Behaviour, number][]) {
      const r = await run(s.profile, s.key, s.label, b, x, false, db)
      console.log(`\n==== TRACE ${s.label} ${b} X=${x * 100}%`)
      for (const row of r.rows.filter(x => x.main || process.argv.includes('--all'))) console.log(`  w${String(row.week).padStart(2)} b${row.block}${row.isCalib ? ' TEST' : row.isDeload ? ' DLD ' : row.afterDeload ? ' AFTR' : '     '} ${row.lift.slice(0, 26).padEnd(26)} ${row.lo}-${row.hi}x${row.sets} card ${String(row.cardKg).padStart(6)} target ${row.targetKg.toFixed(1).padStart(6)} gap ${row.gap.toFixed(2)} ${row.move.padEnd(5)} reps ${row.loggedReps.join(',').padEnd(14)} eff ${(row.effort ?? '-').padEnd(5)} ${row.note.slice(0, 90)}`)
    }
    return
  }
  const results: RunResult[] = []
  const plan: [Behaviour, number, boolean][] = [
    ['rpe8', 0, false],
    ...[0.1, 0.2, 0.35].flatMap(x => (['top-easy', 'top-silent', 'ticks', 'honest'] as Behaviour[]).map(b => [b, x, false] as [Behaviour, number, boolean])),
    ['top-easy', 0.2, true], ['honest', 0.2, true],
  ]
  const t0 = Date.now()
  for (const s of subjects) for (const [b, x, o] of plan) results.push(await run(s.profile, s.key, s.label, b, x, o, db))
  const lines = [`LOAD PROGRESSION — ${subjects.length} profiles x ${plan.length} runs = ${results.length} simulated 16-week plans, ${results.reduce((a, r) => a + r.rows.length, 0)} lift-sessions. ${(Date.now() - t0) / 1000 | 0}s`,
    '  gap = card weight / the weight he could lift for the top of today\'s range with 2 in reserve (1.00 = right; 0.80 = 20% too light). Medians over lifts. "exposures" = sessions of that lift (testing week and deloads not counted) until gap >= 0.95; "caught up a/b" = lifts that ever got there.', '']
  for (const r of results) lines.push(summaryLine(r))
  lines.push('', '---- POOLED BY BEHAVIOUR x X (all profiles): median gap in loading weeks 2 / 3 | 5 / 7 | 9 / 11 | 13 / 15 (deloads are weeks 4, 8, 12, 16; a new block starts at 5, 9, 13); share of LOADING sessions under 0.90 (noticeably light); lifts that ever caught up')
  const keyOf = (r: RunResult) => `${r.behaviour} X=${Math.round(r.x * 100)}% offers=${r.offers ? 'y' : 'n'}`
  const pooled = new Map<string, RunResult[]>()
  for (const r of results) { const k = keyOf(r); if (!pooled.has(k)) pooled.set(k, []); pooled.get(k)!.push(r) }
  for (const [k, rs] of pooled) for (const main of [true, false]) {
    const rows = rs.flatMap(r => r.rows.filter(x => x.main === main && !x.isCalib && !x.isDeload))
    const cu = rs.flatMap(r => catchUp(r, main))
    const g = (w: number) => f2(q(rows.filter(x => x.week === w).map(x => x.gap), 0.5))
    const exp = cu.filter(c => c.exposures != null).map(c => c.exposures!)
    const light = (100 * rows.filter(x => x.gap < 0.9).length / Math.max(1, rows.length)).toFixed(0)
    lines.push(`  ${k.padEnd(28)} ${main ? 'MAIN' : 'ACC '} n=${String(cu.length).padStart(4)} gap ${g(2)} ${g(3)} | ${g(5)} ${g(7)} | ${g(9)} ${g(11)} | ${g(13)} ${g(15)} | <0.90: ${light.padStart(2)}% of ${rows.length} sessions | offers taken ${rs.reduce((a, r) => a + r.offersTaken, 0)} | caught up ${String(cu.filter(c => c.exposures != null).length).padStart(4)}/${cu.length} (${(100 * cu.filter(c => c.exposures != null).length / Math.max(1, cu.length)).toFixed(0)}%) median exposures ${Number.isFinite(q(exp, 0.5)) ? q(exp, 0.5) : '-'} p90 ${Number.isFinite(q(exp, 0.9)) ? q(exp, 0.9) : '-'} | stayed caught up ${cu.filter(c => c.stayed).length}`)
  }
  lines.push('', '---- WHAT THE CARD DID, AND WHY (pooled over top-easy and honest at X=20%, no offers): context | move | note (numbers masked)')
  lines.push(...moveTally(results.filter(r => (r.behaviour === 'top-easy' || r.behaviour === 'honest') && Math.abs(r.x - 0.2) < 1e-9 && !r.offers)))
  lines.push('', '---- AFTER A DELOAD: card vs the heaviest logged before the deload (top-easy and honest, X=20%)')
  const after = results.filter(r => (r.behaviour === 'top-easy' || r.behaviour === 'honest') && Math.abs(r.x - 0.2) < 1e-9 && !r.offers).flatMap(r => r.rows.filter(x => x.afterDeload))
  const beforeHeaviest = (r: CardRow, rs: CardRow[]) => Math.max(0, ...rs.filter(y => y.lift === r.lift && y.week < r.week && !y.isDeload).flatMap(y => y.loggedKg))
  let lower = 0, n = 0
  for (const r of results.filter(r => (r.behaviour === 'top-easy' || r.behaviour === 'honest') && Math.abs(r.x - 0.2) < 1e-9 && !r.offers)) for (const x of r.rows.filter(y => y.afterDeload)) { const b = beforeHeaviest(x, r.rows); if (b > 0) { n++; if (x.cardKg < b - 0.01) lower++ } }
  lines.push(`  ${after.length} after-deload cards; with a pre-deload log of the same lift: ${n}; card LOWER than what he lifted before the deload: ${lower} (${(100 * lower / Math.max(1, n)).toFixed(0)}%) [the new block can have a different rep range, so the GAP below is the fair comparison]`)
  for (const b of ['top-easy', 'honest'] as Behaviour[]) for (const main of [true, false]) {
    const pre: number[] = [], post: number[] = []
    for (const r of results.filter(r => r.behaviour === b && Math.abs(r.x - 0.2) < 1e-9 && !r.offers)) for (const x of r.rows.filter(y => y.afterDeload && y.main === main)) {
      const before = r.rows.filter(y => y.lift === x.lift && y.week < x.week && !y.isDeload && !y.isCalib).pop()
      if (before) { pre.push(before.gap); post.push(x.gap) }
    }
    lines.push(`  ${b.padEnd(9)} ${main ? 'MAIN' : 'ACC '}: same lift, last loading session before the deload -> first after it: median gap ${f2(q(pre, 0.5))} -> ${f2(q(post, 0.5))} (n=${pre.length}); after-deload gap < 0.90 on ${(100 * post.filter(g => g < 0.9).length / Math.max(1, post.length)).toFixed(0)}%`)
  }
  // New lifts arriving at a new block (accessories rotate at a block, his 16 Nov ruling).
  for (const b of ['top-easy', 'honest'] as Behaviour[]) {
    const firsts = results.filter(r => r.behaviour === b && Math.abs(r.x - 0.2) < 1e-9 && !r.offers).flatMap(r => r.rows.filter(x => x.move === 'first' && x.block > 1))
    lines.push(`  ${b.padEnd(9)} lifts NEW at block 2+ (first card): n=${firsts.length}, median gap ${f2(q(firsts.map(x => x.gap), 0.5))}, find-your-weight ${firsts.filter(x => x.findWeight).length}`)
  }
  // Benchmarks from the same starting cards.
  lines.push('', '---- BENCHMARKS from the same week-2 starting gap (sessions of a lift needed to reach gap >= 0.95; the lifter gains as above)')
  for (const x of [0.1, 0.2, 0.35]) {
    const start = results.filter(r => r.behaviour === 'top-easy' && Math.abs(r.x - x) < 1e-9 && !r.offers).flatMap(r => catchUp(r, true)).map(c => c.startGap)
    const s0 = q(start, 0.5)
    // Linear: +2.5 kg upper / +5 kg lower per session on a ~100 kg main lift = ~3.75%; double progression one step when the top is hit every session (same).
    const lin = Math.ceil(Math.log(0.95 / s0) / Math.log(1.0375))
    lines.push(`  X=${Math.round(x * 100)}%: median start gap ${f2(s0)} | linear +2.5/5 kg a session (~3.75%): ${lin} sessions | e1RM autoregulation (next load from the logged set at its reps-in-reserve): 1 session | his own top-easy run: see pooled table`)
  }
  lines.push('', '---- DETECTOR PROOFS')
  const proofs: [string, boolean][] = [
    ['some card moved up', results.some(r => r.rows.some(x => x.move === 'up'))],
    ['some card held', results.some(r => r.rows.some(x => x.move === 'same'))],
    ['some card was a find-your-weight', results.some(r => r.rows.some(x => x.findWeight))],
    ['rpe8 X=0 starts near gap 1.0 (the estimate reading is right)', (() => { const rs = results.filter(r => r.behaviour === 'rpe8').flatMap(r => r.rows.filter(x => !x.isCalib && !x.isDeload && x.week <= 3)); const m = q(rs.map(x => x.gap), 0.5); return m > 0.85 && m < 1.1 })()],
    ['some lift caught up somewhere', results.some(r => catchUp(r, null).some(c => c.exposures != null))],
  ]
  for (const [n2, ok] of proofs) lines.push(`  ${ok ? 'ok' : 'FAIL'}: ${n2}`)
  console.log(lines.join('\n'))
  if (proofs.some(p => !p[1])) process.exit(1)
}
if (process.argv[1]?.endsWith('measure-load-progression.ts')) main()
