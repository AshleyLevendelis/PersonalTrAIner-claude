// ---------------------------------------------------------------------------
// A SESSION THE REBUILD LEAVES IN PLACE STILL PASSES EVERY HARD STOP (the lead's ruling K2, 11 Dec 2026;
// keep-his-lifts.ts stopsOnKeptDays). A session he moved (still owed on its new day) and one he placed himself are kept
// by every rebuild; a move in one that his new weeks, injuries, kit or bans rule out is replaced, and the card names it.
//   1. a placed session: kept, its banned move replaced, everything else his
//   2. an owed (moved) session: the same
//   3. the road that re-picks (keep: false, the plan update's) keeps them and stops them too
//   4. the card names the replacement
//   5. wiring: the plan update no longer puts his placed day back over the replacement
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { rebuildFromCurrentWeek, rebuildKeepFor, type PlanInvalidation } from '../src/lib/plan-invalidation'
import { buildDayGuard, planDayDate, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { hardStops } from '../src/lib/keep-his-lifts'
import { describeRebuild } from '../src/lib/rebuild-card'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { isMovementPrepRow } from '../src/lib/session-duration'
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
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const lower = (s: string) => s.toLowerCase()

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const her = {
  id: 'p-kept', age: 31, gender: 'female', height_cm: 168, weight_kg: 66, activity_level: 'moderate', fitness_goal: 'functional',
  preferred_time: 'evening', bmr: 1450, tdee: 2100, equipment_access: 'full_gym', injuries: [],
  training_style: 'functional', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation', skip_calibration_week: true, health_conditions: [],
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
// Pregnant, no due date: the from-28-weeks rules bind every block (his ruling 4 Dec 2026, "Assume later stage").
const pregnant = { ...her, health_conditions: ['pregnancy'], due_date: null } as unknown as UserProfile

const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString()
const TODAY = '2026-11-23'
const LIVE = 2
const W = LIVE + 1
const BANNED = 'Walking Lunges'

async function main() {
  setRandomSource(seededRngFromKey('kept-day-stops'))
  const generated: MesocycleWeek[] = await silently(() => generateMesocycle(her))
  resetRandomSource()
  const firstWorking = (exs: Exercise[]) => exs.findIndex(e => !isMovementPrepRow(e))
  const lunge = getExerciseEntry(BANNED)
  check('the fixture binds: the banned move is in the catalogue', !!lunge)
  // HIS CHOICES: Thursday of week 3 is a session he placed, Monday's session of week 3 is owed (moved to Wednesday).
  // Each gets the move her weeks now rule out as its first working lift.
  const withBanned = (exs: Exercise[]) => { const i = firstWorking(exs); return exs.map((e, j) => (j === i ? { ...e, name: BANNED } : e)) }
  const plan = generated.map(w => w.week_number !== W ? w : { ...w, days: w.days.map(d =>
    d.day === 'Thursday' ? { ...d, added_session: true, exercises: withBanned(d.exercises) }
      : d.day === 'Monday' ? { ...d, exercises: withBanned(d.exercises) } : d) })
  const thu = plan.find(w => w.week_number === W)!.days.find(d => d.day === 'Thursday')
  // The moved session is Monday's row (it runs on Wednesday): that row is what the rebuild keeps.
  const wed = plan.find(w => w.week_number === W)!.days.find(d => d.day === 'Monday')
  check('the fixture binds: both days hold the banned move', !!thu?.exercises.some(e => e.name === BANNED) && !!wed?.exercises.some(e => e.name === BANNED))
  const wedDate = planDayDate(CREATED, W, 'Wednesday')!
  const monDate = planDayDate(CREATED, W, 'Monday')!
  const cal: PlanCalendar = { planCreatedAt: CREATED, today: TODAY, moves: [{ fromDate: monDate, toDate: wedDate }] }
  const ctx: PlanEditContext = { isProtected: buildDayGuard(plan, { ...cal, loggedDates: [], closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null }
  const stillAllowed = hardStops(plan, { exclusions: [], planCreatedAt: CREATED })
  check('the fixture binds: the banned move fails the hard stop for her, every week', !stillAllowed(pregnant, W, BANNED))

  const cause = { field: 'due_date', title: '', description: '' } as unknown as PlanInvalidation
  const run = async (keep: boolean) => {
    const r = await silently(() => rebuildFromCurrentWeek(pregnant, [], plan, LIVE, ctx, { seedKey: 'kept', ...(keep ? rebuildKeepFor(pregnant, cause) : { keep: false, loadCarries: true }) }))
    if (!r.ok || !r.mesocycle) throw new Error(r.error ?? 'rebuild failed')
    return r.mesocycle
  }
  const names = (d: { exercises: Exercise[] } | undefined) => (d?.exercises ?? []).map(e => lower(e.name))
  for (const [label, keep] of [['the keeping road', true], ['the road that re-picks (the plan update\'s)', false]] as const) {
    console.log(`\n${label}`)
    const after = await run(keep)
    const a = after.find(w => w.week_number === W)!
    const t = a.days.find(d => d.day === 'Thursday')
    const wd = a.days.find(d => d.day === 'Monday')
    for (const [what, before, now] of [['placed (Thursday)', thu, t], ['owed (Monday, moved to Wednesday)', wed, wd]] as const) {
      check(`${what}: the banned move is gone`, !!now && !names(now).includes(lower(BANNED)), names(now))
      check(`${what}: every move on it passes the hard stop`, !!now && now.exercises.every(e => stillAllowed(pregnant, W, e.name)), now?.exercises.filter(e => !stillAllowed(pregnant, W, e.name)).map(e => e.name))
      // A warm-up drill is the tail's to rebuild for the lifts the day now holds (settleWeek); his lifts are what stay.
      const kept = (before?.exercises ?? []).filter(e => !isMovementPrepRow(e) && e.name !== BANNED && stillAllowed(pregnant, W, e.name)).map(e => lower(e.name))
      check(`${what}: everything else on it is his, kept`, kept.length > 0 && kept.every(n => names(now).includes(n)), { kept, now: names(now) })
      check(`${what}: replaced, not just dropped`, names(now).length === names(before).length, { before: names(before).length, now: names(now).length })
    }
    check('...the placed session is still his (added_session)', !!t?.added_session)
    if (keep) {
      const lines = describeRebuild(plan, after, { start: { fromWeek: LIVE, fromDate: TODAY, said: 'from today' }, planCreatedAt: CREATED, moves: cal.moves, today: TODAY })
      const newOnThu = names(t).find(n => !names(thu).includes(n))
      check('the card names the placed session\'s replacement and what it replaced', !!newOnThu && lines.some(l => /^Your own session on /.test(l) && lower(l).includes(newOnThu) && l.includes(BANNED)), { newOnThu, lines })
      check('...and the moved session\'s', lines.some(l => /^Your session moved to .* stays there, with .* in place of Walking Lunges/.test(l)), lines.filter(l => /moved/.test(l)))
    }
  }

  console.log('\nWiring')
  {
    const upd = strip(readFileSync('src/lib/plan-update.ts', 'utf8'))
    check('the plan update keeps the road\'s placed day (never puts his old one back over a replacement)', /if \(placedByHim\(was\)\) return d\b/.test(upd) && !/if \(placedByHim\(was\)\) return was/.test(upd))
    const adapt = strip(readFileSync('src/lib/plan-adaptations.ts', 'utf8'))
    check('the one rebuild road stops the kept days, on both of its returns', (adapt.match(/return stops\(|= await stops\(/g) ?? []).length === 2 && /const settled = await stops\(await carryHerChoices\(/.test(adapt))
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} failure(s)`); process.exit(1) }
  console.log('All passed.')
}

main().catch(e => { console.error(e); process.exit(1) })
