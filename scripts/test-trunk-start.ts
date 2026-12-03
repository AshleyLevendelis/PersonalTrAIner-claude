// ---------------------------------------------------------------------------
// test:trunk-start — LOADED TRUNK WORK HAS A LIGHT STARTING WEIGHT (beta prep #4, 3 Dec 2026; CSCS, mine).
// The beta walk found 92 of 2,340 week-1 loaded trunk moves (Russian twist, woodchops, landmine rotation, cable
// crunch, rotary torso) printed "Choose by feel", and a beginner asked to "type the weight" with no hint. They now
// start light, from the person (load-prescription.ts trunkStartKg), never from a barbell lift.
// ---------------------------------------------------------------------------
import { prescribeLoad, categorize, trunkStartKg, loadingMode, plateStepKg, getEquipmentFloorKg, roundToPlate } from '../src/lib/load-prescription'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'
import type { UserProfile } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) } }
const g = (n: string) => getExerciseEntry(n)!
const person = (gender: string, kg: number, exp: string, extra: Record<string, unknown> = {}) => ({ gender, age: 35, weight_kg: kg, training_experience: exp, ...extra }) as unknown as UserProfile
const price = (n: string, p: UserProfile) => prescribeLoad(g(n), p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '10-12' } as never).starting_weight_kg
const MOVES = ['Russian Twist', 'Dumbbell Woodchop', 'Cable Woodchops', 'Landmine Rotation', 'Cable Crunch', 'Rotary Torso Machine', 'Ab Crunch Machine']
const him = person('male', 85, 'intermediate'), her = person('female', 63, 'intermediate'), new60 = person('female', 70, 'beginner', { age: 60 })

console.log('\n1. Every loaded trunk move has a number, and it is light')
for (const p of [him, her, new60]) {
  const row = MOVES.map(n => ({ n, kg: price(n, p) }))
  check(`${p.gender} ${p.weight_kg} kg ${p.training_experience}: every move has a number`, row.every(r => r.kg != null && r.kg > 0), row)
}
check('his Russian twist ball is 10 kg or under (the 27.5 kg of 12 Sep never returns)', (price('Russian Twist', him) ?? 99) <= 10 && (price('Russian Twist', him) ?? 0) >= 5, price('Russian Twist', him))
check('his cable crunch is a real stack start, 15-30 kg', (price('Cable Crunch', him) ?? 0) >= 15 && (price('Cable Crunch', him) ?? 99) <= 30, price('Cable Crunch', him))
check('a landmine rotation is the bar plus a little', (price('Landmine Rotation', him) ?? 0) >= 20 && (price('Landmine Rotation', him) ?? 99) <= 30, price('Landmine Rotation', him))
check('experience moves it: an advanced man starts heavier than a beginner of the same weight', (price('Cable Crunch', person('male', 85, 'advanced')) ?? 0) > (price('Cable Crunch', person('male', 85, 'beginner')) ?? 99))
check('a woman of the same weight and level starts lighter', (price('Cable Crunch', person('female', 85, 'intermediate')) ?? 99) < (price('Cable Crunch', him) ?? 0))

console.log('\n2. Never from a lift, never past a stated limit, one-sided halved, warm-up moves untouched')
check('core still has no lift anchor (categorize null): the number is from the person', MOVES.every(n => categorize(g(n)) === null))
check('a stated dumbbell limit caps a dumbbell woodchop', (trunkStartKg(g('Dumbbell Woodchop'), person('male', 120, 'advanced', { equipment_access: 'minimalist', max_dumbbell_kg: 6 })) ?? 99) <= 6)
const oneArm = getExerciseEntry('Cable Single-Arm Kneeling Crunch')
check('a one-arm cable crunch is about half the two-arm one', !!oneArm && (price(oneArm.name, him) ?? 99) <= (price('Cable Crunch', him) ?? 0) / 2 + 2.5, oneArm && { one: price(oneArm.name, him), two: price('Cable Crunch', him) })
check('medicine-ball slams and wrist drills are warm-up moves, not priced here', trunkStartKg(g('Medicine Ball Slams'), him) === null && trunkStartKg(g('Eccentric Wrist Extension'), him) === null)
{
  // THE LEAD'S MUST 1 (review of b1575ff): a weight the plan forces (a bought rep's pin, a deload) keeps every ceiling.
  const capped = person('male', 85, 'intermediate', { equipment_access: 'minimalist', max_dumbbell_kg: 6 })
  const forced = prescribeLoad(g('Dumbbell Woodchop'), capped, { forceStartingWeightKg: 8, repRangeLabel: '10-12', targetRpeLabel: 'RPE 7-8' } as never)
  check(`a forced 8 kg woodchop under a stated 6 kg limit prints 6 (${forced.starting_weight_kg}), held by the limit`, forced.starting_weight_kg === 6 && forced.hold === 'stated_limit', forced)
}
{
  // A MEDICINE BALL: ONE STEP RULE EVERYWHERE (the lead's review, 3 Dec 2026): whole kilos from 2 kg, its own mode.
  const ball = g('Russian Twist')
  check('a medicine ball is its own loading mode, 1 kg steps from 2 kg', loadingMode(ball) === 'ball' && plateStepKg('ball') === 1 && getEquipmentFloorKg(ball) === 2 && roundToPlate(3.4, 'ball') === 3 && roundToPlate(1, 'ball') === 2)
  check('...and a forced ball weight keeps whole kilos (8 stays 8, 2.1 is 2)', prescribeLoad(ball, him, { forceStartingWeightKg: 8, repRangeLabel: '10-12', targetRpeLabel: 'RPE 7-8' } as never).starting_weight_kg === 8 && prescribeLoad(ball, him, { forceStartingWeightKg: 2.1, repRangeLabel: '10-12', targetRpeLabel: 'RPE 7-8' } as never).starting_weight_kg === 2)
}
check('a person with no body weight gets no guess', trunkStartKg(g('Cable Crunch'), person('male', 0, 'intermediate')) === null)

console.log('\n3. Through the generator: week 1 has no loaded trunk move without a number')
{
  const q = <T,>(f: () => T) => { const a = [console.log, console.warn, console.debug]; console.log = console.warn = console.debug = () => {}; try { return f() } finally { [console.log, console.warn, console.debug] = a } }
  let trunk = 0, blank = 0
  for (const c of generateAllCombinations().filter((_, i) => i % 61 === 0)) {
    const plan = q(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(buildProfile(c)) } finally { resetRandomSource() } })
    for (const d of plan[0]?.days ?? []) for (const e of d.exercises) {
      const en = getExerciseEntry(e.name)
      if (en?.movement_pattern !== 'core' || categorize(en) !== null || !MOVES.concat('Cable Single-Arm Kneeling Crunch').includes(en.name)) continue
      trunk++
      if (e.suggested_load_kg == null) blank++
    }
  }
  check(`week-1 loaded trunk moves on a grid sample: ${trunk} read, ${blank} with no number`, trunk >= 10 && blank === 0, { trunk, blank })
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('Loaded trunk work starts light, from the person.')
