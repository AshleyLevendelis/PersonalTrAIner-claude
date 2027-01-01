// ---------------------------------------------------------------------------
// A REBUILD CARRIES IDENTITY, NEVER PRESCRIPTION (the lead's ruling K1, 11 Dec 2026; keep-his-lifts.ts). The keep pass
// put his whole old row back when a day's shape had not changed, and the road carried his earned weights on every
// cause: that undid the ceiling re-price, the pregnancy weight hold, the health condition's effort cap, a knee's
// lighter start and a corrected known lift. Now:
//   1. the rule, one case each: a deload, a testing week, a health condition, pregnancy, a flagged joint, a ceiling
//   2. a days change and a session-length change carry his earned weights (and never where a rule applies)
//   3. every other cause takes the fresh weights: the result is the rebuild of the plan WITHOUT his raised weights,
//      weight for weight, so neither the carry nor a restored row can hide
//   4. a same-session day on a load road gets the fresh rows (the restore is gone there)
//   5. wiring: which causes carry
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { rebuildFromCurrentWeek, rebuildKeepFor, rebuildLoadCarries, type PlanInvalidation } from '../src/lib/plan-invalidation'
import { buildDayGuard, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { isMainLiftSlot } from '../src/lib/mesocycle-edit'
import { loadRuleApplies, earnedMainKg } from '../src/lib/keep-his-lifts'
import { getExerciseEntry } from '../src/lib/exercise-db'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}
const quiet = console.log, loud = console.warn, err = console.error
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; console.error = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud; console.error = err } }
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sam = {
  id: 'p-identity', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  preferred_time: 'evening', bmr: 1800, tdee: 2600, equipment_access: 'full_gym', injuries: [],
  training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation', skip_calibration_week: true,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile

const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString()
const TODAY = '2026-11-23'
const LIVE = 2
const RAISE = 20

/** Every loaded row ahead, as "week|day|index|name" -> kg. */
const weights = (weeks: MesocycleWeek[]) => {
  const out = new Map<string, number>()
  for (const w of weeks) if (w.week_number >= LIVE) for (const d of w.days) d.exercises.forEach((e, i) => { if (e.suggested_load_kg != null) out.set(`${w.week_number}|${d.day}|${i}|${e.name}`, e.suggested_load_kg) })
  return out
}
const sameWeights = (a: Map<string, number>, b: Map<string, number>) => {
  const diffs: string[] = []
  for (const [k, v] of a) if (Math.abs((b.get(k) ?? -1) - v) > 0.01) diffs.push(`${k}: ${v} vs ${b.get(k)}`)
  for (const k of b.keys()) if (!a.has(k)) diffs.push(`${k}: missing`)
  return diffs
}

async function main() {
  console.log('1. The rule, one case each')
  {
    const w = { week_number: 3, block_number: 1, week_in_block: 3, days: [] } as unknown as MesocycleWeek
    const lift = 'Barbell Bench Press'
    check('the fixture binds: the lift is in the catalogue', !!getExerciseEntry(lift))
    check('a clean week, no rule: his weight may carry', !loadRuleApplies(w, sam, lift, 80))
    check('a deload week: no', loadRuleApplies({ ...w, is_deload: true }, sam, lift, 80))
    check('a testing week: no', loadRuleApplies({ ...w, isCalibrationWeek: true }, sam, lift, 80))
    check('a health condition: no', loadRuleApplies(w, { ...sam, health_conditions: ['high_blood_pressure'] } as UserProfile, lift, 80))
    check('pregnant: no', loadRuleApplies(w, { ...sam, health_conditions: ['pregnancy'] } as UserProfile, lift, 80))
    const knee = { ...sam, injuries: ['knees'] } as UserProfile
    check('a lift loading a flagged joint: no', loadRuleApplies(w, knee, 'Leg Press', 150))
    check('...and the same profile\'s upper-body lift may carry', !loadRuleApplies(w, knee, lift, 80))
    const db = { ...sam, equipment_access: 'home_gym', max_dumbbell_kg: 20 } as unknown as UserProfile
    check('a stated ceiling that would clamp it: no', loadRuleApplies(w, db, 'Dumbbell Bench Press', 30))
    check('...under the ceiling: yes', !loadRuleApplies(w, db, 'Dumbbell Bench Press', 16))
  }

  setRandomSource(seededRngFromKey('keep-identity'))
  const plan: MesocycleWeek[] = await silently(() => generateMesocycle(sam))
  resetRandomSource()
  const cal: PlanCalendar = { planCreatedAt: CREATED, today: TODAY, moves: [] }
  const ctx = (p: MesocycleWeek[]): PlanEditContext => ({
    isProtected: buildDayGuard(p, { ...cal, loggedDates: [], closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null,
  })
  // HIS EARNED WEIGHTS: every loaded lift ahead raised by 20 kg, as a run of beat-target offers would leave them.
  const earned = plan.map(w => w.week_number < LIVE || w.is_deload ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => e.suggested_load_kg != null && e.suggested_load_kg > 0 ? { ...e, suggested_load_kg: e.suggested_load_kg + RAISE } : e) })) })
  // (mayRaise: this gate is about what of HIS comes along. That the plain rebuild may not raise a lift either is test:remark-safety's.)
  const rebuild = async (base: MesocycleWeek[], p: UserProfile, cause: PlanInvalidation) => {
    const r = await silently(() => rebuildFromCurrentWeek(p, [], base, LIVE, ctx(base), { seedKey: 'identity', ...rebuildKeepFor(p, cause), mayRaise: true }))
    if (!r.ok || !r.mesocycle) throw new Error(r.error ?? 'rebuild failed')
    return r.mesocycle
  }
  const cause = (field: string) => ({ field, title: '', description: '' }) as unknown as PlanInvalidation

  console.log('\n2. A days change and a length change carry his earned weights')
  for (const [label, p, field] of [
    ['days (Friday to Saturday)', { ...sam, training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Saturday'].includes(d) })) }, 'training_days'],
    ['session length (45-60 to 60-90)', { ...sam, session_duration_preference: '60-90' }, 'session_duration_preference'],
  ] as const) {
    const prof = p as unknown as UserProfile
    const withEarned = await rebuild(earned, prof, cause(field))
    const without = await rebuild(plan, prof, cause(field))
    const mains = [...weights(withEarned)].filter(([k]) => { const [wk, day, i] = k.split('|'); const e = withEarned.find(w => w.week_number === Number(wk))?.days.find(d => d.day === day)?.exercises[Number(i)]; return !!e && isMainLiftSlot(e) && !withEarned.find(w => w.week_number === Number(wk))?.is_deload })
    const higher = mains.filter(([k, v]) => v > (weights(without).get(k) ?? Infinity) + 0.01)
    check(`${label}: main lifts ahead come back heavier than the plain rebuild (his earned weight)`, mains.length > 0 && higher.length >= Math.ceil(mains.length * 0.8), { mains: mains.length, higher: higher.length })
    const healthy = await rebuild(earned, { ...prof, health_conditions: ['high_blood_pressure'] } as UserProfile, cause(field))
    const healthyPlain = await rebuild(plan, { ...prof, health_conditions: ['high_blood_pressure'] } as UserProfile, cause(field))
    const diffs = sameWeights(weights(healthyPlain), weights(healthy))
    check(`${label} with a health condition: no earned weight carries (weight for weight the plain rebuild)`, diffs.length === 0, diffs.slice(0, 5))
  }

  console.log('\n3. Every cause about load takes the fresh weights')
  const knees = { ...sam, injuries: ['knees'] } as UserProfile
  const pregnant = { ...sam, gender: 'female', health_conditions: ['pregnancy'], due_date: '2027-01-20' } as unknown as UserProfile
  const known = { ...sam, known_squat_kg: 60 } as unknown as UserProfile
  const hbp = { ...sam, health_conditions: ['high_blood_pressure'] } as UserProfile
  for (const [label, p, field] of [
    ['the due date', pregnant, 'due_date'],
    ['a corrected known lift', known, 'known_squat_kg'],
    ['a health condition', hbp, 'health_conditions'],
    ['equipment', { ...sam, equipment_access: 'home_gym' } as UserProfile, 'equipment_access'],
  ] as const) {
    const withEarned = await rebuild(earned, p, cause(field))
    const without = await rebuild(plan, p, cause(field))
    const diffs = sameWeights(weights(without), weights(withEarned))
    check(`${label}: weight for weight the rebuild of the plan without his raised weights`, diffs.length === 0 && weights(without).size > 0, { diffs: diffs.slice(0, 5), rows: weights(without).size })
  }

  console.log('\n3b. Widened (the lead, the same day): goal, style and injury carry, never for a lift on the joint')
  {
    // AN INJURY: his earned weight carries for every lift that does not load the knee; a lift that loads it takes the
    // fresh (lighter-start) weight, weight for weight the plain rebuild.
    const withEarned = await rebuild(earned, knees, cause('injuries'))
    const without = await rebuild(plan, knees, cause('injuries'))
    const flagged = (k: string) => { const name = k.split('|')[3]; return (getExerciseEntry(name)?.loads_joints ?? []).includes('knee') }
    const kneeRows = [...weights(withEarned)].filter(([k]) => flagged(k))
    const kneeDiffs = kneeRows.filter(([k, v]) => Math.abs((weights(without).get(k) ?? -1) - v) > 0.01)
    check('knees: every lift that loads the knee has the fresh weight, not his earned one', kneeRows.length > 0 && kneeDiffs.length === 0, { rows: kneeRows.length, diffs: kneeDiffs.slice(0, 4) })
    const others = [...weights(withEarned)].filter(([k]) => !flagged(k)).filter(([k, v]) => v > (weights(without).get(k) ?? Infinity) + 0.01)
    check('...and other lifts come back heavier (his earned weight carries)', others.length > 0, others.length)
    // A GOAL CHANGE: re-picked, and where his lift stays, his weight comes too, converted to the new reps.
    const goal = { ...sam, fitness_goal: 'functional' } as UserProfile
    const goalEarned = await rebuild(earned, goal, cause('fitness_goal'))
    const goalPlain = await rebuild(plan, goal, cause('fitness_goal'))
    const heavier = [...weights(goalEarned)].filter(([k, v]) => v > (weights(goalPlain).get(k) ?? Infinity) + 0.01)
    check('a goal change: lifts it keeps come back heavier than the plain rebuild', heavier.length > 0, heavier.length)
    // The earned row at the same place, converted to the new row's reps through the estimated max: the most it may be.
    const row = (weeks: MesocycleWeek[], k: string) => { const [wk, day, i] = k.split('|'); return weeks.find(w => w.week_number === Number(wk))?.days.find(d => d.day === day)?.exercises[Number(i)] }
    // The road carries a lift's heaviest earned row of that week by NAME (carryHerChoices), so the cap is that row,
    // converted to the new reps.
    const capOf = (k: string): number | null => {
      const [wk, , , name] = k.split('|')
      const now = row(goalEarned, k)
      const rows = (earned.find(w => w.week_number === Number(wk))?.days ?? []).flatMap(d => d.exercises).filter(e => e.name === name && e.suggested_load_kg != null)
      const caps = rows.map(e => (now ? earnedMainKg(e, now.reps) : null)).filter((x): x is number => x != null)
      return caps.length > 0 ? Math.max(...caps) : null
    }
    const over = heavier.filter(([k, v]) => { const cap = capOf(k); return cap == null || v > cap + 2.5 })
    check('...never heavier than his earned weight converted to the new reps', over.length === 0, over.slice(0, 4).map(([k, v]) => [k, v, capOf(k)]))
  }

  console.log('\n4. A same-session day on a load road gets the fresh rows')
  {
    // The same profile, a cause about load: every day ahead is the same session, so the old code put his rows back.
    const withEarned = await rebuild(earned, sam, cause('known_bench_kg'))
    const raisedBack = [...weights(withEarned)].filter(([k, v]) => Math.abs((weights(earned).get(k) ?? -1) - v) < 0.01 && Math.abs((weights(plan).get(k) ?? -1) - v) > 0.01)
    check('no row ahead holds his raised weight', raisedBack.length === 0, raisedBack.slice(0, 5))
    const plain = await rebuild(plan, sam, cause('known_bench_kg'))
    check('...the contrast: the plain rebuild has loaded rows to compare', weights(plain).size > 10, weights(plain).size)
  }

  console.log('\n5. Which causes carry')
  {
    check('days, length, goal, style, experience and injury carry; no cause about load does', (['training_days', 'session_duration_preference', 'fitness_goal', 'training_style', 'training_experience', 'injuries'] as const).every(f => rebuildLoadCarries(f))
      && (['equipment_access', 'due_date', 'health_conditions', 'known_squat_kg', 'known_bench_kg', 'recovery_capacity', 'cardio_days_per_week', 'running_goal'] as const).every(f => !rebuildLoadCarries(f)) && !rebuildLoadCarries(null))
    const exec = strip(readFileSync('src/lib/pending-action-executor.ts', 'utf8'))
    const fn = (name: string) => exec.slice(exec.indexOf(`export async function ${name}(`), exec.indexOf('export async function', exec.indexOf(`export async function ${name}(`) + 10))
    check('the coach\'s days, length, style and goal confirms carry; its other rebuilds do not', /loadCarries: rebuildLoadCarries\('training_days'\)/.test(fn('executeScheduleChange')) && /loadCarries: rebuildLoadCarries\('session_duration_preference'\)/.test(fn('executeSessionLength'))
      && /loadCarries: rebuildLoadCarries\('training_style'\)/.test(fn('executeStyleChange')) && /loadCarries: rebuildLoadCarries\('fitness_goal'\)/.test(fn('executeGoalChange'))
      && ['executeRunningGoal', 'executeCardioDays', 'executeConcurrentActivity', 'executeSecondSportVolume'].every(n => !/loadCarries/.test(fn(n))))
    const upd = strip(readFileSync('src/lib/plan-update.ts', 'utf8'))
    check('the plan update carries', /keep: false, loadCarries: true\b/.test(upd) && /const keeping = \{[^}]*loadCarries: true \}/.test(upd) && /keepAfterRebuild\(plan, next, keeping\)/.test(upd) && /keepHisLifts\(plan, next, regenerated, keeping\)/.test(upd))
    check('the coach\'s injury rebuild carries (the joint rule holds back what loads it)', /keepAfterRebuild\(mesocycle, fresh, \{[\s\S]{0,300}?loadCarries: true \}\)/.test(strip(readFileSync('src/lib/plan-adaptations.ts', 'utf8'))))
    for (const f of ['src/lib/kit-change.ts', 'src/lib/ceiling-reconcile.ts']) {
      check(`${f.split('/').pop()}: its keep step takes the fresh weights`, /keepAfterRebuild\(mesocycle, fresh, \{[\s\S]{0,300}?loadCarries: false \}\)/.test(strip(readFileSync(f, 'utf8'))))
    }
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} failure(s)`); process.exit(1) }
  console.log('All passed.')
}

main().catch(e => { console.error(e); process.exit(1) })
