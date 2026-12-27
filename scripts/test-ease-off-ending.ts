// ---------------------------------------------------------------------------
// AN EASE-OFF ENDING RESTORES IDENTITY THROUGH THE KEEP RULES (the lead's #3, 12 Dec 2026; plan-adaptations.ts
// revertAdaptationChanges, plan-adaptations-store.ts revertAdaptation). Ending an ease-off (expiry or "End now") had put
// the stored day back WHOLE: its weights, reps and rest from before the ease-off, undoing a ceiling, a hold or a cap set
// since; and its stand-ins came back against his plain profile, ignoring another ease-off still running. Now:
//   1. his lift comes back by name, in its place, priced afresh (the stored 999 kg never returns)
//   2. another ease-off still running on the same joint: his lift stays out, the stand-in stays
//   3. a stand-in stamped by a rebuild (stands_in_for) comes back only when that week's profile allows it
//   4. a failed read refuses: nothing claimed, nothing written
// The database is a fake that records what it was asked. One exit, at the bottom.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { setSupabaseClient } from '../src/lib/supabase'
import { endAdaptationEarly, type PlanAdaptationRow, type LivePlan } from '../src/lib/plan-adaptations-store'
import { getExerciseEntry, isContraindicatedFor } from '../src/lib/exercise-db'
import { getFlaggedJoints } from '../src/lib/exercise-plan'
import type { AdaptationRecord } from '../src/lib/plan-adaptations'
import type { PlanCalendar } from '../src/lib/plan-guard'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const quiet = console.log, loud = console.warn, err = console.error
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; console.error = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud; console.error = err } }

// THE FAKE DATABASE: every adaptation row is found and claimable; every week saves. It records each call.
let calls: string[] = []
let rows: PlanAdaptationRow[] = []
const builder = (table: string) => {
  const state: { op: string; filters: Record<string, unknown> } = { op: 'select', filters: {} }
  const result = () => {
    if (table === 'plan_adaptations' && state.op === 'update') return { data: [{ id: state.filters.id }], error: null }
    if (table === 'plan_adaptations') return { data: rows.find(r => r.id === state.filters.id) ?? null, error: null }
    return { data: null, error: null }
  }
  const b: Record<string, unknown> = {
    select: () => b, update: (_v: unknown) => { state.op = 'update'; calls.push(`${table}:update`); return b },
    upsert: (_v: unknown) => { calls.push(`${table}:upsert`); return Promise.resolve({ error: null }) },
    eq: (k: string, v: unknown) => { state.filters[k] = v; return b }, lt: () => b,
    maybeSingle: () => Promise.resolve(result()),
    then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, bad),
  }
  return b
}
setSupabaseClient({ from: (t: string) => builder(t) } as never)

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sam = {
  id: 'p-ending', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding', training_experience: 'intermediate',
  session_duration_preference: '45-60', skip_calibration_week: true, health_conditions: [], due_date: null,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], recovery_capacity: 'moderate',
} as unknown as UserProfile
// The plan began three days ago, so weeks 2 on are all ahead of today.
const CREATED = new Date(Date.now() - 3 * 86400000).toISOString()
const knees = getFlaggedJoints(['knees'])
const kneeLift = (e: Exercise) => { const x = getExerciseEntry(e.name); return !!x && isContraindicatedFor(x, knees) && e.suggested_load_kg != null }
const STAND_IN = 'Cable Crunch'
const farFuture = new Date(Date.now() + 60 * 86400000).toISOString()
const row = (id: string, preImage: AdaptationRecord | MesocycleWeek[]): PlanAdaptationRow => ({
  id, profile_id: sam.id!, kind: 'injury', status: 'active', injury_code: 'knees', equipment_override: null, severity: 'niggle', reason: null,
  affected_week_numbers: [2, 3], pre_image: preImage, pending_action_id: null, starts_at: new Date(Date.now() - 86400000).toISOString(), expires_at: farFuture, ended_at: null,
} as unknown as PlanAdaptationRow)

async function main() {
  setRandomSource(seededRngFromKey('ease-off-ending'))
  const plan: MesocycleWeek[] = await silently(() => generateMesocycle(sam))
  resetRandomSource()
  const week = plan.find(w => w.week_number === 2)!
  const day = week.days.find(d => d.exercises.some(kneeLift))
  const pos = day ? day.exercises.findIndex(kneeLift) : -1
  check('the fixture binds: week 2 has a day with a loaded lift that loads the knee', !!day && pos >= 0)
  if (!day || pos < 0) { console.log(`\n${ran} checks ran, ${failures} failed`); process.exit(1) }
  const his = day.exercises[pos]
  // The ease-off's record: his lift at 999 kg (a weight from "before", which must never come back) swapped for the stand-in.
  const storedWas: Exercise = { ...his, suggested_load_kg: 999 }
  const record: AdaptationRecord = {
    version: 2, days: [],
    changes: [{ weekNumber: 2, dayName: day.day, was: { ...day, exercises: day.exercises.map((e, i) => (i === pos ? storedWas : e)) }, became: day.exercises.map((e, i) => (i === pos ? STAND_IN : e.name)), slots: [{ position: pos, was: storedWas, became: STAND_IN }] }],
  }
  const eased = plan.map(w => w.week_number !== 2 ? w : { ...w, days: w.days.map(d => d.day !== day.day ? d : { ...d, exercises: d.exercises.map((e, i) => (i === pos ? { ...e, name: STAND_IN, suggested_load_kg: 20 } : e)) }) })
  const live = (over: Partial<LivePlan> = {}): LivePlan => ({ mesocycle: eased, isProtected: () => false, profile: sam, exclusions: [], planCreatedAt: CREATED, ...over })
  const slotAt = (weeks: MesocycleWeek[] | null) => weeks?.find(w => w.week_number === 2)?.days.find(d => d.day === day.day)?.exercises[pos]

  console.log('\n1. His lift comes back by name, priced afresh')
  rows = [row('a1', record)]; calls = []
  const ended = await silently(() => endAdaptationEarly(sam.id!, 'a1', live()))
  const back = slotAt(ended.mesocycle)
  check('it ended', !!ended.mesocycle, ended.messages)
  check('his lift is back in its place', back?.name === his.name, back?.name)
  check('...priced afresh: the stored 999 kg never comes back', back?.suggested_load_kg != null && back.suggested_load_kg < 500, back?.suggested_load_kg)
  check('...and nothing marks it a stand-in', !back?.stands_in_for)

  console.log('\n2. Another knee ease-off still running: his lift stays out')
  rows = [row('a1', record), row('a2', [])]; calls = []
  const blocked = await silently(() => endAdaptationEarly(sam.id!, 'a1', live({ adaptations: [rows[0], rows[1]] })))
  check('it ended', !!blocked.mesocycle)
  check('...and the stand-in stays, since the other ease-off still protects his knee', slotAt(blocked.mesocycle)?.name === STAND_IN, slotAt(blocked.mesocycle)?.name)

  console.log('\n3. A rebuild\'s stand-in follows the week\'s profile')
  const other = plan.find(w => w.week_number === 3)!
  const oDay = other.days.find(d => d.exercises.some(kneeLift))!
  const oPos = oDay.exercises.findIndex(kneeLift)
  const hisO = oDay.exercises[oPos]
  const stamped = eased.map(w => w.week_number !== 3 ? w : { ...w, days: w.days.map(d => d.day !== oDay.day ? d : { ...d, exercises: d.exercises.map((e, i) => (i === oPos ? { ...e, name: STAND_IN, stands_in_for: { name: hisO.name, reason: 'injury' as const } } : e)) }) })
  const at3 = (weeks: MesocycleWeek[] | null) => weeks?.find(w => w.week_number === 3)?.days.find(d => d.day === oDay.day)?.exercises[oPos]
  rows = [row('a1', record), row('a2', [])]
  const still = await silently(() => endAdaptationEarly(sam.id!, 'a1', live({ mesocycle: stamped, adaptations: [rows[0], rows[1]] })))
  check('with the other knee ease-off running, the stand-in stays', at3(still.mesocycle)?.name === STAND_IN, at3(still.mesocycle)?.name)
  rows = [row('a1', record)]
  const freed = await silently(() => endAdaptationEarly(sam.id!, 'a1', live({ mesocycle: stamped, adaptations: [rows[0]] })))
  check('with none other, his lift comes back', at3(freed.mesocycle)?.name === hisO.name, at3(freed.mesocycle)?.name)

  console.log('\n4. A failed read refuses')
  rows = [row('a1', record)]; calls = []
  const refused = await silently(() => endAdaptationEarly(sam.id!, 'a1', live({ readFailed: true })))
  check('nothing ends', refused.mesocycle === null)
  check('...nothing is claimed and nothing is written', !calls.includes('plan_adaptations:update') && !calls.includes('mesocycle_weeks:upsert'), calls)

  console.log('\n5. A sore back on a long day: inside its set cap while it eases, the plan\'s own sets back when it ends')
  {
    const { substituteForInjury, revertAdaptationChanges, withFormatsLeft, untrainedPlanContext } = await import('../src/lib/plan-adaptations')
    const { beginnerWorkingSets } = await import('../src/lib/exercise-plan')
    const long = { ...sam, id: undefined, session_duration_preference: '90+', training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Thursday'].includes(d) })) } as unknown as UserProfile
    setRandomSource(seededRngFromKey('ease-off-long')); const own: MesocycleWeek[] = await silently(() => generateMesocycle(long)); resetRandomSource()
    const second = own.find(w => w.week_number === 2)!, hand = second.days.find(d => d.exercises.length > 0)!, small = hand.exercises.filter(e => { const x = getExerciseEntry(e.name); return !!x && x.mechanics_tier !== 'primer' && !isContraindicatedFor(x, getFlaggedJoints(['lower_back'])) }).at(-2)!
    const given = own.map(w => (w !== second ? w : { ...w, days: w.days.map(d => (d !== hand ? d : { ...d, exercises: d.exercises.map(e => (e === small ? { ...e, sets: 4, sets_by_person: true as const, per_set_load: undefined } : e)) })) }))
    const calendar: PlanCalendar = { planCreatedAt: CREATED, today: new Date().toISOString().slice(0, 10), moves: [] } as never
    const context = { ...untrainedPlanContext(calendar), isProtected: (w: number, d: string) => w === 3 && d === 'Monday' }
    const targetDays = [2, 3].flatMap(n => given.find(w => w.week_number === n)!.days.map(d => ({ weekNumber: n, dayName: d.day })))
    const r = await silently(() => substituteForInjury({ mesocycle: given, profile: long, injuryCode: 'lower_back', targetDays, exclusions: [], context }))
    const dayOf = (m: MesocycleWeek[], n: number, d: string) => m.find(w => w.week_number === n)!.days.find(x => x.day === d)!
    const wrote = r.changes.map(c => [beginnerWorkingSets(c.was), beginnerWorkingSets(dayOf(r.mesocycle, c.weekNumber, c.dayName))])
    check('every day it changed was over 22 sets and is inside it now', wrote.length >= 3 && wrote.every(([was, now]) => was > 22 && now <= 22), wrote)
    check('...a day already trained is left as it was, and so are the sets he chose', dayOf(r.mesocycle, 3, 'Monday') === dayOf(given, 3, 'Monday') && dayOf(r.mesocycle, 2, hand.day).exercises.find(e => e.name === small.name)?.sets === 4, small.name)
    const stored = JSON.parse(JSON.stringify({ version: 2, days: [], changes: withFormatsLeft(r.changes, r.mesocycle) })) as AdaptationRecord
    const rowsOf = (d: { exercises: Exercise[] }) => d.exercises.map(e => `${e.name} ${e.sets} ${(e.per_set_load ?? []).length}`).join('; ')
    const ended5 = await silently(() => revertAdaptationChanges(r.mesocycle, stored, [2, 3], context.isProtected, long, () => true))
    check('ending it gives back every exercise and every set the plan had', r.changes.every(c => rowsOf(dayOf(ended5.mesocycle, c.weekNumber, c.dayName)) === rowsOf(c.was)), r.changes.map(c => [rowsOf(c.was), rowsOf(dayOf(ended5.mesocycle, c.weekNumber, c.dayName))])[0])
    const cut = r.changes.flatMap(c => (c.sets ?? []).map(s => ({ ...s, n: c.weekNumber, d: c.dayName })))[0] ?? { name: '', was: 0, left: 0, n: 2, d: hand.day }
    const mine = r.mesocycle.map(w => (w.week_number !== cut.n ? w : { ...w, days: w.days.map(d => (d.day !== cut.d ? d : { ...d, exercises: d.exercises.map(e => (e.name === cut.name ? { ...e, sets: cut.left + 3, sets_by_person: true as const } : e)) })) }))
    const kept = await silently(() => revertAdaptationChanges(mine, stored, [2, 3], context.isProtected, long, () => true))
    check('...but not over sets he has chosen since', dayOf(kept.mesocycle, cut.n, cut.d).exercises.find(e => e.name === cut.name)?.sets === cut.left + 3, cut)
    const stillSore = await silently(() => revertAdaptationChanges(r.mesocycle, stored, [2, 3], context.isProtected, long, () => true, [], () => true, () => ({ ...long, injuries: ['lower_back'] })))
    check('...and with a sore back on his list by then, the days it gives back stay inside 22', r.changes.every(c => beginnerWorkingSets(dayOf(stillSore.mesocycle, c.weekNumber, c.dayName)) <= 22), r.changes.map(c => beginnerWorkingSets(dayOf(stillSore.mesocycle, c.weekNumber, c.dayName))))
  }

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
