// ---------------------------------------------------------------------------
// MEASUREMENT (22 Dec 2026; docs/plans/weights-that-rise.md): DOES THE WEIGHT GO UP WHEN HE EARNED IT, AND NEVER FOR THE
// WRONG REASON? Changes nothing in the engine. Ten people train 15 weeks through the app's own road: generateMesocycle
// (seeded), the open-time sweeps, todaysCardWeights + liveRowExercise (the card), the box's own rule for a blank set, the
// set nudge, the effort answer, the testing week's anchors and the weeks-ahead forecast.
//
// THE LIFTER'S TRUTH: the app's strength standard for his level (8-10 at RPE 8), times how he compares with it, growing by
// sim:users' weekly gain. What he does with the card is his behaviour:
//   ticks   taps the tick on what the BOX holds while he can do it (types the real count when he cannot); no answer
//   honest  stops about 2 short of failure, never past the top by more than 2; answers honestly
//   beats   goes near failure, up to 3 past the top; no answer
//   weak    15% weaker than the plan thinks, honest       stalls  gains nothing, honest
//   strong  25% stronger, honest                          easy    25% stronger, says Too easy every time
//   misses  honest, misses week 6
//
//   npm run measure:weights-rise                       the table
//   npm run measure:weights-rise -- --people F-beg     only people whose label holds the text
//   ... -- --show "Lateral" --behaviour ticks          every session of the lifts whose name holds the text
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb, installMemoryStorage } from './sim-users/fake-db'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import { isExternallyLoaded, probeNextKg, prescribeLoad, categorize, getLoadIncrementKg, effectiveLoadingCeilingKg } from '../src/lib/load-prescription'
import { todaysCardWeights, liveRowExercise, withEasySteps } from '../src/lib/todays-card-weights'
import { progressionShape } from '../src/lib/progression-engine'
import { lifterContextOf } from '../src/lib/lifter-context'
import { sessionRaiseCeilingKg } from '../src/lib/outgrown'
import { layoffStatus } from '../src/lib/layoff'
import { getLastWorkingSessionDate, getLastSessionSets } from '../src/lib/set-log-store'
import { setNudgeFor, repRange } from '../src/lib/set-nudge'
import { blankWeightFor, carriedWeightFor, blankWorkingRepsFor } from '../src/lib/set-row'
import { EFFORT_RPE, PROBE_RPE, type LiftEffort } from '../src/lib/lift-effort'
import { applyCalibrationAnchors, sweepCalibrationWeek } from '../src/lib/calibration-anchor'
import { applyReforecast } from '../src/lib/reforecast'
import { rampTodayOf } from '../src/lib/ramp-today'
import { MAIN_LIFT_VARIATIONS } from '../src/lib/main-lift-variation'
import { setDevClockOverride, getAppNow } from '../src/lib/dev-clock'
import type { ExerciseSetLog, MesocycleWeek, UserProfile } from '../src/lib/types'
import { WEEKLY_GAIN } from './sim-users/truth'
import { liftKind, quiet } from './sim-users/sim'
import { SIM_START, addDays } from './sim-users/people'

type Behaviour = 'ticks' | 'honest' | 'beats' | 'weak' | 'stalls' | 'strong' | 'easy' | 'misses'
const STRENGTH: Record<Behaviour, number> = { ticks: 0, honest: 0, beats: 0.10, weak: -0.15, stalls: 0, strong: 0.25, easy: 0.25, misses: 0 }
interface Row {
  who: string; b: Behaviour; week: number; block: number; date: string; day: string; lift: string; main: boolean; calib: boolean; deload: boolean
  reps: string; printedReps: string; lo: number; hi: number; printed: number | null; card: number; kg: number[]; did: number[]; box: number[]; tapped: boolean[]
  effort: LiftEffort | null; note: string; e1: number; gap: number; find: boolean; layoff: string; first: boolean; atCeiling: boolean; stepKg: number
}
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const D3 = ['Monday', 'Wednesday', 'Friday'], D4 = ['Monday', 'Tuesday', 'Thursday', 'Friday']
const person = (id: string, o: object, days: string[]): UserProfile => ({ id, age: 32, gender: 'male', height_cm: 178, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy', preferred_time: 'morning',
  equipment_access: 'full_gym', injuries: [], health_conditions: [], training_style: 'hybrid', training_experience: 'intermediate', session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation',
  training_days: DAYS.map(d => ({ day: d, available: days.includes(d) })), weekly_schedule: {}, dietary_preferences: [], exercise_exclusions: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', start_preference: 'train', ...o } as unknown as UserProfile)
const DB_ONLY = { equipment_access: 'home_gym', kit_statements: [{ mode: 'only', items: ['dumbbells', 'bench'] }] }
const PEOPLE: { label: string; profile: UserProfile }[] = [
  { label: 'M-int-muscle-gym', profile: person('p1', {}, D4) },
  { label: 'F-int-muscle-gym', profile: person('p2', { gender: 'female', height_cm: 166, weight_kg: 64, age: 29 }, D4) },
  { label: 'M-nov-fatloss-gym', profile: person('p3', { training_experience: 'novice', fitness_goal: 'fat_loss', weight_kg: 95, age: 41 }, D3) },
  { label: 'F-nov-fatloss-gym', profile: person('p4', { gender: 'female', height_cm: 164, weight_kg: 74, age: 37, training_experience: 'novice', fitness_goal: 'fat_loss' }, D3) },
  { label: 'M-adv-fatloss-gym', profile: person('p5', { training_experience: 'advanced', fitness_goal: 'fat_loss', weight_kg: 84, age: 36 }, D4) },
  { label: 'M-nov-functional-DB', profile: person('p6', { training_experience: 'novice', fitness_goal: 'functional', training_style: 'functional', max_dumbbell_kg: 32, ...DB_ONLY }, D3) },
  { label: 'F-int-muscle-DB', profile: person('p7', { gender: 'female', height_cm: 168, weight_kg: 66, max_dumbbell_kg: 24, ...DB_ONLY }, D4) },
  { label: 'F-beg-fatloss-gym', profile: person('p8', { gender: 'female', height_cm: 165, weight_kg: 78, age: 45, training_experience: 'beginner', fitness_goal: 'fat_loss' }, D3) },
  { label: 'M-int-functional-gym', profile: person('p9', { fitness_goal: 'functional', training_style: 'functional', weight_kg: 78, age: 27 }, D4) },
  { label: 'F-adv-functional-gym', profile: person('p10', { gender: 'female', height_cm: 170, weight_kg: 68, age: 31, training_experience: 'advanced', fitness_goal: 'functional' }, D4) },
]

async function simulate(label: string, profile: UserProfile, b: Behaviour, weeks: number, db: FakeDb): Promise<Row[]> {
  db.reset(); installMemoryStorage(); localStorage.clear()
  const pid = profile.id!
  setDevClockOverride(pid, SIM_START)
  setRandomSource(seededRngFromKey(`probe|${label}`))
  let plan: MesocycleWeek[]
  try { plan = await quiet(() => generateMesocycle(profile)) } finally { resetRandomSource() }
  const created = `${SIM_START}T12:00:00`
  const gain = b === 'stalls' ? 0 : WEEKLY_GAIN[(profile.training_experience ?? 'intermediate') as keyof typeof WEEKLY_GAIN]
  const truth = new Map<string, number>()
  let trainedWeeks = 0, minute = 0
  const trueMax = (name: string): number | null => {
    if (!truth.has(name)) {
      const kg = prescribeLoad(getExerciseEntry(name)!, profile, { targetRpeLabel: 'RPE 8', isFirstBlock: false, sets: 3, repRangeLabel: '8-10' }).starting_weight_kg
      if (kg == null) return null
      truth.set(name, kg * (1 + 12 / 30) * (1 + STRENGTH[b]) * Math.pow(1 + gain, trainedWeeks))
    }
    return truth.get(name)!
  }
  const out: Row[] = []
  const seen = new Set<string>()
  for (let w = 1; w <= Math.min(weeks, plan.length); w++) {
    if (b === 'misses' && w === 6) continue
    let trained = false
    for (let k = 0; k < 7; k++) {
      const date = addDays(SIM_START, (w - 1) * 7 + k)
      setDevClockOverride(pid, date)
      if (!plan.find(x => x.week_number === w)!.days.find(d => d.day === DAYS[k])?.exercises.length) continue
      await quiet(() => sweepCalibrationWeek({ profileId: pid, profile, rampBaseProfile: profile, current: () => plan, planCreatedAt: created, today: date, adopt: n => { plan = n } }))
      const before = await quiet(() => applyReforecast({ profileId: pid, profile, current: () => plan, planCreatedAt: created, today: date, todayFinished: false, now: getAppNow(pid) }))
      if (before && 'next' in before) plan = before.next
      const wk = plan.find(x => x.week_number === w)!
      const day = wk.days.find(d => d.day === DAYS[k])!
      const layoff = layoffStatus(await getLastWorkingSessionDate(pid, date), date)
      const card = await quiet(() => todaysCardWeights({ profileId: pid, today: date, liveWeek: w, workout: day, liveWeekPlan: wk.days, mesocycle: plan, planCreatedAt: created, currentWeek: wk, profile, layoff }))
      const ramp = rampTodayOf(card.rampEased, true, profile, true)
      const sid = `${pid}|${date}`
      let opened = false
      for (const ex of day.exercises) {
        const entry = getExerciseEntry(ex.name)
        if (!entry || liftKind(ex, entry) !== 'loaded' || !isExternallyLoaded(entry)) continue
        const e1 = trueMax(ex.name)
        if (e1 == null) continue
        const note = card.notes[ex.name]
        let loads = card.loads
        if (note?.easyAsk && b !== 'ticks') {
          const a = note.easyAsk
          loads = withEasySteps(loads, card.notes, { [ex.name]: 30 * (e1 / a.largeKg - 1) - 2 >= repRange(ex.reps)![0] ? a.largeKg : a.smallKg })
        }
        const { rowEx } = liveRowExercise(ex, { progressedLoads: loads, progressedAddedLoads: card.added, layoff, profile, notes: card.notes, ramp })
        const range = repRange(rowEx.reps), cardKg = rowEx.suggested_load_kg
        if (!range || cardKg == null) continue
        const [lo, hi] = range
        const perSet = (rowEx.per_set_load ?? []).map(s => s.load_kg ?? null)
        const last = await getLastSessionSets(pid, getExerciseId(ex.name), date)
        const logged: ExerciseSetLog[] = [], box: number[] = [], tapped: boolean[] = []
        const probe = !!wk.isCalibrationWeek
        let probeSaid: LiftEffort | null = null
        for (let s = 0; s < (rowEx.sets ?? 3); s++) {
          const nudge = s > 0 && !wk.is_deload && !probe && layoff.band === 'none'
            ? setNudgeFor({ setNumber: s + 1, loggedWorkingSets: logged, prescribedReps: rowEx.reps, perSetLoadKg: perSet, entry, profile, enabled: true, sessionStartKg: perSet[0] ?? cardKg }) : null
          const ghost = last.find(x => x.set_number === s + 1)
          const blank = blankWeightFor({ carry: carriedWeightFor(s + 1, logged, perSet), noCarry: probe && s > 0, planKg: probe && s > 0 ? null : perSet[s] ?? cardKg, lastTimeKg: ghost ? Number(ghost.weight_kg) : null, fallback: '' })
          let kg = nudge ? nudge.kg : Number(blank.text), typedKg: number | null = null
          if (probe && s > 0) { // the testing week asks how each set felt
            const p = logged[s - 1], left = 30 * (e1 / p.weight_kg - 1) - 0.5 * (s - 1) - p.reps_completed
            const feel: LiftEffort = left >= 5 ? 'easy' : left >= 2.5 ? 'right' : 'hard'
            p.rpe = PROBE_RPE[feel]; probeSaid ??= feel
            kg = typedKg = probeNextKg(p.weight_kg, feel, entry, profile, { reps: p.reps_completed, range }, false)
          }
          // WHAT THE EMPTY BOX HOLDS, by the row's own rule (set-row.ts), never the range's top by assumption.
          const boxed = Number(blankWorkingRepsFor({ setNumber: s + 1, blank, nudged: !!nudge, typedKg, loggedWorkingSets: logged, lastTimeReps: ghost ? Number(ghost.reps_completed) : null, prescribedReps: rowEx.reps }))
          const can = Math.max(1, Math.floor(30 * (e1 / kg - 1) - 0.5 * s))
          const spare = Math.max(1, Math.floor(30 * (e1 / kg - 1) - 0.5 * s - 1.5))
          const reps = b === 'ticks' ? Math.min(boxed, can) : b === 'beats' ? Math.min(hi + 3, can) : b === 'easy' ? Math.min(hi, can) : Math.min(hi + 2, spare)
          box.push(boxed); tapped.push(b === 'ticks' && boxed <= can)
          logged.push({ user_id: pid, date, exercise_name: ex.name, exercise_id: getExerciseId(ex.name), set_number: s + 1, weight_kg: kg, reps_completed: reps, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', rpe: null, added_load_kg: null, completed_at: `${date}T18:${String(minute++ % 60).padStart(2, '0')}:00Z` } as ExerciseSetLog)
        }
        const end = logged[logged.length - 1]
        const left = 30 * (e1 / end.weight_kg - 1) - 0.5 * (logged.length - 1) - end.reps_completed
        const effort: LiftEffort | null = b === 'ticks' || b === 'beats' ? null : b === 'easy' ? 'easy' : left <= 0.7 || end.reps_completed < lo ? 'hard' : left >= 4 ? 'easy' : 'right'
        if (!probe && !wk.is_deload && effort) end.rpe = EFFORT_RPE[effort]
        if (!opened) { db.table('workout_sessions').push({ id: sid, profile_id: pid, date, week_number: w, day: DAYS[k] }); opened = true }
        for (const l of logged) db.table('exercise_set_logs').push({ session_id: sid, ...l, week_number: w, day: DAYS[k] })
        const cat = categorize(entry)
        out.push({ who: label, b, week: w, block: wk.block_number ?? 1, date, day: DAYS[k], lift: ex.name, main: ex.tier === 'tier_1_primary', calib: probe, deload: !!wk.is_deload,
          reps: rowEx.reps, printedReps: ex.reps, lo, hi, printed: ex.suggested_load_kg ?? null, card: cardKg, kg: logged.map(l => l.weight_kg), did: logged.map(l => l.reps_completed), box, tapped,
          effort: probe ? probeSaid : wk.is_deload ? null : effort, note: note?.note ?? '', e1, gap: cardKg / (e1 / (1 + (hi + 2) / 30)), find: !!note?.findWeight, layoff: layoff.band, first: !seen.has(ex.name),
          atCeiling: cardKg + 0.01 >= effectiveLoadingCeilingKg(entry, cat, profile), stepKg: getLoadIncrementKg(entry, cat, cardKg) })
        seen.add(ex.name)
      }
      if (!opened) continue
      trained = true
      plan = (await quiet(() => applyCalibrationAnchors({ profileId: pid, profile, mesocycle: plan, planCreatedAt: created, sessionDate: date, dayName: DAYS[k], day: { liftEased: ramp.liftEased, adaptationsKnown: true } }))).next
      const after = await quiet(() => applyReforecast({ profileId: pid, profile, current: () => plan, planCreatedAt: created, today: date, todayFinished: true, now: getAppNow(pid) }))
      if (after && 'next' in after) plan = after.next
    }
    if (trained) { trainedWeeks++; for (const [n, v] of truth) truth.set(n, v * (1 + gain)) }
  }
  return out
}

const daysApart = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : NaN }
const pct = (a: number, n: number) => `${a}/${n} (${n ? Math.round((100 * a) / n) : 0}%)`
const byLift = (rows: Row[]) => { const m = new Map<string, Row[]>(); for (const r of rows) { const k = `${r.who}|${r.b}|${r.lift}`; if (!m.has(k)) m.set(k, []); m.get(k)!.push(r) } return m }
const loading = (rs: Row[]) => rs.filter(r => !r.deload && !r.calib)
const classOf = (r: Row) => { const e = getExerciseEntry(r.lift)!; const low = ['hip_hinge', 'knee_dominant', 'single_leg'].includes(e.movement_pattern); return r.main ? (low ? 'main lower' : 'main upper') : /compound/.test(e.mechanics_tier) ? 'other compound' : 'isolation' }
/** The number a card promised, and only a promise about the weight. */
export const promisedReps = (note: string): number | null => { const m = /(\d+) on every set(?:, then up| moves the weight up)/.exec(note); return m ? Number(m[1]) : null }
const line = (r: Row) => `  w${String(r.week).padStart(2)}${r.calib ? 'T' : r.deload ? 'D' : ' '} ${r.day.slice(0, 3)} row ${r.reps.padEnd(6)} plan ${String(r.printed).padStart(5)}x${r.printedReps.padEnd(6)} card ${String(r.card).padStart(5)} | ${r.kg.join('/')} x ${r.did.join('/')} box ${r.box.join('/')} ${r.effort ?? '-'} | gap ${r.gap.toFixed(2)} | ${r.note}`

async function main() {
  const db = new FakeDb(); setSupabaseClient(db.client() as never)
  console.warn = () => {}; console.debug = () => {}
  const arg = (f: string) => { const i = process.argv.indexOf(f); return i >= 0 ? process.argv[i + 1] : null }
  const people = PEOPLE.filter(p => !arg('--people') || p.label.includes(arg('--people')!))
  const all: Behaviour[] = ['ticks', 'honest', 'beats', 'weak', 'stalls', 'strong', 'easy', 'misses']
  const behaviours = arg('--behaviour') ? [arg('--behaviour') as Behaviour] : all
  const rows: Row[] = []
  for (const p of people) for (const b of behaviours) rows.push(...await simulate(p.label, p.profile, b, 15, db))
  const show = arg('--show')
  if (show) { for (const [k, rs] of byLift(rows)) if (rs[0].lift.includes(show)) { console.log(k); for (const r of rs) console.log(line(r)) } return }

  console.log(`WEIGHTS THAT RISE — ${people.length} people x ${behaviours.length} behaviours, 15 weeks, ${rows.length} lift-sessions`)
  console.log('\nPROMISES: the card named a number, every set reached it (never answered Too hard); did the next loading session go up?')
  const lifts = byLift(rows)
  let above: string[] = []
  for (const b of behaviours) {
    const mine = [...lifts.values()].filter(rs => rs[0].b === b)
    const c = { inBlock: [0, 0], deload: [0, 0], away: [0, 0], broken: [] as string[] }
    let never = 0, multi = 0, under = 0, cutAfterTap = 0, tappedSessions = 0, short = 0, light = 0, heavy = 0, load = 0, moves = 0, over = 0, ceilingDrop = 0, ceilingPairs = 0, held = 0, away = 0
    for (const rs of mine) {
      const ld = loading(rs)
      ld.forEach((r, i) => {
        load++
        if (r.did.some(x => x < r.lo)) short++
        if (r.gap < 0.85) light++
        if (30 * (r.e1 / r.card - 1) < r.lo - 2) heavy++
        const n = ld[i + 1]
        if (r.tapped.every(Boolean) && b === 'ticks') { tappedSessions++; if (r.box.some(x => x < r.lo)) under++; if (r.kg.some((kg, s) => s > 0 && kg < r.kg[s - 1])) cutAfterTap++ }
        if (n) {
          const p = promisedReps(r.note)
          // THE NUMBER THAT MOVES AWAY: the same weight next time, and a higher number named for it.
          const q = promisedReps(n.note)
          if (p != null && q != null && Math.abs(n.card - r.card) < 0.01) { held++; if (q > p) away++ }
          if (p != null && r.did.every(x => x >= p) && r.effort !== 'hard' && !r.atCeiling) {
            const slot = daysApart(r.date, n.date) > 20 ? c.away : n.block === r.block ? c.inBlock : c.deload
            slot[0]++
            if (n.card > r.card + 0.01) slot[1]++
            else c.broken.push(`${r.who} ${r.lift} w${r.week} ${r.card}kg "${p}" did ${r.did.join('/')} -> w${n.week} ${n.card}kg x${n.reps}: ${n.note}`)
          }
          // ONE SESSION'S MOVE: the card against the heaviest he did last time for the bottom of the range, or within two reps
          // of it (a top set one rep short is the weight he is on; a single at 80 is not).
          const good = r.kg.filter((_, s) => r.did[s] >= r.lo - 2)
          const base = Math.max(...(good.length ? good : r.kg))
          if (n.card > base + 0.01 && !n.first && !n.find) {
            moves++
            const entry = getExerciseEntry(r.lift)!
            const cap = sessionRaiseCeilingKg(base, getLoadIncrementKg(entry, categorize(entry), base), progressionShape(r.lift, lifterContextOf(people.find(p2 => p2.label === r.who)!.profile) ?? {}))
            if (n.card > cap + 0.01) { over++; above.push(`${r.who}/${b} ${r.lift} w${r.week} ${base}kg -> w${n.week} ${n.card}kg (cap ${cap}): ${n.note}`) }
          }
          if (r.atCeiling && n.atCeiling && n.card >= r.card) { ceilingPairs++; if (n.hi < r.hi) ceilingDrop++ }
        }
      })
      if (!rs[0].main && ld.length >= 4) { multi++; if (Math.max(...ld.map(r => r.card)) <= ld[0].card + 0.01 && !ld[0].atCeiling) { never++; if (process.argv.includes('--never')) console.log(`      never rose: ${rs[0].who}/${b} ${rs[0].lift} ${ld.map(r => `w${r.week}:${r.card}x${r.reps}[${r.did.join('/')}]${r.gap.toFixed(2)}`).join(' ')}`) } }
    }
    console.log(`  ${b.padEnd(7)} in the block ${pct(c.inBlock[1], c.inBlock[0])}, over a deload or a missed week ${pct(c.deload[1], c.deload[0])}, after 3+ weeks off the lift ${pct(c.away[1], c.away[0])} | the number rose while the weight held ${pct(away, held)} | accessories (4+ loading sessions) that never rose ${pct(never, multi)} | sessions short of the card's range ${pct(short, load)} | over 15% light ${pct(light, load)} | 2+ reps under the range even fresh ${pct(heavy, load)} | moves up ${moves}, above the cap ${over} | at the kit's ceiling, reps fell ${pct(ceilingDrop, ceilingPairs)}${b === 'ticks' ? ` | tapped as offered ${tappedSessions}: box under the range ${under}, weight cut after a tap ${cutAfterTap}` : ''}`)
    if (process.argv.includes('--broken')) console.log(c.broken.slice(0, 12).map(x => `      ${x}`).join('\n'))
  }
  if (above.length) { console.log(`\nMOVES ABOVE THE CAP (${above.length}; first 15)`); console.log(above.slice(0, 15).map(x => `  ${x}`).join('\n')) }

  console.log('\nRATE: the card, first loading session to last (6+ weeks apart), said at the top of its range with 2 left. kg and % a month (median), against his own true gain.')
  for (const b of behaviours) for (const cls of ['main lower', 'main upper', 'other compound', 'isolation']) {
    const p: number[] = [], kg: number[] = [], tr: number[] = [], end: number[] = []
    for (const rs of [...lifts.values()].filter(x => x[0].b === b && classOf(x[0]) === cls)) {
      const ld = loading(rs); const f = ld[0], l = ld[ld.length - 1]
      if (!f || l.week - f.week < 6) continue
      const mo = (l.week - f.week) / 4.345, max = (r: Row) => r.card * (1 + (r.hi + 2) / 30)
      p.push(100 * (Math.pow(max(l) / max(f), 1 / mo) - 1)); kg.push((l.card - f.card) / mo); tr.push(100 * (Math.pow(l.e1 / f.e1, 1 / mo) - 1)); end.push(l.gap)
    }
    console.log(`  ${b.padEnd(7)} ${cls.padEnd(15)} n${String(p.length).padStart(3)}  ${med(kg).toFixed(1)} kg/mo  ${med(p).toFixed(1)}%/mo (true ${med(tr).toFixed(1)}%)  card at the end / what he can lift ${med(end).toFixed(2)}`)
  }
  console.log('\nA MAIN LIFT HANDED TO ITS CLOSE VARIATION: the variation\'s first card / what he can lift')
  const first: number[] = [], where: string[] = []
  for (const rs of lifts.values()) {
    const r = rs[0]
    if (r.block < 2 || !r.main) continue
    const sister = (MAIN_LIFT_VARIATIONS[r.lift] ?? []).flatMap(v => loading(lifts.get(`${r.who}|${r.b}|${v}`) ?? []).filter(x => x.date < r.date)).pop()
    if (!sister) continue
    first.push(r.gap); where.push(`${r.who}/${r.b}: ${sister.lift} ${sister.kg.join('/')}x${sister.did.join('/')} (${sister.gap.toFixed(2)}) -> ${r.lift} card ${r.card} x${r.reps}, plan ${r.printed} (${r.gap.toFixed(2)})`)
  }
  console.log(`  n${first.length} median ${med(first).toFixed(2)}, over 1.00: ${first.filter(x => x > 1).length}`)
  if (process.argv.includes('--broken')) console.log(where.slice(0, 20).map(x => `  ${x}`).join('\n'))
  const proofs: [string, boolean][] = [['some card moved up', rows.some(r => !r.first && r.card > 0)], ['some promise was made', rows.some(r => promisedReps(r.note) != null)], ['some set fell short', rows.some(r => r.did.some(x => x < r.lo))]]
  for (const [n, ok] of proofs) console.log(`  ${ok ? 'ok' : 'FAIL'}: detector: ${n}`)
  if (proofs.some(p => !p[1])) process.exit(1)
}
if (process.argv[1]?.endsWith('measure-weights-rise.ts')) void main()
