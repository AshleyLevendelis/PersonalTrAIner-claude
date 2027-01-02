/**
 * test:testing-week-both-ways — the testing week sets next week's weight in BOTH directions (24 Nov 2026).
 *
 * Ashley, 24 Nov 2026, in week 2: "some prescribed sets are too light while others are too heavy". Traced: week 2 was
 * printed at the testing week's guess plus one step and only a HEAVIER logged set could move it, so a guess he found
 * too heavy (a set he called Hard, a set short of the range, a lighter weight chosen) still went UP a step; a heavy
 * triple was copied into a week of tens; the Hard answer was never saved; and the card pushed a Hard session up to the
 * printed number. docs/plans/testing-week-both-ways.md.
 *
 * Run on a real generated plan (the calibration-search fixture: intermediate, full gym, no known lifts), so the
 * numbers are the app's own guess, step, rounding and deload.
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { generateMesocycle } from '../src/lib/exercise-plan'
import { planCalibrationAnchors, calibrationAnchorMessage, testingWeekEvidence } from '../src/lib/calibration-anchor'
import { cardLoadFor } from '../src/lib/progression-engine'
import { PROBE_RPE, effortFromRpe } from '../src/lib/lift-effort'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import { isExternallyLoaded, DELOAD_LOAD_FRACTION } from '../src/lib/load-prescription'
import type { UserProfile, ExerciseSetLog, MesocycleWeek } from '../src/lib/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
let ran = 0
function check(label: string, ok: boolean, extra?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.log(`  FAIL: ${label}${extra !== undefined ? `\n        ${JSON.stringify(extra)}` : ''}`) }
}

const profile = {
  age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding',
  training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation',
  training_days: [
    { day: 'Monday', available: true }, { day: 'Tuesday', available: true },
    { day: 'Wednesday', available: false }, { day: 'Thursday', available: true },
    { day: 'Friday', available: true }, { day: 'Saturday', available: false }, { day: 'Sunday', available: false },
  ],
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile

const quiet = console.log
console.log = () => {}
const meso = generateMesocycle(profile)
console.log = quiet

const week1 = meso[0]
const week2 = meso.find(w => w.week_number === week1.week_number + 1)!
// A loaded lift on the first day that week 2 prints ABOVE the guess (the case the report is about).
const day = week1.days[0]
const exIndex = day.exercises.findIndex((e, i) => e.suggested_load_kg != null && isExternallyLoaded(getExerciseEntry(e.name)!)
  && week2.days.find(d => d.day === day.day)?.exercises[i]?.name === e.name
  && (week2.days.find(d => d.day === day.day)!.exercises[i].suggested_load_kg ?? 0) > e.suggested_load_kg)
const ex = day.exercises[exIndex]
const G = ex.suggested_load_kg ?? 0
const kgIn = (w: MesocycleWeek | undefined) => w?.days.find(d => d.day === day.day)?.exercises[exIndex]?.suggested_load_kg ?? null
const W2 = kgIn(week2) ?? 0
const range = (ex.reps ?? '').match(/\d+/g)?.map(Number) ?? []
const low = Math.min(...range), top = Math.max(...range)
const block1 = meso.filter(w => w.block_number === week1.block_number && (w.week_in_block ?? 1) > 1)
const deload = block1.find(w => w.is_deload)
const later = (plan: MesocycleWeek[], n: number) => kgIn(plan.find(w => w.week_number === n))

const log = (setNumber: number, kg: number, reps: number, extra: Partial<ExerciseSetLog> = {}): ExerciseSetLog => ({
  user_id: 'u', date: '2026-11-16', exercise_name: ex.name, exercise_id: getExerciseId(ex.name),
  set_number: setNumber, weight_kg: kg, reps_completed: reps, is_bodyweight: false, ...extra,
})
const run = (sets: ExerciseSetLog[], plan = meso) => planCalibrationAnchors(plan, profile, week1.week_number, day.day, sets)

console.log('\n0. The fixture')
check('week 1 is the testing week, with a loaded lift week 2 prints above its guess', week1.isCalibrationWeek === true && exIndex >= 0 && W2 > G, { name: ex?.name, G, W2 })
check('...whose range has a bottom and a top', range.length >= 2 && low < top, ex?.reps)
check('...and a block with a deload after week 2', !!deload)

console.log('\n1. A set he called Hard at the guess: week 2 comes DOWN from guess + step (it went up before)')
{
  const r = run([log(1, G, top, { rpe: PROBE_RPE.hard }), log(2, G, top), log(3, G, low)])
  const w2 = later(r.next, week2.week_number)
  check('week 2 is lowered below its printed guess + step', w2 != null && w2 < W2, { W2, w2 })
  check('...and not below the guess he did the reps at', w2 != null && w2 >= G - 2.5 - 1e-9, { G, w2 })
  check('...the anchor says it was lowered', r.applied.length === 1 && r.applied[0].lowered === true, r.applied)
  check('every later week of the block is lowered too, never raised', block1.every(w => (later(r.next, w.week_number) ?? 0) <= (kgIn(w) ?? 0))
    && block1.filter(w => !w.is_deload).every(w => (later(r.next, w.week_number) ?? 0) < (kgIn(w) ?? 0)),
  block1.map(w => ({ n: w.week_number, before: kgIn(w), after: later(r.next, w.week_number) })))
  const lastLoading = block1.filter(w => !w.is_deload && deload && w.week_number < deload.week_number).pop()
  check('...the deload stays lighter than the week before it', !!deload && !!lastLoading && (later(r.next, deload.week_number) ?? 0) < (later(r.next, lastLoading.week_number) ?? 0),
    { deload: deload && later(r.next, deload.week_number), before: lastLoading && later(r.next, lastLoading.week_number) })
  check('...the block still climbs after week 2', block1.filter(w => !w.is_deload).every((w, i, a) => i === 0 || (later(r.next, w.week_number) ?? 0) >= (later(r.next, a[i - 1].week_number) ?? 0)))
  check('the testing week itself keeps its printed number', kgIn(r.next[0]) === G)
  check('the next block is untouched', meso.filter(w => w.block_number !== week1.block_number).every(w => r.next.find(n => n.week_number === w.week_number) === w))
  const said = calibrationAnchorMessage(r.nextWeekNumber ?? 2, r.applied) ?? ''
  check('the sentence names the lift and next week\'s number', said.includes(ex.name) && said.includes(String(w2)) && /from how your sets went/.test(said), said)
  // EVIDENCE USED ONCE, where rounding leaves next week ABOVE what the sets support: the plan read again must not
  // shrink it a second time. Constructed: week 2 put back a step above, the testing slot's stamp kept.
  const bumped = r.next.map(w => w.week_number !== week2.week_number ? w : { ...w, days: w.days.map(d => d.day !== day.day ? d : { ...d, exercises: d.exercises.map((e, i) => i !== exIndex ? e : { ...e, suggested_load_kg: (e.suggested_load_kg ?? 0) + 2.5 }) }) })
  const reread = run([log(1, G, top, { rpe: PROBE_RPE.hard }), log(2, G, top), log(3, G, low)], bumped)
  check('...and a week left above it by rounding is not lowered again on the next read', reread.applied.length === 0 && later(reread.next, week2.week_number) === (w2 ?? 0) + 2.5, reread.applied)
  const again = run([log(1, G, top, { rpe: PROBE_RPE.hard }), log(2, G, top), log(3, G, low)], r.next)
  check('the same sets read again change nothing more (evidence used once)', again.applied.length === 0
    && block1.every(w => later(again.next, w.week_number) === later(r.next, w.week_number)), again.applied)
}

console.log('\n2. Short of the range at the guess: lowered')
{
  const r = run([log(1, G, low - 2), log(2, G, low - 3)])
  const w2 = later(r.next, week2.week_number)
  check('week 2 is lowered below the guess itself', w2 != null && w2 < G, { G, w2 })
  check('...and the deload comes down with the block', !!deload && (later(r.next, deload.week_number) ?? 0) < (kgIn(deload) ?? 0),
    { before: deload && kgIn(deload), after: deload && later(r.next, deload.week_number) })
  // THE ANSWER IS READ: the same short sets, called Easy, are not read as his limit.
  const easy = run([log(1, G, low - 2, { rpe: PROBE_RPE.easy }), log(2, G, low - 3, { rpe: PROBE_RPE.easy })])
  check('the same short sets called Easy leave week 2 higher than unanswered ones', (later(easy.next, week2.week_number) ?? 0) > (w2 ?? 0),
    { unanswered: w2, easy: later(easy.next, week2.week_number) })
}

console.log('\n3. He chose a lighter weight and did the reps: week 2 follows it')
{
  const L = G - 5
  const r = run([log(1, L, top), log(2, L, top), log(3, L, top)])
  const w2 = later(r.next, week2.week_number)
  check('week 2 is lowered to about the weight he chose', w2 != null && w2 < W2 && w2 >= L - 2.5 && w2 <= G, { L, G, W2, w2 })
}

console.log('\n4. The guess done as written, no answers: nothing changes (the step stands)')
{
  const r = run([log(1, G, top), log(2, G, top), log(3, G, top)])
  check('week 2 keeps guess + step', later(r.next, week2.week_number) === W2 && r.applied.length === 0, { W2, after: later(r.next, week2.week_number), applied: r.applied })
  const r2 = run([log(1, G, low), log(2, G, low), log(3, G, low)])
  check('...also at the bottom of the range', later(r2.next, week2.week_number) === W2 && r2.applied.length === 0, r2.applied)
}

console.log('\n5. A heavy triple is not a weight for the whole range')
{
  const H = G * 1.6
  const r = run([log(1, G, top), log(2, H, 3)])
  const w2 = later(r.next, week2.week_number)
  check('week 2 rises, but under the triple\'s weight', w2 != null && w2 > G && w2 < H, { G, H, w2 })
  // RE-ANCHORED 11 Dec 2026 (Builder B4, the audit's L7): priced at the loading weeks' 2 in reserve (top + 2), and the cap
  // over the heaviest set is 1.2 where he answered "How was set 1?" (his own reps in reserve), 1.1 where he did not.
  const capped = testingWeekEvidence([log(1, G, top + 8, { rpe: PROBE_RPE.easy })], ex.reps, ex.reps)
  check('what an ANSWERED set supports is never more than 20% over the heaviest weight lifted', !!capped && capped.supportedKg != null && capped.supportedKg <= G * 1.2 + 1e-9
    && G * (1 + (top + 8 + 10 - PROBE_RPE.easy) / 30) / (1 + (top + 2) / 30) > G * 1.2, capped)
  const unanswered = testingWeekEvidence([log(1, G, top + 8)], ex.reps, ex.reps)
  check('...and an unanswered one never more than 10% over (read as taken to the limit)', !!unanswered && unanswered.supportedKg != null && unanswered.supportedKg <= G * 1.1 + 1e-9
    && G * (1 + (top + 8) / 30) / (1 + (top + 2) / 30) > G * 1.1, unanswered)
  const ev = testingWeekEvidence([log(1, H, 3)], ex.reps, ex.reps)
  check('...worked through the reps (Epley carried to the top of the range with 2 in reserve)', !!ev && ev.provenKg === 0 && ev.supportedKg != null
    && Math.abs(ev.supportedKg - Math.floor((H * (1 + 3 / 30) / (1 + (top + 2) / 30)) * 2) / 2) < 1e-9, ev)
}

console.log('\n6. Easy, then Hard at the top, then back down: the Hard set is not copied into week 2')
{
  const H = G * 1.5
  const r = run([log(1, G, top, { rpe: PROBE_RPE.easy }), log(2, H, low, { rpe: PROBE_RPE.hard }), log(3, H - 5, top)])
  const w2 = later(r.next, week2.week_number)
  check('week 2 is under the weight he called Hard', w2 != null && w2 < H, { H, w2 })
  check('...and above the guess (the easy sets were real)', w2 != null && w2 > G, { G, w2 })
}

console.log('\n7. A heavier set done for the range, with no answers, still anchors as before (the 10 Sep ruling)')
{
  const H = G * 1.6
  const r = run([log(1, G, top), log(2, H, top), log(3, H - 5, top)])
  check('week 2 starts at the heavier set', later(r.next, week2.week_number) === r.applied[0]?.nextWeek?.kg && (later(r.next, week2.week_number) ?? 0) >= H - 2.5,
    { H, w2: later(r.next, week2.week_number) })
}

console.log('\n8. The answer reads back as its word, and the card follows a testing-week decision')
check('PROBE_RPE reads back as easy / right / hard', effortFromRpe(PROBE_RPE.easy) === 'easy' && effortFromRpe(PROBE_RPE.right) === 'right' && effortFromRpe(PROBE_RPE.hard) === 'hard')
{
  const rec = { weightKg: 50, lastWeightKg: 50, didProgress: false, note: 'hold', effort: null, fellShort: true } as Parameters<typeof cardLoadFor>[0]
  const decided = cardLoadFor(rec, { printedKg: 42.5, printedThenKg: 50, todayIsDeload: false, lastWasDeload: false, testingWeekDecided: true }, 'Barbell Back Squat')
  check('a lowered plan wins over the log\'s hold', decided.weightKg === 42.5, decided)
  const up = cardLoadFor({ ...rec, weightKg: 52.5, fellShort: false }, { printedKg: 55, printedThenKg: 50, todayIsDeload: false, lastWasDeload: false, testingWeekDecided: true }, 'Barbell Back Squat')
  check('...and a raised one', up.weightKg === 55, up)
  const hardPushed = cardLoadFor({ ...rec, fellShort: false, effort: 'hard' as const }, { printedKg: 55, printedThenKg: 50, todayIsDeload: false, lastWasDeload: false }, 'Barbell Back Squat')
  check('without a decision the old rule stands (a Hard session holds)', hardPushed.weightKg === 50, hardPushed)
  const deloadFirst = cardLoadFor(rec, { printedKg: 30, printedThenKg: 50, todayIsDeload: true, lastWasDeload: false, testingWeekDecided: true }, 'Barbell Back Squat')
  check('a deload today is still a deload', deloadFirst.weightKg <= 50 * DELOAD_LOAD_FRACTION + 2.5, deloadFirst)
}

console.log('\n9. The screen keeps the answer and passes the decision (source; verify:calibration-search drives it)')
{
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const grid = strip(readFileSync(join(ROOT, 'src/components/exercise/SetGrid.tsx'), 'utf8'))
  const probe = grid.slice(grid.indexOf('data-testid="probe-feel"'), grid.indexOf('data-testid="probe-feel"') + 4000)
  check('a probe answer logs the set above it with PROBE_RPE[the answer]', /logSet\(\{[\s\S]*setNumber: prev\.set_number[\s\S]*rpe: PROBE_RPE\[a\.feel\]/.test(probe))
  const panel = strip(readFileSync(join(ROOT, 'src/components/exercise/TodayPanel.tsx'), 'utf8') + readFileSync(join(ROOT, 'src/lib/todays-card-weights.ts'), 'utf8'))
  check('the card is told when the plan was set from the testing week', /thenSlot\?\.calibration_anchored_kg == null \? null : thenWeek\?\.isCalibrationWeek \? 'testing'/.test(panel) && /testingWeekDecided: decided === 'testing'/.test(panel))
}

console.log('\n10. The lead\'s review of 11 Dec 2026: an untyped tick, a Hard answer, and one session\'s ceiling (S5, S6)')
{
  const t = (n: number, kg: number, reps: number, extra: Partial<ExerciseSetLog> = {}) => log(n, kg, reps, extra)
  // A TICK LOGS THE TOP (L4), so 40 x 12 on an 8-12 with no answer is the app's number, not his count.
  const tick = testingWeekEvidence([t(1, 40, 12), t(2, 40, 12)], '8-12', '6-8')
  check('10a. an untyped tick at the top before a 6-8 week supports its own 40, never the 42 a 12-to-failure read priced', tick?.supportedKg === 40
    && Math.floor((40 * (1 + 12 / 30) / (1 + 10 / 30)) * 2) / 2 > 40, tick)
  const typed = testingWeekEvidence([t(1, 40, 11), t(2, 40, 11)], '8-12', '6-8')
  check('10b. ...while typed reps short of the top still carry (40 x 11 supports more than 40 for 6-8)', (typed?.supportedKg ?? 0) > 40, typed)
  // REWRITTEN (the lead's review of 8893e70, item 2): a tick on a rising range carries nothing UP, and what he lifted is
  // still evidence: the weight he finished is kept (provenKg), so a lighter choice can still lower the block (3b).
  const tickHigher = testingWeekEvidence([t(1, 40, 12)], '8-12', '12-15')
  check('10c. a tick supports nothing UP toward a week that asks MORE reps, and keeps the weight he finished as evidence',
    (tickHigher?.supportedKg == null || tickHigher.supportedKg <= 40) && tickHigher?.provenKg === 40, tickHigher)
  const easyOnly = testingWeekEvidence([t(1, G, top + 8, { rpe: PROBE_RPE.easy })], ex.reps, ex.reps)
  const withHard = testingWeekEvidence([t(1, G, top + 8, { rpe: PROBE_RPE.easy }), t(2, G * 0.9, low, { rpe: PROBE_RPE.hard })], ex.reps, ex.reps)
  check('10d. the 20% answered cap only for Easy or About right answers: a Hard answer anywhere keeps 10%',
    (easyOnly?.supportedKg ?? 0) > G * 1.1 + 1e-9 && withHard != null && withHard.supportedKg != null && withHard.supportedKg <= G * 1.1 + 1e-9, { easyOnly, withHard })
  // ONE SESSION'S CEILING (S6): week 2 moves no further from the heaviest tested weight than the card moves a lift.
  const { getLoadIncrementKg, categorize } = await import('../src/lib/load-prescription')
  const { sessionRaiseCeilingKg } = await import('../src/lib/outgrown')
  const { progressionShape } = await import('../src/lib/progression-engine')
  const entry = getExerciseEntry(ex.name)!
  const stepKg = getLoadIncrementKg(entry, categorize(entry), G)
  const buried = [t(1, G, top + 8, { rpe: PROBE_RPE.easy }), t(2, G, top + 8, { rpe: PROBE_RPE.easy })]
  const inter = later(run(buried).next, week2.week_number) ?? 0
  const ceilInter = sessionRaiseCeilingKg(G, stepKg, progressionShape(ex.name, { experience: 'intermediate', flaggedJoints: [] }))
  check('10e. an intermediate who buried the range: week 2 rises, never past one session\'s ceiling from the tested weight', inter > G && inter <= Math.max(W2, ceilInter) + 1e-9, { G, W2, inter, ceilInter })
  const beginnerProfile = { ...(profile as object), training_experience: 'beginner' } as unknown as UserProfile
  const beg = planCalibrationAnchors(meso, beginnerProfile, week1.week_number, day.day, buried)
  const begW2 = later(beg.next, week2.week_number) ?? 0
  check('10f. ...a beginner (no catch-up) gets one step at most over the tested weight (or the plan\'s own week 2 where that is higher)',
    begW2 <= Math.max(W2, G + stepKg) + 1e-9, { G, W2, begW2, stepKg })
}

console.log('\n11. The QA walker Q3 (11 Dec 2026): all Easy moves week 2 up as the card does; Hard sets never get more reps')
{
  // HIS HOME BEGINNER, the walker's own steps: the first seed whose testing week holds dumbbell shrugs and a curl, found.
  const { setRandomSource, resetRandomSource } = await import('../src/lib/exercise-plan')
  const { seededRngFromKey } = await import('../src/lib/seeded-random')
  const { findWeightStartKg } = await import('../src/lib/progression-engine')
  const D = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const jo = { id: 'q3', gender: 'female', age: 34, weight_kg: 68, height_cm: 165, training_experience: 'beginner', equipment_access: 'home_gym',
    training_style: 'hybrid', fitness_goal: 'fat_loss', session_duration_preference: '30-45', activity_level: 'moderate', injuries: [],
    workout_split_preference: 'upper_lower', training_days: D.map((day, i) => ({ day, available: [0, 2, 4].includes(i) })), recovery_capacity: 'moderate',
    conditioning_preference: 'tolerate', dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [] } as unknown as UserProfile
  let meso: MesocycleWeek[] = [], cal: MesocycleWeek | undefined, day: MesocycleWeek['days'][number] | undefined
  const lg = console.log, wn = console.warn
  try {
    console.log = () => {}; console.warn = () => {}
    for (let i = 0; i < 60 && !day; i++) {
      setRandomSource(seededRngFromKey(`q3${i}`)); meso = generateMesocycle(jo); resetRandomSource()
      cal = meso.find(w => w.isCalibrationWeek)
      day = cal?.days.find(d => d.exercises.some(e => e.name === 'Dumbbell Shrugs') && d.exercises.some(e => /Curls/.test(e.name)))
    }
  } finally { console.log = lg; console.warn = wn; resetRandomSource() }
  const shrug = day?.exercises.find(e => e.name === 'Dumbbell Shrugs'), curl = day?.exercises.find(e => /Curls/.test(e.name))
  const three = (name: string, kg: number, reps: number, rpe: number) => [1, 2, 3].map(n => ({ exercise_id: getExerciseId(name), exercise_name: name, set_number: n, weight_kg: kg, reps_completed: reps, rpe, is_warmup: false }) as unknown as ExerciseSetLog)
  const sets = shrug && curl ? [...three(shrug.name, 20, 15, PROBE_RPE.easy), ...three(curl.name, 6, 12, PROBE_RPE.hard)] : []
  const r = cal && day ? planCalibrationAnchors(meso, jo, cal.week_number, day.day, sets) : null
  const w2 = r?.next.find(w => w.week_number === (cal?.week_number ?? 0) + 1)?.days.find(d => d.day === day?.day)
  const s2 = w2?.exercises.find(e => e.name === shrug?.name), c2 = w2?.exercises.find(e => e.name === curl?.name)
  const cardStart = findWeightStartKg(20, 'Dumbbell Shrugs')
  check('11a. the fixture binds: his testing week holds both lifts, and week 2 advances the range (12-15 -> a higher one)',
    !!shrug && !!curl && !!w2 && shrug.reps !== meso.find(w => w.week_number === (cal?.week_number ?? 0) + 1)?.days.find(d => d.day === day?.day)?.exercises.find(e => e.name === shrug.name)?.reps,
    { shrug: shrug?.reps, curl: curl?.reps })
  check(`11b. three Easy sets of 20 kg x 15 move week 2's shrugs above 20 kg, to the card's own find-your-weight start (${cardStart} kg)`,
    s2?.suggested_load_kg === cardStart && cardStart > 20, { s2: s2?.suggested_load_kg, cardStart })
  check('11c. three Hard sets of 6 kg x 12 never give week 2 more reps at 6 kg or more: the weight comes down or the tested range holds',
    !!c2 && !!curl && ((c2.suggested_load_kg ?? 99) < 6 || c2.reps === curl.reps), { kg: c2?.suggested_load_kg, reps: c2?.reps, tested: curl?.reps })
  const said = r ? calibrationAnchorMessage((cal?.week_number ?? 0) + 1, r.applied) : null
  check('11d. ...and the receipt says the curls keep their reps, never a set he did not lift ("from your 5kg set")',
    !!said && (said.includes(`for ${curl?.reps} again`) || /Curls at 5kg, from your sets at 6kg/.test(said)) && !/from your 5kg set/.test(said), said)
  // F1, THE RISING RANGE (the lead's review of 8893e70, item 2): the same shrugs (12-15 -> a higher range), ticked at a
  // LIGHTER weight he chose, with no typed reps and no answer. A tick carries nothing up (S5), and the 24 Nov rule still
  // lowers the block to the weight he chose.
  const printed2 = meso.find(w => w.week_number === (cal?.week_number ?? 0) + 1)?.days.find(d => d.day === day?.day)?.exercises.find(e => e.name === shrug?.name)
  const g = shrug?.suggested_load_kg ?? 0
  const lighter = g - 2
  const ticks = shrug ? [1, 2, 3].map(n => ({ exercise_id: getExerciseId(shrug.name), exercise_name: shrug.name, set_number: n, weight_kg: lighter, reps_completed: Math.max(...(shrug.reps.match(/\d+/g) ?? ['0']).map(Number)), is_warmup: false, is_bodyweight: false }) as unknown as ExerciseSetLog) : []
  const rl = cal && day ? planCalibrationAnchors(meso, jo, cal.week_number, day.day, ticks) : null
  const l2 = rl?.next.find(w => w.week_number === (cal?.week_number ?? 0) + 1)?.days.find(d => d.day === day?.day)?.exercises.find(e => e.name === shrug?.name)?.suggested_load_kg ?? null
  check('11e. F1: a lighter weight he chose, ticked with no typed reps on a rising range, lowers week 2 to it',
    g > 2 && printed2?.suggested_load_kg != null && l2 != null && l2 < printed2.suggested_load_kg && l2 >= lighter - 1e-9 && l2 <= g,
    { tested: shrug?.reps, week2: printed2?.reps, g, lighter, printed: printed2?.suggested_load_kg, after: l2 })
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
