// ---------------------------------------------------------------------------
// THE CEILING SWEEP COUNTS ONLY WHAT IT CAN CHANGE, LEAVES NOTHING IT CAN CHANGE OVER, AND SAYS WHAT IT DID (the lead's
// #8, 12 Dec 2026; ceiling-reconcile.ts). It counted every row from the live week, trained and past days included, so
// rows a rebuild never rewrites were found again on every open and the message counted lifts it had not touched; and
// a session the road keeps as it was (one he placed or moved) stayed over his limit.
//   1. a day already gone by is never counted, though it is over
//   2. after the sweep nothing it may change is over, a placed session included
//   3. the message names only the lifts it brought down
//   4. a second open finds nothing and says nothing (no loop)
//   5. a failed read refuses
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { setSupabaseClient } from '../src/lib/supabase'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { buildDayGuard, planDayDate, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { findCeilingViolations, reconcileToStatedCeilings } from '../src/lib/ceiling-reconcile'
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

let saves = 0
const savedWeeks: number[] = []
setSupabaseClient({ from: () => ({ upsert: (rows: { week_number?: number }[]) => { saves++; for (const row of [rows].flat()) if (row?.week_number != null) savedWeeks.push(row.week_number); return Promise.resolve({ error: null }) } }) } as never)

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sam = {
  id: 'p-ceiling', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  equipment_access: 'home_gym', injuries: [], training_style: 'bodybuilding', training_experience: 'intermediate',
  session_duration_preference: '45-60', skip_calibration_week: true, health_conditions: [], due_date: null,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], recovery_capacity: 'moderate',
} as unknown as UserProfile
const CEIL = 12.5
const capped = { ...sam, max_dumbbell_kg: CEIL } as unknown as UserProfile
const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString() // Monday 16 Nov
const LIVE = 2
const TODAY = '2026-11-25' // Wednesday of week 2: its Monday is gone by

async function main() {
  setRandomSource(seededRngFromKey('ceiling-reconcile'))
  const generated: MesocycleWeek[] = await silently(() => generateMesocycle(sam))
  resetRandomSource()
  // Thursday of week 3 is a session he placed himself: the road keeps it as it is.
  const plan = generated.map(w => w.week_number !== 3 ? w : { ...w, days: w.days.map(d => d.day === 'Thursday' ? { ...d, added_session: true } : d) })
  const cal: PlanCalendar = { planCreatedAt: CREATED, today: TODAY, moves: [] }
  const ctx: PlanEditContext = { isProtected: buildDayGuard(plan, { ...cal, loggedDates: [], closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null }
  const all = findCeilingViolations(plan, capped, LIVE)
  const changeable = findCeilingViolations(plan, capped, LIVE, (w, d) => !ctx.isProtected(w, d))
  const gone = all.filter(v => ctx.isProtected(v.weekNumber, v.day))
  const placed = all.filter(v => v.weekNumber === 3 && v.day === 'Thursday')
  check('the fixture binds: the live week has a day gone by over the limit', gone.length > 0, { gone: gone.length, date: planDayDate(CREATED, LIVE, 'Monday') })
  check('the fixture binds: his placed Thursday is over the limit', placed.length > 0)

  console.log('\n1. A day gone by is never counted')
  check('the count leaves out every row it cannot change', changeable.length === all.length - gone.length && changeable.every(v => !ctx.isProtected(v.weekNumber, v.day)), { all: all.length, changeable: changeable.length, gone: gone.length })

  console.log('\n2-3. The sweep')
  saves = 0
  const r = await silently(() => reconcileToStatedCeilings(sam.id!, plan, capped, [], LIVE, ctx))
  const after = r.mesocycle ?? plan
  const still = findCeilingViolations(after, capped, LIVE, (w, d) => !ctx.isProtected(w, d))
  check('nothing it may change is left over the limit', !!r.mesocycle && still.length === 0, still.slice(0, 3))
  check('...his placed Thursday included', !!r.mesocycle && !still.some(v => v.weekNumber === 3 && v.day === 'Thursday'))
  check('the day gone by is untouched', JSON.stringify(after.find(w => w.week_number === LIVE)?.days.find(d => d.day === 'Monday')) === JSON.stringify(plan.find(w => w.week_number === LIVE)?.days.find(d => d.day === 'Monday')))
  const lifts = new Set(r.violations.map(v => v.exercise))
  check('it reports only rows it could change', r.violations.length === changeable.length && r.violations.every(v => !ctx.isProtected(v.weekNumber, v.day)), { reported: r.violations.length, changeable: changeable.length })
  check('the message names what it brought down', r.messages.length === 1 && (lifts.size === 1 ? r.messages[0].includes([...lifts][0]) : r.messages[0].includes(`${lifts.size} lifts`)) && r.messages[0].includes(`${CEIL}kg`), r.messages)
  check('...and it saved', saves > 0)

  console.log('\n4. A second open')
  saves = 0
  const again = await silently(() => reconcileToStatedCeilings(sam.id!, after, capped, [], LIVE, ctx))
  check('finds nothing, writes nothing, says nothing', !again.mesocycle && again.messages.length === 0 && saves === 0, { msgs: again.messages, saves })

  console.log('\n5. A failed read refuses')
  saves = 0
  // It refuses by returning, never by throwing: a throw would skip the start-up checks chained after it (#11).
  const refused = await silently(() => reconcileToStatedCeilings(sam.id!, plan, capped, [], LIVE, { ...ctx, readFailed: true })).catch(() => null)
  check('nothing changes, nothing is written, and it returns rather than throws', !!refused && !refused.mesocycle && refused.messages.length === 0 && saves === 0)


  console.log('\n6. F3 (B5e): every week the road changed is saved, the 28-week hold\'s too')
  {
    const { weeksChangedBy } = await import('../src/lib/ceiling-reconcile')
    // From 28 weeks pregnant throughout, a 22.5 kg limit (measured: 17.5 and 20 put a row over it in every week, so
    // nothing binds): the hold's pass after the re-price lowers weeks with no row over the limit
    // (a deload is 70% of the re-priced reference), which only the save of EVERY changed week keeps.
    const due = new Date(2026, 10, 16 + 7 * 6).toISOString().slice(0, 10)
    const preg = { ...capped, max_dumbbell_kg: 22.5, gender: 'female', health_conditions: ['pregnancy'], due_date: due } as unknown as UserProfile
    savedWeeks.length = 0
    const r = await silently(() => reconcileToStatedCeilings(sam.id!, plan, preg, [], LIVE, ctx))
    const out = r.mesocycle ?? plan
    const changed = weeksChangedBy(plan, out).map(w => w.week_number).sort((a, b) => a - b)
    const flagged = [...new Set(findCeilingViolations(plan, preg, LIVE, (w, d) => !ctx.isProtected(w, d)).map(v => v.weekNumber))]
    const saved = [...new Set(savedWeeks)].sort((a, b) => a - b)
    check('6a. the case binds: the road changed a week that had no row over the limit', changed.some(w => !flagged.includes(w)), { changed, flagged })
    check('6b. every week it changed is saved (and nothing it did not change)', JSON.stringify(saved) === JSON.stringify(changed), { saved, changed })
    check('6c. weeksChangedBy reads content, not object identity', weeksChangedBy(plan, plan.map(w => ({ ...w }))).length === 0 && weeksChangedBy(plan, plan.map(w => w.week_number === 4 ? { ...w, label: 'x' } : w)).map(w => w.week_number).join() === '4')
  }

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
