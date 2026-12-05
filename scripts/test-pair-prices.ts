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
const e = (name: string) => getExerciseEntry(name)!
const kg = (name: string, exp: string, reps = '15-18', rpe = 'RPE 6-7') => quiet(() => prescribeLoad(getExerciseEntry(name)!, man(exp), { repRangeLabel: reps, targetRpeLabel: rpe })).starting_weight_kg ?? NaN

console.log('1. One pair rule')
check('1a. the pair takes 0.8, the same number a never-logged pair is priced from a logged bar', DUMBBELL_PAIR_OF_BAR === 0.8 && DUMBBELL_PAIR_OF_BAR === BARBELL_TO_DUMBBELL_PAIR)

console.log('\n2. His shrugs')
const advShrug = kg('Dumbbell Shrugs', 'advanced')
const intShrug = kg('Dumbbell Shrugs', 'intermediate')
check('2a. advanced, 85 kg, 15-18 at RPE 6-7: about 30 kg a hand (was 38)', advShrug >= 28 && advShrug <= 32, advShrug)
check('2b. intermediate: inside the coach estimate of 22-26 kg a hand (was 30)', intShrug >= 22 && intShrug <= 26, intShrug)
// "Shrugs" is the BARBELL shrug since 4 Dec 2026 (it listed bar OR dumbbells and was priced as a pair, so a bar total
// typed into its per-hand box read back double): a bar total, the pair's figure carried back through 0.8, both hands.
const barShrug = kg('Shrugs', 'advanced')
check('2c. "Shrugs" is the bar: a total, and the pair is 0.8 of it (30 a hand = 75 on the bar)', Math.abs(barShrug * DUMBBELL_PAIR_OF_BAR - 2 * advShrug) <= 2.5 && /per hand/.test(quiet(() => prescribeLoad(getExerciseEntry('Shrugs')!, man('advanced'), { repRangeLabel: '15-18', targetRpeLabel: 'RPE 6-7' })).display ?? '') === false, { barShrug, advShrug })
check('2d. ...and "Shrugs" is a barbell lift only, so a logged number has one implement', JSON.stringify(getExerciseEntry('Shrugs')!.equipment) === '["barbell"]' && !getExerciseEntry('Shrugs')!.equipment_alternatives)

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
// A PAIR PRESS IS 0.85 OF THE BAR (4 Dec 2026, the lead's ruling): an advanced man's dumbbell bench had been 44 a hand
// beside a 90 kg bar. Rows keep the bar's share.
for (const [pair, bar] of [['Dumbbell Bench Press', 'Barbell Bench Press'], ['Dumbbell Shoulder Press', 'Overhead Press']] as const) {
  const r = ratio(pair, bar, 'advanced')
  check(`4c. ${pair} pair vs ${bar}, advanced: ${r.toFixed(2)} (0.78-0.92: a pair press is 0.85 of the bar, never all of it)`, r >= 0.78 && r <= 0.92, r)
}
check('4d. a dumbbell row keeps the bar\'s share (a one-arm row carries close to it)', ratio('Dumbbell Rows', 'Barbell Rows', 'advanced') >= 0.95, ratio('Dumbbell Rows', 'Barbell Rows', 'advanced'))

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

console.log('\n7. A pair is carried and compared at the bar figure it was priced from')
const { pairPriceFactor } = await import('../src/lib/load-prescription')
check('7a. the factor: 0.8 an isolation pair, 0.85 a pressing pair OR a one-arm press, 1 a row and a bar',
  pairPriceFactor(e('Dumbbell Curls')) === 0.8 && pairPriceFactor(e('Dumbbell Bench Press')) === 0.85 && pairPriceFactor(e('Dumbbell Rows')) === 1
  && pairPriceFactor(e('Barbell Bench Press')) === 1 && pairPriceFactor(e('Half-Kneeling Single-Arm Dumbbell Press')) === 0.85)
// A ONE-ARM PRESS NEVER OUT-PRICES ITS PAIR (found by test:machine-pack: 40 one-armed beside a 32-a-hand pair).
for (const exp of ['intermediate', 'advanced']) {
  const one = kg('Half-Kneeling Single-Arm Dumbbell Press', exp, '10-12', 'RPE 7-8'), pair = kg('Dumbbell Shoulder Press', exp, '10-12', 'RPE 7-8')
  check(`7d. ${exp}: a one-arm dumbbell press (${one}) is no heavier than each hand of the pair (${pair})`, one <= pair, { one, pair })
}
// MEASURED, a grid profile: week 3's Dumbbell Floor Press (34 a hand) becomes week 5's Barbell Floor Press at the block
// change, and the carry read 2 x 34 = 68 onto the bar (72.5 printed) where the bar's own figure was 85.
const { setRandomSource, resetRandomSource, generateMesocycle } = await import('../src/lib/exercise-plan')
const { seededRngFromKey } = await import('../src/lib/seeded-random')
const { buildProfile, comboKey, generateAllCombinations } = await import('./quality-grid')
const fp = generateAllCombinations().find(c => comboKey(c).startsWith('full_gym|shoulders|60-90|bodybuilding|advanced|fat_loss|moderate|avoid'))!
const fpPlan = quiet(() => { setRandomSource(seededRngFromKey(comboKey(fp))); try { return generateMesocycle(buildProfile(fp)) } finally { resetRandomSource() } })
const monday = (wk: number, name: string) => fpPlan.find(w => w.week_number === wk)?.days.find(d => d.day === 'Monday')?.exercises.find(x => x.name === name)?.suggested_load_kg
const dbFloor = monday(3, 'Dumbbell Floor Press'), barFloor = monday(5, 'Barbell Floor Press')
check('7b. a dumbbell floor press carried onto the barbell one goes through the bar figure (2 x 34 / 0.85 = 80, not 68)',
  dbFloor != null && barFloor != null && barFloor >= 2 * dbFloor / 0.85 - 2.5, { dbFloor, barFloor })
const curls = day([{ name: 'Barbell Curls', kg: 42.5 }, { name: 'Dumbbell Curls', kg: 10 }])
quiet(() => enforceLoadCoherence(curls as never))
check('7c. a 42.5 kg barbell curl beside a 10 kg-a-hand pair (25 at its bar figure) is not pulled down', (curls[0].exercises[0] as { suggested_load_kg: number }).suggested_load_kg === 42.5, curls[0].exercises)

// 8. "SHRUGS" IS THE BAR, SO A MINIMALIST WEEK MUST NOT BORROW A WORSE COPY (5 Dec 2026, the lead's bisect of
// worse_implement_than_available 5 -> 93): with the dual-implement Shrugs gone, a week that had borrowed Dumbbell Shrugs
// twice borrowed a Backpack Shrug for its third thin day. Every 12th minimalist bodybuilding plan, week 1 to 16.
const { EXERCISE_DATABASE } = await import('../src/lib/exercise-db')
const mini = generateAllCombinations().filter(c => c.equipment === 'minimalist' && c.style === 'bodybuilding').filter((_, i) => i % 12 === 0)
let worse = 0, minis = 0
const worseSeen: string[] = []
for (const c of mini) {
  const plan = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(buildProfile(c)) } finally { resetRandomSource() } })
  minis++
  for (const w of plan) for (const d of w.days) for (const x of d.exercises) {
    const e = getExerciseEntry(x.name)
    if (e?.equipment.includes('weighted backpack') && e.substitution_group === 'shrug' && EXERCISE_DATABASE.some(o => o.name === 'Dumbbell Shrugs')) { worse++; if (worseSeen.length < 3) worseSeen.push(`${comboKey(c)} wk${w.week_number} ${d.day}`) }
  }
}
check(`8a. ${minis} minimalist bodybuilding plans: no Backpack Shrug while Dumbbell Shrugs is in the kit`, minis >= 12 && worse === 0, { worse, worseSeen })

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
