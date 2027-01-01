import { readFileSync } from 'node:fs'
/**
 * test:block-swap-reach — a "Whole block" swap writes only the weeks that still hold the lift being swapped, and the
 * weeks it writes climb like the plan's own (QA walk, 10 Nov 2026).
 *
 * Found on the training screens: swapping Machine Shrug for Shrugs "for the whole block" in week 2 also rewrote week 3
 * and 4, where a hypertrophy plan had already rotated that slot to its next exercise, so the plan's own lift dropped
 * from 26 to 12 kg a hand, and the swap sheet promised a date it never reached. And every week the swap did write sat
 * at the calibration price (half the estimate for an intermediate), where the plan's own untested lifts climb one step
 * a loading week. Both fixed in the one function every swap route ends in (the screen, the coach's card and its
 * confirm), and the sheet's "until" line reads the same weeks the write does.
 */
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { swapExerciseInMesocycle, getReplacementCandidates, swapStepsLoad } from '../src/lib/mesocycle-edit'
import { blockSwapWeeks, blockSwapEnd } from '../src/lib/block-swap-until'
import { blockSwapLine } from '../src/lib/coach-voice'
import { DELOAD_LOAD_FRACTION, unverifiedRampStepKg, isExternallyLoaded } from '../src/lib/load-prescription'
import type { ExerciseEntry } from '../src/lib/exercise-db'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let ran = 0, failures = 0
function check(label: string, ok: boolean, extra?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — got ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}
const quiet = async <T>(fn: () => Promise<T>): Promise<T> => { const w = console.warn, l = console.log; console.warn = () => {}; try { return await fn() } finally { console.warn = w; console.log = l } }

const days = (names: string[]) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: names.includes(day) }))
const profile = (over: Record<string, unknown>) => ({
  id: undefined, age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', preferred_time: 'evening',
  bmr: 1800, tdee: 2600, workout_split_preference: 'ai_recommendation', weekly_schedule: {}, dietary_preferences: [],
  concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate',
  conditioning_preference: 'tolerate', created_at: '2026-09-07T08:00:00.000Z', fitness_goal: 'hypertrophy', equipment_access: 'full_gym',
  injuries: [], training_style: 'bodybuilding', session_duration_preference: '45-60', training_days: days(['Monday', 'Wednesday', 'Friday']),
  ...over,
}) as unknown as UserProfile
function build(p: UserProfile, seed: string): MesocycleWeek[] {
  setRandomSource(seededRngFromKey(seed))
  try { return generateMesocycle(p, generateExercisePlan(p, []).plan) } finally { resetRandomSource() }
}
const slotOf = (m: MesocycleWeek[], week: number, day: string, i: number) => m.find(w => w.week_number === week)?.days.find(d => d.day === day)?.exercises[i]
const J = (x: unknown) => JSON.stringify(x)

// ---------------------------------------------------------------------------
console.log('1. Reach: a whole-block swap reaches the weeks that still hold the lift')
const INTER = profile({ training_experience: 'intermediate' })
const built = build(INTER, 'block-swap-reach|intermediate')
check('fixture: the plan has a calibration week and block 1 is weeks 1-4', built.some(w => w.isCalibrationWeek) && [1, 2, 3, 4].every(n => built.find(w => w.week_number === n)?.block_number === 1))
// A NEW PLAN HOLDS EVERY EXERCISE ALL BLOCK (his ruling 16 Nov 2026), so a loaded accessory's whole-block swap reaches
// week 4. The first loaded accessory slot of week 2, found, not assumed.
let found: { day: string; i: number } | null = null
for (const d of built.find(w => w.week_number === 2)!.days) {
  d.exercises.forEach((e, i) => {
    if (!found && (e.tier === 'tier_2_secondary' || e.tier === 'tier_3_isolation') && typeof e.suggested_load_kg === 'number' && e.suggested_load_kg > 0) found = { day: d.day, i }
  })
}
check('fixture: a loaded accessory slot exists', found != null)
const F = found ?? { day: 'Monday', i: 0 }
check('a NEW plan: a loaded accessory holds its exercise all block, so its whole-block swap reaches weeks 2-4', J(blockSwapWeeks(built, 2, F.day, F.i)) === J([2, 3, 4]), blockSwapWeeks(built, 2, F.day, F.i))
check('...and its line names the next block', blockSwapEnd(built, 2, INTER.created_at, F.day, F.i)?.why === 'block', blockSwapEnd(built, 2, INTER.created_at, F.day, F.i))
// A PLAN SAVED BEFORE 16 NOV 2026 still moves that slot on at week 3 (an INPUT: the shape such a saved plan has). The
// reach rule must still stop the swap at week 2 there, so the plan's own week-3 pick is never overwritten.
const rotatedTo = (await quiet(async () => getReplacementCandidates(slotOf(built, 2, F.day, F.i)!.name, INTER, [])))
  .find(c => c.exercise.name !== slotOf(built, 2, F.day, F.i)!.name)?.exercise.name ?? 'Cable Lateral Raises'
const inter = (JSON.parse(JSON.stringify(built)) as MesocycleWeek[])
for (const n of [3, 4]) { const d = inter.find(w => w.week_number === n)!.days.find(x => x.day === F.day)!; d.exercises[F.i] = { ...d.exercises[F.i], name: rotatedTo } }
const R = F
const outgoing = slotOf(inter, 2, R.day, R.i)!
const pick = (await quiet(async () => getReplacementCandidates(outgoing.name, INTER, [])))
  .find(c => c.exercise.name !== outgoing.name && c.exercise.name !== slotOf(inter, 3, R.day, R.i)?.name)
check('fixture: a replacement to swap in', !!pick, outgoing.name)
check('the swap writes week 2 only: the slot holds something else from week 3', J(blockSwapWeeks(inter, 2, R.day, R.i)) === J([2]), blockSwapWeeks(inter, 2, R.day, R.i))
const swapped = await quiet(() => swapExerciseInMesocycle({ mesocycle: inter, profile: INTER, currentWeekNumber: 2, dayName: R.day, exIndex: R.i, newExercise: pick!.exercise, scope: 'permanent' }))
check('week 2 holds the lift she chose', slotOf(swapped, 2, R.day, R.i)?.name === pick?.exercise.name, slotOf(swapped, 2, R.day, R.i)?.name)
check('weeks 3 and 4 keep the plan\'s own exercise at the plan\'s own weight, untouched',
  [3, 4].every(n => J(slotOf(swapped, n, R.day, R.i)) === J(slotOf(inter, n, R.day, R.i))),
  [3, 4].map(n => [slotOf(swapped, n, R.day, R.i)?.name, slotOf(swapped, n, R.day, R.i)?.suggested_load_kg, slotOf(inter, n, R.day, R.i)?.suggested_load_kg]))
check('...and nothing in weeks 3-4 is stamped as her swap', [3, 4].every(n => !slotOf(swapped, n, R.day, R.i)?.swapped_for))
const end = blockSwapEnd(inter, 2, INTER.created_at, R.day, R.i)
check('the sheet\'s line names the day week 3 starts, and why: the plan moves the slot on', end?.date === '2026-09-21' && end.why === 'rotation', end)
check('...in words', blockSwapLine('Mon 21 Sep', 'rotation') === 'Swaps it until Mon 21 Sep, when your plan moves this slot on to its next exercise.')
// A slot that does NOT rotate (the main lift) still reaches the end of the block, and its line still says so.
const mainDay = inter.find(w => w.week_number === 2)!.days.find(d => d.exercises.some(e => e.tier === 'tier_1_primary'))!
const mainI = mainDay.exercises.findIndex(e => e.tier === 'tier_1_primary')
check('a slot that holds its exercise all block is swapped to the end of the block', J(blockSwapWeeks(inter, 2, mainDay.day, mainI)) === J([2, 3, 4]), blockSwapWeeks(inter, 2, mainDay.day, mainI))
check('...and its line names the next block', blockSwapEnd(inter, 2, INTER.created_at, mainDay.day, mainI)?.why === 'block' && blockSwapEnd(inter, 2, INTER.created_at, mainDay.day, mainI)?.date === '2026-10-05', blockSwapEnd(inter, 2, INTER.created_at, mainDay.day, mainI))
// A swap of a swap: the slot already carries her first swap in every week, so the lineage keeps it whole.
const again = slotOf(swapped, 2, R.day, R.i)!
check('a swap of a swap reads the same weeks (the lineage, not only the name)', J(blockSwapWeeks(swapped, 2, R.day, R.i)) === J([2]) && again.swapped_for === outgoing.name)
// THE LINEAGE BINDS HERE: swapped "just today" in week 2, the slot holds another name in week 2 than in weeks 3-4, and
// a whole-block swap made over it must still reach the weeks that hold the lift she first moved away from.
const todayFirst = await quiet(() => swapExerciseInMesocycle({ mesocycle: inter, profile: INTER, currentWeekNumber: 2, dayName: mainDay.day, exIndex: mainI, newExercise: pick!.exercise, scope: 'today' }))
check('after a "just today" swap, a whole-block swap still reaches the rest of the block (by the lift she first swapped)', J(blockSwapWeeks(todayFirst, 2, mainDay.day, mainI)) === J([2, 3, 4]), blockSwapWeeks(todayFirst, 2, mainDay.day, mainI))
check('"today" stays today', J((await quiet(() => swapExerciseInMesocycle({ mesocycle: inter, profile: INTER, currentWeekNumber: 2, dayName: mainDay.day, exIndex: mainI, newExercise: pick!.exercise, scope: 'today' }))).map(w => w.week_number === 2 ? null : w)) === J(inter.map(w => w.week_number === 2 ? null : w)))

// ---------------------------------------------------------------------------
console.log('\n2. Price: an untested swapped-in lift progresses the way the plan\'s own would, and its deload backs off the last week')
const NOVICE = profile({ training_experience: 'novice' })
const nov = build(NOVICE, 'block-swap-reach|novice')
type Case = { from: string; to: ExerciseEntry; kg: (number | null)[]; reps: string[]; deload: boolean[]; steps: boolean; day: string; i: number }
const cases: Case[] = []
for (const d of nov.find(w => w.week_number === 1)!.days) for (let i = 0; i < d.exercises.length; i++) {
  const e = d.exercises[i]
  if (e.tier === 'tier_1_primary' || !(typeof e.suggested_load_kg === 'number' && e.suggested_load_kg > 0) || J(blockSwapWeeks(nov, 1, d.day, i)) !== J([1, 2, 3, 4])) continue
  const onDay = new Set(d.exercises.map(x => x.name))
  for (const c of (await quiet(async () => getReplacementCandidates(e.name, NOVICE, []))).slice(0, 6)) {
    if (onDay.has(c.exercise.name) || !isExternallyLoaded(c.exercise)) continue
    const s2 = await quiet(() => swapExerciseInMesocycle({ mesocycle: nov, profile: NOVICE, currentWeekNumber: 1, dayName: d.day, exIndex: i, newExercise: c.exercise, scope: 'permanent' }))
    const rows = [1, 2, 3, 4].map(n => slotOf(s2, n, d.day, i)!)
    cases.push({ from: e.name, to: c.exercise, kg: rows.map(r => r.suggested_load_kg ?? null), reps: rows.map(r => r.reps), deload: [1, 2, 3, 4].map(n => !!s2.find(w => w.week_number === n)?.is_deload), steps: swapStepsLoad(c.exercise, NOVICE, nov.find(w => w.week_number === 2)!, rows[1].intensity), day: d.day, i })
  }
}
const repHigh = (r: string) => Number(/(\d+)\s*$/.exec(r)?.[1] ?? NaN)
const stepping = cases.filter(c => c.steps)
const holding = cases.filter(c => !c.steps)
check('fixture: swaps of both kinds (a lift that climbs by weight, and one that holds its weight while reps climb)', stepping.length >= 2 && holding.length >= 2, { stepping: stepping.length, holding: holding.length })
check('fixture: weeks 1-3 load and week 4 is the deload, in every case', cases.every(c => J(c.deload) === J([false, false, false, true])))
const climbs = (c: Case) => c.kg[0] != null && c.kg[1] != null && c.kg[2] != null && c.kg[0]! <= c.kg[1]! && c.kg[1]! <= c.kg[2]! && c.kg[2]! > c.kg[0]!
check('a lift that climbs by weight CLIMBS across the loading weeks (it used to sit at the calibration price all block)', stepping.every(climbs), stepping.map(c => [c.to.name, c.kg]))
check('...one step a week at most, never a jump to the full estimate', stepping.every(c => c.kg[1]! - c.kg[0]! <= unverifiedRampStepKg(c.to) + 0.01 && c.kg[2]! - c.kg[1]! <= unverifiedRampStepKg(c.to) + 0.01), stepping.map(c => [c.to.name, c.kg, unverifiedRampStepKg(c.to)]))
check('a lift whose step is too big a jump HOLDS its weight across the loading weeks, as the plan\'s own does', holding.every(c => c.kg[0] != null && c.kg[0] === c.kg[1] && c.kg[1] === c.kg[2]), holding.map(c => [c.to.name, c.kg]))
check('...while its reps climb', holding.every(c => repHigh(c.reps[2]) > repHigh(c.reps[0])), holding.map(c => [c.to.name, c.reps]))
// The deload is 70% of the last loading week, rounded to what the kit holds, and never heavier than it; a lift whose
// 70% rounds under the lightest thing that exists stays at that floor (it can only be <=).
check('EVERY swapped-in lift progresses by one lever or the other: its weight or its reps climb across the loading weeks', cases.every(c => (c.kg[2] ?? 0) > (c.kg[0] ?? 0) || repHigh(c.reps[2]) > repHigh(c.reps[0])), cases.filter(c => !((c.kg[2] ?? 0) > (c.kg[0] ?? 0) || repHigh(c.reps[2]) > repHigh(c.reps[0]))).map(c => [c.to.name, c.kg, c.reps]))
check('the deload backs off week 3 (about 70%, never of the calibration price)', cases.every(c => c.kg[3] != null && c.kg[3]! <= c.kg[2]! && (c.kg[3]! === c.kg[2]! || Math.abs(c.kg[3]! - c.kg[2]! * DELOAD_LOAD_FRACTION) <= 2.5)), cases.map(c => [c.to.name, c.kg]))
check('...and for a lift that climbed, below week 3 and above 70% of week 1', stepping.every(c => c.kg[3]! < c.kg[2]! && c.kg[3]! > c.kg[0]! * DELOAD_LOAD_FRACTION - 0.01), stepping.map(c => [c.to.name, c.kg]))
console.log(`  (measured, ${cases.length} swaps: ${stepping.slice(0, 2).map(c => `${c.from} -> ${c.to.name} ${J(c.kg)}`).join('; ')}; ${holding.slice(0, 2).map(c => `${c.from} -> ${c.to.name} ${J(c.kg)} ${J(c.reps)}`).join('; ')})`)

// ---------------------------------------------------------------------------
const startToday = () => new Date().toISOString()
console.log('\n3. From 28 weeks pregnant a whole-block swap holds its weight (B5, the lead\'s item 7; the printed plan\'s own hold)')
{
  const { getAppNow, getLocalDateString } = await import('../src/lib/dev-clock')
  const dueIn = (weeks: number) => getLocalDateString(new Date(getAppNow(undefined).getTime() + weeks * 7 * 86_400_000))
  const preg = (dueWeeks: number) => ({ ...NOVICE, gender: 'female', health_conditions: ['pregnancy'], due_date: dueIn(dueWeeks) }) as unknown as UserProfile
  const kgs = async (p: UserProfile, c: Case) => {
    const s3 = await quiet(() => swapExerciseInMesocycle({ mesocycle: nov, profile: p, currentWeekNumber: 1, dayName: c.day, exIndex: c.i, newExercise: c.to, scope: 'permanent', planCreatedAt: startToday() }))
    return [1, 2, 3, 4].map(n => slotOf(s3, n, c.day, c.i)?.suggested_load_kg ?? null)
  }
  // THE CASES THAT CLIMB FOR HER (17 Dec 2026): the small-load rule is one step against 8% now (SMALL_LOAD_STEP_SHARE), so
  // a 20 kg bar lift for a pregnant novice climbs reps, not weight; the sample is the stepping swaps that climb for her
  // in early pregnancy, found by that property, and the check that one exists is kept.
  const earlyAll = await Promise.all(stepping.map(c => kgs(preg(24), c)))
  const sample = stepping.filter((_, i) => earlyAll[i][2]! > earlyAll[i][0]!).slice(0, 3)
  const late = await Promise.all(sample.map(c => kgs(preg(6), c)))      // 34 weeks: every week of the block is late
  const early = await Promise.all(sample.map(c => kgs(preg(24), c)))    // 16 weeks: none is
  const crossing = await Promise.all(sample.map(c => kgs(preg(13), c))) // 27 weeks now: week 1 early, weeks 2-3 late
  check('fixture: a swap that climbs for a pregnancy short of 28 weeks exists (the case binds)', sample.length > 0 && early.some(k => k[2]! > k[0]!), early)
  // Week 1 is this plan's testing week: its find-your-weight price is never the hold (the lead's third review, F3).
  check('from 28 weeks the loading weeks never rise: week 2 = week 3 (week 1, the testing week, is not the hold)', nov[0].isCalibrationWeek === true && late.every(k => k[1] != null && k[1] === k[2]), late)
  check('...crossing 28 weeks mid-block: week 2\'s weight holds into week 3, never a step above it', crossing.every(k => k[1] != null && k[2]! <= k[1]!), crossing)
  check('...and the deload still backs off', late.every(k => k[3] != null && k[3]! <= k[2]!), late)
}

// ---------------------------------------------------------------------------
console.log('\n4. From 28 weeks, WITH a log: every road that writes a replacement holds at what she lifted (the lead\'s review 3b)')
{
  const { getAppNow, getLocalDateString } = await import('../src/lib/dev-clock')
  const { banExerciseFromMesocycle, buildReplacementSlot } = await import('../src/lib/mesocycle-edit')
  const { getExerciseId } = await import('../src/lib/exercise-db')
  const { setSupabaseClient } = await import('../src/lib/supabase')
  // A database that answers the question it was asked (test:lift-effort's fake): her log of the incoming lift.
  type Row = Record<string, unknown> & { completed_at: string }
  let logRows: Row[] = []
  const fakeFrom = () => {
    const q = { eq: {} as Record<string, unknown>, lt: {} as Record<string, unknown> }
    const api: Record<string, unknown> = {
      select: () => api, gt: () => api, gte: () => api, lte: () => api, order: () => api, in: () => api, not: () => api, is: () => api,
      eq: (c: string, v: unknown) => { q.eq[c] = v; return api },
      lt: (c: string, v: unknown) => { q.lt[c] = v; return api },
      limit: () => Promise.resolve({ data: logRows.filter(r => Object.entries(q.eq).every(([c, v]) => r[c] === v)).filter(r => Object.entries(q.lt).every(([c, v]) => String(r[c]) < String(v))).sort((a, b) => (a.completed_at < b.completed_at ? 1 : -1)), error: null }),
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok),
    }
    return api
  }
  setSupabaseClient({ from: fakeFrom } as never)
  const realToday = new Date().toISOString().split('T')[0]
  const daysAgo = (n: number) => new Date(Date.parse(`${realToday}T12:00:00Z`) - n * 86_400_000).toISOString().split('T')[0]
  const logOf = (name: string, kg: number, reps: number) => [10, 6, 3].flatMap(ago => [1, 2, 3].map(n => ({
    id: `${ago}-${n}`, session_id: `s-${ago}`, user_id: 'p1', exercise_id: getExerciseId(name), exercise_name: name, set_number: n, weight_kg: kg,
    reps_completed: reps, is_bodyweight: false, is_warmup: false, drop_index: 0, date: daysAgo(ago), completed_at: `${daysAgo(ago)}T10:00:00.000Z`, rpe: null })))
  const dueIn = (weeks: number) => getLocalDateString(new Date(getAppNow('p1').getTime() + weeks * 7 * 86_400_000))
  const who = (late: boolean) => ({ ...NOVICE, id: 'p1', gender: 'female', ...(late ? { health_conditions: ['pregnancy'], due_date: dueIn(6) } : {}) }) as unknown as UserProfile
  const c = stepping[0]
  const kg = (c.kg.find(k => k != null) ?? 20) as number
  const top = parseInt(String(slotOf(nov, 2, c.day, c.i)?.reps ?? '10').split('-').pop()!, 10) || 10
  logRows = logOf(c.to.name, kg, top + 2)
  const swapKgs = async (p: UserProfile) => {
    const s4 = await quiet(() => swapExerciseInMesocycle({ mesocycle: nov, profile: p, currentWeekNumber: 1, dayName: c.day, exIndex: c.i, newExercise: c.to, scope: 'permanent', planCreatedAt: startToday() }))
    return [1, 2, 3, 4].map(n => slotOf(s4, n, c.day, c.i)?.suggested_load_kg ?? null)
  }
  const free = await swapKgs(who(false))
  const held = await swapKgs(who(true))
  check('4a. the case binds: not pregnant, her log moves the swapped-in lift above what she lifted', free[0] != null && free[0]! > kg, { lifted: kg, free })
  check('4b. a whole-block swap from 28 weeks: the FIRST late week is held at what she lifted, and no loading week rises past it',
    held[0] === kg && held[1]! <= kg && held[2]! <= kg && held[3]! <= kg, { lifted: kg, held })
  // THE BAN: its replacement found first, for HER (late pregnancy rules can pick another lift), then logged.
  const lift = slotOf(nov, 2, c.day, c.i)!.name
  const banOnce = (p: UserProfile) => quiet(() => banExerciseFromMesocycle({ mesocycle: nov, profile: p, bannedName: lift, exclusions: [], isProtected: null, planCreatedAt: startToday() }))
  logRows = []
  const picked = slotOf(await banOnce(who(true)), 2, c.day, c.i)
  const pickedEntry = picked ? (await import('../src/lib/exercise-db')).getExerciseEntry(picked.name) : undefined
  const pickedKg = typeof picked?.suggested_load_kg === 'number' && picked.suggested_load_kg > 0 ? picked.suggested_load_kg : 20
  logRows = picked ? logOf(picked.name, pickedKg, top + 2) : []
  const unheld = pickedEntry ? (await quiet(() => buildReplacementSlot(slotOf(nov, 2, c.day, c.i)!, pickedEntry, who(false), nov.find(w => w.week_number === 2)!, false, false, undefined, null))).suggested_load_kg ?? null : null
  const bh = await (async () => { const b = await banOnce(who(true)); return [1, 2, 3].map(n => slotOf(b, n, c.day, c.i)) })()
  check('4c. the case binds: the ban\'s replacement for her is a loaded lift she has logged, which her log would raise', !!pickedEntry && unheld != null && unheld > pickedKg, { picked: picked?.name, pickedKg, unheld })
  check('4d. a ban from 28 weeks: its replacement is held at what she lifted in every loading week', bh.every(x => x?.name === picked?.name && x?.suggested_load_kg != null && x.suggested_load_kg <= pickedKg), { pickedKg, bh: bh.map(x => [x?.name, x?.suggested_load_kg]) })
  // EVERY OTHER ROAD builds here: buildReplacementSlot itself, a late week of a plan begun today: held at the log.
  const { latePregnancyHold, holdLatePregnancyWeeks, weekIsLate } = await import('../src/lib/late-pregnancy-hold')
  const { priceAddedLift } = await import('../src/lib/mesocycle-edit')
  const wk2 = nov.find(w => w.week_number === 2)!
  const holdNow = (p: UserProfile, start = startToday(), m: MesocycleWeek[] = nov) => latePregnancyHold(p, m, start)
  logRows = logOf(c.to.name, kg, top + 2)
  const direct = await quiet(() => buildReplacementSlot(slotOf(nov, 2, c.day, c.i)!, c.to, who(true), wk2, false, false, undefined, holdNow(who(true))))
  check('4e. the one place: any road\'s replacement from 28 weeks is held at what she lifted', direct.suggested_load_kg === kg, { lifted: kg, direct: direct.suggested_load_kg })

  // R1: A WEEK'S DATE COMES FROM THE PLAN START. Plan begun nine weeks ago (today is week 10), 20 weeks pregnant: week 10
  // is 20 weeks, not 29 (today + nine weeks, the old reading), so a lift priced for it is NOT held; week 18 is 28 weeks.
  const startWeeksAgo = (w: number) => new Date(getAppNow('p1').getTime() - w * 7 * 86_400_000).toISOString()
  const mid = ({ ...NOVICE, id: 'p1', gender: 'female', health_conditions: ['pregnancy'], due_date: dueIn(20) }) as unknown as UserProfile
  const midHold = holdNow(mid, startWeeksAgo(9))
  check('4f. R1: mid-plan, a week is dated from the plan start (week 10 at 20 weeks pregnant is NOT late; week 18 is)',
    !weekIsLate(mid, midHold, 10) && weekIsLate(mid, midHold, 18), { start: midHold?.planCreatedAt })
  const wk10 = { ...wk2, week_number: 10 }
  const midBuilt = await quiet(() => buildReplacementSlot(slotOf(nov, 2, c.day, c.i)!, c.to, mid, wk10, false, false, undefined, midHold))
  check('4g. R1: ...so a replacement for plan week 10 at 20 weeks pregnant moves with her log, as for anyone (not held)', (midBuilt.suggested_load_kg ?? 0) > kg, { lifted: kg, built: midBuilt.suggested_load_kg })

  // R2: AFTER A DELOAD THE ANCHOR IS WHAT SHE LIFTED BEFORE IT, never the deload's weight. Plan begun 24 days ago: week 3
  // holds her loading session (10 days ago), week 4 is a deload with her deload session (3 days ago). Priced for week 5.
  const deloadKg = Math.round(kg * 0.7 * 2) / 2
  const withDeload = nov.map(w => (w.week_number === 4 ? { ...w, is_deload: true } : w)).concat(nov.some(w => w.week_number === 5) ? [] : [{ ...wk2, week_number: 5 }])
  const start24 = new Date(getAppNow('p1').getTime() - 24 * 86_400_000).toISOString()
  logRows = [...logOf(c.to.name, kg, top).filter(r => r.date === daysAgo(10)), ...logOf(c.to.name, deloadKg, top).filter(r => r.date === daysAgo(3))]
  const wk5 = { ...wk2, week_number: 5, is_deload: false }
  const afterDeload = await quiet(() => buildReplacementSlot(slotOf(nov, 2, c.day, c.i)!, c.to, who(true), wk5, false, false, undefined, holdNow(who(true), start24, withDeload)))
  check('4h. R2: after a deload, a replacement from 28 weeks is held at what she lifted before it, not frozen at the deload\'s weight',
    (afterDeload.suggested_load_kg ?? 0) > deloadKg && (afterDeload.suggested_load_kg ?? Infinity) <= kg, { lifted: kg, deloadKg, built: afterDeload.suggested_load_kg })

  // R3: THE PASS OVER THE FINISHED WEEKS. A late week priced above the loading week before it is brought back to it, and
  // the deload after it is at most 70% of the held number; not pregnant, nothing moves.
  const w2kg = slotOf(nov, 2, c.day, c.i)?.suggested_load_kg ?? null
  // Week 3 priced 10 kg above week 2, and the deload after it at week 2's full number (above 70% of it).
  const bumped = nov.map(w => (w.week_number !== 3 && w.week_number !== 4 ? w : { ...w, days: w.days.map(d => (d.day !== c.day ? d : { ...d, exercises: d.exercises.map((e, j) => (j !== c.i || e.suggested_load_kg == null ? e : { ...e, suggested_load_kg: w.week_number === 3 ? e.suggested_load_kg + 10 : (w2kg ?? e.suggested_load_kg) })) })) }))
  const passed = holdLatePregnancyWeeks(bumped, who(true), holdNow(who(true)))
  const untouched = holdLatePregnancyWeeks(bumped, who(false), holdNow(who(false)))
  check('4i. R3: the pass brings a late week back to the loading week before it (the case binds: it was 10 kg above)',
    w2kg != null && (slotOf(bumped, 3, c.day, c.i)?.suggested_load_kg ?? 0) > w2kg && (slotOf(passed, 3, c.day, c.i)?.suggested_load_kg ?? Infinity) <= w2kg, { w2kg, bumped: slotOf(bumped, 3, c.day, c.i)?.suggested_load_kg, passed: slotOf(passed, 3, c.day, c.i)?.suggested_load_kg })
  check('4j. R3: ...a deload is at most 70% of the held number, and not pregnant the pass changes nothing',
    nov.find(w => w.week_number === 4)?.is_deload === true && (slotOf(passed, 4, c.day, c.i)?.suggested_load_kg ?? Infinity) <= (w2kg ?? 0) * DELOAD_LOAD_FRACTION + 1 && untouched === bumped, { w2kg, deload: slotOf(passed, 4, c.day, c.i)?.suggested_load_kg })

  // R4: AN ADDITION HOLDS AS THE CARD DOES: from 28 weeks with a log, priced at what she lifted; not pregnant, her log moves it.
  logRows = logOf(c.to.name, kg, top + 2)
  const prog = { intensity: slotOf(nov, 2, c.day, c.i)?.intensity ?? '', sets: 3, reps: slotOf(nov, 2, c.day, c.i)?.reps ?? '8-10' }
  const addLate = await quiet(() => priceAddedLift(c.to, who(true), prog, wk2, nov, holdNow(who(true))))
  const addFree = await quiet(() => priceAddedLift(c.to, who(false), prog, wk2, nov, holdNow(who(false))))
  check('4k. R4: an added lift from 28 weeks is priced at what she lifted (the case binds: not pregnant, it rises)',
    addLate.starting_weight_kg === kg && (addFree.starting_weight_kg ?? 0) > kg, { lifted: kg, late: addLate.starting_weight_kg, free: addFree.starting_weight_kg })

  // ---------------------------------------------------------------------------
  // 5. THE LEAD'S THIRD REVIEW OF THE HOLD (12 Dec 2026, F1-F5): each case built so the old code gives the wrong answer.
  console.log('\n5. The hold: plan start required, her own weights and the testing week never anchors, the card\'s resume, one date')
  const { rebuildDayAroundMainLift } = await import('../src/lib/session-rebuild')
  const { planWeekStartDate } = await import('../src/lib/plan-week')
  const { getExerciseEntry } = await import('../src/lib/exercise-db')
  const weeksAgo = (w: number) => new Date(getAppNow('p1').getTime() - w * 7 * 86_400_000).toISOString()
  const pregAt = (dueWeeks: number) => ({ ...NOVICE, id: 'p1', gender: 'female', health_conditions: ['pregnancy'], due_date: dueIn(dueWeeks) }) as unknown as UserProfile

  // F1: no plan start, no hold change (never a guess); with one, a hold.
  check('5a. F1: with no plan start the hold is null (no change), with one it is not', latePregnancyHold(pregAt(6), nov, null) === null && latePregnancyHold(pregAt(6), nov, undefined) === null && latePregnancyHold(pregAt(6), nov, startToday()) != null)
  // F1 on the road: 30 weeks pregnant, plan begun 5 weeks ago (today is week 6). "Rebuild today" rewrites today's day
  // only: weeks before today's are read, never rewritten (the old reading dated them all as today and held the whole
  // plan at its first weeks' prices).
  logRows = []
  // A DAY WHOSE MAIN LIFT HAS NO CALIBRATION RAMP (B5g, 12 Dec 2026): a ramp lift is printed at its estimate from week 1
  // and holds there unlogged, so week 2 is not lighter and 5b2 could not bind. A novice's spinal lift never ramps (its
  // lifter is barred from catch-up), and a pregnant lifter's plan never has a ramp at all, so this is her real case.
  const rampFree = (d: { day: string }) => !nov.find(w => w.week_number === 1)!.days.find(x => x.day === d.day)?.exercises.some(e => e.calibration_ramp)
  // ...WHOSE MAIN LIFT CLIMBS BY WEIGHT from week 2 to week 3 (17 Dec 2026): a light stack main lift climbs reps first
  // under the shared 8% rule, so week 2 is not lighter there either. Found by the property; 5b2 keeps its binding check.
  const mainKg = (n: number, day: string) => { const d = nov.find(w => w.week_number === n)?.days.find(x => x.day === day); const e = d?.exercises.find(x => x.tier === 'tier_1_primary'); return e?.suggested_load_kg ?? null }
  // A ramp lift climbs unlogged now too (it no longer holds at the estimate), so a ramp day can bind as well: ramp-free
  // days are preferred, then any day whose main lift climbs.
  const climbsDays = nov.find(w => w.week_number === 6)!.days.filter(d => d.exercises.length > 3 && (mainKg(2, d.day) ?? 0) < (mainKg(3, d.day) ?? 0))
  const rbDay = climbsDays.find(rampFree) ?? climbsDays[0] ?? nov.find(w => w.week_number === 6)!.days.find(d => d.exercises.length > 3 && rampFree(d))!
  const mid30 = pregAt(10)
  // (She has lifted it, at the plan's own number: a weight nobody lifted now comes down to the estimate for her, healthDoseOnWeek.)
  { const main = rbDay.exercises.find(e => e.tier === 'tier_1_primary')!; logRows = logOf(main.name, mainKg(3, rbDay.day)!, 10) }
  const rb = await quiet(() => rebuildDayAroundMainLift({ mesocycle: nov, profile: mid30, weekNumber: 6, dayName: rbDay.day, exclusions: [], planCreatedAt: weeksAgo(5) }))
  const priced = (m: MesocycleWeek[], n: number) => J(m.find(w => w.week_number === n)?.days.map(d => [d.day, d.exercises.map(e => e.suggested_load_kg)]))
  const w2Moves = [3, 5].some(n => priced(nov, n) !== priced(nov, 2))
  check('5b. F1: a mid-plan rebuild at 30 weeks leaves every earlier week as it was (the case binds: those weeks are priced above week 2)',
    rb.changed && w2Moves && [1, 2, 3, 4, 5].every(n => J(rb.mesocycle.find(w => w.week_number === n)) === J(nov.find(w => w.week_number === n))), { changed: rb.changed, w2Moves })
  // ...and the day it rebuilt is held from the weeks before 28 weeks (week 3, 27 weeks) on, never from week 2 (a start
  // read as today dated week 2 as 31 weeks). The kept main lift, read by name on the day: weeks 3, 5 and 6 (4 deloads).
  const mainName = rb.mainLift
  const mkg = (m: MesocycleWeek[], n: number) => m.find(w => w.week_number === n)?.days.find(d => d.day === rbDay.day)?.exercises.find(e => e.name === mainName)?.suggested_load_kg
  const want = Math.min(...[3, 5, 6].map(n => mkg(nov, n) ?? Infinity))
  check('5b2. F1: the rebuilt day\'s main lift is held from week 3, the last week before 28 weeks (the case binds: week 2 is lighter)',
    !!mainName && nov.find(w => w.week_number === 4)?.is_deload === true && (mkg(nov, 2) ?? Infinity) < want && mkg(rb.mesocycle, 6) === want, { mainName, w2: mkg(nov, 2), want, got: mkg(rb.mesocycle, 6) })
  check('5c. ...and every other day of today\'s week too', nov.find(w => w.week_number === 6)!.days.filter(d => d.day !== rbDay.day).every(d => J(rb.mesocycle.find(w => w.week_number === 6)!.days.find(x => x.day === d.day)) === J(d)))

  // A hand-built plan (one lift, Monday and Thursday), so each rule is read on its own. 34 weeks pregnant, begun today:
  // every week is late.
  const lift5 = c.to.name
  const slot = (kg: number, reps: string, over: Record<string, unknown> = {}) => ({ name: lift5, sets: 3, reps, rest: '90s', intensity: 'RPE 8', suggested_load_kg: kg, suggested_load: `${kg}kg`, ...over })
  const wk = (n: number, mon: Record<string, unknown>, thu: Record<string, unknown> | null = null, extra: Record<string, unknown> = {}) =>
    ({ week_number: n, block_number: 1, label: `W${n}`, days: [{ day: 'Monday', exercises: [mon] }, ...(thu ? [{ day: 'Thursday', exercises: [thu] }] : [])], ...extra }) as unknown as MesocycleWeek
  const late34 = pregAt(6)
  const h = (m: MesocycleWeek[], start = startToday()) => latePregnancyHold(late34, m, start)
  const kgAt = (m: MesocycleWeek[], n: number, day = 'Monday') => (m.find(w => w.week_number === n)?.days.find(d => d.day === day)?.exercises[0] as { suggested_load_kg?: number } | undefined)?.suggested_load_kg
  check('5d. fixture: the lift is a loaded catalogue lift', !!getExerciseEntry(lift5) && getExerciseEntry(lift5)!.mechanics_tier !== 'primer', lift5)

  // F2: a weight she set herself neither sets the hold nor is held.
  const own = [wk(1, slot(40, '8-10')), wk(2, slot(30, '8-10', { weight_set_by_user: true })), wk(3, slot(40, '8-10')), wk(4, slot(60, '8-10', { weight_set_by_user: true }))]
  const ownHeld = holdLatePregnancyWeeks(own, late34, h(own))
  check('5e. F2: her own lighter weight is not the hold (week 3 stays 40, not 30)', kgAt(ownHeld, 3) === 40, [1, 2, 3, 4].map(n => kgAt(ownHeld, n)))
  check('5f. F2: ...and her own heavier weight is hers (week 4 stays 60)', kgAt(ownHeld, 4) === 60, [1, 2, 3, 4].map(n => kgAt(ownHeld, n)))

  // F3: the testing week's find-your-weight price is never the hold.
  const cal = [wk(1, slot(20, '8-10'), null, { isCalibrationWeek: true }), wk(2, slot(40, '8-10')), wk(3, slot(45, '8-10'))]
  const calHeld = holdLatePregnancyWeeks(cal, late34, h(cal))
  check('5g. F3: week 2 is not held at the testing week\'s 20 (it stays 40), and week 3 is held at week 2\'s 40', kgAt(calHeld, 2) === 40 && kgAt(calHeld, 3) === 40, [1, 2, 3].map(n => kgAt(calHeld, n)))
  // ...and generation reads it the same way: at 34 weeks a plan with a testing week does not print week 2 at week 1's price.
  // AN INTERMEDIATE (17 Dec 2026): a novice woman's lifts are all light enough that one step is over 8% of the weight
  // (SMALL_LOAD_STEP_SHARE), so every week 2 climbs reps, not weight, and the case could not bind.
  const gen34 = build({ ...NOVICE, training_experience: 'intermediate', gender: 'female', health_conditions: ['pregnancy'], due_date: dueIn(6) } as unknown as UserProfile, 'block-swap-reach|novice')
  const genPairs = gen34[0]?.isCalibrationWeek ? gen34[0].days.flatMap(d => d.exercises.map((e, i) => [e.suggested_load_kg, gen34[1]?.days.find(x => x.day === d.day)?.exercises[i]] as const))
    .filter(([w1, e2]) => typeof w1 === 'number' && e2?.name && typeof e2.suggested_load_kg === 'number' && getExerciseEntry(e2.name)?.mechanics_tier !== 'primer') : []
  check('5h. F3: generation at 34 weeks prices some week-2 lift above its testing-week price (never anchored on week 1)',
    genPairs.some(([w1, e2]) => (e2!.suggested_load_kg as number) > (w1 as number)), genPairs.slice(0, 4).map(([w1, e2]) => [w1, e2?.name, e2?.suggested_load_kg]))

  // Protection: a week before today's and a protected day are read for the hold, never rewritten.
  const prot = [wk(1, slot(40, '8-10')), wk(2, slot(50, '8-10')), wk(3, slot(55, '8-10')), wk(4, slot(55, '8-10'))]
  const ph = holdLatePregnancyWeeks(prot, late34, h(prot, weeksAgo(2)), (n, d) => n === 3 && d === 'Monday')
  check('5i. a week before today\'s is never rewritten (today is week 3: week 2 stays 50, above week 1\'s 40)', h(prot, weeksAgo(2))?.liveWeek === 3 && kgAt(ph, 1) === 40 && kgAt(ph, 2) === 50, [1, 2, 3, 4].map(n => kgAt(ph, n)))
  check('5j. a protected day (trained, in progress) is left as it was; the next one is held at the weeks before', kgAt(ph, 3) === 55 && kgAt(ph, 4) === 40, [1, 2, 3, 4].map(n => kgAt(ph, n)))
  // The pass's last week is read on the past week's prices (week 1, today's week 2: week 2 held at week 1's 40).
  const past = [wk(1, slot(40, '8-10')), wk(2, slot(50, '8-10'))]
  check('5k. ...a past week still sets the hold', kgAt(holdLatePregnancyWeeks(past, late34, h(past, weeksAgo(1))), 2) === 40)

  // The lift on its day: a light day does not pull the heavy day down.
  const two = [wk(1, slot(60, '5-6'), slot(30, '12-15')), wk(2, slot(60, '5-6'), slot(30, '12-15'))]
  const twoHeld = holdLatePregnancyWeeks(two, late34, h(two))
  check('5l. a light Thursday (30) does not pull the heavy Monday (60) down', kgAt(twoHeld, 2) === 60 && kgAt(twoHeld, 2, 'Thursday') === 30, [kgAt(twoHeld, 2), kgAt(twoHeld, 2, 'Thursday')])

  // F4: AFTER A DELOAD, THE CARD'S ROAD. Lifted at 5 reps before the deload, priced for a 10-12 slot: never the 5-rep
  // weight raw (the old price), but the card's resume for 10-12, capped at the anchor.
  const f4 = nov.map(w => (w.week_number === 4 ? { ...w, is_deload: true } : w.week_number !== 3 ? w : { ...w, days: w.days.map(d => (d.day !== c.day ? d : { ...d, exercises: d.exercises.map((e, j) => (j === c.i ? { ...e, name: c.to.name, reps: '4-6' } : e)) })) }))
    .concat(nov.some(w => w.week_number === 5) ? [] : [{ ...wk2, week_number: 5 }])
  logRows = [...logOf(c.to.name, kg, 5).filter(r => r.date === daysAgo(10)), ...logOf(c.to.name, deloadKg, 5).filter(r => r.date === daysAgo(3))]
  const f4Built = await quiet(() => buildReplacementSlot({ ...slotOf(nov, 2, c.day, c.i)!, reps: '10-12' }, c.to, who(true), { ...wk2, week_number: 5, is_deload: false }, false, false, undefined, holdNow(who(true), start24, f4)))
  check('5m. F4: after a deload, a 5-rep weight is not printed in a higher-rep slot: the card\'s resume for that range (below what she lifted, above the deload)',
    (f4Built.suggested_load_kg ?? Infinity) < kg && (f4Built.suggested_load_kg ?? 0) >= deloadKg && parseInt(String(f4Built.reps).split('-').pop()!, 10) > 6, { lifted: kg, deloadKg, built: f4Built.suggested_load_kg, reps: f4Built.reps })

  // F5: ONE DATE FOR A WEEK. Plan begun 9 weeks ago, 20 weeks pregnant: no week of the 16 reaches 28 weeks (week 16 is 26),
  // so generation given the start prints the same plan as for a pregnancy that never reaches 28 weeks; dated from today
  // (the old reading) weeks 9 on were late.
  const preg20 = { ...NOVICE, gender: 'female', health_conditions: ['pregnancy'], due_date: dueIn(20) } as unknown as UserProfile
  const genWith = (p: UserProfile, start?: string) => { setRandomSource(seededRngFromKey('f5')); try { return generateMesocycle(p, generateExercisePlan(p, []).plan, [], undefined, start) } finally { resetRandomSource() } }
  const early = { ...preg20, due_date: dueIn(36) } as unknown as UserProfile
  const fromStart = genWith(preg20, weeksAgo(9)), fromToday = genWith(preg20), never = genWith(early)
  check('5n. F5: generation dates week n from the plan start (the case binds: dated from today the plan differs)',
    fromStart.length >= 16 && J(fromStart) === J(never) && J(fromToday) !== J(never), { weeks: fromStart.length })
  check('5o. F5: ...the date it reads is the one every edit reads (week 10 begins on the start plus nine weeks)', planWeekStartDate(weeksAgo(9), 10) === getLocalDateString(getAppNow('p1')))
  setSupabaseClient(null as never)
}

console.log('\n§5b. F2 (B5e): a find-your-weight price never becomes the 28-week hold\'s reference')
{
  const { holdLatePregnancyWeek } = await import('../src/lib/late-pregnancy-hold')
  const { buildReplacementSlot } = await import('../src/lib/mesocycle-edit')
  const { getExerciseEntry } = await import('../src/lib/exercise-db')
  const LIFT = 'Dumbbell Shoulder Press'
  const row = (kg: number, fw = false) => ({ name: LIFT, sets: 3, reps: '8-10', rest: '90s', suggested_load_kg: kg, ...(fw ? { find_weight_price: true } : {}) })
  const day = (kg: number, fw = false) => [{ day: 'Monday', focus: 'Push', exercises: [row(kg, fw)] }] as never as import('../src/lib/types').WorkoutDay[]
  const run = (fw: boolean) => {
    const held = new Map<string, number>()
    const w1 = day(10, fw), w2 = day(16), w3 = day(18)
    holdLatePregnancyWeek(w1, false, true, held)
    holdLatePregnancyWeek(w2, false, true, held)
    holdLatePregnancyWeek(w3, false, true, held)
    return [w2[0].exercises[0].suggested_load_kg, w3[0].exercises[0].suggested_load_kg]
  }
  const [unmarked2] = run(false)
  const [marked2, marked3] = run(true)
  check('5p. the case binds: an ordinary 10 kg week from 28 weeks holds the next week at 10', unmarked2 === 10, unmarked2)
  // B5f (the lead's review of F2): a lift FIRST seen from 28 weeks holds at its first printed number, find price or not,
  // as generation holds it; the step-up the next week prices never becomes the hold.
  check('5q. a lift first seen from 28 weeks at a find-your-weight 10 kg holds at 10 (the 16 and 18 after it are held there)', marked2 === 10 && marked3 === 10, [marked2, marked3])
  // ...AND SO DOES A LIFT WITH A NUMBER FROM BEFORE 28 WEEKS (26 Dec 2026, over B5f's "an existing hold is never set by a guess"): the
  // tick's rebuild printed a whole block at the testing week's price and stepped back up to the old number at 30 weeks and more.
  const existing = (fw: boolean) => {
    const held = new Map<string, number>()
    const w0 = day(14), w1 = day(10, fw), w2 = day(16)
    holdLatePregnancyWeek(w0, false, false, held)
    holdLatePregnancyWeek(w1, false, true, held)
    holdLatePregnancyWeek(w2, false, true, held)
    return w2[0].exercises[0].suggested_load_kg
  }
  check('5q2. an existing lift at 14: a find-your-weight 10 printed from 28 weeks holds the next week at 10 too', existing(true) === 10 && existing(false) === 10, [existing(true), existing(false)])
  const before28 = (() => { const held = new Map<string, number>(), a = day(14), b = day(10, true), c = day(16)
    holdLatePregnancyWeek(a, false, false, held); holdLatePregnancyWeek(b, false, false, held); holdLatePregnancyWeek(c, false, true, held)
    return c[0].exercises[0].suggested_load_kg })()
  // MOVED 28 Dec 2026 (the lead's rule, from the paired mark: from 28 weeks a weight never rises at a block edge on any road): it held at 14, the
  // number before the guess, so what she saw went from 10 to 14. A guess still sets nothing before 28 weeks (5q4).
  check('5q3. ...and so does one printed BEFORE 28 weeks: the first late week never prints more than the last one she saw', before28 === 10, before28)
  const early = (() => { const held = new Map<string, number>(), a = day(14), b = day(10, true), c = day(16)
    for (const d of [a, b, c]) holdLatePregnancyWeek(d, false, false, held)
    return c[0].exercises[0].suggested_load_kg })()
  check('5q4. ...while before 28 weeks a guess holds nothing back', early === 16, early)
  // The swap road marks exactly that price: a never-logged lift, an ordinary week, a plan that tests.
  const entry = getExerciseEntry(LIFT)!
  const slot = { name: 'Machine Shoulder Press', sets: 3, reps: '8-10', rest: '90s', intensity: 'RPE 7', suggested_load_kg: 30 } as never
  const wk = { phase_label: 'Hypertrophy', week_in_block: 2, is_deload: false, isCalibrationWeek: false, week_number: 6 } as never
  const who = profile({ training_experience: 'intermediate' })
  const tests = await quiet(() => buildReplacementSlot(slot, entry, who, wk, false, true))
  const noTest = await quiet(() => buildReplacementSlot(slot, entry, who, wk, false, false))
  const stepped = await quiet(() => buildReplacementSlot(slot, entry, who, wk, false, true, { kg: 12, step: true }))
  check('5r. a swap in a plan that tests marks its find-your-weight price; a plan that never tested, or a week stepped from the last, does not',
    tests.find_weight_price === true && !noTest.find_weight_price && !stepped.find_weight_price && (tests.suggested_load_kg ?? 99) < (noTest.suggested_load_kg ?? 0), [tests.find_weight_price, tests.suggested_load_kg, noTest.find_weight_price, noTest.suggested_load_kg, stepped.find_weight_price])
  // A weight she LIFTED written over it (the testing anchor, the block offer, a rebuild's carry) is hers again: unmarked.
  const { patchBlockFromLiftedKg } = await import('../src/lib/beat-target-offer')
  const marked = { week_number: 6, block_number: 2, week_in_block: 2, phase_label: 'Hypertrophy', is_deload: false, days: [{ day: 'Monday', focus: 'Push', exercises: [{ ...tests }] }] } as never as MesocycleWeek
  const patched = patchBlockFromLiftedKg([marked], who, { blockNumber: 2, dayName: 'Monday', exIndex: 0, exerciseName: LIFT, liftedKg: 18, fromWeekInBlock: 1 })
  const after = patched.next[0].days[0].exercises[0]
  check('5s. a weight she lifted written over a find-your-weight price clears the mark (the hold reads it again)', patched.patched && after.load_from_log === true && !after.find_weight_price, { patched: patched.patched, after: { kg: after.suggested_load_kg, fw: after.find_weight_price } })
  // B5f: she lifted EXACTLY the find price. Nothing moves (patched false: nothing to announce), but the mark goes.
  const same = patchBlockFromLiftedKg([marked], who, { blockNumber: 2, dayName: 'Monday', exIndex: 0, exerciseName: LIFT, liftedKg: tests.suggested_load_kg!, fromWeekInBlock: 1 })
  const sameAfter = same.next[0].days[0].exercises[0]
  check('5s2. lifted exactly the find-your-weight price: nothing patched, the mark cleared, the number unchanged',
    !same.patched && same.unmarked === true && !sameAfter.find_weight_price && sameAfter.suggested_load_kg === tests.suggested_load_kg, { patched: same.patched, unmarked: same.unmarked, fw: sameAfter.find_weight_price })
  const strip = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, '$1')
  check('5s3. every caller of the patch keeps a cleared mark (keep-his-lifts twice, the rebuild carry, the testing anchor)',
    (strip('src/lib/keep-his-lifts.ts').match(/r\.patched \|\| r\.unmarked/g) ?? []).length === 2 && /r\.patched \|\| r\.unmarked\) week = r\.next\[0\]/.test(strip('src/lib/plan-adaptations.ts')) && /r\.unmarked\) next = r\.next/.test(strip('src/lib/calibration-anchor.ts')))
}

console.log('\n§5b. A lifter held at the estimate: a swap never climbs past it, and his own log is no guess (27 Dec 2026)')
{
  const { setSupabaseClient } = await import('../src/lib/supabase')
  const { prescribeLoad } = await import('../src/lib/load-prescription')
  const { knownWorkingWeightsFor } = await import('../src/lib/exercise-plan')
  const { getExerciseId } = await import('../src/lib/exercise-db')
  const { installMemoryStorage } = await import('./sim-users/fake-db'); installMemoryStorage()
  let rows: Record<string, unknown>[] = []
  const from = () => { const eq: Record<string, unknown> = {}, lt: Record<string, unknown> = {}; const api: Record<string, unknown> = { eq: (k: string, v: unknown) => { eq[k] = v; return api }, lt: (k: string, v: unknown) => { lt[k] = v; return api },
    limit: () => Promise.resolve({ data: rows.filter(r => Object.entries(eq).every(([k, v]) => r[k] === v) && Object.entries(lt).every(([k, v]) => String(r[k]) < String(v))), error: null }), maybeSingle: () => Promise.resolve({ data: null, error: null }), then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok) }
    for (const k of ['select', 'gt', 'gte', 'lte', 'order', 'in', 'not', 'is']) api[k] = () => api
    return api }
  setSupabaseClient({ from } as never)
  // Swaps of a lift whose lever is its reps, for lifters held at the estimate. No testing week for the first (he gave his lifts at
  // setup), so a swapped-in lift opens at the estimate and has nowhere to climb but its reps, inside it.
  const over: string[] = [], flat: string[] = []
  let swaps = 0, heldBack = 0, logged = 0
  const low = (r: string) => parseInt(r), ago = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10)
  for (const kgBody of [58, 66, 74, 82, 90, 98]) for (const setup of [true, false]) {
    const held = profile({ id: 'p-held', training_experience: 'novice', weight_kg: kgBody, health_conditions: ['high_blood_pressure'], ...(setup ? { skip_calibration_week: true, known_squat_kg: kgBody, known_bench_kg: Math.round(kgBody * 0.7), known_deadlift_kg: Math.round(kgBody * 1.2) } : {}) })
    const plan = build(held, 'block-swap-reach|held'), est = (e: ExerciseEntry, r: { reps: string; intensity?: string; sets: number }) => prescribeLoad(e, held, { targetRpeLabel: r.intensity ?? '', repRangeLabel: r.reps, isFirstBlock: false, sets: r.sets, knownWorkingWeights: knownWorkingWeightsFor(held) }).starting_weight_kg ?? Infinity
    for (const d of plan.find(w => w.week_number === 5)!.days) for (let i = 0; i < d.exercises.length; i++) {
      const e = d.exercises[i]
      if (e.tier !== 'tier_3_isolation' || !(typeof e.suggested_load_kg === 'number' && e.suggested_load_kg > 0)) continue
      for (const c of (await quiet(async () => getReplacementCandidates(e.name, held, []))).filter(x => isExternallyLoaded(x.exercise) && !d.exercises.some(o => o.name === x.exercise.name)).slice(0, 4)) {
        const run = async () => { const m = await quiet(() => swapExerciseInMesocycle({ mesocycle: plan, profile: held, currentWeekNumber: 5, dayName: d.day, exIndex: i, newExercise: c.exercise, scope: 'permanent' })); return [5, 6, 7].map(n => m.find(w => w.week_number === n)!.days.find(x => x.day === d.day)!.exercises.find(x => x.name === c.exercise.name)!) }
        rows = []
        const plain = await run()
        swaps++
        for (const r of plain) if (r.suggested_load_kg! > est(c.exercise, r)) over.push(`${c.exercise.name} ${r.suggested_load_kg}x${r.reps} > ${est(c.exercise, r)}`)
        if (setup && plain[0].suggested_load_kg === plain[2].suggested_load_kg && low(plain[2].reps) < low(plain[0].reps) + 2) heldBack++
        // The heaviest weight the estimate allows for the first week's reps and not for the third's, three sessions running: his own lifting.
        const kg = est(c.exercise, plain[0]), third = plain[0].reps.replace(/\d+/g, n => String(Number(n) + 2))
        if (setup || swapStepsLoad(c.exercise, held, plan.find(w => w.week_number === 6)!, plain[1].intensity) || est(c.exercise, { ...plain[2], reps: third }) >= kg) continue
        rows = [9, 6, 3].flatMap(a => [1, 2, 3].map(k => ({ id: `${a}${k}`, session_id: `s${a}`, user_id: 'p-held', exercise_id: getExerciseId(c.exercise.name), exercise_name: c.exercise.name, set_number: k, weight_kg: kg, reps_completed: low(third), is_bodyweight: false, is_warmup: false, drop_index: 0, date: ago(a), completed_at: `${ago(a)}T10:00:00.000Z`, rpe: null })))
        const mine = await run()
        if (mine[0].suggested_load_kg === mine[2].suggested_load_kg && mine[2].suggested_load_kg! > est(c.exercise, { ...mine[2], reps: third })) { logged++; if (low(mine[2].reps) < low(third)) flat.push(`${c.exercise.name} ${mine.map(r => `${r.suggested_load_kg}x${r.reps}`)}`) }
      }
    }
  }
  check('no swapped-in weight stands over the estimate in any week of the block (the case binds: some hold their reps back for it)', swaps >= 10 && heldBack >= 2 && over.length === 0, { swaps, heldBack, over: over.slice(0, 5) })
  check('a swapped-in lift whose lever is its reps climbs them week by week once he has lifted the weight, where a guess was held', logged >= 2 && flat.length === 0, { logged, flat: flat.slice(0, 5) })
  setSupabaseClient(null as never)
}

console.log('\n§6. ONE PLAN START (B5e, the lead\'s review F8): generation dates its weeks from the start App saves')
{
  // App stamps a new plan's start from its FINISHED week 1 (snapPlanStart over mesocycleData[0].days); generation had
  // snapped from the lifting-only base week. They differ when week 1's first session in the days before Monday is a run
  // or cardio day the base does not hold: a runner (5k) lifting Mon/Wed with runs Tue/Sat, the plan made on a Thursday.
  // Pregnant with a due date whose 28-week date falls between the last training days of the two starts' week 8 (3 and 6 February:
  // a block is judged by its last day since 27 Dec 2026, blockTakesLateSwaps), the late block (swaps from the
  // block whose next week is late) moves a whole block.
  const { installMemoryStorage } = await import('./sim-users/fake-db')
  installMemoryStorage()
  const { setDevClockOverride, getAppNow } = await import('../src/lib/dev-clock')
  const { snapPlanStart } = await import('../src/lib/plan-week')
  const { PREGNANCY_LATE_EXCLUDED } = await import('../src/lib/pregnancy-rules')
  const { readFileSync } = await import('node:fs')
  setDevClockOverride('p-f8', '2026-12-10')
  const W = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const p = profile({ id: 'p-f8', gender: 'female', weight_kg: 66, training_experience: 'intermediate', conditioning_preference: 'love', cardio_days_per_week: 0,
    running_goal: '5k', health_conditions: ['pregnancy'], due_date: '2027-04-30', training_days: W.map(day => ({ day, available: ['Monday', 'Tuesday', 'Wednesday', 'Saturday'].includes(day) })) })
  const now = getAppNow('p-f8').toISOString()
  const gen = (start?: string) => { setRandomSource(seededRngFromKey('f8')); try { return generateMesocycle(p, generateExercisePlan(p, []).plan, [], undefined, start) } finally { resetRandomSource() } }
  const made = gen()
  const appStart = snapPlanStart(now, made[0].days)
  const baseStart = snapPlanStart(now, generateExercisePlan(p, []).plan)
  const lateMoves = (m: MesocycleWeek[]) => m.map(w => w.days.some(d => d.exercises.some(e => PREGNANCY_LATE_EXCLUDED.has(e.name))) ? 'X' : '.').join('')
  check('6a. the case binds: the base week and the finished week 1 snap to different starts (Thursday kept vs the coming Monday)', appStart !== baseStart, { appStart, baseStart })
  check('6b. ...and the two starts put the late block in different places', lateMoves(gen(appStart)) !== lateMoves(gen(baseStart)), [lateMoves(gen(appStart)), lateMoves(gen(baseStart))])
  check('6c. a new plan (no start given) takes its late block from the start App will save, never the base week\'s', lateMoves(made) === lateMoves(gen(appStart)) && lateMoves(made) !== lateMoves(gen(baseStart)), [lateMoves(made), lateMoves(gen(appStart))])
  const app = readFileSync('src/App.tsx', 'utf8')
  check('6d. App stamps a new plan from its finished week 1 (the same function, the same days generation re-dates from)', /setMesocycleCreatedAt\(snapPlanStart\(getAppNow\(enrichedProfile\.id\)\.toISOString\(\), mesocycleData\[0\]\?\.days\)\)/.test(app))
  setDevClockOverride('p-f8', null)
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`${failures} block-swap-reach check(s) FAILED`); process.exit(1) }
console.log('block-swap-reach: all checks passed')
