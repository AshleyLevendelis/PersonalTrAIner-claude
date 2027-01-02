// test:blueprint-roads. The roads that change a plan from the session blueprints, or turn an old plan into one, beyond the edits in test:blueprint-edits
// (docs/plans/session-blueprints/blueprints.md (p)). Above all "Update my plan": how everybody who already has a plan gets the new one.
process.env.PLAN_SOURCE = 'blueprint'
import { setDumbbellRack } from '../src/lib/dumbbell-rack'
import { readFileSync } from 'fs'
import { generateExercisePlan, generateMesocycle, getFlaggedJoints, isEquipmentAllowed, resetRandomSource, setRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { fromSource } from '../src/lib/plan-source'
import { getExerciseEntry, isContraindicatedFor } from '../src/lib/exercise-db'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { buildDayGuard, planDayDate } from '../src/lib/plan-guard'
import { makePlanUpdateController } from '../src/lib/plan-update'
import { PLAN_ENGINE_VERSION, latestVersionFor, planIsOlder, stampEngineVersion, type PlanUpdateMemory } from '../src/lib/plan-version'
import { getReplacementCandidates, swapExerciseInMesocycle } from '../src/lib/mesocycle-edit'
import { addExerciseToSession } from '../src/lib/session-edit'
import { onSheet, pricedFor, sheetBlockOf } from '../src/lib/blueprint-edit'
import { impliedMaxKg, loadingMode, smallestStepKg } from '../src/lib/load-prescription'
import { pregnancyExclusion } from '../src/lib/pregnancy-rules'
import { layoffStatus } from '../src/lib/layoff'
import { planComeBack, planEasingBack } from '../src/lib/come-back-plan'
import { buildRestartedPlan } from '../src/lib/plan-restart'
import { patchBlockFromLiftedKg } from '../src/lib/beat-target-offer'
import { priceLaterBlocksFromMax } from '../src/lib/calibration-anchor'
import { lifterContextOf } from '../src/lib/lifter-context'
import { planReadinessLighter } from '../src/lib/readiness'
import { dropExtras, easierWeek, repeatBlock, repeatWeek } from '../src/lib/smart-blocks-apply'
import { confirmSessionKindToday, planSessionKindToday } from '../src/lib/session-kind'
import { revertAdaptationChanges, substituteForInjury } from '../src/lib/plan-adaptations'
import { planDaysInWindow } from '../src/lib/plan-guard'
import { planKitChange } from '../src/lib/kit-change'
import { repriceForCorrectedProfile } from '../src/lib/reprice-plan'
import { rebuildFromCurrentWeek, rebuildKeepFor } from '../src/lib/plan-invalidation'
import { forWeek } from '../src/lib/edit-week'
import { placeSavedCompounds } from '../src/lib/compound-repair'
import { repricePrimerSlots } from '../src/lib/primer-repair'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, faults: string[] | boolean) => {
  ran++
  const bad = Array.isArray(faults) ? faults : faults ? [] : ['no']
  if (!bad.length) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}: ${bad.length} e.g. ${bad.slice(0, Number(process.env.SHOW ?? 4)).join(' | ')}`) }
}
const START = '2026-09-07T08:00:00.000Z', WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const on = (...n: number[]) => WEEK.map((day, i) => ({ day, available: n.includes(i) }))
const base = { age: 34, gender: 'male', height_cm: 178, weight_kg: 78, activity_level: 'moderate', fitness_goal: 'hypertrophy', start_preference: 'train', equipment_access: 'full_gym', training_days: on(0, 2, 4), preferred_time: 'morning', dietary_preferences: [], session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation', macro_calculation_mode: 'STANDARD_STATIC', training_style: 'hybrid', training_experience: 'intermediate', coaching_persona: 'supportive', injuries: [], health_conditions: [], recovery_capacity: 'moderate', conditioning_preference: 'tolerate' } as unknown as UserProfile
const people: [string, UserProfile][] = [
  ...(JSON.parse(readFileSync('scripts/blueprint-people.json', 'utf8')) as UserProfile[]).map(p => [p.display_name ?? '?', p] as [string, UserProfile]),
  ['knee', { ...base, injuries: ['knees'], training_days: on(0, 1, 3, 4) }], ['back', { ...base, injuries: ['lower_back'], training_experience: 'novice' }], ['shoulder', { ...base, injuries: ['shoulders'], gender: 'female', weight_kg: 64 }],
  ['pregnant', { ...base, gender: 'female', weight_kg: 66, height_cm: 167, health_conditions: ['pregnancy'], due_date: '2027-02-01' } as UserProfile],
  ['seventy', { ...base, age: 70, training_experience: 'beginner', fitness_goal: 'functional' }], ['home', { ...base, equipment_access: 'home_gym', training_experience: 'novice' }], ['no kit', { ...base, equipment_access: 'bodyweight', training_experience: 'novice', fitness_goal: 'fat_loss' }],
].map(([id, p]) => [id, { ...(p as UserProfile), id: `roads-${id}` }] as [string, UserProfile])
const quiet = async <T>(f: () => T | Promise<T>): Promise<T> => { const was = [console.log, console.warn, console.error]; console.log = console.warn = console.error = () => {}; try { return await f() } finally { [console.log, console.warn, console.error] = was } }
const make = (id: string, p: UserProfile, source: 'scored' | 'blueprint', bans: string[] = []): Promise<MesocycleWeek[]> => quiet(() => {
  setRandomSource(seededRngFromKey(id))
  const weeks = fromSource(source, () => generateMesocycle(p, structuredClone(generateExercisePlan(p, bans).plan), bans, undefined, START))
  resetRandomSource()
  return stampEngineVersion(weeks, { liveWeek: 1 }, undefined, source === 'scored' ? PLAN_ENGINE_VERSION - 1 : PLAN_ENGINE_VERSION)
})
const sheetPlanned = (ws: MesocycleWeek[]) => ws.some(w => w.days.some(onSheet))
const lifting = (w: MesocycleWeek) => w.days.filter(d => d.exercises.length)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const tag = (id: string, w: MesocycleWeek, d?: WorkoutDay, e?: Exercise) => `${id} wk${w.week_number}${d ? ` ${d.day.slice(0, 3)}` : ''}${e ? ` ${e.slot ?? '-'} ${e.name} ${e.sets}x${e.reps} ${e.suggested_load_kg ?? ''}` : ''}`
const dateIn = (week: number, day: number) => new Date(Date.parse(START) + ((week - 1) * 7 + day) * 864e5).toISOString().slice(0, 10)
const calendar = (today: string) => ({ planCreatedAt: START, today, moves: [] })
const contextFor = (weeks: MesocycleWeek[], today: string, logged: string[]): PlanEditContext => ({ isProtected: buildDayGuard(weeks, { ...calendar(today), loggedDates: logged, closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: calendar(today), constrainedUntil: null })

async function main() {
  // ------------------------------------------------------------------------------------------------ 1. "Update my plan"
  console.log('\n1. An old plan becomes a blueprint one (\"Update my plan\")')
  const LIVE = 6, TODAY = dateIn(LIVE, 2)
  interface Updated { id: string; p: UserProfile; old: MesocycleWeek[]; now: MesocycleWeek[]; back: MesocycleWeek[]; offer: string; again: string; coach: string; bans: string[]; swap?: { from: string; to: string; weeks: number[] }; his?: { name: string; kg: number; reps: string; intensity?: string }; lines: string[] }
  const updated: Updated[] = []
  for (const [id, p] of people) {
    const bans = ['Lat Pulldown', 'Cable Curls']
    let old = await make(id, p, 'scored', bans)
    // A swap he made for the rest of the block, an exercise he put in, and a lift his own sets have taken past the plan.
    const day = lifting(old[LIVE - 1]).find(d => planDayDate(START, LIVE, d.day)! >= TODAY) ?? lifting(old[LIVE - 1])[0]
    const fresh = await make(id, p, 'blueprint', bans), sheetNames = new Set(fresh.slice(LIVE).flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name))))
    // (For every second person, one the sheet has neither side of.)
    const choices = (i: number) => getReplacementCandidates(day.exercises[i].name, p, bans, undefined, undefined, day).slice(0, people.findIndex(o => o[0] === id) % 2 ? 1 : 12)
    const off = people.findIndex(o => o[0] === id) % 2 ? -1 : day.exercises.findIndex((e, i) => e.tier !== 'tier_0_primer' && e.suggested_load_kg && !sheetNames.has(e.name) && choices(i).some(c => !sheetNames.has(c.exercise.name)))
    const at = off >= 0 ? off : day.exercises.findIndex(e => e.tier === 'tier_2_compound' && e.suggested_load_kg)
    let swap: Updated['swap']
    if (at >= 0) {
      const from = day.exercises[at], to = choices(at).find(c => off < 0 || !sheetNames.has(c.exercise.name))
      if (to) { old = await quiet(() => swapExerciseInMesocycle({ mesocycle: old, profile: p, currentWeekNumber: LIVE, dayName: day.day, exIndex: at, newExercise: to.exercise, scope: 'permanent', planCreatedAt: START })); swap = { from: from.name, to: to.exercise.name, weeks: old.filter(w => w.week_number >= LIVE && w.days.some(d => d.exercises.some(e => e.swapped_for === from.name))).map(w => w.week_number) } }
    }
    const added = addExerciseToSession({ mesocycle: old, profile: p, weekNumber: LIVE, dayName: day.day, entry: getExerciseEntry('Plank')!, load: null, scope: 'permanent' } as Parameters<typeof addExerciseToSession>[0])
    if (added.changed) old = added.mesocycle
    old = structuredClone(old)
    // (For every second person the old generator guessed high.)
    const odd = people.findIndex(o => o[0] === id) % 2 === 1
    if (odd) for (const w of old) if (w.week_number > LIVE) for (const e of w.days.flatMap(d => d.exercises)) if (e.suggested_load_kg) e.suggested_load_kg = Math.round(e.suggested_load_kg * 1.25 / 2.5) * 2.5
    const his = old[LIVE].days.flatMap(d => d.exercises).find(e => e.suggested_load_kg && sheetNames.has(e.name) && !e.swapped_for && !/deload/.test(e.intensity ?? '') && e.tier !== 'tier_0_primer')
    if (his && !odd) his.suggested_load_kg = Math.round(his.suggested_load_kg! * 1.3 / 2.5) * 2.5
    if (his) for (const w of old) if (w.week_number > LIVE && !w.is_deload) for (const e of w.days.flatMap(d => d.exercises)) if (e.name === his.name) { e.suggested_load_kg = his.suggested_load_kg; e.load_source = 'log_forecast' }
    // (And for the rest it is not in the old plan's later blocks at all.)
    if (his && !odd) for (const w of old) if (w.week_number > LIVE + 2) for (const d of w.days) if (d.exercises.length > 3) d.exercises = d.exercises.filter(e => e.name !== his.name)
    const memory: PlanUpdateMemory = { landing: null }
    let live = old
    const logged = lifting(old[LIVE - 1]).map(d => planDayDate(START, LIVE, d.day)!).filter(d => d < TODAY).concat(old.slice(0, LIVE - 1).flatMap(w => lifting(w).map(d => planDayDate(START, w.week_number, d.day)!)))
    const controller = () => makePlanUpdateController({ profile: p, mesocycle: live, planCreatedAt: START, exclusions: bans, liveWeek: LIVE, today: TODAY, paused: false, loadContext: async () => contextFor(live, TODAY, logged), save: async () => {}, show: (w: MesocycleWeek[]) => { live = w }, memory, now: () => 1_000_000 } as Parameters<typeof makePlanUpdateController>[0])
    const before = structuredClone(old), trial = await quiet(() => controller().plan())
    const r = trial.kind === 'offer' ? await quiet(() => controller().confirm(trial.seedKey)) : null
    const now = structuredClone(live), again = await quiet(() => controller().plan())
    const undone = await quiet(() => controller().undo())
    updated.push({ id, p, old: before, now, back: undone.ok ? live : [], offer: trial.kind + (r ? ` ${r.ok}` : ''), again: again.kind, coach: '', bans, swap, his: his ? { name: his.name, kg: his.suggested_load_kg!, reps: his.reps, intensity: his.intensity } : undefined, lines: trial.kind === 'offer' ? trial.lines : [] })
  }
  const ahead = (x: Updated) => x.now.flatMap(w => lifting(w).filter(d => planDayDate(START, w.week_number, d.day)! >= TODAY).map(d => ({ w, d })))
  check('everybody is offered it, and it applies', updated.filter(x => x.offer !== 'offer true').map(x => `${x.id} ${x.offer}`))
  check('every week and day behind him is untouched', updated.flatMap(x => x.old.flatMap(w => w.days.filter(d => planDayDate(START, w.week_number, d.day)! < TODAY && !same(d, x.now.find(o => o.week_number === w.week_number)!.days.find(o => o.day === d.day))).map(d => tag(x.id, w, d)))))
  check('every session ahead is the sheet\'s', updated.flatMap(x => ahead(x).filter(({ d }) => !onSheet(d)).map(({ w, d }) => tag(x.id, w, d))))
  const freshOf = new Map<string, MesocycleWeek[]>()
  for (const x of updated) freshOf.set(x.id, await make(x.id, x.p, 'blueprint', x.bans))
  check('...exactly, but for what is his: the same places, sets and rests as a new plan\'s day', updated.flatMap(x => ahead(x).flatMap(({ w, d }) => { const f = freshOf.get(x.id)![w.week_number - 1].days.find(o => o.day === d.day), line = (q?: WorkoutDay) => q?.exercises.filter(e => !e.added_by_person).map(e => `${e.slot} ${e.sets}/${e.swapped_for ? '0s' : e.rest}`).join(); return d.exercises.some(e => e.swapped_for) ? (line(f)?.replace(/\/[^,]*/g, '') === line(d)?.replace(/\/[^,]*/g, '') ? [] : [`${tag(x.id, w, d)} ${line(d)} NOT ${line(f)}`]) : line(f) === line(d) ? [] : [`${tag(x.id, w, d)} ${line(d)} NOT ${line(f)}`] })))
  check('his place is his: the same weeks, blocks, lighter weeks and testing week', updated.flatMap(x => x.now.filter((w, i) => { const o = x.old[i]; return w.week_number !== o.week_number || w.block_number !== o.block_number || w.week_in_block !== o.week_in_block || !!w.is_deload !== !!o.is_deload || !!w.isCalibrationWeek !== !!o.isCalibrationWeek }).map(w => tag(x.id, w))).concat(updated.filter(x => x.now.length !== x.old.length).map(x => `${x.id} ${x.now.length} weeks`)))
  check('a block is called what its work is: the sheet\'s own name, on every week ahead', updated.flatMap(x => x.now.filter(w => w.week_number > LIVE && (w.phase_label !== freshOf.get(x.id)![w.week_number - 1].phase_label || !w.label.includes(`Week ${w.week_number}`))).map(w => `${tag(x.id, w)} ${w.label}`)))
  check('never again stays never again', updated.flatMap(x => ahead(x).flatMap(({ w, d }) => d.exercises.filter(e => x.bans.includes(e.name)).map(e => tag(x.id, w, d, e)))))
  check('every hard stop holds on every day ahead', updated.flatMap(x => ahead(x).flatMap(({ w, d }) => d.exercises.filter(e => { const c = getExerciseEntry(e.name)!; return (isContraindicatedFor(c, getFlaggedJoints(x.p.injuries ?? [])) && !(c.indicated_joints ?? []).some(j => getFlaggedJoints(x.p.injuries ?? []).has(j))) || (!!x.p.health_conditions?.includes('pregnancy') && !!pregnancyExclusion(c)) }).map(e => tag(x.id, w, d, e)))))
  check('his swap is still there in every week he had it', updated.flatMap(x => (x.swap?.weeks ?? []).filter(n => !(n === LIVE) && !x.now[n - 1].days.some(d => d.exercises.some(e => e.name === x.swap!.to))).map(n => `${x.id} wk${n} ${x.swap!.from} > ${x.swap!.to}`)))
  check('...once in the week at most beside the sheet\'s own', updated.flatMap(x => (x.swap?.weeks ?? []).filter(n => x.now[n - 1].days.some(d => d.exercises.filter(e => e.name === x.swap!.to).length > 1)).map(n => `${x.id} wk${n}`)))
  check('the exercise he put in is still there, and still his', updated.flatMap(x => x.now.filter(w => w.week_number > LIVE && x.old[w.week_number - 1].days.some(d => d.exercises.some(e => e.added_by_person)) && !w.days.some(d => d.exercises.some(e => e.name === 'Plank' && e.added_by_person))).map(w => tag(x.id, w))))
  const worth = (e: Pick<Exercise, 'suggested_load_kg' | 'reps' | 'intensity'>) => { const r = /^(\d+)(?:-(\d+))?/.exec(e.reps)!; return e.suggested_load_kg! * (1 + (Number(r[1]) + Number(r[2] ?? r[1])) / 60) }
  // (Where his old plan had the lift that week, his weight of that week. After it, his last one or the sheet's climb on from it. From 28 weeks pregnant, and on a sore joint, a rebuild raises nothing: the standing rule.)
  check(`a weight his sets earned comes with him (${updated.filter(x => x.his).length} people)`, updated.filter(x => x.his).length < 12 ? ['too few'] : updated.filter(x => !['pregnant', 'shoulder'].includes(x.id)).flatMap(x => x.now.filter(w => w.week_number > LIVE && !w.is_deload).flatMap(w => lifting(w).flatMap(d => d.exercises.filter(e => { if (e.name !== x.his?.name || !e.suggested_load_kg || e.swapped_for) return false
    const then = x.old[w.week_number - 1].days.flatMap(q => q.exercises).find(o => o.name === e.name), off = worth(e) - worth(then ?? { suggested_load_kg: x.his.kg, reps: x.his.reps }), slack = worth({ ...e, suggested_load_kg: smallestStepKg(getExerciseEntry(e.name)!) * 3.1 })
    return off < -slack || (!!then && off > slack) }).map(e => `${tag(x.id, w, d, e)} his ${x.his!.reps} at ${x.his!.kg}`)))))
  const plainDays = updated.flatMap(x => ahead(x).filter(({ w, d }) => w.week_number > LIVE && !w.days.some(q => q.exercises.some(e => e.name === x.his?.name || e.swapped_for)) && d).map(o => ({ x, ...o })))
  check(`what the old generator guessed a lift should weigh does not come with it: the sheet's own weights (${plainDays.length} days)`, plainDays.length < 60 ? ['too few'] : plainDays.flatMap(({ x, w, d }) => d.exercises.filter(e => e.slot && e.suggested_load_kg !== freshOf.get(x.id)![w.week_number - 1].days.find(q => q.day === d.day)!.exercises.find(q => q.name === e.name)?.suggested_load_kg).map(e => `${tag(x.id, w, d, e)} NOT ${freshOf.get(x.id)![w.week_number - 1].days.find(q => q.day === d.day)!.exercises.find(q => q.name === e.name)?.suggested_load_kg}`)))
  const placedNew = updated.filter(x => x.swap && freshOf.get(x.id)!.slice(LIVE, 8).some(w => x.swap!.weeks.includes(w.week_number) && !w.days.some(d => d.exercises.some(e => e.name === x.swap!.from || e.name === x.swap!.to))))
  check(`a swap whose old exercise the sheet never had still finds its place (${placedNew.length})`, placedNew.length < 1 ? ['nobody'] : placedNew.flatMap(x => x.swap!.weeks.filter(n => n > LIVE && !x.now[n - 1].days.some(d => d.exercises.some(e => e.name === x.swap!.to && e.swapped_for))).map(n => `${x.id} wk${n} ${x.swap!.from} > ${x.swap!.to}`)))
  check('Undo puts the old plan back exactly', updated.filter(x => !same(x.back, x.old)).map(x => x.id))
  check('and pressing it again says it is up to date', updated.filter(x => x.again !== 'up_to_date').map(x => `${x.id} ${x.again}`))
  check('the card never says his exercises stay where they do not', updated.flatMap(x => x.lines.filter(l => /your other exercises stay/.test(l)).map(() => x.id)))

  // What his sets proved at 6-8 is not the weight for 8-12 (2 Jan 2027: 62.5 for 6-8 came over as 62.5 for 8-12, and the card called it his build-up's).
  {
    const p = { ...people[1][1], training_style: 'bodybuilding' } as typeof people[1][1], name = 'Barbell Bench Press', fresh = await make('his-own', p, 'blueprint'), old = structuredClone(await make('his-own', p, 'scored'))
    const priced = fresh[LIVE].days.flatMap(d => d.exercises).find(e => e.name === name)?.suggested_load_kg ?? 0, kg = Math.round(priced * 0.9 / 2.5) * 2.5
    for (const w of old) for (const e of w.days.flatMap(d => d.exercises)) if (e.name === name && !w.is_deload) Object.assign(e, { suggested_load_kg: kg, reps: '6-8', load_source: 'log_forecast' })
    const r = await quiet(() => rebuildFromCurrentWeek(p, [], old, LIVE, contextFor(old, TODAY, []), { fromDate: TODAY, seedKey: 'his-own', keep: false, loadCarries: true, latest: true } as never))
    const got = (r.mesocycle ?? []).filter(w => w.week_number > LIVE && w.week_number < 8).flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.name === name && e.slot).map(e => e.suggested_load_kg!)))
    check(`...in the sheet\'s own reps: ${kg} kg for 6-8 is about ${Math.round(kg * 0.905)} for 8-12`, got.length > 0 && kg > 0 && got.every(k => k <= kg * 0.905 + 0.01 && k >= kg * 0.85) ? [] : [`${got.join()} from ${kg}, the sheet's own ${priced}`])
  }
  check('the card never says it changes a week behind him', updated.filter(x => !x.lines.some(l => l.includes(`weeks ${LIVE} to 16`))).map(x => `${x.id} ${x.lines[0]}`))
  {
    // His next card reads a session of the old plan as another range's: 80 kg for 8 is not 80 kg for 12, and never a step up.
    const { getDoubleProgressionRecommendation } = await import('../src/lib/progression-engine')
    const sets = [1, 2, 3].map(n => ({ exercise_name: 'Barbell Bench Press', date: '2026-10-05', set_number: n, weight_kg: 80, reps_completed: 8, rpe: null, is_warmup: false, is_bodyweight: false, drop_index: 0 }))
    const slot = (range: [number, number], oldPlan: boolean) => ({ kind: 'loading' as const, block: 2, range, opening: range, sets: 3, otherDay: false, ...(oldPlan ? { oldPlan } : {}) })
    const at = (oldPlan: boolean) => getDoubleProgressionRecommendation('p', 'Barbell Bench Press', '2026-10-12', 12, { repRangeLow: 8, prescribedSets: 3, readSets: async (d: string) => (d > '2026-10-05' ? sets : []), planOn: () => slot([6, 8], oldPlan), planToday: slot([8, 12], false) } as never)
    const read = await at(true), plain = await at(false)
    check('a session of the old plan is read in the sheet\'s reps on his next card', !!read && read.weightKg < 80 && read.weightKg >= 65 && /old plan/.test(read.note) && !!plain && plain.weightKg >= 80 ? [] : [`${read?.weightKg} ${read?.note} / ${plain?.weightKg}`])
  }

  console.log('\n1b. An old plan stays on the old generator until he updates it, and somebody the sheet does not write is offered nothing')
  {
    const stray: string[] = [], quietly: string[] = []
    for (const [id, p] of people.slice(0, 8)) for (const [what, over] of [['days', { training_days: on(0, 1, 3, 5) }], ['goal', { fitness_goal: p.fitness_goal === 'fat_loss' ? 'hypertrophy' : 'fat_loss' }], ['length', { session_duration_preference: '30-45' }], ['a sore shoulder', { injuries: ['shoulders'] }], ['kit', { equipment_access: 'minimalist' }], ['style', { training_style: 'combat' }]] as [string, Partial<UserProfile>][]) {
      const old = await make(id, p, 'scored'), r = await quiet(() => rebuildFromCurrentWeek({ ...p, ...over }, [], old, LIVE, contextFor(old, TODAY, []), { fromDate: TODAY, seedKey: 'k', keep: rebuildKeepFor([what] as never) } as never))
      if (!r.ok || !r.mesocycle) { stray.push(`${id} ${what} did not rebuild`); continue }
      if (sheetPlanned(r.mesocycle)) stray.push(`${id} ${what}`)
      if (!planIsOlder(r.mesocycle, { liveWeek: LIVE, planCreatedAt: START, today: TODAY })) quietly.push(`${id} ${what}`)
    }
    check('days, goal, length, an injury, kit and style changed on an old plan: still wholly the old generator\'s', stray)
    check('...and the update is still offered after each', quietly)
    const circuits = { ...people[1][1], enjoyed_training: ['circuits'] } as UserProfile, his = stampEngineVersion(await make('circuits', circuits, 'blueprint'), { liveWeek: 1 })
    check('somebody who enjoys circuits gets the old generator\'s plan, stamped as its latest, and is offered nothing', [...(sheetPlanned(his) ? ['a sheet plan'] : []), ...(his.some(w => w.days.some(d => d.engine_version !== PLAN_ENGINE_VERSION - 1)) ? ['stamp'] : []), ...(planIsOlder(his, { liveWeek: LIVE, planCreatedAt: START, today: TODAY }, undefined, latestVersionFor(circuits)) ? ['offered'] : [])])
    check('...and is offered it the day he drops the circuits', planIsOlder(his, { liveWeek: LIVE, planCreatedAt: START, today: TODAY }, undefined, latestVersionFor(people[1][1])))
  }

  const safe: string[] = []
  let fixes = 0
  for (const [id, p] of people.slice(0, 8)) {
    const old = (await make(id, p, 'scored')).map(w => ({ ...w, days: w.days.map(d => ({ ...d, ...(d.exercises.length ? { engine_version: 5, exercises: d.exercises.map(e => (e.suggested_load_kg ? { ...e, suggested_load_kg: e.suggested_load_kg * 2 } : e)) } : {}) })) })) as MesocycleWeek[]
    const fixed = async (source: string) => { let live = old; process.env.PLAN_SOURCE = source
      const r = await quiet(() => makePlanUpdateController({ profile: p, mesocycle: old, planCreatedAt: START, exclusions: [], liveWeek: 1, today: dateIn(1, 0), paused: false, loadContext: async () => contextFor(old, dateIn(1, 0), []), save: async () => {}, show: (w: MesocycleWeek[]) => { live = w }, memory: { landing: null }, now: () => 1_000_000 } as Parameters<typeof makePlanUpdateController>[0]).applySafetyFix())
      process.env.PLAN_SOURCE = 'blueprint'; if (r) fixes++; return live }
    const a = await fixed('blueprint'), b = await fixed('scored')
    const plain = (ws: MesocycleWeek[]) => ws.map(w => w.days.map(d => d.exercises.map(e => [e.name, e.sets, e.reps, e.suggested_load_kg])))
    if (!same(plain(a), plain(b)) || sheetPlanned(a)) safe.push(id)
  }
  check(`a safety fix to an old plan is the old plan's own, switch on or off (${fixes} applied)`, fixes < 4 ? ['too few'] : safe)

  // ------------------------------------------------------------------------------------------------ the other roads, on blueprint plans
  interface Plan { id: string; p: UserProfile; weeks: MesocycleWeek[] }
  const plans: Plan[] = []
  for (const [id, p] of people) plans.push({ id, p, weeks: await make(id, p, 'blueprint') })
  const working = (d: WorkoutDay) => d.exercises.filter(e => e.tier !== 'tier_0_primer')
  const leadOf = (d: WorkoutDay) => d.exercises.find(e => e.tier === 'tier_1_primary' || e.in_main_place)
  const dayIn = (weeks: MesocycleWeek[], n: number, name: string) => weeks.find(w => w.week_number === n)!.days.find(d => d.day === name)!
  const others = (was: MesocycleWeek[], now: MesocycleWeek[], n: number, day: string) => was.flatMap(w => w.days.filter(d => !(w.week_number === n && d.day === day) && !same(d, dayIn(now, w.week_number, d.day))).map(d => `wk${w.week_number} ${d.day}`))
  const pairsOdd = (d: WorkoutDay) => d.exercises.filter(e => e.superset_label?.endsWith('1') && d.exercises.find(o => o.superset_label === e.superset_label![0] + '2')?.sets !== e.sets).map(e => e.name)
  const names = (d: WorkoutDay) => d.exercises.map(e => e.name).join()
  const top = (e: Exercise) => Math.max(0, ...[...(/^RPE [^:]*/.exec(e.intensity ?? '')?.[0] ?? '').matchAll(/\d+/g)].map(m => Number(m[0])))
  const eachDay = (weeks: number[], f: (x: Plan, w: MesocycleWeek, d: WorkoutDay) => string[]) => plans.flatMap(x => (setDumbbellRack(x.p), weeks).flatMap(n => lifting(x.weeks[n - 1]).flatMap(d => f(x, x.weeks[n - 1], d).map(t => `${tag(x.id, x.weeks[n - 1], d)} ${t}`))))
  /** Smaller, and nothing else: the same lifts in the same order, no heavier, no harder than seven, pairs even, the first lift never under two sets. */
  const smaller = (was: WorkoutDay, now: WorkoutDay): string[] => [
    ...(names(was) === names(now) ? [] : [`lifts moved: ${names(now)}`]), ...pairsOdd(now).map(n => `uneven pair at ${n}`),
    ...now.exercises.flatMap((e, i) => { const o = was.exercises[i]; return o && ((e.suggested_load_kg ?? 0) > (o.suggested_load_kg ?? 0) || e.sets > o.sets || (e.tier !== 'tier_0_primer' && top(e) > 7 && /RPE/.test(e.intensity ?? '')) || e.slot !== o.slot) ? [`${e.name} ${e.sets}x${e.reps} ${e.suggested_load_kg} ${e.intensity}`] : [] }),
    ...(leadOf(now) && leadOf(now)!.sets < Math.min(2, leadOf(was)!.sets) ? ['the first lift under two sets'] : []),
  ]

  console.log('\n2. Coming back after a break')
  const away = (days: number) => layoffStatus(new Date(Date.parse('2026-10-19') - days * 864e5).toISOString().slice(0, 10), '2026-10-19')
  const back = eachDay([7, 11], (x, w, d) => { const r = planComeBack(w, d.day, away(30), x.p); if (!r) return ['not made smaller']; const now = r.days.find(o => o.day === d.day)!; return [...smaller(d, now), ...others(x.weeks, x.weeks.map(o => (o === w ? r : o)), w.week_number, d.day), ...(working(now).reduce((n, e) => n + e.sets, 0) < working(d).reduce((n, e) => n + e.sets, 0) ? [] : ['no fewer sets']), ...(onSheet(now) ? [] : ['off the sheet']), ...(same(now.lightened_from!.planned.exercises.map(({ eased_back: _e, ...o }) => o), d.exercises) ? [] : ['the full session is not kept behind it'])] })
  check('the first session back is the same session, smaller and easier, with the full one kept behind it', back)
  check('the two weeks after take sets off the small work, pairs even, the first lift whole', eachDay([7], (x, w, d) => { const r = planEasingBack(w, d.day, '2026-10-12'); if (!r) return []; const now = r.days.find(o => o.day === d.day)!, lead = leadOf(d); return [...(names(now) === names(d) ? [] : ['lifts moved']), ...pairsOdd(now), ...(lead && working(d).length > 3 && now.exercises.find(e => e.name === lead.name)!.sets < lead.sets && working(now).some(e => e.name !== lead.name && e.sets > 2 && e.sets === d.exercises.find(o => o.name === e.name)!.sets) ? [`${lead.name} gave a set first`] : [])] }))
  const restarted = plans.map(x => { setRandomSource(seededRngFromKey('again')); const w = buildRestartedPlan(x.p, []); resetRandomSource(); return { x, w } })
  check('starting again after twelve weeks is a new plan from the sheet, stamped as today\'s', restarted.filter(({ w }) => !w.every(o => lifting(o).every(onSheet)) || w.some(o => o.days.some(d => d.engine_version !== PLAN_ENGINE_VERSION))).map(({ x }) => x.id))

  console.log('\n3. A new block: the offer, and the build-up')
  const offers = eachDay([5, 9], (x, w, d) => {
    const i = d.exercises.findIndex(e => e === leadOf(d)), e = d.exercises[i]
    if (!e?.suggested_load_kg) return []
    const step = smallestStepKg(getExerciseEntry(e.name)!), r = patchBlockFromLiftedKg(x.weeks, x.p, { blockNumber: w.block_number!, dayName: d.day, exIndex: i, exerciseName: e.name, liftedKg: e.suggested_load_kg + 2 * step } as Parameters<typeof patchBlockFromLiftedKg>[2])
    if (!r.patched) return []
    return r.next.flatMap(o => o.days.flatMap(q => q.exercises.flatMap((now, k) => { const was = dayIn(x.weeks, o.week_number, q.day).exercises[k]; if (same(now, was)) return []; return o.block_number !== w.block_number || now.name !== e.name || now.reps !== was.reps || now.sets !== was.sets || now.slot !== was.slot || now.climb_from || (o.is_deload && now.suggested_load_kg! > 0.85 * (e.suggested_load_kg! + 2 * step)) ? [`wk${o.week_number} ${now.name} ${now.sets}x${now.reps} ${now.suggested_load_kg} was ${was.suggested_load_kg}`] : [] })))
  })
  check('a weight taken at the start of a block moves that lift in that block, at the sheet\'s reps and sets, and the lighter week stays lighter', offers)
  const ramps = plans.flatMap(x => lifting(x.weeks[0]).flatMap(d => { const e = leadOf(d); if (e?.calibration_ramp !== 'first' || !e.suggested_load_kg) return []
    const max = (impliedMaxKg(e.suggested_load_kg, e.reps, 'RPE 8') ?? 0) * 1.12, r = priceLaterBlocksFromMax(x.weeks, x.p, e.name, { maxKg: max, ceilingKg: e.suggested_load_kg * 1.3 }, 1, lifterContextOf(x.p))
    return [{ x, e, r, max }] }))
  check(`a build-up in the testing week prices that lift\'s later blocks at the sheet\'s own reps and sets, and nothing else moves (${ramps.length})`, ramps.length < 8 ? ['too few'] : ramps.flatMap(({ x, e, r, max }) => r.flatMap(w => w.days.flatMap(d => d.exercises.flatMap((now, k) => { const was = dayIn(x.weeks, w.week_number, d.day).exercises[k]; if (same(now, was)) return []; const at = impliedMaxKg(now.suggested_load_kg!, now.reps, now.intensity) ?? 0; return now.name !== e.name || now.reps !== was.reps || now.sets !== was.sets || (w.block_number ?? 1) < 2 || (!w.is_deload && at > max * 1.12) ? [`${tag(x.id, w, d, now)} was ${was.suggested_load_kg}`] : [] })))))

  console.log('\n4. The readiness card, and a lighter rest of the week')
  check('a lighter session today is the same lifts at the same weights, fewer sets, and the full one comes back', eachDay([6, 11], (x, w, d) => { const r = planReadinessLighter({ mesocycle: x.weeks, profile: x.p, weekNumber: w.week_number, dayName: d.day }); if (!r.ok) return [r.refusal]; const now = dayIn(r.mesocycle, w.week_number, d.day), lead = leadOf(d); return [...smaller(d, now), ...others(x.weeks, r.mesocycle, w.week_number, d.day), ...(lead && now.exercises.find(e => e.name === lead.name)!.sets < lead.sets - 1 ? ['the first lift lost more than one set'] : []), ...(same(now.lightened_from?.planned, d) ? [] : ['the full session is not kept behind it'])] }))
  check('an easier week is every day of it that way', plans.flatMap(x => { const r = easierWeek(x.weeks, 7, () => true); return r ? lifting(x.weeks[6]).flatMap(d => smaller(d, dayIn(r.weeks, 7, d.day)).map(t => `${x.id} ${d.day} ${t}`)) : [`${x.id} none`] }))
  check('dropping the extras keeps every day\'s first lift and its lifts of more than one joint', plans.flatMap(x => { const r = dropExtras(x.weeks, 7, () => true, () => false, () => true); return r ? lifting(x.weeks[6]).flatMap(d => d.exercises.filter(e => (e.tier === 'tier_2_compound' || e.tier === 'tier_2_secondary' || e === leadOf(d)) && !dayIn(r.weeks, 7, d.day).exercises.some(o => o.name === e.name)).map(e => `${tag(x.id, x.weeks[6], d, e)}`)) : [] }))

  console.log('\n5. Another kind of session today')
  const kinds: string[] = []
  let kindsMade = 0
  for (const x of plans) for (const d of lifting(x.weeks[6]).slice(0, 2)) for (const kind of ['functional', 'bodybuilding', 'cardio'] as const) {
    const r = await quiet(() => planSessionKindToday({ mesocycle: x.weeks, profile: x.p, weekNumber: 7, dayName: d.day, kind, exclusions: [], planCreatedAt: START, loggedSets: 0 }))
    if (!r.ok) continue
    kindsMade++
    const asSheet = await quiet(() => planSessionKindToday({ mesocycle: x.weeks, profile: pricedFor(x.p, x.weeks), weekNumber: 7, dayName: d.day, kind, exclusions: [], planCreatedAt: START, loggedSets: 0 }))
    if (!asSheet.ok || !same(asSheet.offer.session, r.offer.session)) kinds.push(`${x.id} ${d.day} ${kind} not at the sheet's prices`)
    const done = confirmSessionKindToday(x.weeks, r.offer, x.p), now = done.ok ? done.mesocycle : null
    if (!now) { kinds.push(`${x.id} ${kind} not put on`); continue }
    const q = dayIn(now, 7, d.day), at = `${x.id} ${d.day.slice(0, 3)} ${kind}`
    kinds.push(...others(x.weeks, now, 7, d.day).map(t => `${at} moved ${t}`))
    for (const e of q.exercises) { const same_ = x.weeks[6].days.filter(o => o.day !== d.day).flatMap(o => o.exercises).find(o => o.name === e.name); if (same_?.suggested_load_kg && e.suggested_load_kg) { const a = impliedMaxKg(e.suggested_load_kg, e.reps, e.intensity)!, b = impliedMaxKg(same_.suggested_load_kg, same_.reps, same_.intensity)!; if (a > b * 1.15 + smallestStepKg(getExerciseEntry(e.name)!)) kinds.push(`${at} ${e.name} ${e.reps} ${e.suggested_load_kg} beside ${same_.reps} ${same_.suggested_load_kg}`) } if (isContraindicatedFor(getExerciseEntry(e.name)!, getFlaggedJoints(x.p.injuries ?? []))) kinds.push(`${at} ${e.name} is ruled out`) }
  }
  check(`it changes that day only, inside the hard stops, no heavier than the plan has the same lift (${kindsMade})`, kindsMade < 20 ? ['too few'] : kinds)

  console.log('\n6. An ache, ended')
  const aches: string[] = []
  for (const x of plans) for (const area of ['knees', 'shoulders']) {
    if (x.p.injuries?.includes(area)) continue
    const c = contextFor(x.weeks, dateIn(6, 0), []), days = planDaysInWindow(x.weeks, c.calendar, 14), r = await quiet(() => substituteForInjury({ mesocycle: x.weeks, profile: x.p, injuryCode: area, targetDays: days, exclusions: [], context: c }))
    const over = revertAdaptationChanges(r.mesocycle, { version: 2, changes: r.changes } as never, [...new Set(days.map(d => d.weekNumber))], () => false, x.p, () => false)
    const plain = (w: MesocycleWeek[]) => JSON.stringify(w.map(o => o.days.map(d => d.exercises.map(e => [e.slot, e.name, e.sets, e.superset_label]))))
    if (plain(over.mesocycle) !== plain(x.weeks)) aches.push(`${x.id} ${area}`)
  }
  check('ending it puts back every session it changed, in its place', aches)

  console.log('\n7. Kit ticked off, and a limit stated')
  const kits: string[] = [], limits: string[] = []
  for (const x of plans.filter(o => o.p.equipment_access !== 'bodyweight')) {
    const off = x.p.equipment_access === 'full_gym' ? 'barbell' : 'bench', c = contextFor(x.weeks, dateIn(6, 0), [])
    const r = await quiet(() => planKitChange({ profile: x.p, mesocycle: x.weeks, planCreatedAt: START, statements: [{ mode: 'hasnt', items: [off] }] as never, exclusions: [], source: 'manual', rawPhrase: '', context: c }))
    kits.push(...r.mesocycle.flatMap(w => w.week_number < 6 ? (same(w, x.weeks[w.week_number - 1]) ? [] : [`${x.id} wk${w.week_number} behind him`]) : lifting(w).flatMap(d => [...(onSheet(d) ? [] : [`${tag(x.id, w, d)} off the sheet`]), ...d.exercises.filter(e => !isEquipmentAllowed(getExerciseEntry(e.name)!, r.profileAfter)).map(e => tag(x.id, w, d, e)), ...pairsOdd(d).map(n => `${tag(x.id, w, d)} uneven at ${n}`), ...(new Set(d.exercises.map(e => e.name)).size < d.exercises.length ? [`${tag(x.id, w, d)} twice`] : [])])))
    const limited = { ...x.p, max_dumbbell_kg: 10 } as UserProfile, lower = repriceForCorrectedProfile(x.weeks, x.p, limited, x.weeks.map(w => w.week_number).filter(n => n >= 6))
    limits.push(...lower.mesocycle.flatMap(w => w.days.flatMap(d => d.exercises.flatMap((e, i) => { const was = dayIn(x.weeks, w.week_number, d.day).exercises[i]; return e.name !== was.name || e.sets !== was.sets || e.reps !== was.reps || (w.week_number >= 6 && loadingMode(getExerciseEntry(e.name)!) === 'dumbbell' && (e.suggested_load_kg ?? 0) > 10 && !/goblet|hip thrust/i.test(e.name)) || (e.climb_from && e.climb_from.kg > e.suggested_load_kg!) ? [`${tag(x.id, w, d, e)}`] : [] }))))
  }
  check('kit he no longer has is off every day ahead, and each day is still the sheet\'s, whole', kits)
  check('a limit he states holds on every week ahead, and nothing but the weight moves', limits)

  console.log('\n8. A block done again, and a week')
  const again: string[] = []
  for (const x of plans) {
    const r = repeatBlock(x.weeks, 1, () => true, () => false)!
    if (r.length !== 20 || !same(r.map(sheetBlockOf), [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4])) again.push(`${x.id} ${r.map(sheetBlockOf).join('')}`)
    if (r.slice(4, 8).some((w, i) => w.days.some(d => names(d) !== names(dayIn(x.weeks, i + 1, d.day))))) again.push(`${x.id} the repeat is another block's`)
    const c = contextFor(r, dateIn(5, 0), []), after = { ...x.p, injuries: [...(x.p.injuries ?? []), 'knees'] }
    for (const [what, p] of [['nothing', x.p], ['a knee', after]] as const) {
      const made = await quiet(() => rebuildFromCurrentWeek(p, [], r, 5, c, { seedKey: x.id, ...rebuildKeepFor(p, null) }))
      if (!made.ok) { again.push(`${x.id} ${what} ${made.error}`); continue }
      const m = made.mesocycle!
      if (what === 'nothing') for (const w of m) for (const d of lifting(w)) if (names(d) !== names(dayIn(r, w.week_number, d.day))) again.push(`${x.id} wk${w.week_number} ${d.day} became another block's`)
      if (m.slice(4).some(w => w.isCalibrationWeek)) again.push(`${x.id} a second testing week`)
      if (what === 'a knee') again.push(...m.slice(4).flatMap(w => w.days.flatMap(d => d.exercises.filter(e => isContraindicatedFor(getExerciseEntry(e.name)!, getFlaggedJoints(['knees']))).map(e => tag(x.id, w, d, e)))))
    }
    const d = lifting(r[18])[0], i = d.exercises.findIndex(e => e.tier !== 'tier_0_primer' && e !== leadOf(d)), to = getReplacementCandidates(d.exercises[i].name, forWeek(x.p, r[18], START), [], undefined, undefined, d)[0]
    if (to) { const s = await quiet(() => swapExerciseInMesocycle({ mesocycle: r, profile: x.p, currentWeekNumber: 19, dayName: d.day, exIndex: i, newExercise: to.exercise, scope: 'today', planCreatedAt: START })), e = dayIn(s, 19, d.day).exercises.find(o => o.name === to.exercise.name); if (!e || /NaN|undefined/.test(`${e.reps}${e.rest}${e.suggested_load_kg ?? ''}`) || e.slot !== d.exercises[i].slot) again.push(`${x.id} wk19 swap ${to.exercise.name} ${e?.reps}`) }
  }
  check('a repeated block is that block again, and a rebuild after it reaches every week and keeps each in its block', again)
  check('a missed week, done again in its place', plans.flatMap(x => { const r = repeatWeek(x.weeks, 7, () => true, () => false); return r && r.length === 16 && lifting(r[6]).every(d => names(d) === names(dayIn(x.weeks, 6, d.day)) && onSheet(d)) ? [] : [x.id] }))

  console.log('\n9. Opening the app, and what each week says')
  check('opening a saved plan moves nothing on it', plans.flatMap(x => placeSavedCompounds(x.weeks).changed.length || repricePrimerSlots(x.weeks, x.p).changed.length ? [x.id] : []))
  check('(and a day that is not the sheet\'s is still put in order)', plans.some(x => placeSavedCompounds(x.weeks.map(w => ({ ...w, days: w.days.map(d => ({ ...d, day_type: undefined, exercises: [...d.exercises].reverse() })) }))).changed.length > 0) ? [] : ['nothing moved'])
  check('no week is described as harder than its own sets', plans.flatMap(x => x.weeks.filter(w => !w.coach_note || /close to failure/i.test(w.coach_note)).map(w => `${x.id} wk${w.week_number}`)))

  console.log(`\n${ran} checks ran, ${ran - failed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
}
void main()
