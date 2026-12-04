// ---------------------------------------------------------------------------
// A DUMBBELL PAIR IS NOT A BAR (4 Dec 2026, his shrugs: "~38 kg per hand, 2 x 15-18, RPE 6-7" in week 3 on an advanced
// 85 kg profile, too heavy). The isolation categories whose fraction is a bar's or a stack's working weight halved it
// per hand, so a pair carried 100% of the bar figure. CSCS (the lead's): a pair takes 0.8, the app's own pair rule.
// Also held: the shrug coherence bucket, dead since shrugs became 'isolation_trap'.
//
// A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} — ${JSON.stringify(detail)?.slice(0, 400)}`) }
}
const quiet = <T,>(fn: () => T): T => {
  const d = console.debug, w = console.warn, l = console.log
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}
  try { return fn() } finally { console.debug = d; console.warn = w; console.log = l }
}

const { prescribeLoad, DUMBBELL_PAIR_OF_BAR } = await import('../src/lib/load-prescription')
const { BARBELL_TO_DUMBBELL_PAIR } = await import('../src/lib/related-lift-price')
const { getExerciseEntry } = await import('../src/lib/exercise-db')
const { enforceLoadCoherence } = await import('../src/lib/exercise-plan')

const man = (exp: string) => ({ id: 'x', age: 35, gender: 'male', weight_kg: 85, height_cm: 180, training_experience: exp, equipment_access: 'full_gym', fitness_goal: 'muscle_gain' }) as never
const kg = (name: string, exp: string, reps = '15-18', rpe = 'RPE 6-7') => quiet(() => prescribeLoad(getExerciseEntry(name)!, man(exp), { repRangeLabel: reps, targetRpeLabel: rpe })).starting_weight_kg ?? NaN

console.log('1. One pair rule')
check('1a. the pair takes 0.8, the same number a never-logged pair is priced from a logged bar', DUMBBELL_PAIR_OF_BAR === 0.8 && DUMBBELL_PAIR_OF_BAR === BARBELL_TO_DUMBBELL_PAIR)

console.log('\n2. His shrugs')
const advShrug = kg('Dumbbell Shrugs', 'advanced')
const intShrug = kg('Dumbbell Shrugs', 'intermediate')
check('2a. advanced, 85 kg, 15-18 at RPE 6-7: about 30 kg a hand (was 38)', advShrug >= 28 && advShrug <= 32, advShrug)
check('2b. intermediate: inside the coach estimate of 22-26 kg a hand (was 30)', intShrug >= 22 && intShrug <= 26, intShrug)
check('2c. "Shrugs" (bar or dumbbells, priced as a pair) is the same figure', kg('Shrugs', 'advanced') === advShrug)

console.log('\n3. Each changed category: a pair is about 0.8 of its bar or stack')
const ratio = (pair: string, bar: string, exp: string) => (2 * kg(pair, exp, '10-12', 'RPE 7-8')) / kg(bar, exp, '10-12', 'RPE 7-8')
for (const [pair, bar] of [['Dumbbell Curls', 'Barbell Curls'], ['Dumbbell Shrugs', 'Machine Shrug'], ['Lying Dumbbell Tricep Extension', 'Skull Crushers']] as const) {
  for (const exp of ['intermediate', 'advanced']) {
    const r = ratio(pair, bar, exp)
    check(`3. ${pair} pair vs ${bar}, ${exp}: ${r.toFixed(2)} (0.65-0.95, never the whole bar figure)`, r >= 0.65 && r <= 0.95, r)
  }
}
check('3g. dumbbell flyes, advanced: 18 kg a hand or under at 10-12 (was 24)', kg('Dumbbell Flyes', 'advanced', '10-12', 'RPE 7-8') <= 18, kg('Dumbbell Flyes', 'advanced', '10-12', 'RPE 7-8'))

console.log('\n4. Left alone, on purpose')
check('4a. lateral raises stay at 8 kg a hand (intermediate, 10-12): set per dumbbell already', kg('Lateral Raises', 'intermediate', '10-12', 'RPE 7-8') === 8)
check('4b. a farmer\'s walk stays at 30 kg a hand (a held load, set per hand)', kg("Farmer's Walk", 'intermediate', '10-12', 'RPE 7-8') === 30)
check('4c. the dumbbell bench is not changed here (compounds reported, not changed)', kg('Dumbbell Bench Press', 'advanced', '10-12', 'RPE 7-8') === 44)

console.log('\n5. Shrugs are compared with their own family again')
const day = (exs: { name: string; kg: number }[]) => [{ day: 'Monday', focus: 'Pull', exercises: exs.map(x => ({ name: x.name, sets: 3, reps: '10-12', rest: '90s', suggested_load_kg: x.kg, suggested_load: `${x.kg}kg` })) }]
const shrugs = day([{ name: 'Machine Shrug', kg: 30 }, { name: 'Dumbbell Shrugs', kg: 45 }])
quiet(() => enforceLoadCoherence(shrugs as never))
const after = (shrugs[0].exercises[1] as { suggested_load_kg: number }).suggested_load_kg
check('5a. a 45 kg-a-hand dumbbell shrug (90 on the body) beside a 30 kg machine shrug is brought into line', after < 45, after)
const fine = day([{ name: 'Machine Shrug', kg: 60 }, { name: 'Dumbbell Shrugs', kg: 24 }])
quiet(() => enforceLoadCoherence(fine as never))
check('5b. ...and a coherent pair is left alone', (fine[0].exercises[1] as { suggested_load_kg: number }).suggested_load_kg === 24)

console.log('\n6. A lighter variant is compared as the parent it stands for')
// A kickback is priced at half an extension (price_fraction); read raw it held the day's pushdown under its own price.
const tri = day([{ name: 'Dumbbell Tricep Kickback', kg: 4 }, { name: 'Tricep Pushdowns', kg: 22.5 }])
quiet(() => enforceLoadCoherence(tri as never))
check('6a. a 4 kg kickback no longer pulls a 22.5 kg pushdown down', (tri[0].exercises[1] as { suggested_load_kg: number }).suggested_load_kg === 22.5, tri[0].exercises)

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
