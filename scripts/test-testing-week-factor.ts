// ---------------------------------------------------------------------------
// test:testing-week-factor — THE TESTING WEEK STARTS NEAR A REAL WORKING WEIGHT (beta prep #1, 1 Dec 2026; CSCS, mine,
// the lead's approval of the revised plan in docs/plans/beta-prep.md).
//
// Found by audit:beta-walk and by Ashley in the gym the same morning: the testing week halved the estimate past
// beginner (x0.50 intermediate, x0.45 advanced), so an experienced woman got 2 kg curls and an 85 kg man a 55 kg
// deadlift against a 112.5 kg estimate. Now: beginner 0.55, novice 0.70, intermediate and advanced 0.85, every
// implement. In the testing week an "Easy" set past the range moves the next set by what it showed (at most 20%), and
// a warm-up swing is two thirds of its easy estimate, rounded down to a real bell.
// ---------------------------------------------------------------------------
import { prescribeLoad, probeNextKg, pricedLevel } from '../src/lib/load-prescription'
import { ballisticPrimerKg, primerPrescription, resolveLoadFields, PRIMER_INTENSITY, KETTLEBELL_SIZES_KG } from '../src/lib/warmup'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import type { UserProfile } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) } }
const g = (n: string) => getExerciseEntry(n)!
const person = (gender: string, kg: number, exp: string, extra: Record<string, unknown> = {}) => ({ gender, age: 35, weight_kg: kg, training_experience: exp, ...extra }) as unknown as UserProfile
const price = (e: string, p: UserProfile, reps: string, testing: boolean) =>
  prescribeLoad(g(e), p, { targetRpeLabel: 'RPE 5-6', repRangeLabel: reps, isCalibrationWeek: testing } as never).starting_weight_kg ?? 0
const LIFTS: [string, string][] = [['Barbell Squats', '11-13'], ['Barbell Bench Press', '11-13'], ['Deadlifts', '11-13'], ['Barbell Rows', '11-13'], ['Overhead Press', '11-13'], ['Dumbbell Curls', '10-15']]

console.log('\n1. Intermediate and advanced start near the estimate on every implement; a beginner as before')
for (const exp of ['intermediate', 'advanced']) {
  const p = person('male', 85, exp)
  // D1 (21 Dec 2026): the testing week reads an unproven Advanced as Intermediate, so "the estimate" is at that level.
  const asTested = person('male', 85, pricedLevel(exp))
  const rows = LIFTS.map(([n, r]) => ({ n, t: price(n, p, r, true), full: price(n, asTested, r, false) }))
  // 0.85 of the estimate, within one rounding step either way (2.5 kg on a bar, 2 kg on a dumbbell).
  check(`85 kg man, ${exp}: every testing-week price is about 0.85 of the estimate`, rows.every(x => x.full > 0 && x.t >= x.full * 0.85 - 2.5 && x.t <= x.full * 0.85 + 2.5), rows)
}
{
  const t = price('Deadlifts', person('male', 85, 'intermediate'), '11-13', true)
  check(`the walk's intermediate deadlift is ${t} kg, no longer 55`, t >= 90, t)
  const b = person('male', 85, 'beginner')
  const rows = LIFTS.map(([n, r]) => ({ n, t: price(n, b, r, true), full: price(n, b, r, false) }))
  check('a beginner stays at about 0.55 (the table\'s guess is least certain), or the empty bar', rows.every(x => x.t <= Math.max(x.full * 0.55 + 2.5, 20)) && rows.some(x => x.t < x.full * 0.7), rows)
  const nov = person('male', 85, 'novice')
  const d = { t: price('Deadlifts', nov, '11-13', true), full: price('Deadlifts', nov, '11-13', false) }
  check('a novice sits between (about 0.70)', d.t >= d.full * 0.7 - 2.5 && d.t <= d.full * 0.7 + 2.5, d)
}
{
  const home = person('female', 63, 'intermediate', { equipment_access: 'minimalist', max_dumbbell_kg: 8 })
  check('a stated kit limit still caps it', price('Bent-Over Dumbbell Row', home, '11-13', true) <= 8, price('Bent-Over Dumbbell Row', home, '11-13', true))
}

{
  // THROUGH THE GENERATOR, SEEDED (B2, 3 Dec 2026): the lead's case, an experienced 85 kg man's testing-week dumbbell
  // row, had been about 18 kg a hand. The plan's own week 1 now prices it near a real working weight.
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const him = { age: 35, gender: 'male', height_cm: 180, weight_kg: 85, activity_level: 'moderate', fitness_goal: 'hypertrophy',
    start_preference: 'train', equipment_access: 'full_gym', training_days: days.map(d => ({ day: d, available: ['Monday', 'Tuesday', 'Thursday', 'Friday'].includes(d) })),
    session_duration_preference: '60-90', training_style: 'hybrid', training_experience: 'intermediate', injuries: [], recovery_capacity: 'moderate',
    workout_split_preference: 'ai_recommendation' } as unknown as UserProfile
  // THE FIRST SEED WHOSE PLAN HOLDS THE ROW (11 Dec 2026): 'b2row1' stopped choosing it once a hypertrophy squat day
  // took a press (the QA walker's fix moved the week's picks). The seed is found, never assumed, and its count is said.
  const log = console.log; console.log = () => {}
  let w: ReturnType<typeof generateMesocycle> = [], row: ReturnType<typeof generateMesocycle>[number]['days'][number]['exercises'][number] | undefined, seed = ''
  try {
    for (let i = 1; i <= 40 && !row; i++) {
      seed = `b2row${i}`
      setRandomSource(seededRngFromKey(seed)); w = generateMesocycle(him); resetRandomSource()
      row = w[0].days.flatMap(d => d.exercises ?? []).find(x => x.name === 'Bent-Over Dumbbell Row')
    }
  } finally { console.log = log; resetRandomSource() }
  check(`seeded plan (${seed}): testing week, Bent-Over Dumbbell Row ${row?.suggested_load ?? 'missing'} (was about 18 kg a hand)`,
    !!row && !!w[0].isCalibrationWeek && (row?.suggested_load_kg ?? 0) >= 22, { seed, cal: w[0]?.isCalibrationWeek, kg: row?.suggested_load_kg })
}

{
  // FROM 60, AT MOST 0.70 (MUST 4): an intermediate or advanced lifter of 62 tests at the novice's margin; a beginner
  // keeps 0.55; a 59-year-old keeps 0.85.
  const at = (age: number, exp: string) => { const p = person('male', 85, exp, { age }); return { t: price('Deadlifts', p, '11-13', true), full: price('Deadlifts', person('male', 85, pricedLevel(exp), { age }), '11-13', false) } }
  const old = at(62, 'advanced'), young = at(59, 'advanced'), oldBeg = at(62, 'beginner')
  check(`62, advanced: testing deadlift about 0.70 of the estimate (${old.t} of ${old.full})`, old.t <= old.full * 0.70 + 2.5 && old.t >= old.full * 0.70 - 2.5, old)
  check(`59, advanced: still about 0.85 (${young.t} of ${young.full})`, young.t >= young.full * 0.85 - 2.5, young)
  check(`62, beginner: still 0.55 or the bar (${oldBeg.t} of ${oldBeg.full})`, oldBeg.t <= Math.max(oldBeg.full * 0.55 + 2.5, 20), oldBeg)
}

console.log('\n2. "Easy" past the range moves the next set by what it showed, up only, at most 20%')
{
  const row = g('Barbell Rows')
  const plain = probeNextKg(60, 'easy', row, null)
  const inRange = probeNextKg(60, 'easy', row, null, { reps: 9, range: [9, 11] })
  const past = probeNextKg(60, 'easy', row, null, { reps: 16, range: [9, 11] })
  const wayPast = probeNextKg(60, 'easy', row, null, { reps: 30, range: [9, 11] })
  check(`in the range, an Easy set moves as before (${plain} -> ${inRange})`, inRange === plain, { plain, inRange })
  check(`16 reps on a 9-11 range moves further than one step (${past} kg from 60)`, past > plain, { plain, past })
  check(`...never more than 20% in one go (${wayPast} kg from 60)`, wayPast <= 72 && wayPast > plain, wayPast)
  check('About right holds and Hard at the bottom of the range comes down', probeNextKg(60, 'right', row, null, { reps: 16, range: [9, 11] }) === 60 && probeNextKg(60, 'hard', row, null, { reps: 9, range: [9, 11] }) < 60)
  check('...though not where he did two reps or more over the bottom: that weight fits', probeNextKg(60, 'hard', row, null, { reps: 11, range: [9, 11] }) === 60 && probeNextKg(60, 'hard', row, null, { reps: 10, range: [9, 11] }) < 60)
  const capped = person('female', 63, 'intermediate', { equipment_access: 'minimalist', max_dumbbell_kg: 12 })
  check('...and a stated kit limit still caps it', probeNextKg(10, 'easy', g('Bent-Over Dumbbell Row'), capped, { reps: 25, range: [9, 11] }) <= 12)
}

{
  // The screen half (verify:calibration-search 15 drives the UP case). DOWN in the testing week stays the answer's and
  // the week's both-ways rule's: read off the source, comments stripped, so a note cannot satisfy it.
  const { readFileSync } = await import('fs')
  const grid = readFileSync('src/components/exercise/SetGrid.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  // REVERTED 3 Dec 2026 (the lead's review): no nudge in the testing week; the box waits on the answer ("Ask, then fill").
  check('in the testing week the set nudge is off: the box waits on "How was set N?"', /if \(isWarm\(ref\) \|\| isDrop\(ref\) \|\| calibrationProbe\) return null/.test(grid) && !/calibrationProbe && ref\.setNumber > 1\) \? nudgeFor/.test(grid))
}

{
  // THE LEAD'S MUST 2 (review of b1575ff): Easy honours "no heavier today" (from 28 weeks pregnant, the first session
  // back) and every ceiling, not only a stated kit limit.
  const row = g('Barbell Rows')
  check('no heavier today: Easy holds the weight (30 weeks pregnant)', probeNextKg(40, 'easy', row, null, { reps: 16, range: [9, 11] }, true) === 40)
  check('...while Hard still comes down', probeNextKg(40, 'hard', row, null) < 40)
  const table = probeNextKg(1000, 'easy', g('Dumbbell Curls'), person('male', 85, 'advanced'), { reps: 30, range: [9, 11] })
  check(`the table's ceiling holds on Easy (a 1,000 kg curl reads ${table})`, table === 1000, table)
  const near = probeNextKg(48, 'easy', g('Dumbbell Curls'), person('male', 85, 'advanced'), { reps: 30, range: [9, 11] })
  check(`...and a heavy Easy curl stops at the table's 50 kg, not 57.5 (${near})`, near === 50, near)
}

console.log('\n3. A warm-up swing: two thirds of its easy estimate, rounded DOWN to a real bell, labelled Light')
{
  const swing = g('Kettlebell Swings')
  const his = primerPrescription(swing, person('male', 85, 'advanced'), 3)
  const fields = resolveLoadFields(swing, true, his)
  check(`his case: easy estimate ${his.starting_weight_kg} kg -> ${fields.suggested_load_kg} kg (was the full 32)`, his.starting_weight_kg === 32 && fields.suggested_load_kg === 20, { est: his.starting_weight_kg, kg: fields.suggested_load_kg })
  check('...well above the 8 kg he called "way too light" on 24 Nov', (fields.suggested_load_kg ?? 0) > 8)
  check('every answer is a bell a gym has', [4, 6, 9, 14, 20, 26, 32, 40, 60].every(e => (KETTLEBELL_SIZES_KG as readonly number[]).includes(ballisticPrimerKg(e)) || ballisticPrimerKg(e) === e))
  check('rounded down, never up: 26 -> 16, 14 -> 8', ballisticPrimerKg(26) === 16 && ballisticPrimerKg(14) === 8)
  check('never heavier than its own easy estimate (a 6 kg estimate stays 6, a 4 kg one 4)', ballisticPrimerKg(6) === 6 && ballisticPrimerKg(4) === 4)
  check('the label is the primer\'s own: Light, movement prep', /^Light/.test(PRIMER_INTENSITY))
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('The testing week starts near a real working weight; Easy past the range moves further; a warm-up swing is a light bell.')
