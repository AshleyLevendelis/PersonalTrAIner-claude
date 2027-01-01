// ---------------------------------------------------------------------------
// WHAT EVERY REBUILD ROAD REFUSES ON, AND THE DUE-DATE REBUILD'S OWN GUARDS (the lead's rulings R3, R5, U1, D1,
// 11 Dec 2026; rebuild-guards.ts, plan-adaptations.ts, App.tsx).
//   1. R3: a failed read is never planned on, on the one road every rebuild goes through, and Profile's rebuild says so
//   2. R5: the automatic due-date rebuild starts from today
//   3. U1: the latest request wins; the Undo refuses once a changed day is trained, or when that cannot be read; a
//      mixed day goes through the edit tail
//   4. D1: a mistaken past due date, corrected to one ahead, lifts only the pause it started
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { rebuildAgainstProfile, type PlanEditContext } from '../src/lib/plan-adaptations'
import { rebuildFromCurrentWeek } from '../src/lib/plan-invalidation'
import { buildDayGuard, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { REBUILD_READ_FAILED, REBUILD_SUPERSEDED, changedPlanDays } from '../src/lib/rebuild-guards'
import { dueDateSaid } from '../src/lib/due-date-ask'
import { addDays } from '../src/lib/session-move'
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
const between = (src: string, a: string, b: string) => { const i = src.indexOf(a); const j = src.indexOf(b, i + a.length); return i >= 0 && j > i ? src.slice(i, j) : '' }

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sam = {
  id: 'p-guards', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  preferred_time: 'evening', bmr: 1800, tdee: 2600, equipment_access: 'full_gym', injuries: [],
  training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation', skip_calibration_week: true,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString()
const TODAY = '2026-11-25' // a Wednesday of week 2

async function main() {
  setRandomSource(seededRngFromKey('rebuild-guards'))
  const plan: MesocycleWeek[] = await silently(() => generateMesocycle(sam))
  resetRandomSource()
  const cal: PlanCalendar = { planCreatedAt: CREATED, today: TODAY, moves: [] }
  const ctx: PlanEditContext = { isProtected: buildDayGuard(plan, { ...cal, loggedDates: [], closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null }
  const app = strip(readFileSync('src/App.tsx', 'utf8'))

  console.log('1. R3: a failed read is never planned on')
  {
    const changed = { ...sam, training_days: DAYS.map(d => ({ day: d, available: ['Tuesday', 'Wednesday', 'Thursday', 'Saturday'].includes(d) })) } as UserProfile
    const ok = await silently(() => rebuildFromCurrentWeek(changed, [], plan, 2, ctx, { seedKey: 'g' }))
    check('the fixture binds: with the read fine, the rebuild changes the plan', ok.ok && (ok.weeksChanged?.length ?? 0) > 0)
    const refused = await silently(() => rebuildFromCurrentWeek(changed, [], plan, 2, { ...ctx, readFailed: true }, { seedKey: 'g' }))
    check('with the read failed: refused, in his words, nothing returned to write', !refused.ok && refused.error === REBUILD_READ_FAILED && !refused.mesocycle, refused)
    let threw = ''
    try { await silently(() => rebuildAgainstProfile(changed, [], plan, [2, 3], { ...ctx, readFailed: true })) } catch (e) { threw = e instanceof Error ? e.message : String(e) }
    check('...on the one road every rebuild takes (the kit, ceiling and injury roads call it too)', threw === REBUILD_READ_FAILED)
    const roads = ['src/lib/kit-change.ts', 'src/lib/ceiling-reconcile.ts', 'src/lib/plan-adaptations.ts', 'src/lib/plan-invalidation.ts'].every(f => /rebuildAgainstProfile\(/.test(strip(readFileSync(f, 'utf8'))))
    check('...every rebuild road goes through it', roads)
    const rebuildFrom = between(app, 'const rebuildPlanFrom = async', 'const lastRebuilt')
    check('Profile\'s rebuild (and the due-date one through it) refuses before rebuilding', /if \(context\.readFailed\) return REBUILD_READ_FAILED\s*return onLatestPlan\(p\.id, mesocycle, async plan => \{\s*const result = await rebuildFromCurrentWeek/.test(rebuildFrom))
  }

  console.log('\n2. R5: the due-date rebuild starts from today')
  const run = between(app, 'const runAutomaticRebuild = async', 'const undoDueDateRebuild')
  check('it passes today as the first date it may change', /const today = getLocalDateString\(now\)/.test(run) && /rebuildPlanFrom\(p, `[^`]*`, inv, \{ fromDate: today, isCurrent \}\)/.test(run))
  check('...and the road honours it', /\.\.\.\(run\.fromDate \? \{ fromDate: run\.fromDate \} : \{\}\)/.test(between(app, 'const rebuildPlanFrom = async', 'const lastRebuilt')))
  {
    const changed = { ...sam, training_days: DAYS.map(d => ({ day: d, available: ['Tuesday', 'Wednesday', 'Thursday', 'Saturday'].includes(d) })) } as UserProfile
    const r = await silently(() => rebuildFromCurrentWeek(changed, [], plan, 2, ctx, { seedKey: 'g', fromDate: TODAY }))
    const w2b = plan.find(w => w.week_number === 2)!
    const w2a = r.mesocycle!.find(w => w.week_number === 2)!
    check('a day before today is never changed (Monday of this week)', JSON.stringify(w2b.days.find(d => d.day === 'Monday') ?? null) === JSON.stringify(w2a.days.find(d => d.day === 'Monday') ?? null))
  }

  console.log('\n3. U1: the latest wins, and the Undo checks')
  check('each request takes a number; a result that is not the latest is discarded unwritten', /const isCurrent = autoRebuildWrites\.current\.begin\(\)/.test(run) && /if \(failed === REBUILD_SUPERSEDED \|\| !isCurrent\(\)(?: \|\| !stillShown\(p\.id\))?\) return/.test(run))
  const rebuildFrom = between(app, 'const rebuildPlanFrom = async', 'const lastRebuilt')
  check('...checked after the rebuild and before anything is set or saved', rebuildFrom.indexOf('if (run.isCurrent && !run.isCurrent()) return REBUILD_SUPERSEDED') > rebuildFrom.indexOf('const result = await rebuildFromCurrentWeek') && rebuildFrom.indexOf('if (run.isCurrent && !run.isCurrent()) return REBUILD_SUPERSEDED') < rebuildFrom.indexOf('await saveMesocycle(p.id!, rebuilt') && rebuildFrom.indexOf('await saveMesocycle(p.id!, rebuilt') < rebuildFrom.indexOf('drawPlan(p.id!, rebuilt)'))
  check('the superseded marker is never words he could see', REBUILD_SUPERSEDED.startsWith('\u0000'))
  const undo = between(app, 'const undoDueDateRebuild = async', 'const handlePlanInvalidated')
  check('the Undo reads what is trained first, and refuses on a failed read', /const context = await loadPlanEditContext\(/.test(undo) && /if \(context\.readFailed\) \{ setDueDateNotice\(\{ kind: 'late', text: DUE_DATE_REBUILD_WORDS\.undoCantCheck \}\); return \}/.test(undo))
  check('...and refuses once a day the rebuild changed is trained', /if \(n\.changedDays\.some\(d => context\.isProtected\(d\.weekNumber, d\.dayName\)\)\) \{ setDueDateNotice\(\{ kind: 'late', text: DUE_DATE_REBUILD_WORDS\.undoTrained \}\); return \}/.test(undo) && undo.indexOf('undoTrained') < undo.indexOf('await saveMesocycle(n.p.id, weeks'))
  check('...a mixed day goes through the edit tail', /settleWeek\(out, d\.day, n\.p\)/.test(undo))
  check('the changed days are recorded when the rebuild lands', /const changedDays = changedPlanDays\(previous, rebuilt, fromWeek\)/.test(run))
  {
    const after = plan.map(w => w.week_number !== 3 ? w : { ...w, days: w.days.map(d => d.day === 'Friday' ? { ...d, focus: `${d.focus}!` } : d) })
    const c = changedPlanDays(plan, after, 2)
    check('changedPlanDays names exactly the day that changed', c.length === 1 && c[0].weekNumber === 3 && c[0].dayName === 'Friday', c)
    check('...and nothing before the week asked from', changedPlanDays(plan, after, 4).length === 0)
  }

  console.log('\n4. D1: a mistaken past due date, corrected')
  const clear = between(app, 'const clearMistakenDueDatePause = async', '\n  }\n')
  check('every automatic change checks it', /void clearMistakenDueDatePause\(inv\)/.test(app))
  check('only the pause that date started (paused since the old due date)', /profile\.plan_paused_since !== was/.test(clear))
  check('...only when the new date is ahead (or gone)', /\(now != null && now <= today\)/.test(clear))
  check('...lifted with no paused window kept', /savePlanPause\(id, null\)/.test(clear) && !/savePlanPause\(id, null, /.test(clear))
  check('...and a failure is said', /setWriteError\(/.test(clear))

  console.log('\n5. D1: Profile\'s due-date box takes the chat\'s range')
  {
    const prof = strip(readFileSync('src/components/ProfileScreen.tsx', 'utf8'))
    const box = between(prof, 'data-testid="profile-due-date"', 'aria-label="Due date"')
    check('its first day is tomorrow', /min=\{getLocalDateString\(new Date\(new Date\(getAppNow\(profileId\)\)\.setHours\(12, 0, 0, 0\) \+ 86_400_000\)\)\}/.test(box))
    check('its last day is 42 weeks from today', /max=\{getLocalDateString\(new Date\(new Date\(getAppNow\(profileId\)\)\.setHours\(12, 0, 0, 0\) \+ 42 \* 7 \* 86_400_000\)\)\}/.test(box))
    const said = (d: string) => dueDateSaid(`I'm due ${d}`, TODAY)
    check('...the chat\'s own range, measured: tomorrow in, today out, 42 weeks in, a day past out', said(addDays(TODAY, 1)) === addDays(TODAY, 1) && said(TODAY) === null && said(addDays(TODAY, 294)) === addDays(TODAY, 294) && said(addDays(TODAY, 295)) === null,
      [said(addDays(TODAY, 1)), said(TODAY), said(addDays(TODAY, 294)), said(addDays(TODAY, 295))])
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} failure(s)`); process.exit(1) }
  console.log('All passed.')
}

main().catch(e => { console.error(e); process.exit(1) })
