// ---------------------------------------------------------------------------
// A PLAN MADE BEFORE THE WAVE KEEPS ITS LIFTS THROUGH A REBUILD (25 Dec 2026, the third review of plans-to-nine wave 1). Every
// person with a plan is offered "Update my plan", and any rebuild that keeps his lifts matched a main lift only to a fresh
// slot of the main tier. For a woman of 46 kg or less the fresh main slot holds a held squat (in_main_place, a lower tier),
// so her bar squat and deadlift matched nothing and a lunge took their place: six squat sets a week to none.
// Held on FROZEN plans from the tree before the wave (old-plans/plans.json, made once by old-plans/make.ts).
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rebuildFromCurrentWeek } from '../src/lib/plan-invalidation'
import { makePlanUpdateController } from '../src/lib/plan-update'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import type { MesocycleWeek } from '../src/lib/types'
import { OLD_PEOPLE } from './old-plans/people'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? `  ${JSON.stringify(detail).slice(0, 700)}` : ''}`) } }
const START = '2026-09-07T08:00:00.000Z', dateOf = (week: number) => new Date(Date.parse(START) + (week - 1) * 7 * 864e5).toISOString().slice(0, 10)
const raw = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'old-plans/plans.json'), 'utf8')) as Record<string, any[]>
const planOf = (id: string) => raw[id].map(w => ({ week_number: w.n, block_number: w.b, week_in_block: w.w, phase_label: w.phase, phase_focus: '', coach_note: '', label: `Week ${w.n}`, is_deload: w.dl, isCalibrationWeek: w.cal,
  days: w.days.map((d: any) => ({ day: d.day, focus: d.focus, engine_version: 7, exercises: d.x.map(([name, sets, reps, rest, tier, movement_pattern, intensity, prescription_type, suggested_load_kg, superset_label]: any[]) => ({ id: getExerciseId(name), name, sets, reps, rest, tier, movement_pattern, intensity, prescription_type, suggested_load_kg, substitution: '', ...(superset_label ? { superset_label } : {}) })) })) })) as unknown as MesocycleWeek[]
const context = (week: number) => ({ isProtected: (w: number) => w < week, banGuard: () => () => false, constraints: NO_ACTIVE_ADAPTATIONS, constrainedUntil: null, calendar: { planCreatedAt: START, today: dateOf(week), moves: [] }, adaptations: [], closedDates: new Set<string>(), trainingBaseWeeks: 0, readFailed: false }) as any
const quiet = async <T>(fn: () => Promise<T>): Promise<T> => { const c = { ...console }; console.warn = console.log = console.debug = () => {}; try { return await fn() } finally { Object.assign(console, c) } }
const loading = (m: MesocycleWeek[]) => m.filter(w => w.week_number >= 5 && !w.is_deload)
const setsOf = (w: MesocycleWeek, pattern: string) => w.days.flatMap(d => d.exercises).reduce((n, e) => { const x = getExerciseEntry(e.name); return n + (x && x.mechanics_tier !== 'primer' && x.movement_pattern === pattern ? e.sets : 0) }, 0)
/** Her old main lifts, day by day, that are still on their day; and the heaviest weight each carried. */
const kept = (was: MesocycleWeek[], now: MesocycleWeek[]) => { let n = 0, all = 0, lighter = 0
  for (const w of loading(was)) for (const d of w.days) for (const e of d.exercises.filter(x => x.tier === 'tier_1_primary')) { all++
    const same = now.find(x => x.week_number === w.week_number)!.days.find(x => x.day === d.day)?.exercises.find(x => x.name === e.name)
    if (same) { n++; if ((same.suggested_load_kg ?? 0) < (e.suggested_load_kg ?? 0) * 0.85 && same.reps === e.reps) lighter++ } }
  return { n, all, lighter } }

void (async () => {
  const roads: [string, (p: any, m: MesocycleWeek[]) => Promise<MesocycleWeek[] | null>][] = [
    ['Update my plan', async (profile, m) => {
      let shown: MesocycleWeek[] | null = null
      const live = { profile, mesocycle: m, planCreatedAt: START, exclusions: [], liveWeek: 4, today: dateOf(4), paused: false, loadContext: async () => context(4), save: async () => {}, show: (w: MesocycleWeek[]) => { shown = w }, memory: { landing: null }, now: () => 1e6 } as any
      const trial = await makePlanUpdateController(live).plan()
      if (trial.kind === 'offer') await makePlanUpdateController(live).confirm(trial.seedKey)
      return shown
    }],
    ['a longer session', async (profile, m) => { const r = await rebuildFromCurrentWeek({ ...profile, session_duration_preference: '60-90' }, [], m, 4, context(4), { seedKey: 'old', before: profile, loadCarries: true }); return r.ok ? r.mesocycle : null }],
  ]
  let stoodIn = 0
  for (const [road, run] of roads) {
    console.log(`\n${road}`)
    for (const p of OLD_PEOPLE) {
      const was = planOf(p.id), now = await quiet(() => run(p.profile, was))
      if (!now) { check(`${p.id}: the rebuild ran`, false); continue }
      const k = kept(was, now), avg = (m: MesocycleWeek[], pattern: string) => loading(m).reduce((n, w) => n + setsOf(w, pattern), 0) / loading(m).length
      const none = loading(now).filter(w => setsOf(w, 'knee_dominant') === 0 || setsOf(w, 'hip_hinge') === 0).map(w => w.week_number)
      check(`${p.id}: every main lift she had is on its day, at its weight (${k.n} of ${k.all})`, k.n === k.all && k.all > 20 && k.lighter === 0, k)
      check(`${p.id}: squats ${avg(was, 'knee_dominant').toFixed(1)} > ${avg(now, 'knee_dominant').toFixed(1)} sets a week, hinges ${avg(was, 'hip_hinge').toFixed(1)} > ${avg(now, 'hip_hinge').toFixed(1)}, both every week`,
        none.length === 0 && avg(now, 'knee_dominant') >= avg(was, 'knee_dominant') - 0.5 && avg(now, 'hip_hinge') >= avg(was, 'hip_hinge') - 0.5, none)
      stoodIn += loading(now).flatMap(w => w.days.flatMap(d => d.exercises)).filter(e => e.in_main_place && e.tier === 'tier_1_primary').length
    }
  }
  check('a main lift back in the main place is no longer marked as an easier version', stoodIn === 0, stoodIn)
  console.log(`\nold-plan-rebuild: ${ran} checks ran, ${failures} failed`)
  process.exit(failures > 0 ? 1 : 0)
})()
