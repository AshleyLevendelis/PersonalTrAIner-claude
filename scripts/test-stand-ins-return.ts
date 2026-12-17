// ---------------------------------------------------------------------------
// STAND-INS COME BACK WHEN THE PROFILE STOPS RULING HIS LIFT OUT, REBUILD OR NOT (the lead's #12, 12 Dec 2026;
// keep-his-lifts.ts bringBackOnPlan). Kit ticked back on, and an injury the coach heard has cleared, left every lift that
// stood in for his where it was unless he also took the rebuild.
//   1. bringBackOnPlan: back once his lift passes; stays while it does not; a protected day untouched; a failed read
//      changes nothing; a running ease-off still holds it in the weeks it reaches
//   2. the kit change: barbell ticked back on brings his barbell lift back, and the plan line says so
//   3. wiring: the coach's recovered card brings them back (saved) before its offer
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { buildDayGuard, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { bringBackOnPlan } from '../src/lib/keep-his-lifts'
import { planKitChange } from '../src/lib/kit-change'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { isMovementPrepRow } from '../src/lib/session-duration'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const quiet = console.log, loud = console.warn, err = console.error
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; console.error = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud; console.error = err } }
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sam = {
  id: 'p-return', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding', training_experience: 'intermediate',
  session_duration_preference: '45-60', skip_calibration_week: true, health_conditions: [], due_date: null, kit_statements: [],
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], recovery_capacity: 'moderate',
} as unknown as UserProfile
const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString()
const TODAY = '2026-11-25' // Wednesday of week 2
const HIS = 'Barbell Squats'
const STAND = 'Goblet Squats'
const KNEE_HIS = 'Barbell Bench Press'

async function main() {
  setRandomSource(seededRngFromKey('stand-ins-return'))
  const generated: MesocycleWeek[] = await silently(() => generateMesocycle(sam))
  resetRandomSource()
  check('the fixture binds: both lifts are in the catalogue', !!getExerciseEntry(HIS) && !!getExerciseEntry(STAND))
  // Week 2 Monday (gone by) and week 3 Monday hold a stand-in for his barbell squat; week 3 Friday one for his bench.
  const stamp = (w: MesocycleWeek, day: string, his: string, reason: 'kit' | 'injury') => ({ ...w, days: w.days.map(d => d.day !== day ? d : { ...d, exercises: d.exercises.map((e, i) => (i === d.exercises.findIndex(x => !isMovementPrepRow(x)) ? { ...e, name: STAND, stands_in_for: { name: his, reason } } : e)) }) })
  const plan = generated.map(w => w.week_number === 2 ? stamp(w, 'Monday', HIS, 'kit') : w.week_number === 3 ? stamp(stamp(w, 'Monday', HIS, 'kit'), 'Friday', KNEE_HIS, 'injury') : w)
  const at = (weeks: MesocycleWeek[], wk: number, day: string) => weeks.find(w => w.week_number === wk)?.days.find(d => d.day === day)?.exercises.find(e => !isMovementPrepRow(e))
  const cal: PlanCalendar = { planCreatedAt: CREATED, today: TODAY, moves: [] }
  const ctx: PlanEditContext = { isProtected: buildDayGuard(plan, { ...cal, loggedDates: [], closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null }
  const noBar = { ...sam, kit_statements: [{ mode: 'hasnt', items: ['barbell'] }] } as unknown as UserProfile

  console.log('\n1. bringBackOnPlan')
  const kept = await silently(() => bringBackOnPlan(plan, noBar, ctx, []))
  check('no barbell: the stand-in stays', at(kept.mesocycle, 3, 'Monday')?.name === STAND, at(kept.mesocycle, 3, 'Monday')?.name)
  const freed = await silently(() => bringBackOnPlan(plan, sam, ctx, []))
  check('with the barbell: his lift is back', at(freed.mesocycle, 3, 'Monday')?.name === HIS && !at(freed.mesocycle, 3, 'Monday')?.stands_in_for, at(freed.mesocycle, 3, 'Monday'))
  check('...and the day gone by is untouched', at(freed.mesocycle, 2, 'Monday')?.name === STAND)
  check('...it reports what came back', freed.back.some(b => b.name === HIS && b.week === 3))
  const failed = await silently(() => bringBackOnPlan(plan, sam, { ...ctx, readFailed: true }, []))
  check('a failed read changes nothing', failed.back.length === 0 && failed.mesocycle === plan)
  const shoulderEase: PlanEditContext = { ...ctx, constraints: { temporaryInjuries: ['shoulders'], temporaryEquipment: null }, constrainedUntil: '2026-12-31' }
  const eased = await silently(() => bringBackOnPlan(plan, sam, shoulderEase, []))
  check('a running shoulder ease-off still holds the bench out in the weeks it reaches', at(eased.mesocycle, 3, 'Friday')?.name === STAND, at(eased.mesocycle, 3, 'Friday')?.name)
  check('...while with none the bench is back', at(freed.mesocycle, 3, 'Friday')?.name === KNEE_HIS, at(freed.mesocycle, 3, 'Friday')?.name)

  console.log('\n2. The kit change: barbell ticked back on')
  const r = await silently(() => planKitChange({ profile: noBar, mesocycle: plan, planCreatedAt: CREATED, statements: [{ mode: 'has', items: ['barbell'] }], exclusions: [], source: 'manual', rawPhrase: 'barbell', context: ctx }))
  check('his barbell lift is back on the plan', at(r.mesocycle, 3, 'Monday')?.name === HIS, at(r.mesocycle, 3, 'Monday')?.name)
  check('...the day gone by untouched', at(r.mesocycle, 2, 'Monday')?.name === STAND)
  check('...and the plan line says so', /back to/.test(r.summary[1] ?? ''), r.summary)

  console.log('\n3. The coach\'s recovered card')
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  const branch = chat.slice(chat.indexOf("} else if (row.kind === 'propose_injury_recovered') {"), chat.indexOf("} else if (row.kind === 'propose_kit_change') {"))
  check('the recovered card brings his lifts back, saved, with the profile after the change', /const profileAfter = \{ \.\.\.profile, injuries: nextInjuries \}/.test(branch) && /await bringStandInsBack\(profileAfter, planNow, await loadPlanEditContext\(profileAfter, planNow, planCreatedAt \?\? profile\.created_at\), exerciseExclusions\)/.test(branch) && /onMesocycleUpdated\(back\.mesocycle!?\)/.test(branch))
  check('...before its rebuild offer, so it happens whether or not he takes it', branch.indexOf('bringStandInsBack(') > -1 && branch.indexOf('bringStandInsBack(') < branch.indexOf('if (offer) onPlanInvalidated'))
  const ex = strip(readFileSync('src/lib/pending-action-executor.ts', 'utf8'))
  const fn = ex.slice(ex.indexOf('export async function bringStandInsBack'), ex.indexOf('export async function bringStandInsBack') + 2000)
  check('bringStandInsBack saves the weeks that changed all or nothing and keeps the old plan (or the stored one) on a failed save', /bringBackOnPlan\(mesocycle, profileAfter, context, exclusions\)/.test(fn) && /saveEaseOffWeeks\(profileAfter\.id, mesocycle, r\.mesocycle,/.test(fn) && /return \{ mesocycle: stored\?\.weeks \?\? mesocycle, back: 0, failed: true, why: saved(?: === 'unread' \? 'refused' : saved)?[,}]/.test(fn))

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
