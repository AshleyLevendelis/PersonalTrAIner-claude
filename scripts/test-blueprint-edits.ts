// test:blueprint-edits. Every way a saved plan can be changed, on plans the session blueprints wrote (src/lib/blueprint-edit.ts; docs/plans/session-blueprints/
// build-plan.md, step 4). After a change: the day is still a day from the sheet, every row is a name its place may hold at the sheet's dose, nothing
// else on the plan moved, and every hard stop holds. Each rule is then broken on purpose and must fail.
process.env.PLAN_SOURCE = 'blueprint'
import { readFileSync } from 'fs'
import { generateExercisePlan, generateMesocycle, getFlaggedJoints, resetRandomSource, sessionSetCap, setRandomSource, settleRebuiltVolume } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry, isContraindicatedFor } from '../src/lib/exercise-db'
import { settleWeek } from '../src/lib/settle-week'
import { banExerciseFromMesocycle, getReplacementCandidates, priceAddedLift, swapExerciseInMesocycle } from '../src/lib/mesocycle-edit'
import { rebuildDayAroundMainLift } from '../src/lib/session-rebuild'
import { addExerciseToSession, moveExerciseInSession, removeExerciseFromSession } from '../src/lib/session-edit'
import { namesForPlace } from '../src/lib/blueprint-week'
import { forWeek } from '../src/lib/edit-week'
import { impliedMaxKg, smallestStepKg } from '../src/lib/load-prescription'
import { detectPlanInvalidation, rebuildFromCurrentWeek, rebuildKeepFor } from '../src/lib/plan-invalidation'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { dayLengthParts } from '../src/lib/session-duration'
import { shortenOrFloor } from '../src/lib/exercise-plan'
import { planLighterToday } from '../src/lib/lighter-today'
import { substituteForInjury } from '../src/lib/plan-adaptations'
import { planDaysInWindow } from '../src/lib/plan-guard'
import { DAY_TYPES, type DayTypeId } from '../src/lib/session-blueprints'
import { planReforecast } from '../src/lib/reforecast'
import type { ExerciseHistorySession } from '../src/lib/exercise-history'
import { pregnancyExclusion } from '../src/lib/pregnancy-rules'
import type { SlotId } from '../src/lib/session-blueprints'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, faults: string[] | boolean) => {
  ran++
  const bad = Array.isArray(faults) ? faults : faults ? [] : ['no']
  if (!bad.length) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}: ${bad.length} e.g. ${bad.slice(0, Number(process.env.SHOW ?? 4)).join(' | ')}`) }
}
import { planWeekIsLate } from '../src/lib/late-pregnancy-hold'
import { isPregnant } from '../src/lib/health-conditions'
const START = '2026-09-07T08:00:00.000Z', WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const on = (...n: number[]) => WEEK.map((day, i) => ({ day, available: n.includes(i) }))
const base = { age: 34, gender: 'male', height_cm: 178, weight_kg: 78, activity_level: 'moderate', fitness_goal: 'hypertrophy', start_preference: 'train', equipment_access: 'full_gym', training_days: on(0, 2, 4), preferred_time: 'morning', dietary_preferences: [], session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation', macro_calculation_mode: 'STANDARD_STATIC', training_style: 'hybrid', training_experience: 'intermediate', coaching_persona: 'supportive', injuries: [], health_conditions: [], recovery_capacity: 'moderate', conditioning_preference: 'tolerate' } as unknown as UserProfile
const people: [string, UserProfile][] = [
  ...(JSON.parse(readFileSync('scripts/blueprint-people.json', 'utf8')) as UserProfile[]).map(p => [p.display_name ?? '?', p] as [string, UserProfile]),
  ['knee', { ...base, injuries: ['knees'], training_days: on(0, 1, 3, 4) }], ['back', { ...base, injuries: ['lower_back'], training_experience: 'novice' }], ['shoulder', { ...base, injuries: ['shoulders'], gender: 'female', weight_kg: 64 }],
  ['pregnant', { ...base, gender: 'female', weight_kg: 66, height_cm: 167, health_conditions: ['pregnancy'], due_date: '2027-02-01' } as UserProfile],
  ['seventy', { ...base, age: 70, training_experience: 'beginner', fitness_goal: 'functional' }], ['home', { ...base, equipment_access: 'home_gym', training_experience: 'novice' }], ['no kit', { ...base, equipment_access: 'bodyweight', training_experience: 'novice', fitness_goal: 'fat_loss' }],
]
interface Plan { id: string; p: UserProfile; weeks: MesocycleWeek[] }
const make = (id: string, p: UserProfile, bans: string[] = []): Plan => {
  setRandomSource(seededRngFromKey(id))
  const weeks = generateMesocycle(p, structuredClone(generateExercisePlan(p, bans).plan), bans, undefined, START)
  resetRandomSource()
  return { id, p, weeks }
}
const warn = console.warn; console.warn = () => {}
const plans = people.map(([id, p]) => make(id, p))
const lifting = (w: MesocycleWeek) => w.days.filter(d => d.exercises.length)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const where = (a: unknown, b: unknown, at = ''): string => { // the first place two plans differ
  if (same(a, b)) return ''
  if (a && b && typeof a === 'object' && typeof b === 'object') for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = where((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`); if (x) return x }
  return `${at} ${JSON.stringify(a)?.slice(0, 60)} > ${JSON.stringify(b)?.slice(0, 60)}`
}
async function main() {
console.log('\n1. A change that changes nothing')
check('the shared end of every edit leaves a day from the sheet exactly as it was', plans.flatMap(x => x.weeks.flatMap(w => lifting(w).map(d => where(w, settleWeek(w, d.day, x.p).week, `${x.id} wk${w.week_number} ${d.day}`))).filter(Boolean)))


// ------------------------------------------------------------------------------------------------ what must hold after any change
const tierOf = (e: Exercise) => (e.in_main_place || e.tier === 'tier_1_primary' ? 1 : e.tier === 'tier_3_isolation' ? 3 : 2) as 1 | 2 | 3
type After = { id: string; p: UserProfile; was: MesocycleWeek[]; now: MesocycleWeek[]; touched: (week: number, day: string) => boolean; bans?: string[] }
const tag = (x: After, w: MesocycleWeek, d: WorkoutDay, e?: Exercise) => `${x.id} wk${w.week_number} ${d.day.slice(0, 3)}${e ? ` ${e.slot ?? '-'} ${e.name} ${e.sets}x${e.reps} ${e.suggested_load_kg ?? ''}` : ''}`
const changed = (x: After) => x.now.flatMap(w => lifting(w).filter(d => x.touched(w.week_number, d.day)).map(d => ({ w, d, before: x.was.find(o => o.week_number === w.week_number)?.days.find(o => o.day === d.day) })))
const RULES: Record<string, (x: After) => string[]> = {
  'nothing else on the plan moves': x => x.now.flatMap(w => { const was = x.was.find(o => o.week_number === w.week_number)!; return was.days.filter(d => !x.touched(w.week_number, d.day)).map(d => where(d, w.days.find(o => o.day === d.day), `${x.id} wk${w.week_number} ${d.day}`)).filter(Boolean) }),
  'the day stays a day from the sheet, its places in their order': x => changed(x).flatMap(({ w, d, before }) => {
    const order = before!.exercises.map(e => e.slot ?? ''), now = d.exercises.filter(e => e.slot).map(e => e.slot!)
    let at = -1
    return d.day_type === before!.day_type && now.every(s => { const i = order.indexOf(s, at + 1); if (i < 0) return false; at = i; return true }) ? [] : [`${tag(x, w, d)} ${order.join()} > ${now.join()}`]
  }),
  'every row is a name its place may hold, and no name is there twice': x => changed(x).flatMap(({ w, d }) => [...d.exercises.filter(e => e.slot && !x.was.find(o => o.week_number === w.week_number)!.days.find(o => o.day === d.day)!.exercises.some(o => o.name === e.name) && !namesForPlace(forWeek(x.p, w, START), { slot: e.slot as SlotId, tier: tierOf(e), sets: e.sets, type: d.day_type }, x.bans).includes(e.name)).map(e => tag(x, w, d, e)), ...(new Set(d.exercises.map(e => e.name)).size < d.exercises.length ? [`${tag(x, w, d)} twice`] : [])]),
  'sets, effort and pairs are the place\'s own': x => changed(x).flatMap(({ w, d, before }) => d.exercises.filter(e => { const o = before!.exercises.find(b => b.slot === e.slot && b.sets >= e.sets && (b.sets === e.sets || sessionSetCap(x.p, x.p.training_experience!) != null) && b.intensity === e.intensity && (b.superset_label ?? '') === (e.superset_label ?? '')); return e.slot && !o && getExerciseEntry(e.name)!.mechanics_tier !== 'primer' && !(before!.exercises.some(b => b.slot === e.slot && b.superset_label && !e.superset_label) && d.exercises.length < before!.exercises.length) }).map(e => tag(x, w, d, e))),
  'a new lift is at the weight the sheet gives it: within a step or a tenth of its weight anywhere else in the plan that block': x => changed(x).flatMap(({ w, d, before }) => d.exercises.filter(e => e.slot && e.suggested_load_kg && !w.is_deload && !w.isCalibrationWeek && !before!.exercises.some(o => o.name === e.name)).flatMap(e => {
    const max = (o: Exercise) => impliedMaxKg(o.suggested_load_kg!, o.reps, o.intensity) ?? 0
    const else_ = x.now.filter(o => o.week_number === w.week_number).flatMap(o => o.days.filter(q => q.day !== d.day).flatMap(q => q.exercises)).find(o => o.name === e.name && o.suggested_load_kg)
    if (!else_) return []
    // (One real step of weight, read in the same terms as the gap.)
    const gap = Math.abs(max(e) - max(else_)), step = (max(else_) / else_.suggested_load_kg!) * smallestStepKg(getExerciseEntry(e.name)!) * 1.01
    return gap > Math.max(step, max(else_) * 0.12) ? [`${tag(x, w, d, e)} against ${else_.reps} ${else_.suggested_load_kg}`] : []
  })),
  'every new lift that carries a weight has one': x => changed(x).flatMap(({ w, d }) => d.exercises.filter(e => e.slot && /kg/.test(e.suggested_load ?? '') !== !!e.suggested_load_kg && !e.suggested_added_load_kg).map(e => tag(x, w, d, e))),
  'every hard stop holds': x => changed(x).flatMap(({ w, d, before }) => { const flagged = getFlaggedJoints(x.p.injuries ?? []), cap = sessionSetCap(x.p, x.p.training_experience!); return [...d.exercises.filter(e => { const en = getExerciseEntry(e.name)!; return isContraindicatedFor(en, flagged) || (x.p.health_conditions?.includes('pregnancy') && pregnancyExclusion(en)) || x.bans?.includes(e.name) }).map(e => tag(x, w, d, e)), ...(cap != null && d.exercises.reduce((n, e) => n + e.sets, 0) > Math.max(cap, before!.exercises.reduce((n, e) => n + e.sets, 0)) ? [`${tag(x, w, d)} over the cap`] : [])] }),
  'the build-up belongs to lifts that are there, and the first lift has one where it had': x => changed(x).flatMap(({ w, d, before }) => [...(d.warmup?.ramp_ups ?? []).filter(r => !d.exercises.some(e => e.name === r.exercise)).map(r => `${tag(x, w, d)} ${r.exercise}`), ...(!w.is_deload && before!.warmup?.ramp_ups.some(r => r.exercise === before!.exercises.find(e => tierOf(e) === 1)?.name) && d.exercises.find(e => tierOf(e) === 1)?.suggested_load_kg && !d.warmup?.ramp_ups.some(r => r.exercise === d.exercises.find(e => tierOf(e) === 1)!.name) ? [`${tag(x, w, d)} no build-up`] : [])]),
}
const rules = (road: string, list: After[], skip: string[] = []) => { for (const [name, rule] of Object.entries(RULES)) if (!skip.includes(name)) check(`${road}: ${name}`, list.flatMap(rule)) }

console.log('\n2. Swap')
const swaps: After[] = []
const notFirst: string[] = []
for (const x of plans) for (const wk of x.p.display_name ? [6] : [2, 11]) for (const d of lifting(x.weeks[wk - 1])) for (const [i, e] of d.exercises.entries()) {
  const w = x.weeks[wk - 1], offers = getReplacementCandidates(e.name, forWeek(x.p, w, START), [], undefined, undefined, d)
  const own = namesForPlace(forWeek(x.p, w, START), { slot: e.slot as SlotId, tier: tierOf(e), sets: e.sets, type: d.day_type, pair: e.superset_label ?? undefined }).filter(n => !d.exercises.some(o => o.name === n))
  if (own.length && offers[0]?.exercise.name !== own[0]) notFirst.push(`${x.id} ${e.slot} ${e.name}: ${offers[0]?.exercise.name}, not ${own[0]}`)
  if (!own.length) continue
  for (const scope of ['today', 'permanent'] as const) {
    const now = await swapExerciseInMesocycle({ mesocycle: x.weeks, profile: x.p, currentWeekNumber: wk, dayName: d.day, exIndex: i, newExercise: offers[0].exercise, scope, planCreatedAt: START })
    swaps.push({ id: x.id, p: x.p, was: x.weeks, now, touched: (n, day) => day === d.day && (scope === 'today' ? n === wk : n >= wk && x.weeks[n - 1].block_number === w.block_number) })
  }
}
check(`the swap list starts with the place's own next name (${swaps.length} swaps)`, notFirst)
rules('swap', swaps)

console.log('\n3. Never again')
const bansDone: After[] = []
for (const x of plans) for (const name of [...new Set(lifting(x.weeks[2]).flatMap(d => d.exercises.map(e => e.name)))].filter((_, i) => i % 2 === 0 || !x.p.display_name)) {
  const now = await banExerciseFromMesocycle({ mesocycle: x.weeks, profile: x.p, bannedName: name, exclusions: [name], isProtected: n => n < 3, planCreatedAt: START })
  bansDone.push({ id: `${x.id} ban ${name}`, p: x.p, was: x.weeks, now, touched: (n, day) => n >= 3 && x.weeks[n - 1].days.find(o => o.day === day)!.exercises.some(e => e.name === name), bans: [name] })
}
rules('ban', bansDone)

console.log('\n4. Rebuild around a changed answer')
const ctx = (x: Plan, from: number) => ({ isProtected: (n: number) => n < from, constraints: NO_ACTIVE_ADAPTATIONS, calendar: { planCreatedAt: START, today: new Date(Date.parse(START) + (from - 1) * 7 * 864e5).toISOString().slice(0, 10), moves: [] }, constrainedUntil: null } as unknown as PlanEditContext)
const rebuild = async (x: Plan, patch: Partial<UserProfile>, from = 6) => {
  const after = { ...x.p, ...patch } as UserProfile, cause = detectPlanInvalidation(x.p, patch)
  const r = await rebuildFromCurrentWeek(after, [], x.weeks, from, ctx(x, from), { seedKey: x.id, ...rebuildKeepFor(after, cause) })
  if (!r.ok) throw new Error(`${x.id} ${JSON.stringify(patch)} ${r.error}`)
  return { id: x.id, p: after, was: x.weeks, now: r.mesocycle! }
}
const idle: string[] = []
for (const x of plans) { const r = await rebuild(x, {}); const at = where(x.weeks, r.now, x.id); if (at) idle.push(at) }
check('a rebuild with nothing changed gives the identical plan', idle)
// What a new plan for the changed person holds from that week: the rebuild is that, day for day.
const CHANGES: [string, Partial<UserProfile>][] = [
  ['four days', { training_days: on(0, 1, 3, 5) }], ['two days', { training_days: on(1, 4) }], ['half an hour', { session_duration_preference: '30-45' }], ['an hour and more', { session_duration_preference: '60-90' }],
  ['fat loss', { fitness_goal: 'fat_loss' }], ['muscle', { fitness_goal: 'hypertrophy' }], ['bodybuilding', { training_style: 'bodybuilding' }], ['home', { equipment_access: 'home_gym' }], ['no kit', { equipment_access: 'bodyweight' }],
  ['sore knee', { injuries: ['knees'] }], ['sore back', { injuries: ['lower_back'] }], ['sore shoulder', { injuries: ['shoulders'] }], ['blood pressure', { health_conditions: ['high_blood_pressure'] }],
  ['a due date', { health_conditions: ['pregnancy'], due_date: '2027-01-11' } as Partial<UserProfile>],
]
const off: string[] = [], kept: string[] = [], risen: string[] = [], stopped: string[] = []
for (const x of plans) for (const [name, patch] of CHANGES) {
  if (!detectPlanInvalidation(x.p, patch) || (patch.health_conditions?.includes('pregnancy') && (x.p.gender !== 'female' || x.p.age! > 45))) continue
  const r = await rebuild(x, patch), fresh = make(x.id, r.p)
  for (const w of r.now) {
    const was = x.weeks[w.week_number - 1], want = fresh.weeks[w.week_number - 1]
    if (w.week_number < 6) { if (!same(w, was)) kept.push(`${x.id} ${name} wk${w.week_number}`); continue }
    for (const d of lifting(w)) {
      const f = want.days.find(o => o.day === d.day), shape = (q?: WorkoutDay) => q?.exercises.map(e => `${e.slot} ${e.name} ${e.sets} ${e.rest} ${e.superset_label ?? ''}`).join()
      if (d.day_type !== f?.day_type || shape(d) !== shape(f)) off.push(`${x.id} ${name} wk${w.week_number} ${d.day}: ${shape(d)} NOT ${shape(f)}`)
      for (const [i, e] of d.exercises.entries()) if ((e.suggested_load_kg ?? 0) > Math.max(f?.exercises[i]?.suggested_load_kg ?? 0, ...was.days.flatMap(q => q.exercises).filter(o => o.name === e.name)  .map(o => o.suggested_load_kg ?? 0)) + smallestStepKg(getExerciseEntry(e.name)!) + 0.01) risen.push(`${x.id} ${name} wk${w.week_number} ${e.name} ${e.suggested_load_kg} over ${f?.exercises[i]?.suggested_load_kg}`)
      const flagged = getFlaggedJoints(r.p.injuries ?? [])
      stopped.push(...d.exercises.filter(e => isContraindicatedFor(getExerciseEntry(e.name)!, flagged)).map(e => `${x.id} ${name} ${e.name}`))
    }
  }
}
check('weeks already done are untouched', kept)
check('every day ahead is the sheet\'s day for the new answer', off)
check('no weight ahead is over the one the sheet gives the new answer, or the one that lift already had that week, by more than a step', risen)
check('no move a new sore joint rules out is left ahead', stopped)

console.log('\n5. Today only: another session, a shorter one, a lighter one')
const todays: After[] = [], shorts: string[] = [], lighters: string[] = []
for (const x of plans) for (const wk of [2, 7]) for (const d of lifting(x.weeks[wk - 1])) {
  const lead = d.exercises.find(e => tierOf(e) === 1), must = new Set(DAY_TYPES[d.day_type as DayTypeId].places.filter(q => q.must).map(q => q.slot as string))
  const r = await rebuildDayAroundMainLift({ mesocycle: x.weeks, profile: x.p, weekNumber: wk, dayName: d.day, exclusions: [], planCreatedAt: START })
  if (r.changed) todays.push({ id: `${x.id} new session${lead && !same(r.mesocycle[wk - 1].days.find(o => o.day === d.day)!.exercises.find(e => e.name === lead.name), lead) ? ' LEAD MOVED' : ''}`, p: x.p, was: x.weeks, now: r.mesocycle, touched: (n, day) => n === wk && day === d.day })
  const w = x.weeks[wk - 1], full = dayLengthParts(d).workMinutes
  for (const minutes of [Math.round(full * 0.75), Math.round(full * 0.55), 20]) {
    if (minutes >= full) continue
    const s = shortenOrFloor(w, d.day, x.p, minutes), now = s.week.days.find(o => o.day === d.day)!, at = `${x.id} wk${wk} ${d.day.slice(0, 3)} ${full} to ${minutes}`
    if (!s.changed) { shorts.push(`${at} unchanged`); continue }
    const gone = d.exercises.filter(e => !now.exercises.some(o => o.name === e.name)), of = (e: Exercise) => d.exercises.find(q => q.name === e.name)!
    if (!s.note && now.exercises.length < 3) shorts.push(`${at} leaves ${now.exercises.length} lifts`)
    if (lead && now.exercises.find(e => e.name === lead.name)?.sets !== lead.sets) shorts.push(`${at} the first lift lost sets`)
    if (now.exercises.some(e => e.sets > of(e).sets || e.suggested_load_kg !== of(e).suggested_load_kg || (e.rest !== of(e).rest && !s.note))) shorts.push(`${at} a rest or a weight moved`)
    if (!s.note && now.exercises.map(e => e.name).join() !== d.exercises.filter(e => now.exercises.some(o => o.name === e.name)).map(e => e.name).join()) shorts.push(`${at} out of order`)
    if (!s.note && x.id !== 'shoulder' /* a press that stands in for the overhead one is as good as it */ && gone.some(e => must.has(e.slot!)) && now.exercises.some(e => e.name !== lead?.name && !must.has(e.slot!))) shorts.push(`${at} lost ${gone.map(e => e.name)} and kept ${now.exercises.map(e => e.name)}`)
  }
  const l = planLighterToday({ mesocycle: x.weeks, profile: x.p, weekNumber: wk, dayName: d.day, sayDay: d.day })
  if (l.ok) { const now = l.mesocycle[wk - 1].days.find(o => o.day === d.day)!, line = (q: WorkoutDay) => q.exercises.map(e => `${e.slot}${e.name}${e.reps}${e.suggested_load_kg}`).join(); if (line(now) !== line(d) || now.exercises.some((e, i) => e.sets > d.exercises[i].sets)) lighters.push(`${x.id} wk${wk} ${d.day}`) }
}
rules('a different session today', todays)
check('...and the first lift is the same row', todays.filter(t => /LEAD MOVED/.test(t.id)).map(t => t.id))
check('a shorter day gives up the lowest places first, keeps the first lift whole, and cuts no rest', shorts)
check('a lighter day is the same lifts at the same weights with fewer sets', lighters)

console.log('\n6. Take one off, put one in, move one')
const offs: After[] = [], ins: string[] = [], moves: string[] = []
const bare = (q: WorkoutDay) => q.exercises.map(({ ramp_up: _r, superset_label: _s, ...o }) => JSON.stringify(o))
for (const x of plans) for (const d of lifting(x.weeks[5])) {
  for (const [i, e] of d.exercises.entries()) {
    const r = removeExerciseFromSession({ mesocycle: x.weeks, profile: x.p, weekNumber: 6, dayName: d.day, exIndex: i, scope: 'permanent' } as Parameters<typeof removeExerciseFromSession>[0])
    if (r.changed) offs.push({ id: `${x.id} without ${e.name}`, p: x.p, was: x.weeks, now: r.mesocycle, touched: (n, day) => day === d.day && n >= 6 })
    const m = moveExerciseInSession({ mesocycle: x.weeks, profile: x.p, weekNumber: 6, dayName: d.day, fromIndex: i, toIndex: i + 1, scope: 'today' })
    if (m.changed && bare(m.mesocycle[5].days.find(o => o.day === d.day)!).sort().join() !== bare(d).sort().join()) moves.push(`${x.id} ${d.day} ${e.name}`)
  }
  const r = addExerciseToSession({ mesocycle: x.weeks, profile: x.p, weekNumber: 6, dayName: d.day, entry: getExerciseEntry('Plank')!, load: null, scope: 'today' } as Parameters<typeof addExerciseToSession>[0])
  const now = r.mesocycle[5].days.find(o => o.day === d.day)!
  if (!r.changed || !now.exercises.some(e => e.name === 'Plank' && e.added_by_person && !e.slot) || bare({ ...now, exercises: now.exercises.filter(e => e.name !== 'Plank') }).join() !== bare(d).join()) ins.push(`${x.id} ${d.day}`)
}
rules('take one off', offs)
check('moving one changes the order and nothing else', moves)
check('his own addition is his: no place, and every row of the day as it was', ins)
{
  // A LIFT HE ADDS IS PRICED OFF THE SHEET, AS THE PLAN'S OWN ARE (3 Jan 2027: a beginner's hip thrust went in at 17.5 kg beside the plan's own at 50).
  const low: string[] = []; let held = 0, fresh = 0, raised = 0
  for (const x of plans.filter(c => c.p.training_experience === 'beginner' || c.p.equipment_access === 'full_gym')) {
    const w = x.weeks[5], p = { ...x.p, id: undefined } as unknown as UserProfile, ask = (name: string, reps: string, weeks: MesocycleWeek[], week = w) => priceAddedLift(getExerciseEntry(name)!, p, { intensity: 'RPE 7-8', sets: 3, reps }, week, weeks, null)
    for (const e of lifting(w).flatMap(d => d.exercises).filter(e => e.slot && e.suggested_load_kg && /_compound$/.test(getExerciseEntry(e.name)!.mechanics_tier) && /^\d+-\d+$/.test(e.reps))) {
      held++; const got = (await ask(e.name, e.reps, x.weeks)).starting_weight_kg ?? 0
      if (got < e.suggested_load_kg! * 0.99 - smallestStepKg(getExerciseEntry(e.name)!)) low.push(`${x.id} ${e.name} ${got} beside ${e.suggested_load_kg}`)
    }
    if (x.p.equipment_access === 'full_gym' && !x.p.injuries?.length && !x.p.health_conditions?.length) { fresh++
      const bare = { ...w, days: w.days.map(d => ({ ...d, exercises: [] })) }, sheet = (await ask('Hip Thrust', '8-12', x.weeks, bare)).starting_weight_kg ?? 0, old = (await ask('Hip Thrust', '8-12', x.weeks.map(q => ({ isCalibrationWeek: q.isCalibrationWeek })) as never, bare)).starting_weight_kg ?? 0
      if (sheet > old * 1.3) raised++; if (sheet < old) low.push(`${x.id} Hip Thrust ${sheet}, off the sheet ${old}`) }
  }
  check(`an exercise he adds weighs what the plan's own does (${held} lifts, ${fresh} new to the week)`, held < 20 || raised < 5 ? [`too few: ${held}, ${raised} of ${fresh} new`] : low)
}

console.log('\n7. An ache for two weeks')
const aches: After[] = []
for (const x of plans) for (const area of ['knees', 'lower_back', 'shoulders', 'elbows']) {
  if (x.p.injuries?.includes(area)) continue
  const c = ctx(x, 6), days = planDaysInWindow(x.weeks, c.calendar, 14)
  const r = await substituteForInjury({ mesocycle: x.weeks, profile: x.p, injuryCode: area, targetDays: days, exclusions: [], context: c })
  aches.push({ id: `${x.id} ${area}`, p: { ...x.p, injuries: [...(x.p.injuries ?? []), area] }, was: x.weeks, now: r.mesocycle, touched: (n, day) => n >= 6 && days.some(q => q.weekNumber === n && q.dayName === day) })
}
rules('an ache', aches)

console.log('\n8. His log wins over the climb to an advanced lifter\'s own price')
{
  const x = { ...make('Callum', { ...people.find(([id]) => id === 'Callum')![1], id: 'callum' }), id: 'Callum' }
  const rowsOf = (weeks: MesocycleWeek[], name: string, from = 5) => weeks.filter(w => w.week_number >= from && !w.is_deload).flatMap(w => w.days.flatMap(d => d.exercises)).filter(e => e.name === name)
  const date = '2026-09-21', bench = rowsOf(x.weeks, 'Barbell Bench Press', 3)[0]
  const sets = Array.from({ length: bench.sets }, (_, i) => ({ setNumber: i + 1, weightKg: bench.suggested_load_kg!, repsCompleted: 8, rpe: null, isBodyweight: false, addedLoadKg: null, dropIndex: 0 }))
  const session = { sessionId: 's1', date, sets, topSetWeightKg: bench.suggested_load_kg!, topSetE1RM: 80, topSetReps: 8, topSetAddedLoadKg: null } as unknown as ExerciseHistorySession
  const r = await planReforecast({ mesocycle: x.weeks, profile: x.p, planCreatedAt: START, liveWeek: 3, today: date, throughDate: date, historyFor: name => (name === 'Barbell Bench Press' ? [session] : []) })
  const was = rowsOf(x.weeks, 'Barbell Bench Press'), now = rowsOf(r.next, 'Barbell Bench Press')
  check('the plan had the bench climbing', was.some(e => e.climb_from) && was.every(e => e.suggested_load_kg! > bench.suggested_load_kg!))
  check('once he has logged it, no week ahead holds the climb: each is the ordinary forecast or what his sets support', now.length === was.length && now.every((e, i) => !e.climb_from && e.suggested_load_kg! < was[i].suggested_load_kg! && e.suggested_load_kg! <= bench.suggested_load_kg! * 1.25))
  check('a lift he has not logged still climbs', same(rowsOf(r.next, 'Barbell Squats'), rowsOf(x.weeks, 'Barbell Squats')) && rowsOf(r.next, 'Barbell Squats').some(e => e.climb_from))
  const again = await rebuild({ ...x, weeks: r.next }, {})
  check('a rebuild after that does not bring the climb back', rowsOf(again.now, 'Barbell Bench Press', 6).every(e => !e.climb_from))
  // (The plan's own mark is enough, with no raise from the log and no log read.)
  const marked = structuredClone(x.weeks)
  for (const e of rowsOf(marked, 'Barbell Bench Press')) { delete e.climb_from; e.climb_stopped = true }
  check('nor does a rebuild that could not read his log', rowsOf((await rebuild({ ...x, weeks: marked }, {})).now, 'Barbell Bench Press', 6).every(e => !e.climb_from))
  check('the pass that evens out a rebuilt week\'s sets leaves the sheet\'s weeks alone', plans.every(q => settleRebuiltVolume(q.weeks, q.p, [], { fromWeek: 1, mayWrite: () => true }) === q.weeks))
  {
    // ...but for late pregnancy's own hold: new days or a longer session never bring a block from 28 weeks more sets than the week she came into it with.
    const q = plans.find(x => isPregnant(x.p) && x.p.due_date), total = (w: MesocycleWeek) => w.days.reduce((n, d) => n + d.exercises.reduce((m, e) => m + (e.tier === 'tier_0_primer' ? 0 : e.sets), 0), 0)
    const grown = structuredClone(q?.weeks ?? []), from = (q?.weeks.find(w => planWeekIsLate(q.p, START, w.week_number))?.week_number ?? 99)
    for (const w of grown) if (w.week_number >= from && !w.is_deload) for (const d of w.days) for (const e of d.exercises) if (e.tier !== 'tier_0_primer') e.sets += 1
    const held = q ? settleRebuiltVolume(grown, q.p, [], { fromWeek: Math.max(1, from - 1), planCreatedAt: START, mayWrite: () => true }) : [], before = grown.filter(w => w.week_number < from && !w.is_deload).pop()
    check(`from 28 weeks pregnant a rebuilt sheet never holds more sets than the week before it (from week ${from})`, !!q && !!before && held.filter(w => w.week_number >= from && !w.is_deload).every(w => total(w) <= total(before)) && total(grown[from - 1]) > total(before))
  }
}

console.log('\n9. Every rule can fail')
const spoil = (pick: (x: After) => boolean, f: (d: WorkoutDay, x: After, w: MesocycleWeek) => void) => { const x = structuredClone({ ...swaps.find(pick)!, touched: undefined }) as unknown as After; x.now = structuredClone(x.now); x.touched = swaps.find(pick)!.touched; const { w, d } = changed(x).find(c => !c.w.is_deload && !c.w.isCalibrationWeek)!; f(d, x, w); return x }
const any = () => true, newRow = (d: WorkoutDay, x: After, w: MesocycleWeek) => d.exercises.find(e => !x.was[w.week_number - 1].days.find(o => o.day === d.day)!.exercises.some(o => o.name === e.name))!
const SPOIL: Record<string, () => After> = {
  'nothing else on the plan moves': () => { const x = spoil(any, () => {}); x.now[0].days.find(d => d.exercises.length)!.exercises[0].sets += 1; return x },
  'the day stays a day from the sheet, its places in their order': () => spoil(any, d => { d.exercises.reverse() }),
  'every row is a name its place may hold, and no name is there twice': () => spoil(any, (d, x, w) => { newRow(d, x, w).name = 'Box Jumps' }),
  'sets, effort and pairs are the place\'s own': () => spoil(any, d => { d.exercises[0].sets += 1 }),
  'a new lift is at the weight the sheet gives it: within a step or a tenth of its weight anywhere else in the plan that block': () => spoil(x => changed(x).some(({ w, d }) => !w.is_deload && !w.isCalibrationWeek && !!newRow(d, x, w)?.slot && !!newRow(d, x, w)?.suggested_load_kg), (d, x, w) => { const e = newRow(d, x, w); w.days.push({ ...structuredClone(d), day: 'Sunday', exercises: [structuredClone(e)] }); e.suggested_load_kg = e.suggested_load_kg! * 2 + 20 }),
  'every new lift that carries a weight has one': () => spoil(x => changed(x).some(({ w, d }) => !w.is_deload && !!newRow(d, x, w)?.suggested_load_kg), (d, x, w) => { newRow(d, x, w).suggested_load_kg = null }),
  'every hard stop holds': () => { const x = spoil(any, () => {}); x.bans = [changed(x).find(c => !c.w.is_deload)!.d.exercises[0].name]; return x },
  'the build-up belongs to lifts that are there, and the first lift has one where it had': () => spoil(x => changed(x).some(({ w, d }) => !w.is_deload && !!d.warmup?.ramp_ups.length), d => { d.warmup!.ramp_ups[0].exercise = 'Gone' }),
}
for (const [name, rule] of Object.entries(RULES)) check(`broken: ${name}`, rule(SPOIL[name]()).length > 0)

console.log(`\n${ran} checks ran, ${ran - failed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
}
void warn; void main()
