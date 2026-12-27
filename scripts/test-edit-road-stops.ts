// ---------------------------------------------------------------------------
// EVERY ROAD THAT CHANGES A PLAN KEEPS THE HARD STOPS AND THE WEEK'S SHAPE (25 Dec 2026, plans-to-nine wave 1, the second fix
// round; the lead's decisions 6 to 8, 13). The generated plans were clean and the roads after them were not: in later blocks
// a ban, "give me a different session", a repeated block, a moved session and a travel week put back what the plan had left
// out, or took a man's only row. So: invented people the rules bind on, in all four blocks, down every road, and after each
//   1. no hard stop is broken (health tick, pregnancy at each stage, injuries, kit), cardio included;
//   2. no day and no week loses its last push, pull, squat or hinge while another the person may do exists;
//   3. nobody is handed a version below, or out of reach of, the one their plan holds in that block.
// Everything runs through the app's own road functions; nothing here re-writes one.
// ---------------------------------------------------------------------------
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource, getFlaggedJoints, isEquipmentAllowed, mapMovementPattern, getConstrainedPool } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry, isContraindicatedFor, isIndicatedFor } from '../src/lib/exercise-db'
import { banExerciseFromMesocycle, getReplacementCandidates, healthDoseOnWeek, sameMovementFirst } from '../src/lib/mesocycle-edit'
import { rebuildDayAroundMainLift } from '../src/lib/session-rebuild'
import { planSessionKindToday } from '../src/lib/session-kind'
import { rebuildFromCurrentWeek } from '../src/lib/plan-invalidation'
import { substituteForEquipment, substituteForInjury } from '../src/lib/plan-adaptations'
import { repeatBlock } from '../src/lib/smart-blocks-apply'
import { holdHardStops } from '../src/lib/smart-blocks-stops'
import { addExerciseToSession } from '../src/lib/session-edit'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { pregnancyBans } from '../src/lib/keep-his-lifts'
import { healthCautionApplies, isPregnant, easyCardioOnly } from '../src/lib/health-conditions'
import { healthRepFloor, isImpactMove } from '../src/lib/health-training'
import { tooHardYet, tooEasyNow, PUSH_LADDER } from '../src/lib/first-block'
import { forWeek } from '../src/lib/edit-week'
import { banLoses, banConfirmLines, banBlastRadius } from '../src/lib/screen-ban'
import { designerStopParts } from '../src/lib/designer-stops'
import { daysOf } from './nobody-worse/people'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` ... ${JSON.stringify(detail).slice(0, 700)}` : ''}`) }
}
const AT = '2026-09-07T08:00:00.000Z'
const quiet = async <T,>(f: () => T | Promise<T>): Promise<T> => { const w = console.warn, l = console.log; console.warn = () => {}; console.log = () => {}; try { return await f() } finally { console.warn = w; console.log = l } }
const person = (id: string, o: any = {}): UserProfile => ({
  id: `roads-${id}`, age: 34, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'light', preferred_time: 'morning', start_preference: 'train', workout_split_preference: 'ai_recommendation',
  dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: AT,
  fitness_goal: 'hypertrophy', training_experience: 'beginner', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [], session_duration_preference: '45-60', training_days: daysOf(3), ...o,
}) as UserProfile
const woman = { gender: 'female', weight_kg: 66, height_cm: 168, training_experience: 'intermediate' }
const PREGNANT = { health_conditions: ['pregnancy'] }
/** `before`: the same person before the tick, whose plan the tick then has to be kept on. */
const PEOPLE: { id: string; after: UserProfile; before?: UserProfile }[] = [
  { id: '130 kg, no kit', after: person('130h', { weight_kg: 130, height_cm: 180, equipment_access: 'bodyweight' }) },
  { id: '130 kg, dumbbells and bands', after: person('130m', { weight_kg: 130, height_cm: 180, equipment_access: 'minimalist' }) },
  { id: '130 kg, sore knee, no kit', after: person('130k', { weight_kg: 130, height_cm: 180, equipment_access: 'bodyweight', injuries: ['knees'] }) },
  { id: '105 kg woman, no kit', after: person('105h', { gender: 'female', weight_kg: 105, height_cm: 165, equipment_access: 'bodyweight' }) },
  { id: 'beginner, no kit', after: person('80h', { equipment_access: 'bodyweight' }) },
  { id: 'beginner, full gym', after: person('80g') },
  { id: '45 kg woman, home gym', after: person('45', { gender: 'female', age: 26, weight_kg: 45, height_cm: 152, equipment_access: 'home_gym' }) },
  { id: 'sore wrists, no kit', after: person('wr', { equipment_access: 'bodyweight', injuries: ['wrists'] }) },
  { id: 'heart condition', before: person('bp', { training_experience: 'advanced', fitness_goal: 'functional', training_style: 'functional', training_days: daysOf(4) }), after: person('bp', { training_experience: 'advanced', fitness_goal: 'functional', training_style: 'functional', training_days: daysOf(4), health_conditions: ['heart_condition'] }) },
  { id: 'high blood pressure, two cardio days', before: person('bc', { training_experience: 'intermediate', cardio_days_per_week: 2, conditioning_preference: 'love', training_days: daysOf(5) }), after: person('bc', { training_experience: 'intermediate', cardio_days_per_week: 2, conditioning_preference: 'love', training_days: daysOf(5), health_conditions: ['high_blood_pressure'] }) },
  { id: 'diabetes, HIIT picked', before: person('dh', { training_experience: 'novice', enjoyed_training: ['hiit'] }), after: person('dh', { training_experience: 'novice', enjoyed_training: ['hiit'], health_conditions: ['diabetes'] }) },
  { id: 'heart condition, half marathon', before: person('hm', { training_experience: 'intermediate', running_goal: 'half', running_base_minutes: 45, training_days: daysOf(4) }), after: person('hm', { training_experience: 'intermediate', running_goal: 'half', running_base_minutes: 45, training_days: daysOf(4), health_conditions: ['heart_condition'] }) },
  { id: 'pregnant, 28 weeks in the plan', before: person('p1', { ...woman, training_days: daysOf(4) }), after: person('p1', { ...woman, ...PREGNANT, due_date: '2027-02-22', training_days: daysOf(4) }) },
  { id: 'pregnant, no due date, home gym', after: person('p2', { ...woman, ...PREGNANT, equipment_access: 'home_gym' }) },
  { id: 'pregnant beginner, no kit, late', after: person('p3', { ...woman, ...PREGNANT, training_experience: 'beginner', due_date: '2026-11-30', equipment_access: 'bodyweight' }) },
]
const build = (p: UserProfile, seed: string): Promise<MesocycleWeek[]> => quiet(() => { setRandomSource(seededRngFromKey(seed)); try { return generateMesocycle(p, generateExercisePlan(p, []).plan, [], undefined, AT) } finally { resetRandomSource() } })
const dateOf = (week: number, day = 0) => new Date(Date.parse(AT) + ((week - 1) * 7 + day) * 864e5).toISOString().slice(0, 10)
const ctx = (week: number, moves: any[] = []) => ({ isProtected: (w: number) => w < week, constraints: NO_ACTIVE_ADAPTATIONS, constrainedUntil: null, calendar: { planCreatedAt: AT, today: dateOf(week), moves }, trainingBaseWeeks: 0 }) as any
const work = (e: Exercise) => { const x = getExerciseEntry(e.name); return x && x.mechanics_tier !== 'primer' && x.mechanics_tier !== 'cardio' ? x : null }
const SIDES = ['push', 'pull', 'squat', 'hinge'] as const
const sidesOf = (list: readonly Exercise[]) => new Set(list.map(e => { const x = work(e); return x ? mapMovementPattern(x.movement_pattern) : null }))

const faults = new Map<string, Set<string>>()
const hit = (kind: string, said: string) => { faults.set(kind, (faults.get(kind) ?? new Set()).add(said)) }
let rows = 0
/** Every hard stop, on the rows and the cardio of one written stretch of plan. */
function hardStops(road: string, who: string, weeks: MesocycleWeek[], plan: MesocycleWeek[], p: UserProfile, days?: string) {
  const tick = healthCautionApplies(p), floor = healthRepFloor(p), late = pregnancyBans(p, plan, AT), flagged = getFlaggedJoints(p.injuries ?? [])
  for (const w of weeks) for (const d of w.days) {
    if (days && d.day !== days) continue
    for (const e of d.exercises) {
      rows++
      const x = getExerciseEntry(e.name), at = `${who} w${w.week_number} ${d.day} ${e.name} ${e.sets}x${e.reps} ${e.intensity ?? ''}`
      if (!x) continue
      if (tick && isImpactMove(x) && !e.swapped_for && !e.added_by_person) hit(`${road}: a jump with a health tick`, at)
      if (tick && work(e) && /^\d+-\d+$/.test(e.reps) && parseInt(e.reps) < floor) hit(`${road}: a set under the rep floor`, at)
      if (tick && /RPE (\d+-)?(9|10)/.test(e.intensity ?? '')) hit(`${road}: effort over 8`, at)
      if (late(w.week_number, e.name)) hit(`${road}: a move her pregnancy rules out`, at)
      if (isContraindicatedFor(x, flagged)) hit(`${road}: a move an injury rules out`, at)
      if (!isEquipmentAllowed(x, p)) hit(`${road}: kit he does not have`, at)
    }
    if (tick) for (const c of [d.recommendedCardio, d.plannedActivity]) if (c && ((c.targetRpe ?? 0) > 7 || (easyCardioOnly(p) && (c.targetRpe ?? 0) > 5))) hit(`${road}: hard cardio with a health tick`, `${who} w${w.week_number} ${d.day} ${c.activity} ${c.targetRpe}`)
  }
}
/** Nothing out of reach, and nothing sent back down: only for the rows a road put in. */
function rightVersion(road: string, who: string, was: MesocycleWeek, now: MesocycleWeek, p: UserProfile, banned: string[] = []) {
  const block = (now.block_number ?? 1) - 1, had = new Set(was.days.flatMap(d => d.exercises.map(e => e.name)))
  for (const d of now.days) for (const e of d.exercises) {
    const x = work(e)
    if (!x || had.has(e.name)) continue
    const at = `${who} w${now.week_number} ${d.day} ${e.name}`
    // (A move held back is right only where nothing else of its movement was left to give.)
    // (Nor is a drill for a joint on the list ever too hard after the first block: the plan's own rule, heldBack.)
    if (tooHardYet(p, x, block) && !(block >= 1 && isIndicatedFor(x, getFlaggedJoints(p.injuries ?? []))) && getConstrainedPool(forWeek(p, now, AT), banned, { skipStyle: true }).some(o => o.movement_pattern === x.movement_pattern && o.mechanics_tier !== 'primer' && !d.exercises.some(y => y.name === o.name))) hit(`${road}: a move out of reach this block`, at)
    if ((PUSH_LADDER as readonly string[]).includes(e.name) && tooEasyNow(p, e.name, block)) hit(`${road}: sent back down the push-up ladder`, at)
  }
}

void (async () => {
  console.log('\n1. Every road, every person, all four blocks')
  let sessions = 0, bans = 0, swaps = 0, kinds = 0
  for (const { id, before, after } of PEOPLE) {
    const plan = await build(after, `roads|${id}`)
    hardStops('the plan itself', id, plan, plan, after)
    for (const wk of [2, 6, 10, 14]) {
      const week = plan[wk - 1], here = forWeek(after, week, AT)
      for (const day of week.days) {
        if (day.exercises.length === 0) continue
        // GIVE ME A DIFFERENT SESSION
        const r = await quiet(() => rebuildDayAroundMainLift({ mesocycle: plan, profile: after, weekNumber: wk, dayName: day.day, exclusions: [], planCreatedAt: AT }))
        if (r.changed) {
          sessions++
          const now = r.mesocycle[wk - 1], nowDay = now.days.find(d => d.day === day.day)!
          hardStops('a different session', id, [now], plan, after, day.day)
          rightVersion('a different session', id, week, now, after)
          const lost = SIDES.filter(s => sidesOf(day.exercises).has(s) && !sidesOf(nowDay.exercises).has(s))
          if (lost.length > 0) hit('a different session: the day lost a movement', `${id} w${wk} ${day.day} ${lost}`)
        }
        // THE SWAP LIST: what it offers, and that it offers the same movement wherever one exists.
        for (const e of day.exercises) {
          const x = work(e)
          if (!x || (wk !== 6 && wk !== 14)) continue
          swaps++
          const list = getReplacementCandidates(e.name, here, [])
          for (const c of list) {
            if (healthCautionApplies(after) && isImpactMove(c.exercise)) hit('the swap list: a jump with a health tick', `${id} ${e.name} > ${c.exercise.name}`)
            if (pregnancyBans(after, plan, AT)(wk, c.exercise.name)) hit('the swap list: a move her pregnancy rules out', `${id} w${wk} ${e.name} > ${c.exercise.name}`)
            if (isContraindicatedFor(c.exercise, getFlaggedJoints(after.injuries))) hit('the swap list: a move an injury rules out', `${id} ${e.name} > ${c.exercise.name}`)
          }
          const others = getConstrainedPool(here, [], { template: true, skipStyle: true }).filter(o => o.movement_pattern === x.movement_pattern && o.mechanics_tier !== 'primer' && o.name !== e.name)
          if (others.length > 0 && !list.some(c => c.exercise.movement_pattern === x.movement_pattern)) hit('the swap list: no move of the same movement', `${id} w${wk} ${e.name}`)
        }
      }
      // A DIFFERENT KIND OF SESSION
      const first = week.days.find(d => d.exercises.length > 0)!
      for (const kind of ['functional', 'combat'] as const) {
        const r = await quiet(() => planSessionKindToday({ mesocycle: plan, profile: after, weekNumber: wk, dayName: first.day, kind, moves: [], exclusions: [], planCreatedAt: AT, loggedSets: 0 } as any)) as any
        if (r.ok) { kinds++; hardStops('another kind of session', id, [r.offer.week], plan, after, first.day) }
      }
    }
    // A BAN, on one lift of each movement in the plan
    const seen = new Set<string>()
    for (const e of [...plan[13].days, ...plan[1].days].flatMap(d => d.exercises)) {
      const x = work(e)
      if (!x || seen.has(x.movement_pattern) || !SIDES.includes(mapMovementPattern(x.movement_pattern) as any)) continue
      seen.add(x.movement_pattern); bans++
      const done = await quiet(() => banExerciseFromMesocycle({ mesocycle: plan, profile: after, bannedName: e.name, exclusions: [e.name], isProtected: () => false, planCreatedAt: AT }))
      hardStops('a ban', id, done, plan, after)
      const said = banLoses(plan, e.name, after, [], () => false, AT)
      for (const w of done) {
        const was = plan[w.week_number - 1], side = mapMovementPattern(x.movement_pattern) as typeof SIDES[number]
        rightVersion('a ban', id, was, w, after, [e.name])
        if (sidesOf(was.days.flatMap(d => d.exercises)).has(side) && !sidesOf(w.days.flatMap(d => d.exercises)).has(side)) {
          const left = getReplacementCandidates(e.name, forWeek(after, w, AT), [e.name]).filter(c => mapMovementPattern(c.exercise.movement_pattern) === side)
          if (left.length > 0) hit('a ban: the week lost a movement another move could hold', `${id} w${w.week_number} ban ${e.name}, ${left[0].exercise.name} was left`)
          else if (said !== side) hit('a ban: the week lost a movement and the card did not say so', `${id} ban ${e.name}: ${said}`)
        }
      }
    }
    // A TRAVEL WEEK WITH NO KIT, AND AN EASE-OFF
    for (const wk of [6, 14]) {
      const targetDays = plan[wk - 1].days.map(d => ({ weekNumber: wk, dayName: d.day }))
      if (after.equipment_access !== 'bodyweight') {
        const away = { ...after, equipment_access: 'bodyweight' as const }
        const r = await quiet(() => substituteForEquipment({ mesocycle: plan, profile: after, equipmentTier: 'bodyweight', targetDays, exclusions: [], context: ctx(wk) }))
        hardStops('a travel week', id, [r.mesocycle[wk - 1]], plan, away)
        const lost = SIDES.filter(s => sidesOf(plan[wk - 1].days.flatMap(d => d.exercises)).has(s) && !sidesOf(r.mesocycle[wk - 1].days.flatMap(d => d.exercises)).has(s))
        if (lost.length > 0) hit('a travel week: the week lost a movement', `${id} w${wk} ${lost}`)
      }
      for (const injury of ['shoulders', 'knees']) {
        const sore = { ...after, injuries: [...after.injuries, injury] }
        const r = await quiet(() => substituteForInjury({ mesocycle: plan, profile: after, injuryCode: injury, targetDays, exclusions: [], context: ctx(wk) }))
        hardStops('an ease-off', id, [r.mesocycle[wk - 1]], plan, sore)
      }
    }
    // THE TICK COMES AFTER THE PLAN: a moved session a rebuild keeps, and a block done again
    if (before) {
      const old = await build(before, `roads|${id}|before`)
      for (const wk of [6, 11]) for (const d of old[wk - 1].days.filter(x => x.exercises.length > 0).slice(0, 2)) {
        const at = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].indexOf(d.day)
        const free = ['Saturday', 'Sunday', 'Wednesday'].find(n => !old[wk - 1].days.some(x => x.day === n && (x.exercises.length > 0 || x.plannedActivity)))!
        const move = { fromDate: dateOf(wk, at), toDate: dateOf(wk, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].indexOf(free)), fromDayName: d.day, toDayName: free }
        const r = await quiet(() => rebuildFromCurrentWeek(after, [], old, wk, ctx(wk, [move]), { seedKey: 'z', before }))
        if (!r.ok) { hit('a rebuild that keeps a moved session: refused', `${id} w${wk}`); continue }
        const kept = r.mesocycle[wk - 1].days.find(x => x.day === d.day)
        if (kept && kept.exercises.length > 0) hardStops('a session kept by a rebuild', id, [r.mesocycle[wk - 1]], r.mesocycle, after, d.day)
        hardStops('a rebuild', id, r.mesocycle.slice(wk - 1), r.mesocycle, after)
      }
      const again = repeatBlock(old, 1, () => true, () => false)
      const held = await quiet(() => holdHardStops(again, (w: number) => w >= 5 && w <= 8, { profile: after, exclusions: [], context: ctx(5), planCreatedAt: AT, today: dateOf(5), liveWeek: 5 }))
      hardStops('a block done again', id, held.slice(4, 8), held, after)
    }
  }
  console.log(`  (${PEOPLE.length} people, ${rows} exercise rows read, ${sessions} different sessions, ${swaps} swap lists, ${bans} bans, ${kinds} other kinds of session)`)
  check('the roads were really walked', sessions > 100 && swaps > 250 && bans > 60 && kinds > 50 && rows > 20000, { sessions, swaps, bans, kinds, rows })
  for (const road of ['the plan itself', 'a different session', 'the swap list', 'another kind of session', 'a ban', 'a travel week', 'an ease-off', 'a session kept by a rebuild', 'a rebuild that', 'a rebuild', 'a block done again']) {
    const mine = [...faults].filter(([k]) => k.startsWith(`${road}:`) || (road.endsWith('that') && k.startsWith(road)))
    check(`${road}: every hard stop held and nothing lost`, mine.length === 0, mine.map(([k, v]) => `${k} (${v.size}): ${[...v].slice(0, 3).join(' | ')}`))
  }

  console.log('\n2. The dose of a health tick, on a day a road copied')
  {
    const p = PEOPLE.find(x => x.id === 'heart condition')!.after
    const row = (name: string, o: Partial<Exercise>): Exercise => ({ ...plan0.days[0].exercises.find(e => work(e))!, name, sets: 3, ...o }) as Exercise
    const plan0 = (await build(p, 'dose'))[10]
    const day = { ...plan0.days[0], exercises: [row('Barbell Bench Press', { reps: '3-5', intensity: 'RPE 8-9', prescription_type: 'reps' }), row("Farmer's Walk", { reps: '50m', intensity: 'RPE 8-9', prescription_type: 'distance_load' as any }), row('Plank', { reps: '40-55s', intensity: 'RPE 8-9', prescription_type: 'time' as any })],
      recommendedCardio: { activity: 'HIIT Metabolic Circuit — 8 rounds of 30s max effort / 30s rest', duration: 25, targetRpe: 8, timing: 'post_session' as const, reason: 'x' }, plannedActivity: { activity: 'Tempo run', duration: 30, targetRpe: 7 } as any }
    const week = { ...plan0, days: [day] }
    const out = (await quiet(() => healthDoseOnWeek(week, () => true, p, true, null, []))).days[0]
    check('a lift under six reps comes back at six or more', parseInt(out.exercises[0].reps) >= 6, out.exercises[0].reps)
    check('a carry and a hold keep their distance and seconds and come down to effort 8', out.exercises[1].reps === '50m' && out.exercises[2].reps === '40-55s' && out.exercises.every(e => !/9/.test(e.intensity ?? '')), out.exercises.map(e => `${e.reps} ${e.intensity}`))
    check('before a base its hard rounds and its tempo run are easy, for the same minutes', (out.recommendedCardio?.targetRpe ?? 9) <= 5 && out.recommendedCardio?.duration === 25 && (out.plannedActivity?.targetRpe ?? 9) <= 5 && out.plannedActivity?.duration === 30, [out.recommendedCardio, out.plannedActivity])
    const based = (await quiet(() => healthDoseOnWeek(week, () => true, { ...p, training_base_weeks: 4 }, true, null, []))).days[0]
    check('with a base they stay hard, at effort 7 and in effort words', based.recommendedCardio?.targetRpe === 7 && !/max effort/i.test(based.recommendedCardio.activity) && based.plannedActivity?.targetRpe === 7, based.recommendedCardio)
    check('without a tick nothing changes, the same week handed back', (await quiet(() => healthDoseOnWeek(week, () => true, { ...p, health_conditions: [] }, true, null, []))) === week)
    check('a day the road may not write is left alone', (await quiet(() => healthDoseOnWeek(week, () => false, p, true, null, []))) === week)
    const two = await quiet(() => healthDoseOnWeek({ ...week, days: [day, { ...day, day: 'Shut' }] } as MesocycleWeek, d => d !== 'Shut', p, true, null, []))
    check('...and beside a day it may write, only that one is written', two.days[0].exercises[0].reps !== '3-5' && JSON.stringify(two.days[1]) === JSON.stringify({ ...day, day: 'Shut' }))
    // THE SAME LIFT KEEPS ITS WEIGHT AT ITS NEW REPS: priced as a stranger's, a bench the plan had at 40 kg came back at 50.
    const heavy = { ...week, days: [{ ...day, exercises: [{ ...day.exercises[0], suggested_load_kg: 40 }] }] }
    const kg = (await quiet(() => healthDoseOnWeek(heavy, () => true, p, true, null, []))).days[0].exercises[0].suggested_load_kg ?? 0
    check(`a 40 kg triple comes back lighter at six or more reps, and no lighter than the reps ask (${kg} kg)`, kg >= 30 && kg < 40, kg)

    // NO WEIGHT NOBODY LIFTED STANDS OVER THE ESTIMATE (27 Dec 2026), its reps and effort already inside the tick's limits or not.
    const { prescribeLoad } = await import('../src/lib/load-prescription'), { knownWorkingWeightsFor } = await import('../src/lib/exercise-plan')
    const est = (e: Exercise) => prescribeLoad(getExerciseEntry(e.name)!, p, { targetRpeLabel: e.intensity, repRangeLabel: e.reps, isFirstBlock: false, sets: e.sets, knownWorkingWeights: knownWorkingWeightsFor(p) }).starting_weight_kg!
    const at = row('Dumbbell Shoulder Press', { reps: '8-10', intensity: 'RPE 7-8', prescription_type: 'reps', load_source: 'estimate', load_from_log: undefined, weight_set_by_user: undefined }), top = est(at)
    const dose = async (o: Partial<Exercise>, w: Partial<MesocycleWeek> = {}, plan: MesocycleWeek[] = []) => (await quiet(() => healthDoseOnWeek({ ...week, ...w, days: [{ ...day, recommendedCardio: undefined, plannedActivity: undefined, exercises: [{ ...at, suggested_load_kg: top + 6, ...o }] }] } as MesocycleWeek, () => true, p, true, null, plan))).days[0].exercises[0]
    // (Her log is read, and empty: a log that cannot be read leaves the weight alone, checked below.)
    const { setSupabaseClient } = await import('../src/lib/supabase'), { installMemoryStorage } = await import('./sim-users/fake-db'); installMemoryStorage()
    let down = false; const read = () => (down ? { data: null, error: { message: 'offline' } } : { data: [], error: null })
    const from = () => { const api: Record<string, unknown> = { limit: () => Promise.resolve(read()), maybeSingle: () => Promise.resolve({ ...read(), data: null }), then: (ok: (v: unknown) => unknown) => Promise.resolve(read()).then(ok) }; for (const k of ['select', 'eq', 'lt', 'gt', 'gte', 'lte', 'order', 'in', 'not', 'is']) api[k] = () => api; return api }
    setSupabaseClient({ from } as never)
    const plainRow = await dose({}), chosen = await dose({ weight_set_by_user: true }), forecast = await dose({ load_source: 'log_forecast' })
    check(`a copied weight nobody lifted comes down to the estimate (${top + 6} to ${plainRow.suggested_load_kg} kg), its reps as they were`, plainRow.suggested_load_kg === top && plainRow.reps === '8-10' && (plainRow.per_set_load ?? []).every(x => x.load_kg === top), plainRow)
    check('...one he chose, or read from his log, is left as it is', chosen.suggested_load_kg === top + 6 && forecast.suggested_load_kg === top + 6, [chosen.suggested_load_kg, forecast.suggested_load_kg])
    const block3 = (o: Partial<Exercise>) => [{ ...week, week_number: 10, days: [{ ...day, exercises: [{ ...at, suggested_load_kg: top + 6, ...o }] }] }] as MesocycleWeek[]
    check('...and so are the weeks built on one he chose for the block, marked on its first week only', (await dose({}, {}, block3({ weight_set_by_user: true }))).suggested_load_kg === top + 6)
    down = true; const unread = await dose({}), hard = await dose({ reps: '3-5', intensity: 'RPE 8-9' }); down = false
    check('with her log unread the weight is left alone: not read is not never lifted', unread.suggested_load_kg === top + 6 && plainRow.suggested_load_kg === top, [top, unread.suggested_load_kg, plainRow.suggested_load_kg])
    check('...while a triple at effort 9 still comes to the tick\'s reps and effort', parseInt(hard.reps) >= 6 && !/9/.test(hard.intensity ?? ''), [hard.reps, hard.intensity, hard.suggested_load_kg])
    const light = await dose({ suggested_load_kg: Math.round((top + 6) * 0.7), reps: '10-12' }, { is_deload: true }, block3({})), left = await dose({ suggested_load_kg: Math.round((top + 6) * 0.7), reps: '10-12' }, { is_deload: true }, block3({ suggested_load_kg: top }))
    check('a lighter week comes down by the share its loading week did, and not where that week stayed', light.suggested_load_kg! < Math.round((top + 6) * 0.7) && left.suggested_load_kg === Math.round((top + 6) * 0.7), [top, light.suggested_load_kg, left.suggested_load_kg])
  }

  const rows0 = await build(PEOPLE[0].after, `roads|${PEOPLE[0].id}`)
  console.log('\n3. His own additions, and what a ban says')
  {
    const before = person('added', { training_experience: 'intermediate', training_days: daysOf(5) }), plan = await build(before, 'added')
    const moved = [{ fromDate: dateOf(10, 4), toDate: dateOf(10, 5), fromDayName: 'Friday', toDayName: 'Saturday' }], free = [{ ...moved[0], toDate: dateOf(10, 3), toDayName: 'Thursday' }]
    for (const [name, when] of [['Box Jumps', 'before'], ['Box Jumps', 'after'], ['Treadmill Intervals', 'after']] as const) {
      const ticked = { ...before, health_conditions: ['diabetes'] }
      const added = await quiet(() => addExerciseToSession({ mesocycle: plan, profile: when === 'after' ? ticked : before, weekNumber: 10, dayName: 'Friday', entry: getExerciseEntry(name)!, scope: 'today' } as any))
      const on = (m: MesocycleWeek[]) => m[9].days.find(d => d.day === 'Friday')?.exercises.some(e => e.name === name) === true
      const r = await quiet(() => rebuildFromCurrentWeek({ ...ticked, session_duration_preference: '30-45' }, [], added.mesocycle, 10, ctx(10, free), { seedKey: 'q', before: when === 'after' ? ticked : before }))
      check(`${name} he added himself ${when} the health tick is still on his moved session after a rebuild`, on(added.mesocycle) && r.ok && on(r.mesocycle))
    }
    const knee = { ...before, injuries: ['knees'] }
    const jumps = await quiet(() => addExerciseToSession({ mesocycle: plan, profile: before, weekNumber: 10, dayName: 'Friday', entry: getExerciseEntry('Box Jumps')!, scope: 'today' } as any))
    const sore = await quiet(() => rebuildFromCurrentWeek(knee, [], jumps.mesocycle, 10, ctx(10, free), { seedKey: 'q', before }))
    check('...but an injury still takes it off', sore.ok && !sore.mesocycle[9].days.find(d => d.day === 'Friday')?.exercises.some(e => e.name === 'Box Jumps'))
    // (130 kg, first week: his raised pike banned leaves only the full pike he cannot do, and the week still presses.)
    const pike = await quiet(() => banExerciseFromMesocycle({ mesocycle: rows0, profile: PEOPLE[0].after, bannedName: 'Pike Push-Ups (Hands Raised)', exclusions: ['Pike Push-Ups (Hands Raised)'], isProtected: () => false, planCreatedAt: AT }))
    const first = pike.filter(w => w.block_number === 1).flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name)))
    check('a ban never puts in a version he cannot do yet while the week still holds that work', rows0.some(w => w.days.some(d => d.exercises.some(e => e.name === 'Pike Push-Ups (Hands Raised)'))) && !first.includes('Pike Push-Ups') && first.some(n => /Push-Ups/.test(n)), first.filter(n => /Push/.test(n)).slice(0, 4))
    const heavy = PEOPLE[0].after, rows1 = await build(heavy, `roads|${PEOPLE[0].id}`)
    const radius = banBlastRadius(rows1, 'Towel Row', null)
    const twice = banLoses(rows1, 'Towel Row', heavy, ['Table Row'], null, AT)
    check('a ban on his last row says what the week loses, and a ban with another row left says nothing of the kind', twice === 'pull' && /no rowing or pulling/.test(banConfirmLines(radius, twice).info) && banLoses(rows1, 'Towel Row', heavy, [], null, AT) === null && !/no rowing/.test(banConfirmLines(radius).info), twice)
  }

  {
    // A ban or a rebuild takes the first name that fits, so the order IS the choice.
    const of = (...names: string[]) => names.map(n => ({ exercise: getExerciseEntry(n)! })) as any
    const order = sameMovementFirst('Towel Row', of('Glute Bridge', 'Band Lat Pulldown', 'Table Row'), PEOPLE[4].after).map(c => c.exercise.name)
    const beginner = sameMovementFirst('Pike Push-Ups (Hands Raised)', of('Pike Push-Ups', 'Glute Bridge', 'Wall Push-Ups'), PEOPLE[0].after).map(c => c.exercise.name)
    check('...but a version he cannot do yet comes after what he can, and before different work', beginner.join() === 'Wall Push-Ups,Pike Push-Ups,Glute Bridge', beginner)
    check('the same movement comes before a different one, whatever the list had first', order[0] === 'Table Row' && order.length === 3, order)
  }

  console.log('\n4. Advice reads the block he is in')
  {
    const p = person('advice', { equipment_access: 'bodyweight' }), plan = await build(p, 'ownbw')
    const held: string[] = []
    let read = 0
    for (const wk of [6, 10, 14]) {
      const advice = designerStopParts(forWeek(p, plan[wk - 1], AT), [], dateOf(wk)).advice
      for (const e of plan[wk - 1].days.flatMap(d => d.exercises)) { const x = work(e); if (x) { read++; if (/build up to/.test(advice(x)?.left ?? '')) held.push(`w${wk} ${e.name}`) } }
    }
    check(`no move on his own plan that week is called "one to build up to" (${read} read)`, read > 30 && held.length === 0, held)
    const early = designerStopParts(forWeek(p, plan[1], AT), [], dateOf(2)).advice(getExerciseEntry('Push-Ups')!)
    check('...while in the first block the floor push-up still is', /build up to/.test(early?.left ?? ''), early)
  }
  console.log(`\nedit-road-stops: ${ran} checks ran, ${failures} failed`)
  process.exit(failures > 0 ? 1 : 0)
})()
