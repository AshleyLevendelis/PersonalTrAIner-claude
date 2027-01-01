// ---------------------------------------------------------------------------
// A STAND-IN GOES WHEN ITS REASON ENDS, ON EVERY ROAD (the lead's ruling K3, 11 Dec 2026; keep-his-lifts.ts). A lift
// that took the place of his because a hard stop ruled his out now carries where it came from (Exercise.stands_in_for),
// and his lift comes back once it passes the same check again.
//   1. the keep pass stamps a stand-in with what it replaced and why
//   2. pregnancy off: his lift comes back (and the moves her pregnancy left out, as the card says)
//   3. a due date moved later: the same
//   4. an ease-off or injury over (the bring-back pass the ending road runs): back; still injured: stays
//   5. a session he placed: its stand-in comes back too
//   6. the Undo that keeps her rules stamps what it keeps
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { rebuildFromCurrentWeek, rebuildKeepFor, detectPlanInvalidation, type PlanInvalidation } from '../src/lib/plan-invalidation'
import { buildDayGuard, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { bringBackStandIns, undoKeepingPregnancyRules, hardStops, keepHisLifts } from '../src/lib/keep-his-lifts'
import { getConstrainedPool } from '../src/lib/exercise-plan'
import { pregnancyExclusion } from '../src/lib/pregnancy-rules'
import { isMovementPrepRow } from '../src/lib/session-duration'
import { addDays } from '../src/lib/session-move'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}
const quiet = console.log, loud = console.warn, err = console.error
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; console.error = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud; console.error = err } }

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const her = {
  id: 'p-standin', age: 31, gender: 'female', height_cm: 168, weight_kg: 66, activity_level: 'moderate', fitness_goal: 'functional',
  preferred_time: 'evening', bmr: 1450, tdee: 2100, equipment_access: 'full_gym', injuries: [],
  training_style: 'functional', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation', skip_calibration_week: true, health_conditions: [], due_date: null,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString()
const TODAY = '2026-11-23'
const LIVE = 2
const HIS = 'Walking Lunges'
const late = { ...her, health_conditions: ['pregnancy'], due_date: null } as unknown as UserProfile

const all = (weeks: MesocycleWeek[]) => weeks.filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => d.exercises.map(e => ({ w: w.week_number, d: d.day, e }))))

async function main() {
  setRandomSource(seededRngFromKey('stand-ins'))
  const generated: MesocycleWeek[] = await silently(() => generateMesocycle(her))
  resetRandomSource()
  // HIS LIFT: the first working lift of every lower day ahead is Walking Lunges, a move from 28 weeks rules out.
  const plan = generated.map(w => w.week_number < LIVE ? w : { ...w, days: w.days.map(d => {
    if (!/leg|lower|squat|full/i.test(d.focus) || d.exercises.length === 0) return d
    const i = d.exercises.findIndex(e => !isMovementPrepRow(e))
    return { ...d, exercises: d.exercises.map((e, j) => (j === i ? { ...e, name: HIS } : e)) }
  }) })
  const hisCount = all(plan).filter(x => x.e.name === HIS).length
  check('the fixture binds: his plan holds his lift on days ahead', hisCount >= 4, hisCount)
  const cal: PlanCalendar = { planCreatedAt: CREATED, today: TODAY, moves: [] }
  const ctx = (p: MesocycleWeek[]): PlanEditContext => ({ isProtected: buildDayGuard(p, { ...cal, loggedDates: [], closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null })
  const rebuild = async (base: MesocycleWeek[], p: UserProfile, cause: PlanInvalidation | null) => {
    const r = await silently(() => rebuildFromCurrentWeek(p, [], base, LIVE, ctx(base), { seedKey: 'stand-ins', ...rebuildKeepFor(p, cause) }))
    if (!r.ok || !r.mesocycle) throw new Error(r.error ?? 'rebuild failed')
    return r.mesocycle
  }

  console.log('1. The keep pass stamps a stand-in')
  const pregCause = detectPlanInvalidation(her, { health_conditions: ['pregnancy'] })!
  const pregnantPlan = await rebuild(plan, late, pregCause)
  const stamped = all(pregnantPlan).filter(x => x.e.stands_in_for?.name === HIS)
  check('his lift is gone from every week ahead (her weeks rule it out)', all(pregnantPlan).every(x => x.e.name !== HIS))
  check('...and what stands in for it says so, with the reason', stamped.length > 0 && stamped.every(x => x.e.stands_in_for?.reason === 'pregnancy'), stamped.slice(0, 3).map(x => [x.e.name, x.e.stands_in_for]))

  console.log('\n2. Pregnancy off: his lift comes back')
  const offCause = detectPlanInvalidation(late, { health_conditions: [] })!
  check('the fixture binds: taking the tick off carries what she had before', !!offCause.previous && (offCause.previous.health_conditions ?? []).includes('pregnancy'))
  const off = await rebuild(pregnantPlan, her, offCause)
  const backCount = all(off).filter(x => x.e.name === HIS).length
  check('his lift is back on the days it stood in for', backCount >= stamped.length && backCount > 0, { backCount, stamped: stamped.length })
  check('...and no stand-in for it is left', all(off).every(x => x.e.stands_in_for?.name !== HIS))
  const leftOut = (weeks: MesocycleWeek[]) => all(weeks).filter(x => !!pregnancyExclusion({ name: x.e.name })).length
  check('the card\'s promise holds: moves her pregnancy left out come back', /brings back the jumping and lying-flat moves/.test(offCause.detail) && leftOut(off) > leftOut(pregnantPlan), { before: leftOut(pregnantPlan), after: leftOut(off) })

  console.log('\n3. A due date moved later: back too')
  const early = { ...late, due_date: addDays(TODAY, 30) } as unknown as UserProfile
  const earlyPlan = await rebuild(plan, early, detectPlanInvalidation(her, { health_conditions: ['pregnancy'], due_date: addDays(TODAY, 30) }))
  check('the fixture binds: due in 30 days, his lift stands aside', all(earlyPlan).every(x => x.e.name !== HIS) && all(earlyPlan).some(x => x.e.stands_in_for?.name === HIS))
  const laterCause = detectPlanInvalidation(early, { due_date: addDays(TODAY, 250) })!
  const later = await rebuild(earlyPlan, { ...early, due_date: addDays(TODAY, 250) } as unknown as UserProfile, laterCause)
  const laterBack = all(later).filter(x => x.e.name === HIS)
  check('due in 250 days instead: his lift is back in the weeks before 28 weeks', laterBack.length > 0, laterBack.length)

  console.log('\n4. The ending road\'s pass: an injury or ease-off over')
  {
    const knees = { ...her, injuries: ['knees'] } as UserProfile
    const allowed = hardStops(plan, { exclusions: [], planCreatedAt: CREATED })
    check('the fixture binds: his lift is ruled out for the knee, allowed without it', !allowed(knees, LIVE + 1, HIS) && allowed(her, LIVE + 1, HIS))
    const w = plan.find(x => x.week_number === LIVE + 1)!
    const day = w.days.find(d => d.exercises.some(e => e.name === HIS))!
    const withStandIn: MesocycleWeek = { ...w, days: w.days.map(d => d !== day ? d : { ...d, exercises: d.exercises.map(e => (e.name === HIS ? { ...e, name: 'Leg Press', stands_in_for: { name: HIS, reason: 'injury' as const } } : e)) }) }
    const healed = await silently(() => bringBackStandIns(withStandIn, () => true, her, plan, { exclusions: [], planCreatedAt: CREATED }, false))
    check('healed: his lift is back, named as back', healed.week.days.find(d => d.day === day.day)!.exercises.some(e => e.name === HIS) && healed.back.some(b => b.name === HIS && b.back && b.replaces === 'Leg Press'))
    const still = await silently(() => bringBackStandIns(withStandIn, () => true, knees, plan, { exclusions: [], planCreatedAt: CREATED }, false))
    check('still injured: the stand-in stays, stamped', still.back.length === 0 && still.week.days.find(d => d.day === day.day)!.exercises.some(e => e.stands_in_for?.name === HIS))
    const trained = await silently(() => bringBackStandIns(withStandIn, () => false, her, plan, { exclusions: [], planCreatedAt: CREATED }, false))
    check('a day it may not touch (trained) is left as it is', trained.back.length === 0 && trained.week === withStandIn)
    const banned = await silently(() => bringBackStandIns(withStandIn, () => true, her, plan, { exclusions: [HIS], planCreatedAt: CREATED }, false))
    check('his lift on his never-again list: it stays out', banned.back.length === 0)
  }

  console.log('\n5. A session he placed: its stand-in comes back too')
  {
    const placedPlan = pregnantPlan.map(w => w.week_number !== LIVE + 1 ? w : { ...w, days: w.days.map(d => (d.exercises.some(e => e.stands_in_for?.name === HIS) ? { ...d, added_session: true } : d)) })
    const placedDay = placedPlan.find(w => w.week_number === LIVE + 1)!.days.find(d => d.added_session)
    check('the fixture binds: a placed session holds a stand-in', !!placedDay)
    const back = await rebuild(placedPlan, her, offCause)
    const now = back.find(w => w.week_number === LIVE + 1)!.days.find(d => d.day === placedDay?.day)
    check('...and after pregnancy comes off it holds his lift, and is still his', !!now?.added_session && now.exercises.some(e => e.name === HIS), now?.exercises.map(e => e.name))
  }

  console.log('\n5b. A stand-in moved by another change stays one')
  {
    // Still pregnant, her days change: the sessions move and the keep pass puts her lifts (the stand-ins among them)
    // into the fresh slots. Each stand-in keeps its provenance, or his lift could never come back.
    const moved = { ...late, training_days: DAYS.map(d => ({ day: d, available: ['Tuesday', 'Wednesday', 'Friday', 'Saturday'].includes(d) })) } as unknown as UserProfile
    const after = await rebuild(pregnantPlan, moved, detectPlanInvalidation(late, { training_days: moved.training_days }))
    const standIns = new Set(stamped.map(x => x.e.name))
    const still = all(after).filter(x => standIns.has(x.e.name))
    check('the fixture binds: the stand-ins are still in the plan after the move', still.length > 0, still.length)
    check('...every one still says whose place it took', still.every(x => x.e.stands_in_for?.name === HIS), still.filter(x => !x.e.stands_in_for).slice(0, 3).map(x => `${x.w} ${x.d} ${x.e.name}`))
  }

  {
    // THE KEEP PASS PUTTING A STAND-IN INTO A FRESH SLOT OF ANOTHER NAME: the fresh week draws a different lift of the
    // same movement where her stand-in sat (the slot keeps its movement and tier; only the lift's name differs); the keep
    // pass puts the stand-in back, and its provenance with it.
    const at = all(pregnantPlan).find(x => x.e.stands_in_for?.name === HIS)!
    const week = pregnantPlan.find(w => w.week_number === at.w)!
    const day = week.days.find(d => d.day === at.d)!
    const i = day.exercises.indexOf(at.e)
    const other = getConstrainedPool(late, [], { skipStyle: true }).find(e => /squat|press/i.test(e.name) && e.name !== at.e.name && !day.exercises.some(x => x.name === e.name) && hardStops(pregnantPlan, { exclusions: [], planCreatedAt: CREATED })(late, at.w, e.name))
    check('the fixture binds: another lift of the same movement she may do', !!other, [at.e.name, at.e.movement_pattern, at.e.tier])
    if (!other) throw new Error('no fixture lift')
    // ...and the fresh day is not the same session (its last lift gone), so no "same day" rule hands the row back.
    const k = day.exercises.length - 1
    const next = pregnantPlan.map(w => w !== week ? w : { ...w, days: w.days.map(d => d !== day ? d : { ...d, exercises: d.exercises.filter((_, j) => j !== k).map((e, j) => (j === i ? { ...e, name: other!.name, stands_in_for: undefined } : e)) }) })
    const r = await silently(() => keepHisLifts(pregnantPlan, next, (wn, dn) => wn === at.w && dn === at.d, { liveWeek: LIVE, exclusions: [], planCreatedAt: CREATED, profileFor: () => late, loadCarries: false }))
    const placed = r.weeks.find(w => w.week_number === at.w)!.days.find(d => d.day === at.d)!.exercises.find(e => e.name === at.e.name)
    check('...the keep pass puts her stand-in back, still saying whose place it took', !!placed && placed.stands_in_for?.name === HIS, placed?.stands_in_for)
  }

  console.log('\n6. The Undo that keeps her rules stamps what it keeps')
  {
    // The rebuild's slot without a stamp (as generation leaves its own replacement): the Undo stamps it.
    const unstamped = pregnantPlan.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => { const { stands_in_for: _s, ...rest } = e; return rest as Exercise }) })) }))
    const bare = undoKeepingPregnancyRules(plan, unstamped, late, CREATED, LIVE)
    check('a kept slot with no stamp of its own is stamped with his lift', all(bare.weeks).some(x => x.e.stands_in_for?.name === HIS && x.e.stands_in_for.reason === 'pregnancy'))
    const u = undoKeepingPregnancyRules(plan, pregnantPlan, late, CREATED, LIVE)
    const kept = all(u.weeks).filter(x => x.e.stands_in_for?.name === HIS)
    check('his lift stays out, and what is kept in its place stands in for it', u.kept > 0 && all(u.weeks).every(x => x.e.name !== HIS || x.w < LIVE) && kept.length > 0, { kept: u.kept, stamped: kept.length })
  }

  console.log('\n7. Every road runs the one pass')
  {
    const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    const store = strip(readFileSync('src/lib/plan-adaptations-store.ts', 'utf8'))
    check('an ease-off ending (expired or ended early) runs it on every day not trained', /bringBackStandIns\(w, dayName => !live\.isProtected\(w\.week_number, dayName\)/.test(store) && /return heldWeeks\.map\(w => \(changedWeeks\.has\(w\.week_number\) \? w :/.test(store))
    const keep = strip(readFileSync('src/lib/keep-his-lifts.ts', 'utf8'))
    check('...and the keep pass and the kept-day stops run it', /bringBackStandIns\(w, dayName => regenerated\(w\.week_number, dayName\)/.test(keep) && /let w = \(await bringBackStandIns\(week, keptDay/.test(keep))
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} failure(s)`); process.exit(1) }
  console.log('All passed.')
}

main().catch(e => { console.error(e); process.exit(1) })
