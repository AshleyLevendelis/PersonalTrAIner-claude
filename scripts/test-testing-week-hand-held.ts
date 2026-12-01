// ---------------------------------------------------------------------------
// test:testing-week-hand-held — THE TESTING WEEK NEVER HALVES A HAND-HELD WEIGHT (beta prep, 1 Dec 2026; CSCS, mine).
//
// Found by audit:beta-walk: an experienced woman (63 kg) got 2 kg curls and 4 kg presses in her testing week, and the
// same numbers again in week 2. Traced: the testing week's experience factor (0.50) on top of week 1's already-easy
// RPE 5-6, the per-hand split and rounding. Now: on a dumbbell pair or a single bell the testing week takes at least
// three quarters of the estimate. A barbell keeps the old factor, which is what guards an overclaimed level on a heavy
// bar. NOT DONE: an unlogged testing week still repeats in week 2 (a 2 kg step is over 12% of a light dumbbell, so the
// weekly ramp is off); a logged one resets week 2 on the day (calibration-anchor.ts).
// ---------------------------------------------------------------------------
import { prescribeLoad, HAND_HELD_TESTING_WEEK_FACTOR } from '../src/lib/load-prescription'
import { generateMesocycle, setRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import type { UserProfile } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) } }
const g = (n: string) => getExerciseEntry(n)!
const her = { gender: 'female', age: 37, weight_kg: 63, training_experience: 'intermediate' } as unknown as UserProfile
const older = { gender: 'female', age: 65, weight_kg: 71, training_experience: 'beginner' } as unknown as UserProfile
const him = { gender: 'male', age: 37, weight_kg: 87, training_experience: 'advanced' } as unknown as UserProfile
const kg = (e: string, p: UserProfile, reps: string, testing: boolean) =>
  prescribeLoad(g(e), p, { targetRpeLabel: 'RPE 5-6', repRangeLabel: reps, isCalibrationWeek: testing } as never).starting_weight_kg ?? 0

console.log('\n1. The testing week on a hand-held weight: at least three quarters of the estimate')
check('the factor is three quarters', HAND_HELD_TESTING_WEEK_FACTOR === 0.75, HAND_HELD_TESTING_WEEK_FACTOR)
for (const [name, p, reps] of [['Dumbbell Curls', her, '10-15'], ['Dumbbell Shoulder Press', her, '11-13'], ['Bent-Over Dumbbell Row', her, '11-13'], ['Kettlebell Deadlift', older, '11-13']] as const) {
  const t = kg(name, p, reps, true), full = kg(name, p, reps, false)
  // One 2 kg step under three quarters, for rounding to a dumbbell step.
  check(`${name}: testing week ${t} kg against ${full} kg undiscounted, never under three quarters of it`, full > 0 && t >= full * 0.75 - 2 && t > 2, { t, full })
}
check('...so her curls are no longer the 2 kg the walk found', kg('Dumbbell Curls', her, '10-15', true) > 2, kg('Dumbbell Curls', her, '10-15', true))

console.log('\n2. A barbell keeps the testing week\'s discount (an overclaimed level on a heavy bar)')
{
  const t = kg('Deadlifts', him, '11-13', true), full = kg('Deadlifts', him, '11-13', false)
  check(`an advanced deadlift: testing week ${t} kg, about half of ${full} kg`, full > 100 && t <= full * 0.5 + 2.5, { t, full })
}

console.log('\n3. Week 2 of a hand-held lift is never lighter than its testing week')
{
  const p = { id: 'tw', age: 37, gender: 'female', weight_kg: 63, height_cm: 165, activity_level: 'moderate', fitness_goal: 'hypertrophy',
    training_experience: 'intermediate', equipment_access: 'minimalist', training_style: 'bodybuilding',
    training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d, i) => ({ day: d, available: [0, 2, 3, 5].includes(i) })),
    session_duration_preference: '45-60', injuries: [], dietary_preferences: [], recovery_capacity: 'high', conditioning_preference: 'avoid' } as unknown as UserProfile
  setRandomSource(seededRngFromKey('testing-week-hand-held'))
  const weeks = generateMesocycle(p)
  const pairs: { name: string; w1: number; w2: number }[] = []
  for (const d of weeks[0].days) for (const ex of d.exercises) {
    const e = getExerciseEntry(ex.name)
    if (!e || ex.tier === 'tier_0_primer' || ex.suggested_load_kg == null || !(e.equipment ?? []).some(x => /dumbbell/.test(x))) continue
    const two = weeks[1].days.find(x => x.day === d.day)?.exercises.find(x => x.name === ex.name)
    if (two?.suggested_load_kg != null) pairs.push({ name: ex.name, w1: ex.suggested_load_kg, w2: two.suggested_load_kg })
  }
  check('harness: the plan holds several dumbbell lifts in weeks 1 and 2 (the case binds)', pairs.length >= 4, pairs.length)
  check('no week-2 dumbbell lift is lighter than its testing week', pairs.every(x => x.w2 >= x.w1), pairs)
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('The testing week starts a hand-held weight near the estimate; a barbell keeps its discount.')
