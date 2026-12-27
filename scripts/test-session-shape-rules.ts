// ---------------------------------------------------------------------------
// THE SESSION (Builder B4, 11 Dec 2026; docs/plans/load-session-fixes.md Part 2, items 7-11). Asks the rules and the
// generator, never the source:
//   [1] a concurrent sport lowers recovery only when it is hard (concurrent-activity.ts);
//   [2] accessories at 3 sets, low recovery topped up, exercise counts capped (exercise-plan.ts), on generated plans;
//   [3] the warm-up's build-up by pattern and intensity, and its time (warmup.ts);
//   [4] the cool-down (cool-down.ts);
//   [5] heart-rate zones (heart-zones.ts).
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}
const quiet = <T,>(fn: () => T): T => {
  const l = console.log, w = console.warn, d = console.debug, i = console.info
  console.log = () => {}; console.warn = () => {}; console.debug = () => {}; console.info = () => {}
  try { return fn() } finally { console.log = l; console.warn = w; console.debug = d; console.info = i }
}

const { activityCountsAsLoad, effectiveRecoveryCapacity } = await import('../src/lib/concurrent-activity')
const { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } = await import('../src/lib/exercise-plan')
const { seededRngFromKey } = await import('../src/lib/seeded-random')
const { getExerciseEntry, getVolumeRole } = await import('../src/lib/exercise-db')
const { rampSchemeFor, workIntensity, buildWarmup, getWarmupReserveSeconds } = await import('../src/lib/warmup')
const { coolDownFor, COOL_DOWN_WHY } = await import('../src/lib/cool-down')
const { zoneBasis, cardioZoneLine, zoneRange, maxLine, wristIsIndicative } = await import('../src/lib/heart-zones')
const { buildProfile } = await import('./quality-grid')
const { isMovementPrepRow } = await import('../src/lib/session-duration')
import type { UserProfile, MesocycleWeek } from '../src/lib/types'
import { readFileSync } from 'node:fs'

console.log('\n[1] A concurrent sport costs a notch of recovery only when it is hard (item 7)')
const sport = (over: Record<string, unknown>) => ({ name: 'Muay Thai', days: ['Tuesday', 'Thursday'], movement_demands: ['striking'], intensity: 0.5, ...over }) as never
check('1a. two easy combat classes a week: no notch', !activityCountsAsLoad(sport({})))
check('1b. two hard ones (stated effort 0.7+): a notch', activityCountsAsLoad(sport({ intensity: 0.8 })))
check('1c. three combat classes a week at any effort: a notch (sparring adds up)', activityCountsAsLoad(sport({ days: ['Monday', 'Wednesday', 'Friday'] })))
check('1d. two easy non-combat classes: no notch', !activityCountsAsLoad(sport({ name: 'Yoga', movement_demands: [], intensity: 0.3 })))
check('1e. the recovery a plan reads follows: moderate stays moderate with two easy classes',
  effectiveRecoveryCapacity({ recovery_capacity: 'moderate', concurrent_activities: [sport({})] }) === 'moderate'
  && effectiveRecoveryCapacity({ recovery_capacity: 'moderate', concurrent_activities: [sport({ intensity: 0.8 })] }) === 'low')

console.log('\n[2] Sets and counts on generated plans (item 8)')
const gen = (p: UserProfile, key: string): MesocycleWeek[] => quiet(() => { setRandomSource(seededRngFromKey(key)); try { return generateMesocycle(p) } finally { resetRandomSource() } })
const base = (over: Partial<Parameters<typeof buildProfile>[0]>) => buildProfile({ equipment: 'full_gym', injuries: [], duration: '45-60', style: 'hybrid', experience: 'intermediate', goal: 'hypertrophy', recovery: 'moderate', conditioningPref: 'tolerate', ...over } as never)
const loadingWeek = (plan: MesocycleWeek[]) => plan.find(w => !w.is_deload && !w.isCalibrationWeek)!
const accessorySets = (plan: MesocycleWeek[]) => loadingWeek(plan).days.flatMap(d => d.exercises)
  .filter(e => { const en = getExerciseEntry(e.name); const r = en ? getVolumeRole(en) : null; return (r === 'accessory' || r === 'isolation') && !isMovementPrepRow(e) && en?.prescription_type !== 'time' })
  .map(e => e.sets)
const inter = gen(base({}), 'shape|inter')
// HIS WEEK (the audit's Ashley base: advanced, 45-60, fat loss, Muay Thai twice at 0.8): 79% of rows were at 2 sets.
// Most are at 3 now; a later balance pass still adds a pull at 2 on some days (named in the plan doc, not changed here).
const { ashleyBase } = await import('./measure-ashley-profiles')
const his = gen(ashleyBase(), 'ashley|base')
const twoSet = accessorySets(his).filter(s => s <= 2).length
check('2a. his week\'s accessories are at 3 sets or more, all but a few (under 15% at 2)', twoSet < accessorySets(his).length * 0.15 && accessorySets(his).length > 0, accessorySets(his))
const beginner = gen(base({ experience: 'beginner' }), 'shape|beg')
check('2b. a beginner keeps the old floor of 2 (his 18-set cap and the 2-3 rule)', accessorySets(beginner).some(s => s === 2) || accessorySets(beginner).every(s => s >= 2), accessorySets(beginner))
// Where the count table binds (60-90 advanced): low recovery is one exercise under high, at full sets.
const low = base({ recovery: 'low', duration: '60-90', experience: 'advanced' } as never)
const lowPlan = gen(low, 'shape|low')
const highPlan = gen(base({ recovery: 'high', duration: '60-90', experience: 'advanced' } as never), 'shape|low')
const weekSets = (plan: MesocycleWeek[]) => loadingWeek(plan).days.reduce((n, d) => n + d.exercises.filter(e => !isMovementPrepRow(e)).reduce((m, e) => m + e.sets, 0), 0)
check('2c. low recovery is topped up: its accessories reach 3 sets', accessorySets(lowPlan).filter(s => s >= 3).length > accessorySets(lowPlan).length / 2, accessorySets(lowPlan))
check('2d. ...and still sits under high recovery\'s week', weekSets(lowPlan) < weekSets(highPlan), { low: weekSets(lowPlan), high: weekSets(highPlan) })
// LOW RECOVERY TRAINS ABOUT THREE QUARTERS (the lead's CSCS ruling, 11 Dec 2026): the scorer's own bar, 0.77 of the same
// person's high-recovery week, on the profiles the scorer reads (week 1), at 45-60 where the count table never binds.
const firstWeekSets = (plan: MesocycleWeek[]) => plan[0].days.reduce((n, d) => n + d.exercises.filter(e => (e as { prescription_type?: string }).prescription_type !== 'cardio').reduce((m, e) => m + (e.sets || 0), 0), 0)
const ratioOf = (over: Record<string, unknown>, key: string) => firstWeekSets(gen(base({ recovery: 'low', ...over } as never), key)) / firstWeekSets(gen(base({ recovery: 'high', ...over } as never), key))
// Eight people at 45-60: the trim aims each week at about 0.70 of the proxy, so most land at 0.77 or under and the median
// at about three quarters (measured on 439 grid profiles: median 0.71, 75% at or under 0.77; the rest are held up by the
// main lift, the prep drill, conditioning and each pattern twice a week, none of which is cut).
const people: [Record<string, unknown>, string][] = [[{}, 'r1'], [{ experience: 'novice', goal: 'fat_loss' }, 'r2'], [{ style: 'functional', goal: 'functional' }, 'r3'], [{ experience: 'advanced' }, 'r4'],
  [{ goal: 'conditioning' }, 'r5'], [{ style: 'bodybuilding' }, 'r6'], [{ equipment: 'home_gym' }, 'r7'], [{ experience: 'novice', style: 'combat' }, 'r8']]
const ratios = people.map(([o, k]) => ratioOf(o, `shape|${k}`)).sort((a, b) => a - b)
check('2d2. low recovery\'s week is about three quarters of high\'s at 45-60: median 0.77 or under, most at the scorer\'s 0.77',
  ratios[Math.floor(ratios.length / 2)] <= 0.77 && ratios.filter(r => r <= 0.77).length >= 5, ratios.map(r => r.toFixed(2)))
// ...by whole exercises (the plan's trace says so), and never the main lift.
const lowTrace = quiet(() => { setRandomSource(seededRngFromKey('shape|r1')); try { return generateExercisePlan(base({ recovery: 'low' } as never)) } finally { resetRandomSource() } })
const droppedForRecovery = lowTrace.constraint_trace.structure_adjusted.filter(t => /low recovery trains about three quarters/.test(t.reason)).map(t => t.exercise)
// ...and never out of the push:pull band the week's balance pass holds (pulling 1 to 1.5 times pushing): a press dropped
// from a balanced week had left his own week pull-heavy, and the balance pass then thinned rows to 2 sets. Read on the
// people whose trim took a press or a pull (the check binds only if some did).
const PUSHP = ['horizontal_push', 'vertical_push'], PULLP = ['horizontal_pull', 'vertical_pull']
let tookPressOrPull = 0
const outOfBand: string[] = []
// WIDENED 11 Dec 2026 (the lead's review T1): with each plane its own pattern and "elsewhere" counted in days, the trim
// takes a press or a pull far less often, and the 45-60 sample alone took none (the check went vacuous). The longer
// sessions, where it still does, are in the sample.
// WIDENED 27 Dec 2026 (weekly volume): a week no longer starts with more than it needs, so the trim takes a press or a pull from
// 39 of 288 low-recovery templates where it took 74, and none of the four-day three-style sample: three and five days, and
// bodybuilding, are in it.
const WEEKS: Record<string, string[]> = { '': [], '3|': ['Monday', 'Wednesday', 'Friday'], '5|': ['Monday', 'Tuesday', 'Wednesday', 'Friday', 'Saturday'] }
for (const wk of Object.keys(WEEKS)) for (const du of ['45-60', '60-90', '90+']) for (const eq of ['full_gym', 'home_gym', 'minimalist', 'bodyweight']) for (const st of ['functional', 'hybrid', 'combat', 'bodybuilding']) for (const ex of ['novice', 'advanced']) {
  const key = wk + (du === '45-60' ? `shape|band|${eq}|${st}|${ex}` : `shape|band|${du}|${eq}|${st}|${ex}`)
  const res = quiet(() => { setRandomSource(seededRngFromKey(key)); try { const p = base({ recovery: 'low', equipment: eq, style: st, experience: ex, duration: du } as never); return generateExercisePlan(wk ? { ...p, training_days: p.training_days.map(d => ({ ...d, available: WEEKS[wk].includes(d.day) })) } : p) } finally { resetRandomSource() } })
  const dropped = res.constraint_trace.structure_adjusted.filter(t => /low recovery trains about three quarters/.test(t.reason)).map(t => getExerciseEntry(t.exercise)?.movement_pattern ?? '')
  if (!dropped.some(p => PUSHP.includes(p) || PULLP.includes(p))) continue
  tookPressOrPull++
  const sum = (ps: string[]) => res.plan.reduce((n, d) => n + d.exercises.reduce((a, e) => { const en = getExerciseEntry(e.name); return a + (en && en.mechanics_tier !== 'primer' && ps.includes(en.movement_pattern) ? Math.max(e.sets, en.mechanics_tier === 'tier3_isolation' || en.mechanics_tier === 'tier2_compound' ? 3 : e.sets) : 0) }, 0), 0)
  const push = sum(PUSHP), pull = sum(PULLP)
  // THE TRIM'S DIRECTION (re-anchored 11 Dec 2026): a press taken may never leave the week pull-heavy, a pull taken may
  // never leave it push-heavy. A week already pull-heavy before the trim (5-set pull-ups and chin-ups on a minimalist
  // plan, once its squat day held a press) that loses a pull moved TOWARD the band; the old "in band after" read that as
  // the trim's fault.
  const tookPress = dropped.some(p => PUSHP.includes(p)), tookPull = dropped.some(p => PULLP.includes(p))
  if ((tookPress && pull > push * 1.5) || (tookPull && pull < push)) outOfBand.push(`${key} push ${push} pull ${pull}`)
}
check('2d4. a press the trim takes never leaves the week pull-heavy (over 1.5x), a pull never push-heavy', tookPressOrPull >= 8 && outOfBand.length === 0, { tookPressOrPull, outOfBand })
check('2d3. ...by dropping whole exercises (said in the plan\'s trace), never a main lift', droppedForRecovery.length > 0
  && droppedForRecovery.every(n => { const en = getExerciseEntry(n); return !!en && getVolumeRole(en) !== 'main' && en.mechanics_tier !== 'tier1_compound' }), droppedForRecovery)
// THE SELECTION'S CAP, read as the median day: a later balance pass (a pull added to a pressing week, a thin day's trunk
// work) may still add one on a day, named in the plan doc.
const caps: [string, string, number][] = [['60-90', 'advanced', 8], ['60-90', 'beginner', 6], ['45-60', 'advanced', 7], ['30-45', 'intermediate', 5]]
for (const [duration, experience, cap] of caps) {
  const plan = gen(base({ duration, experience } as never), `shape|cap|${duration}|${experience}`)
  const counts = loadingWeek(plan).days.filter(d => d.exercises.length > 0).map(d => d.exercises.filter(e => !isMovementPrepRow(e) && getExerciseEntry(e.name)?.mechanics_tier !== 'cardio' && getExerciseEntry(e.name)?.prescription_type !== 'intervals').length).sort((a, b) => a - b)
  const median = counts[Math.floor((counts.length - 1) / 2)]
  check(`2e. ${duration} ${experience}: the median session holds at most ${cap} resistance exercises (counted ${counts.join(',')})`, median <= cap)
}
const lowCount = loadingWeek(lowPlan).days.reduce((n, d) => n + d.exercises.filter(e => !isMovementPrepRow(e)).length, 0)
const highCount = loadingWeek(highPlan).days.reduce((n, d) => n + d.exercises.filter(e => !isMovementPrepRow(e)).length, 0)
check('2f. low recovery trains fewer exercises than high, not thinner ones', lowCount < highCount, { lowCount, highCount })
// THE TOP-UP REACHES LOW RECOVERY (measured: 26 low-recovery plans, 2,084 weekly sets with it, 2,025 without, all of
// the difference in 90+ sessions, where time is left after the floor).
const lowLong = gen(base({ recovery: 'low', duration: '90+', experience: 'advanced' } as never), 'shape|lowlong')
// (Its main lifts first since 27 Dec 2026, the lead's ruling: the small work took the time before, and stays at three
// or more now, save one small move a day where the week or the clock has no room for its third.)
const lowMains = loadingWeek(lowLong).days.flatMap(d => { const m = d.exercises.find(e => getExerciseEntry(e.name)?.mechanics_tier === 'tier1_compound'); return m ? [m.sets] : [] })
check('2g. a low-recovery long session is topped up past the 3-set floor, its main lifts first and its accessories at three', lowMains.length >= 2 && lowMains.some(s => s >= 4) && accessorySets(lowLong).every(s => s <= Math.max(...lowMains)) && loadingWeek(lowLong).days.every(d => { const under = d.exercises.filter(e => !isMovementPrepRow(e) && e.sets < 3); return under.length <= 1 && under.every(e => getExerciseEntry(e.name)?.mechanics_tier === 'tier3_isolation') }), { lowMains, small: accessorySets(lowLong) })

console.log('\n[3] The warm-up: build-up by pattern and intensity, 8-10 minutes with the prep drill (item 9)')
check('3a. heavy work (6 or fewer) builds up in three rungs, moderate in two, light in one', rampSchemeFor('4-6', 'advanced', false).length === 3 && rampSchemeFor('8-10', 'advanced', false).length === 2 && rampSchemeFor('15-20', 'advanced', false).length === 1)
check('3b. the ladder is about 40/60/80%, never an empty bar or a near-maximal single', rampSchemeFor('4-6', 'advanced', false).map(s => s.load_percent).join() === '40,60,80'
  && ['4-6', '8-10', '15-20'].every(r => rampSchemeFor(r, 'advanced', false).every(s => s.load_percent > 0 && s.load_percent <= 80)))
check('3c. a beginner takes two rungs at most', rampSchemeFor('4-6', 'beginner', false).length === 2)
check('3d. a later lift of a warmed pattern: one feeler set when heavy, none otherwise', rampSchemeFor('3-5', 'advanced', true).length === 1 && rampSchemeFor('8-10', 'advanced', true).length === 0)
// The lead's ruling, 11 Dec 2026: heavy means sets of 5 reps or fewer (the range's bottom); a 6-8 keeps two rungs.
check('3e. heavy is sets of 5 or fewer (the range\'s bottom), light is a top over 12', workIntensity('5-6') === 'heavy' && workIntensity('5-7') === 'heavy' && workIntensity('6') === 'moderate' && workIntensity('6-8') === 'moderate' && workIntensity('12-15') === 'light',
  ['5-6', '5-7', '6', '6-8', '12-15'].map(r => workIntensity(r)))
const squat = getExerciseEntry('Barbell Squats')!, front = getExerciseEntry('Front Squat')!, bench = getExerciseEntry('Barbell Bench Press')!
const w = buildWarmup({ patterns: [squat.movement_pattern, bench.movement_pattern], compounds: [
  { entry: squat, suggestedLoadKg: 100, reps: '4-6' }, { entry: front, suggestedLoadKg: 80, reps: '6-8' }, { entry: bench, suggestedLoadKg: 80, reps: '8-10' }],
  equipment: 'full_gym', injuries: [], experience: 'advanced', budgetSeconds: getWarmupReserveSeconds(3150) })
const byName = new Map(w.ramp_ups.map(r => [r.exercise, r.sets.length]))
check('3f. by pattern: the squat builds up (3), a second squat pattern takes nothing at 6-8, the bench builds up its own (2)',
  byName.get(squat.name) === 3 && !byName.has(front.name) && byName.get(bench.name) === 2, Object.fromEntries(byName))
const wShort = buildWarmup({ patterns: [squat.movement_pattern], compounds: [{ entry: squat, suggestedLoadKg: 100, reps: '4-6' }],
  equipment: 'full_gym', injuries: [], experience: 'advanced', budgetSeconds: getWarmupReserveSeconds(1500) })
check('3f2. a short session (20-30) takes the same heavy squat up in two rungs, the top two (60 and 80%)',
  wShort.ramp_ups[0]?.sets.map(st => st.load_percent).join() === '60,80', wShort.ramp_ups[0]?.sets.map(st => st.load_percent))
check('3g. the warm-up reserve is 3-8 minutes (8-10 with the prep drill): 20-30 at 3, 45-60 and 60-90 at 8',
  getWarmupReserveSeconds(1500) === 225 && getWarmupReserveSeconds(3150) === 473 && getWarmupReserveSeconds(4500) === 480 && getWarmupReserveSeconds(900) === 180)
const warmMin = Math.max(...loadingWeek(inter).days.map(d => (d.warmup?.total_seconds ?? 0) / 60))
check('3h. a generated 45-60 session\'s warm-up is 10 minutes or less', warmMin <= 10, warmMin)

console.log('\n[4] The cool-down (item 10)')
const day = loadingWeek(inter).days[0]
const cd = coolDownFor(day, { ...base({}), session_duration_preference: '90+' })
check('4a. a lifting day is offered 2-3 stretches for what it worked, 3-5 minutes', !!cd && cd.items.length >= 2 && cd.totalSeconds >= 150 && cd.totalSeconds <= 300, cd)
check('4b. closed by default for an intermediate; open for a beginner and from 60',
  cd?.openByDefault === false && coolDownFor(day, { ...base({}), session_duration_preference: '90+', training_experience: 'beginner' })?.openByDefault === true
  && coolDownFor(day, { ...base({}), session_duration_preference: '90+', age: 62 })?.openByDefault === true)
check('4c. said honestly: how it feels and range of motion, never soreness or lactic acid', /how it feels/.test(COOL_DOWN_WHY) && !/sore|lactic|flush|prevent/i.test(COOL_DOWN_WHY))
check('4d. the first thing a tight day drops: none when the session leaves no room', coolDownFor(day, { ...base({}), session_duration_preference: '20-30' }) === null)
const hot = { ...day, recommendedCardio: { activity: 'Rowing Intervals', duration: 10, timing: 'post_session', intensity: 'high' } } as never
check('4e. after conditioning, easy movement first', /walk or bike/i.test(coolDownFor(hot, { ...base({}), session_duration_preference: '90+' })?.items[0]?.name ?? ''))
const pushDay = loadingWeek(inter).days.find(d => /Push|Press/.test(d.focus))!
const sorePush = coolDownFor(pushDay, { ...base({}), session_duration_preference: '90+', injuries: ['shoulders'] })
check('4f. a stretch that loads a joint on the injuries list is left out (a push day with sore shoulders offers none of them)',
  !!coolDownFor(pushDay, { ...base({}), session_duration_preference: '90+' })?.items.some(i => /Chest|Lat|Shoulder|Triceps/.test(i.name))
  && !(sorePush?.items ?? []).some(i => /Chest|Lat|Shoulder|Triceps/.test(i.name)), sorePush?.items)
// THE LEAD'S REVIEW, 11 Dec 2026: "heavy" read off the range's BOTTOM (the warm-up's own workIntensity), hips flagged
// leave the hip flexor stretch out, and pregnancy takes the standing, mild version.
const mainDay = (reps: string) => ({ day: 'Monday', focus: 'Squat & Carry', exercises: [{ name: 'Barbell Squats', sets: 3, reps, rest: '180s', tier: 'tier_1_primary' }, { name: 'Walking Lunges', sets: 3, reps: '10-12', rest: '90s' }] }) as never
const hot46 = coolDownFor(mainDay('4-6'), { ...base({}), session_duration_preference: '90+' })
const cool68 = coolDownFor(mainDay('6-8'), { ...base({}), session_duration_preference: '90+' })
check('4h. a 4-6 main lift is a heavy day (easy movement first), a 6-8 is not: read off the bottom, as the warm-up reads it',
  /walk or bike/i.test(hot46?.items[0]?.name ?? '') && !/walk or bike/i.test(cool68?.items[0]?.name ?? ''), { hot46: hot46?.items.map(i => i.name), cool68: cool68?.items.map(i => i.name) })
const legDay = mainDay('8-10')
const healthy = coolDownFor(legDay, { ...base({}), session_duration_preference: '90+' })
const hips = coolDownFor(legDay, { ...base({}), session_duration_preference: '90+', injuries: ['hips'] })
check('4i. "Hips & pelvis" on the injuries list leaves out the hip flexor and figure-4 stretches (offered without it)',
  !!healthy?.items.some(i => /Hip Flexor/.test(i.name)) && !(hips?.items ?? []).some(i => /Hip Flexor|Figure-4/.test(i.name)), { healthy: healthy?.items.map(i => i.name), hips: hips?.items.map(i => i.name) })
const preg = coolDownFor(legDay, { ...base({}), session_duration_preference: '90+', health_conditions: ['pregnancy'] })
check('4j. while pregnant: the standing version of a kneeling or floor stretch, and every one to a mild stretch only',
  !!preg && preg.items.filter(i => !/walk or bike/i.test(i.name)).length > 0
  && preg.items.filter(i => !/walk or bike/i.test(i.name)).every(i => /mild stretch only/.test(i.prescription) && !/Kneeling|Seated Hamstring/.test(i.name))
  && preg.items.some(i => /Standing Hip Flexor/.test(i.name)), preg?.items)
// B5 (the lead's list): the Figure-4 has a pregnant version (a bench, not the floor), and an injury the app cannot place
// ("Other") or an injuries list not read holds every stretch to a mild one, leaving none out.
check('4j2. while pregnant the Figure-4 is on a bench, never the floor version (the case binds: the day offers it)',
  !!healthy?.items.some(i => i.name === 'Seated Figure-4 Stretch') && !!preg?.items.some(i => i.name === 'Figure-4 Stretch on a Bench') && !preg?.items.some(i => i.name === 'Seated Figure-4 Stretch'),
  { healthy: healthy?.items.map(i => i.name), preg: preg?.items.map(i => i.name) })
const other = coolDownFor(legDay, { ...base({}), session_duration_preference: '90+', injuries: ['my left hip clicks on stairs'] })
const notRead = coolDownFor(legDay, { ...base({}), session_duration_preference: '90+', injuries: null })
const stretchesOf = (c: typeof other) => (c?.items ?? []).filter(i => !/walk or bike/i.test(i.name))
check('4j3. "Other": the same stretches as without it, every one to a mild stretch only (and without it, none is)',
  stretchesOf(other).length > 0 && stretchesOf(other).map(i => i.name).join() === stretchesOf(healthy).map(i => i.name).join()
  && stretchesOf(other).every(i => /mild stretch only/.test(i.prescription)) && !stretchesOf(healthy).some(i => /mild stretch only/.test(i.prescription)),
  { other: other?.items, healthy: healthy?.items })
check('4j4. an injuries list not read is not "none": mild too', stretchesOf(notRead).length > 0 && stretchesOf(notRead).every(i => /mild stretch only/.test(i.prescription)), notRead?.items)
check('4g. no cool-down on a rest day', coolDownFor({ day: 'Sunday', focus: 'Rest', exercises: [] } as never, base({})) === null)

console.log('\n[5] Heart-rate zones, opt-in (item 11)')
const today = '2026-12-11'
check('5a. off by default: nothing', zoneBasis({ on: false, age: 36, healthConditions: [], today }) === null)
const byAge = zoneBasis({ on: true, age: 36, healthConditions: [], today })!
check('5b. the maximum from Tanaka (208 - 0.7 x age), never 220 - age', byAge.maxBpm === Math.round(208 - 0.7 * 36) && byAge.maxFrom === 'age' && byAge.maxBpm !== 220 - 36)
check('5c. ...said with its +-10', /± 10/.test(maxLine(byAge)))
const peak = zoneBasis({ on: true, age: 36, healthConditions: [], sessionPeaksBpm: [190], today })!
check('5d. an observed peak near or above the estimate is used', peak.maxBpm === 190 && peak.maxFrom === 'peak')
check('5e. a low peak (he has never gone hard) is not', zoneBasis({ on: true, age: 36, healthConditions: [], sessionPeaksBpm: [150], today })!.maxFrom === 'age')
const mornings = (n: number) => Array.from({ length: n }, (_, i) => ({ date: `2026-12-${String(10 - i).padStart(2, '0')}`, bpm: 55 + i }))
const reserve = zoneBasis({ on: true, age: 36, healthConditions: [], resting: mornings(3), today })!
check('5f. three mornings of resting heart rate: zones on the reserve (Karvonen)', reserve.restingBpm === 56 && zoneRange(2, reserve).low === Math.ceil(56 + 0.6 * (reserve.maxBpm - 56) - 1e-9))
check('5g. two mornings: a share of the maximum', zoneBasis({ on: true, age: 36, healthConditions: [], resting: mornings(2), today })!.restingBpm === null)
check('5h. a health condition or pregnancy: no zones at all (effort words, his 14 Nov ruling)', zoneBasis({ on: true, age: 36, healthConditions: ['pregnancy'], today }) === null && zoneBasis({ on: true, age: 36, healthConditions: ['high_blood_pressure'], today }) === null)
check('5h2. conditions NOT KNOWN (a failed or missing profile read): no zones, never read as "none" (H1, fails safe)',
  zoneBasis({ on: true, age: 36, healthConditions: undefined, today }) === null && zoneBasis({ on: true, age: 36, healthConditions: null, today }) === null)
{
  // EVERY SCREEN THAT DRAWS A ZONE OR A HEART BAND ASKS ONE TEST (the lead's review of 8893e70, item 4): conditions it
  // cannot read are "has a condition", never "none". The test itself, then that no screen counts the list on its own.
  const { zonesBarred } = await import('../src/lib/health-conditions')
  check('5h4. the one test: not a list (no profile, a failed read) bars zones; an empty list does not; any condition does',
    zonesBarred(undefined) && zonesBarred(null) && zonesBarred('pregnancy') && !zonesBarred([]) && zonesBarred(['pregnancy']))
  const { readdirSync, statSync } = await import('node:fs')
  const walk = (d: string): string[] => readdirSync(d).flatMap(n => { const f = `${d}/${n}`; return statSync(f).isDirectory() ? walk(f) : /\.tsx?$/.test(n) ? [f] : [] })
  const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
  const raw = walk('src/components').filter(f => /health_conditions \?\? \[\]\)\.length/.test(code(f)))
  check('5h5. no screen counts the conditions list itself (a missing list read as none)', raw.length === 0, raw)
  const readers = ['src/components/exercise/TodayPanel.tsx', 'src/components/Dashboard.tsx', 'src/components/exercise/OwnWorkoutDay.tsx', 'src/components/ChatAssistant.tsx', 'src/components/profile/HeartZonesSection.tsx', 'src/components/ProfileScreen.tsx']
  check('5h6. each zone reader asks zonesBarred', readers.every(f => /zonesBarred\(profile\??\.health_conditions\)/.test(code(f))), readers.filter(f => !/zonesBarred\(profile\??\.health_conditions\)/.test(code(f))))
  // ONE ZONE DEFINITION FOR EVERY READER (B5, the lead's list): the card's ranges (zoneRange) and the summary's, live
  // number's and coach's zone (heart-series.ts zoneOf) agree beat for beat, on a share of the maximum and on the reserve;
  // and no screen or rule works a zone out its own way (no estimate of its own, no scale stretched by a reading).
  const { zoneOf } = await import('../src/lib/heart-series')
  const agree = (b: { maxBpm: number; restingBpm: number | null }) => ([2, 3, 4] as const).every(z => {
    const r = zoneRange(z, b as never)
    return zoneOf(r.low, b) === z && zoneOf(r.low - 1, b) === z - 1 && zoneOf(r.high, b) === z && zoneOf(r.high + 1, b) === z + 1
  })
  check('5h7. the card\'s range for each zone is the zone every other reader says, on a share of the maximum and on the reserve',
    agree({ maxBpm: 187, restingBpm: null }) && agree({ maxBpm: 187, restingBpm: 58 }) && agree({ maxBpm: 201, restingBpm: 44 }))
  const zoneCode = [...walk('src/components'), ...walk('src/lib'), ...walk('src/hooks')].filter(f => !/heart-series\.ts$|heart-zones\.ts$/.test(f))
  const ownMath = zoneCode.filter(f => /estimatedMaxHeartRate\(|Math\.max\(\s*estimatedMax|zoneOf\([^,]+,\s*(?:Math\.|\d|estimatedMax)/.test(code(f)))
  check('5h8. no other file works a zone out its own way (its own estimate, a stretched scale, a bare maximum)', ownMath.length === 0, ownMath)
  const scaleReaders = ['src/components/RecordActivityCard.tsx', 'src/components/WatchWorkoutsCard.tsx', 'src/components/exercise/WatchLink.tsx', 'src/components/ChatAssistant.tsx', 'src/components/exercise/CardioZoneLine.tsx', 'src/components/profile/HeartZonesSection.tsx']
  check('5h9. every zone reader takes its scale from the one source (useZoneBasis)', scaleReaders.every(f => /useZoneBasis(?:Read)?\(/.test(code(f))), scaleReaders.filter(f => !/useZoneBasis(?:Read)?\(/.test(code(f))))
  const javaZones = code('android/wear/src/main/java/uk/co/personaltrainerapp/wear/Zones.java')
  check('5h10. the watch reads the same scale: the reserve when the phone sends a resting rate, never stretched by a reading',
    /rest \+ FROM\[i\] \* \(estimatedMax - rest\)/.test(javaZones) && !/Math\.max\(estimatedMax, bpm\)/.test(javaZones)
    && /restingBpm/.test(code('src/lib/watch-session.ts')) && /restingBpm: zoneScale\?\.restingBpm/.test(code('src/components/exercise/WatchLink.tsx')))
  // NEVER A SCALE THE PHONE HAS NOT READ (the lead's review of batch 1, 1b): mid-read or a failed read with nothing in
  // memory leaves the field out (the watch keeps its last good one); off or a condition sends 0 on purpose; with no
  // signal the in-memory profile's age estimate stands in, from the birthday; the coach's hello and the recorded
  // workout's effort wait for the read, so one session never stores a different effort by network timing.
  const { watchTodayPayload } = await import('../src/lib/watch-session')
  const pay = (estimatedMax: number | null | undefined) => JSON.parse(watchTodayPayload({ date: '2026-12-12', title: 'Legs', estimatedMax, restingBpm: 55, rows: [], cardio: { name: 'Easy jog', minutes: 20 } as never })!) as Record<string, unknown>
  check('5h11. the watch payload leaves the scale out when the phone has not read it, sends 0 for no zones, and the number when read',
    !('estimatedMax' in pay(undefined)) && !('restingBpm' in pay(undefined)) && pay(null).estimatedMax === 0 && !('restingBpm' in pay(null)) && pay(183).estimatedMax === 183 && pay(183).restingBpm === 55,
    { undef: pay(undefined), nul: pay(null), num: pay(183) })
  const { fallbackZoneBasis } = await import('../src/hooks/useZoneBasis')
  const fb = fallbackZoneBasis({ age: 30, date_of_birth: '1976-06-01', health_conditions: [] }, '2026-12-12')
  check('5h12. no signal: the in-memory profile\'s estimate, its age from the birthday (50, not the stale 30), never a condition read as none',
    fb?.maxBpm === Math.round(208 - 0.7 * 50) && fallbackZoneBasis({ age: 30, health_conditions: null }, '2026-12-12') === null
    && fallbackZoneBasis({ age: 30, health_conditions: ['pregnancy'] }, '2026-12-12') === null && fallbackZoneBasis(null, '2026-12-12') === undefined, fb)
  const link = code('src/components/exercise/WatchLink.tsx'), chat = code('src/components/ChatAssistant.tsx'), rec = code('src/components/RecordActivityCard.tsx'), hookSrc = code('src/hooks/useZoneBasis.ts')
  check('5h13. the watch link sends nothing for a scale still reading or failed with nothing in memory',
    /state === 'reading' \|\| zoneRead\.state === 'failed' \? undefined/.test(link) && /estimatedMax: zoneScale === undefined \? undefined/.test(link) && /zoneFallback=\{profile\}/.test(code('src/components/exercise/TodayPanel.tsx')))
  check('5h14. a failed read falls back to the in-memory profile, else NOT KNOWN (never a null that reads as "no zones" to the watch)',
    /fallbackZoneBasis\(fallbackRef\.current, date\)/.test(hookSrc) && /state: 'failed'/.test(hookSrc) && /return undefined/.test(hookSrc) && /currentAge\(p\.date_of_birth, p\.age, date\)/.test(hookSrc))
  check('5h15. the coach\'s hello waits for the scale, and the recorded workout\'s effort is offered only once it is read',
    /const coachReady =[\s\S]{0,300}!zonesReading/.test(chat) && /useZoneBasisRead\(profile\.id, activeSession\.date, [^)]*\), profile\)/.test(chat)
    && /zoneBasisRead === undefined \?/.test(rec) && /zoneFallback=\{profile\}/.test(code('src/components/exercise/OwnWorkoutDay.tsx')))
  check('5h17. the read is asked again when the in-memory profile arrives or the phone comes back online',
    /\}, \[on, profileId, date, hasFallback, online\]\)/.test(hookSrc) && /addEventListener\?\.\('online', on\)/.test(hookSrc))
  const store = code('android/wear/src/main/java/uk/co/personaltrainerapp/wear/TodayStore.java')
  check('5h16. the watch keeps its last good scale when a payload leaves it out (a sent 0 stands)',
    /putString\("json", keepZoneScale\(rawToday\(c\), json\)\)/.test(store) && /if \(now\.has\("estimatedMax"\) \|\| before == null\) return json;/.test(store))
}
check('5h3. an unknown code is still a condition (no zones)', zoneBasis({ on: true, age: 36, healthConditions: ['something_new'], today }) === null)
check('5l. a peak more than 15 above the age estimate (183) is an artefact: 203 alone leaves the estimate, beside a 190 the 190 is used',
  zoneBasis({ on: true, age: 36, healthConditions: [], sessionPeaksBpm: [203], today })!.maxFrom === 'age'
  && zoneBasis({ on: true, age: 36, healthConditions: [], sessionPeaksBpm: [203, 190], today })!.maxBpm === 190
  && zoneBasis({ on: true, age: 36, healthConditions: [], sessionPeaksBpm: [198], today })!.maxBpm === 198)
check('5m. no age: a peak counts only when two sessions reached it, and never above 210',
  zoneBasis({ on: true, age: null, healthConditions: [], sessionPeaksBpm: [195], today }) === null
  && zoneBasis({ on: true, age: null, healthConditions: [], sessionPeaksBpm: [199, 193, 170], today })?.maxBpm === 193
  && zoneBasis({ on: true, age: null, healthConditions: [], sessionPeaksBpm: [215, 212], today }) === null)
{
  const strip = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
  const card = strip('src/components/exercise/CardioZoneLine.tsx'), prof = strip('src/components/profile/HeartZonesSection.tsx'), hook = strip('src/hooks/useZoneBasis.ts')
  check('5n. ONE zone source (S3): the cardio card and Profile both read useZoneBasis(, and neither calls zoneBasis( itself',
    /useZoneBasis\(/.test(card) && /useZoneBasis\(/.test(prof) && !/\bzoneBasis\(/.test(card) && !/\bzoneBasis\(/.test(prof) && /\bzoneBasis\(/.test(hook))
  // Re-anchored 12 Dec 2026 (the lead's review 1b): a failed read is NOT KNOWN (undefined), which the hook turns into the
  // in-memory profile's estimate or, with nothing in memory, 'failed': a drawer still draws no zones (basis null).
  check('5o. the reader fails safe: a profile read error or no row is NOT KNOWN, drawn as no basis', /prof\.error\s*\|\|\s*!prof\.data\)\s*return undefined/.test(hook)
    && /b === undefined \? \{ basis: null, state: 'failed' \}/.test(hook) && /r\.state === 'reading' \? undefined : r\.basis/.test(hook))
}
check('5i. no age and no peak: nothing', zoneBasis({ on: true, age: null, healthConditions: [], today }) === null)
const line = cardioZoneLine('easy', byAge)
check('5j. the line: effort word, zone, its range, the talk test', line === `Easy · zone 2 (about ${zoneRange(2, byAge).low}-${zoneRange(2, byAge).high}) · you can talk in full sentences`, line)
check('5k. rounds or skipping are marked indicative on the wrist', /indicative on the wrist$/.test(cardioZoneLine('hard', byAge, { indicative: wristIsIndicative('Jump Rope', false) }) ?? '') && !wristIsIndicative('Easy Jog', false) && wristIsIndicative('Bike', true))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
