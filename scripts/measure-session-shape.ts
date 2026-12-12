// ---------------------------------------------------------------------------
// MEASUREMENT (Auditor A1, 10 Dec 2026): WHAT A SESSION IS MADE OF.
//
// Ashley, training on the app: "it has me jumping between too many exercises... really long warm-ups... then my main
// lifts, then 2 sets on a machine, which seems like I'm only just getting started"; "we never prescribe a warm-down or
// cool-down". This script BUILDS NOTHING. It reads real generated plans (the engine's own generateMesocycle, seeded the
// way test:quality seeds them) and counts, per training day:
//   - exercises (working rows; movement-prep rows counted apart), working sets, sets per exercise by tier;
//   - minutes per part, from the app's OWN duration model (session-duration.ts): warm-up (general + mobility + the
//     build-up sets, warmup.total_seconds) + movement-prep rows, main lift(s) (tier_1_primary), accessories (every
//     other lifting row), conditioning that is part of the session, and the optional mobility / filler on the end;
//   - build-up (ramp) sets per main lift and movement-prep drills per day;
//   - whether anything after the last working set is a cool-down (the optional mobility close-out is the only
//     candidate; it is counted and its share of days printed).
// A SECOND warm-up figure prices each build-up set at 90 s (a set plus plate change) instead of the model's 75 s (50 s before 11 Dec 2026)
// (warmup.ts SECONDS_PER_RAMP_SET): marked as the auditor's assumption, so the reader can see both.
//
// Population: (A) the quality grid's no-injury combinations (4 kit x 4 lengths x 4 styles x 4 levels x 4 goals = 1,024)
// at 4 days, and (B) an approximation of Ashley (36, male, 84 kg, full gym, 4 days, Muay Thai, advanced/intermediate,
// 45-60 / 60-90, fat loss / hypertrophy, hybrid / bodybuilding). Week 2 (the first loading week after any testing week)
// and the first week of block 2 are read; every denominator is printed.
//
//   npm run measure:session-shape            (about a minute)
//   npm run measure:session-shape -- --json  also writes scratch-measure/session-shape.json
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { mkdirSync, writeFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { estimateSlotsSeconds, parseRestSeconds, SESSION_OVERHEAD_SECONDS, isMovementPrepRow } from '../src/lib/session-duration'
import type { UserProfile, WorkoutDay, MesocycleWeek, Exercise, SessionDuration, TrainingExperience, FitnessGoal, TrainingStyle, EquipmentAccess } from '../src/lib/types'
import { buildProfile, ALL_GOALS } from './quality-grid'
import { ALL_EQUIPMENT, ALL_DURATIONS, ALL_STYLES, ALL_EXPERIENCE } from '../src/lib/dev-constraint-audit'
import { ashleyProfiles } from './measure-ashley-profiles'
import { coolDownFor } from '../src/lib/cool-down'
/** What the app's own model prices a build-up set at (warmup.ts SECONDS_PER_RAMP_SET: 75 s since 11 Dec 2026, was 50). */
const MODEL_RAMP_SECONDS = 75

const quiet = <T,>(fn: () => T): T => {
  const d = console.debug, w = console.warn, l = console.log, i = console.info
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}; console.info = () => {}
  try { return fn() } finally { console.debug = d; console.warn = w; console.log = l; console.info = i }
}

export function genPlan(profile: UserProfile, key: string): MesocycleWeek[] {
  return quiet(() => { setRandomSource(seededRngFromKey(key)); try { return generateMesocycle(profile) } finally { resetRandomSource() } })
}

const slotSeconds = (ex: Exercise) => estimateSlotsSeconds([{ entry: getExerciseEntry(ex.name), sets: ex.sets, reps: ex.reps, restSeconds: parseRestSeconds(ex.rest), tempo: ex.tempo }])
const isCardioRow = (ex: Exercise) => { const e = getExerciseEntry(ex.name); return !!e && (e.mechanics_tier === 'cardio' || e.movement_pattern === 'cardio') }
const isCoreRow = (ex: Exercise) => getExerciseEntry(ex.name)?.movement_pattern === 'core'

export interface DayShape {
  key: string; group: string; duration: string; experience: string; goal: string; style: string; equipment: string; week: number; focus: string
  exercises: number; prepRows: number; workingSets: number; mainLifts: number; mainSets: number
  accessoryRows: number; accessorySets: number; accessoryOneOrTwoSetRows: number; coreRows: number; cardioRows: number
  setsPerExercise: number[]
  rampSetsPerMain: number[]; rampSetsTotal: number
  warmupMin: number; warmupMin90: number; prepMin: number; mainMin: number; accessoryMin: number; coreMin: number
  conditioningMin: number; optionalMin: number; totalMin: number; workMin: number
  separateCardioMin: number; optionalKind: string | null; lastRowName: string
  generalItems: number; mobilityItems: number
  /** The app's own cool-down offer for this day (cool-down.ts), in minutes; 0 when none is offered. Builder B4, 11 Dec 2026. */
  coolDownMin: number
}

export function shapeOf(day: WorkoutDay, meta: Omit<DayShape, keyof ReturnType<typeof emptyCounts> | 'focus' | 'lastRowName' | 'optionalKind' | 'setsPerExercise' | 'rampSetsPerMain' | 'coolDownMin'>, profile?: UserProfile): DayShape {
  const c = emptyCounts()
  const setsPerExercise: number[] = []
  let prepSec = 0, mainSec = 0, accSec = 0, coreSec = 0, cardioRowSec = 0
  for (const ex of day.exercises) {
    const s = slotSeconds(ex)
    if (isMovementPrepRow(ex)) { c.prepRows++; prepSec += s; continue }
    c.exercises++; c.workingSets += ex.sets; setsPerExercise.push(ex.sets)
    if (isCardioRow(ex)) { c.cardioRows++; cardioRowSec += s; continue }
    if (ex.tier === 'tier_1_primary') { c.mainLifts++; c.mainSets += ex.sets; mainSec += s; continue }
    if (isCoreRow(ex)) { c.coreRows++; coreSec += s; continue }
    c.accessoryRows++; c.accessorySets += ex.sets; accSec += s
    if (ex.sets <= 2) c.accessoryOneOrTwoSetRows++
  }
  const ramps = day.warmup?.ramp_ups ?? []
  const rampSetsPerMain = ramps.map(r => r.sets.length)
  const rampSetsTotal = rampSetsPerMain.reduce((a, b) => a + b, 0)
  const warmSec = (day.warmup?.total_seconds ?? 0) + SESSION_OVERHEAD_SECONDS
  const cardio = day.recommendedCardio
  const condSec = (cardio?.timing === 'post_session' && !cardio.is_filler ? cardio.duration * 60 : 0) + cardioRowSec
  const optSec = (cardio?.timing === 'post_session' && cardio.is_filler ? cardio.duration * 60 : 0) + (day.mobilityFiller?.timing === 'post_session' ? day.mobilityFiller.duration * 60 : 0)
  const total = warmSec + prepSec + mainSec + accSec + coreSec + condSec + optSec
  const working = day.exercises.filter(e => !isMovementPrepRow(e))
  return {
    ...meta, ...c, focus: day.focus ?? '',
    setsPerExercise, rampSetsPerMain, rampSetsTotal,
    // The model prices a build-up set at MODEL_RAMP_SECONDS (75 s since 11 Dec 2026; 50 s before): "w@90s" re-prices it at 90.
    warmupMin: warmSec / 60, warmupMin90: (warmSec + rampSetsTotal * (90 - MODEL_RAMP_SECONDS)) / 60, prepMin: prepSec / 60, mainMin: mainSec / 60,
    accessoryMin: accSec / 60, coreMin: coreSec / 60, conditioningMin: condSec / 60, optionalMin: optSec / 60,
    totalMin: total / 60, workMin: (total - optSec) / 60,
    separateCardioMin: cardio?.timing === 'independent_session' ? cardio.duration : 0,
    optionalKind: day.mobilityFiller ? 'mobility close-out' : cardio?.is_filler ? 'filler cardio' : null,
    lastRowName: working.length ? working[working.length - 1].name : '',
    generalItems: day.warmup?.general.length ?? 0, mobilityItems: day.warmup?.mobility.length ?? 0,
    coolDownMin: (coolDownFor(day, profile)?.totalSeconds ?? 0) / 60,
  }
}
function emptyCounts() {
  return { exercises: 0, prepRows: 0, workingSets: 0, mainLifts: 0, mainSets: 0, accessoryRows: 0, accessorySets: 0, accessoryOneOrTwoSetRows: 0, coreRows: 0, cardioRows: 0 }
}

/** The weeks to read: the first loading week that is not a testing week or deload (normally 2), and block 2's first. */
export function weeksToRead(plan: MesocycleWeek[]): MesocycleWeek[] {
  const firstLoading = plan.find(w => !w.isCalibrationWeek && !w.is_deload)
  const block2 = plan.find(w => (w.block_number ?? 1) === 2 && w.week_in_block === 1 && !w.is_deload)
  return [firstLoading, block2].filter((w): w is MesocycleWeek => !!w)
}

// ---- stats helpers
const q = (xs: number[], p: number) => { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] }
const mean = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN
const f1 = (x: number) => Number.isFinite(x) ? x.toFixed(1) : '-'
const pct = (n: number, d: number) => d ? `${((100 * n) / d).toFixed(1)}%` : '-'

export function table(rows: DayShape[], by: (r: DayShape) => string, title: string): string[] {
  const groups = new Map<string, DayShape[]>()
  for (const r of rows) { const k = by(r); if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(r) }
  const out = [`---- ${title} (training days with at least one working row; medians unless marked mean)`,
    `  ${'group'.padEnd(34)} ${'days'.padStart(5)} ${'exer'.padStart(5)} ${'prep'.padStart(5)} ${'sets'.padStart(5)} ${'main'.padStart(5)} ${'acc'.padStart(4)} ${'acc≤2set'.padStart(9)} ${'ramp/main'.padStart(9)} | min: ${'warm'.padStart(5)} ${'w@90s'.padStart(5)} ${'prep'.padStart(5)} ${'main'.padStart(5)} ${'acc'.padStart(5)} ${'core'.padStart(5)} ${'cond'.padStart(5)} ${'opt'.padStart(5)} ${'work'.padStart(5)} | warm% ${'opt%days'.padStart(8)}`]
  for (const [k, rs] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    const accRows = rs.reduce((a, r) => a + r.accessoryRows, 0), small = rs.reduce((a, r) => a + r.accessoryOneOrTwoSetRows, 0)
    const ramp = rs.flatMap(r => r.rampSetsPerMain.slice(0, 1))
    const warmShare = rs.map(r => (r.warmupMin + r.prepMin) / Math.max(1, r.workMin))
    out.push(`  ${k.padEnd(34)} ${String(rs.length).padStart(5)} ${f1(q(rs.map(r => r.exercises), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.prepRows), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.workingSets), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.mainLifts), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.accessoryRows), 0.5)).padStart(4)} ${pct(small, accRows).padStart(9)} ${f1(q(ramp, 0.5)).padStart(9)} | ${'     '}${f1(q(rs.map(r => r.warmupMin + r.prepMin), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.warmupMin90 + r.prepMin), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.prepMin), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.mainMin), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.accessoryMin), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.coreMin), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.conditioningMin), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.optionalMin), 0.5)).padStart(5)} ${f1(q(rs.map(r => r.workMin), 0.5)).padStart(5)} | ${(100 * q(warmShare, 0.5)).toFixed(0).padStart(4)}% ${pct(rs.filter(r => r.optionalMin > 0).length, rs.length).padStart(8)}`)
  }
  return out
}

export function setsPerExerciseTable(rows: DayShape[], by: (r: DayShape) => string, title: string): string[] {
  const groups = new Map<string, number[]>()
  for (const r of rows) { const k = by(r); if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(...r.setsPerExercise) }
  const out = [`---- ${title}: share of WORKING exercises (rows) by sets prescribed`, `  ${'group'.padEnd(34)} ${'rows'.padStart(6)}   1 set   2 sets  3 sets  4 sets  5+ sets  mean`]
  for (const [k, xs] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    const n = xs.length, c = (f: (x: number) => boolean) => pct(xs.filter(f).length, n).padStart(7)
    out.push(`  ${k.padEnd(34)} ${String(n).padStart(6)} ${c(x => x === 1)} ${c(x => x === 2)} ${c(x => x === 3)} ${c(x => x === 4)} ${c(x => x >= 5)}  ${f1(mean(xs))}`)
  }
  return out
}

async function main() {
  const t0 = Date.now()
  const rows: DayShape[] = []
  let plans = 0, crashes = 0
  const read = (profile: UserProfile, key: string, group: string, meta: { duration: string; experience: string; goal: string; style: string; equipment: string }) => {
    let plan: MesocycleWeek[]
    try { plan = genPlan(profile, key) } catch { crashes++; return }
    plans++
    for (const w of weeksToRead(plan)) for (const d of w.days) {
      if (!d.exercises.some(e => !isMovementPrepRow(e))) continue
      rows.push(shapeOf(d, { key, group, ...meta, week: w.week_number }, profile))
    }
  }
  // (A) the grid, no injuries, 4 days (the quality grid's own profile and seed key shape).
  for (const equipment of ALL_EQUIPMENT) for (const duration of ALL_DURATIONS) for (const style of ALL_STYLES) for (const experience of ALL_EXPERIENCE) for (const goal of ALL_GOALS) {
    const combo = { equipment, injuries: [] as string[], duration, style, experience, goal, recovery: 'moderate' as const, conditioningPref: 'tolerate' as const }
    const key = ['shape', equipment, 'none', duration, style, experience, goal].join('|')
    read(buildProfile(combo), key, 'grid', { duration, experience, goal, style, equipment })
  }
  // (B) Ashley's approximations.
  for (const a of ashleyProfiles()) read(a.profile, a.key, `ashley:${a.label}`, { duration: a.profile.session_duration_preference!, experience: a.profile.training_experience!, goal: a.profile.fitness_goal!, style: a.profile.training_style!, equipment: a.profile.equipment_access! })

  const grid = rows.filter(r => r.group === 'grid')
  const gridGym = grid.filter(r => r.equipment === 'full_gym')
  const ash = rows.filter(r => r.group.startsWith('ashley'))
  const lines: string[] = []
  lines.push(`SESSION SHAPE — ${plans} plans generated (${crashes} crashed), ${rows.length} training days read (week 2-ish and block 2 week 1). ${(Date.now() - t0) / 1000 | 0}s`)
  lines.push(`  Denominators: grid ${grid.length} days from ${new Set(grid.map(r => r.key)).size} plans; full gym ${gridGym.length} days; Ashley ${ash.length} days from ${new Set(ash.map(r => r.key)).size} plans.`)
  lines.push(`  Minutes are the app's own model (session-duration.ts). "warm" = general + mobility + build-up sets + 2 min overhead + movement-prep rows; "w@90s" prices each build-up set at 90 s instead of the model's 75 s (auditor's assumption).`)
  lines.push('')
  lines.push(...table(gridGym, r => `${r.duration} · ${r.experience}`, 'FULL GYM, by session length x level'))
  lines.push('')
  lines.push(...table(gridGym, r => `${r.duration} · ${r.goal}`, 'FULL GYM, by session length x goal'))
  lines.push('')
  lines.push(...table(grid, r => `${r.equipment}`, 'ALL KIT, by equipment'))
  lines.push('')
  lines.push(...table(ash, r => r.group.replace('ashley:', ''), 'ASHLEY APPROXIMATIONS (every training day, both weeks read)'))
  lines.push('')
  lines.push(...setsPerExerciseTable(gridGym, r => `${r.duration} · ${r.experience}`, 'FULL GYM'))
  lines.push('')
  lines.push(...setsPerExerciseTable(ash, r => r.group.replace('ashley:', ''), 'ASHLEY'))
  lines.push('')
  // Accessory rows at 1-2 sets, by goal and level (Ashley's "2 sets on a machine").
  lines.push('---- ACCESSORY ROWS (not main lift, not core, not cardio) at 1-2 sets, FULL GYM')
  for (const k of ['duration', 'goal', 'experience', 'style'] as const) {
    const g = new Map<string, [number, number]>()
    for (const r of gridGym) { const v = g.get(r[k]) ?? [0, 0]; v[0] += r.accessoryOneOrTwoSetRows; v[1] += r.accessoryRows; g.set(r[k], v) }
    lines.push(`  by ${k}: ` + [...g].sort().map(([kk, [a, b]]) => `${kk} ${pct(a, b)} of ${b}`).join(' · '))
  }
  lines.push('')
  // Cool-down: what ends a session.
  const withOpt = gridGym.filter(r => r.optionalMin > 0)
  lines.push('---- WHAT ENDS A SESSION (FULL GYM grid days)')
  lines.push(`  days with an optional close-out on the end: ${pct(withOpt.length, gridGym.length)} (${withOpt.length} of ${gridGym.length}); kinds: ` + Object.entries(withOpt.reduce((m, r) => { m[r.optionalKind!] = (m[r.optionalKind!] ?? 0) + 1; return m }, {} as Record<string, number>)).map(([k, v]) => `${k} ${v}`).join(', '))
  lines.push(`  of which on a day that already met its time: n/a (the filler only fills a SHORT day: session-duration.ts / exercise-plan.ts applyDurationFiller)`)
  const cd = gridGym.filter(r => r.coolDownMin > 0)
  lines.push(`  days the app offers a cool-down (cool-down.ts, optional, inside the session's maximum): ${pct(cd.length, gridGym.length)}, median ${f1(q(cd.map(r => r.coolDownMin), 0.5))} min`)
  lines.push(`  days ending on post-session conditioning: ${pct(gridGym.filter(r => r.conditioningMin > 0).length, gridGym.length)}; days with nothing after the last working set: ${pct(gridGym.filter(r => r.optionalMin === 0 && r.conditioningMin === 0).length, gridGym.length)}`)
  const lastNames = new Map<string, number>()
  for (const r of gridGym) lastNames.set(r.lastRowName, (lastNames.get(r.lastRowName) ?? 0) + 1)
  lines.push('  most common last working row: ' + [...lastNames].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, c]) => `${n} ${c}`).join(' · '))
  lines.push('')
  lines.push('---- ASHLEY, EVERY DAY (week, focus: exercises | prep rows | sets | main sets | accessories (sets each) | ramp sets | warm-up min | work min | optional min | separate cardio min)')
  for (const r of ash.filter(r => r.group.endsWith('base'))) {
    lines.push(`  w${r.week} ${r.focus.padEnd(28).slice(0, 28)} ${r.exercises} ex | ${r.prepRows} prep | ${r.workingSets} sets | main ${r.mainSets} | acc ${r.accessoryRows} (${r.setsPerExercise.join(',')}) | ramp ${r.rampSetsPerMain.join('+') || 0} | warm ${f1(r.warmupMin + r.prepMin)} | work ${f1(r.workMin)} | opt ${f1(r.optionalMin)} | sep ${r.separateCardioMin}`)
  }
  console.log(lines.join('\n'))
  if (process.argv.includes('--json')) { mkdirSync('scratch-measure', { recursive: true }); writeFileSync('scratch-measure/session-shape.json', JSON.stringify(rows)) }
  // Detector proof: the counts must be non-zero somewhere, or the reader is broken rather than the plans clean.
  const proofs: [string, boolean][] = [
    ['some day has a build-up set', rows.some(r => r.rampSetsTotal > 0)],
    ['some day has a movement-prep row', rows.some(r => r.prepRows > 0)],
    ['some day has a main lift', rows.some(r => r.mainLifts > 0)],
    ['some day has optional filler', rows.some(r => r.optionalMin > 0)],
    ['some day has post-session conditioning', rows.some(r => r.conditioningMin > 0)],
  ]
  console.log('\n---- DETECTOR PROOFS (each must be true, or a zero above means a broken reader)')
  for (const [n, ok] of proofs) console.log(`  ${ok ? 'ok' : 'FAIL'}: ${n}`)
  if (proofs.some(p => !p[1]) || plans === 0) process.exit(1)
}
if (process.argv[1]?.endsWith('measure-session-shape.ts')) main()
