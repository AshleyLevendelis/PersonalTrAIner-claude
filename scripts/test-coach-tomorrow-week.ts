// TOMORROW IS READ IN ITS OWN PLAN WEEK (device test, 29 Nov 2026, B2). On Sunday the coach told Ashley to "attack
// tomorrow's Push & Press with the Smith machine bench and push press": last week's Monday. Tomorrow, Monday 30 Nov,
// opens week 3, whose Push & Press is Barbell Bench Press and Shoulder Press Machine. Two faults in the coach's
// context: the next-session walk read every day ahead in TODAY's plan week, and the Monday-to-Sunday rows tagged the
// PAST Monday "(tomorrow)" by weekday name. And the opener's fallback named a warm-up drill ("leads with Arm Circles").
//
// The fixture is his case as INPUT: a plan made on Monday 16 Nov, today Sunday 29 Nov (the last day of week 2), the
// two Mondays differing. Every check runs every time.
import { nextSessionAfter, buildCoachExerciseSummary, type CoachWeekRow } from '../src/lib/chat-plan-context'
import type { MesocycleWeek, WorkoutDay } from '../src/lib/types'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail)})` : ''}`) }
}
function safe<T>(f: () => T): T | null { try { return f() } catch (e) { console.log(`threw: ${(e as Error).message}`); return null } }

const ex = (name: string, tier: string) => ({ name, tier, sets: 3, reps: '6-8', rest_seconds: 120 })
const push = (lifts: [string, string]): WorkoutDay => ({
  day: 'Monday', focus: 'Push & Press',
  exercises: [ex('Arm Circles', 'tier_0_primer'), ex(lifts[0], 'tier_1_primary'), ex(lifts[1], 'tier_2_secondary'), ex('Tricep Pushdown', 'tier_3_isolation')],
} as unknown as WorkoutDay)
const legs = { day: 'Thursday', focus: 'Legs', exercises: [ex('Barbell Squats', 'tier_1_primary')] } as unknown as WorkoutDay
const weekOf = (n: number, mon: WorkoutDay): MesocycleWeek => ({ week_number: n, days: [mon, legs] } as unknown as MesocycleWeek)
const WEEK2_MONDAY = push(['Smith Machine Bench Press', 'Push Press'])
const WEEK3_MONDAY = push(['Barbell Bench Press', 'Shoulder Press Machine'])
const mesocycle = [weekOf(1, WEEK2_MONDAY), weekOf(2, WEEK2_MONDAY), weekOf(3, WEEK3_MONDAY), weekOf(4, WEEK3_MONDAY)]
const PLAN_START = '2026-11-16T09:00:00'
const SUNDAY = '2026-11-29'
const week2Days = mesocycle[1].days

console.log('1. The next session after a Sunday is read in the next plan week')
const next = safe(() => nextSessionAfter({ date: SUNDAY, plan: week2Days, moves: [], mesocycle, planCreatedAt: PLAN_START }))
check('it is tomorrow, Monday 30 Nov', next?.isTomorrow === true && next?.date === '2026-11-30' && next?.dayName === 'Monday', next)
check('its lead lift is week 3\'s Barbell Bench Press, not last week\'s Smith bench', next?.lead === 'Barbell Bench Press', next?.lead)
check('its lifts are week 3\'s', JSON.stringify(next?.lifts) === JSON.stringify(['Barbell Bench Press', 'Shoulder Press Machine']), next?.lifts)
const midWeek = safe(() => nextSessionAfter({ date: '2026-11-24', plan: week2Days, moves: [], mesocycle, planCreatedAt: PLAN_START }))
check('inside one plan week nothing changes (Tuesday 24th: Thursday\'s Legs)', midWeek?.dayName === 'Thursday' && midWeek?.lead === 'Barbell Squats', midWeek)

console.log('2. A session is named by its lifts, never its warm-up drill')
const noMain = { day: 'Monday', focus: 'Push & Press', exercises: [ex('Arm Circles', 'tier_0_primer'), ex('Dumbbell Press', 'tier_2_secondary')] } as unknown as WorkoutDay
const lead = safe(() => nextSessionAfter({ date: SUNDAY, plan: [noMain], moves: [] }))?.lead
check('with no main lift the lead is the first working lift, not Arm Circles', lead === 'Dumbbell Press', lead)

const noMainLoaded = { day: 'Monday', focus: 'Push & Press', exercises: [ex('Arm Circles', 'tier_0_primer'), { ...ex('Band Pull-Apart', 'tier_3_isolation'), suggested_load_kg: 0 }, { ...ex('Dumbbell Press', 'tier_2_secondary'), suggested_load_kg: 24 }] } as unknown as WorkoutDay
const heavyLead = safe(() => nextSessionAfter({ date: SUNDAY, plan: [noMainLoaded], moves: [] }))?.lead
check('with no main lift the lead is the heaviest loaded lift (Home\'s rule), not the first listed', heavyLead === 'Dumbbell Press', heavyLead)

console.log('3. The rows: on a Sunday the PAST Monday is never "(tomorrow)"')
const dates = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']
const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const rows: CoachWeekRow[] = dates.map((date, i) => ({ date, dayName: names[i], session: week2Days.find(d => d.day === names[i]) ?? null }))
const today = (n: typeof next) => ({
  dayName: 'Sunday', hour: 9, clock: '9:00 AM', focus: null, isGymSession: false, setsLogged: 0, setsPlanned: 0, finished: false,
  next: n ? { dayName: n.dayName, focus: n.focus, isTomorrow: n.isTomorrow, lifts: n.lifts } : null,
}) as never
const summary = safe(() => buildCoachExerciseSummary({ days: week2Days, week: rows, today: today(next) })) ?? ''
check('no row is tagged tomorrow on a Sunday (tomorrow is outside the listed week)', !/\(tomorrow\)/.test(summary), summary.split('\n').filter(l => /tomorrow/.test(l)))
check('the past Monday row is plain "Monday:"', /^Monday: Push & Press/m.test(summary), summary.split('\n').find(l => l.startsWith('Monday')))
check('the header names tomorrow\'s Push & Press with week 3\'s lifts', /next session after today is tomorrow's Push & Press \(Barbell Bench Press, Shoulder Press Machine/.test(summary), summary.split('\n')[0])
const saturday = safe(() => buildCoachExerciseSummary({ days: week2Days, week: rows, today: { ...(today(null) as object), dayName: 'Saturday' } as never })) ?? ''
check('on Saturday the Sunday row is still tagged tomorrow (dates, not a rule against tags)', /^Sunday \(tomorrow\)/m.test(saturday), saturday.split('\n').find(l => l.startsWith('Sunday')))

console.log(`${ran} checks ran`)
if (failures > 0) { console.log(`${failures} failed`); process.exit(1) }
console.log('PASS')
