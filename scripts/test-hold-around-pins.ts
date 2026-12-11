// ---------------------------------------------------------------------------
// test:hold-around-pins — A SWAP KEEPS THE DAY'S OTHER DISHES (runs 3-4, M34).
//
// Swapping lunch changed the snack to a different recipe. Ashley, 10 Oct 2026,
// from three options: "Resize, else leave" — the other meals keep their
// dishes, re-sized together by about 25% either way, one line with an Undo;
// beyond that, left as planned and the gap said. Scope, the same day: "Plan's
// own dishes only" — a meal she asked for by name, built from the fridge or
// edited still re-plans the day (her 1 Sep "plan the rest of my meals").
//
// Real food costed by the app's own table, so every re-sized number is the
// table's (the pattern test:day-as-shown and test:meal-refit use).
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join } from 'path'
import { computeMealMacros } from '../src/lib/food-db'
import { holdAroundPins } from '../src/lib/hold-around-pins'
import { dayAsShown, AROUND_EATEN_MIN, AROUND_EATEN_MAX } from '../src/lib/day-as-shown'
import { heldAroundLine } from '../src/lib/coach-voice'
import { dayVerdict, namedMiss, computeSlotBudgets, type AssembledDay, type PoolOption } from '../src/lib/meal-generation'
import { buildRotation, assembleRotationDay, serveDates, rotationIndexFor, ROTATION_DAYS } from '../src/lib/meal-rotation'
import { mulberry32, makeDish } from './meal-fixture'
import { sameDish as sameDishIn } from '../src/lib/meal-dish-identity'
import type { MealSlotName } from '../src/lib/meal-store'
import type { MacroTargets } from '../src/lib/types'

const ROOT = join(import.meta.dirname, '..')
let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 400)}`}`) }
}
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const opt = (slot: MealSlotName, name: string, ing: { name: string; quantity: number; unit: string }[], tags: string[] = []): PoolOption => {
  const c = computeMealMacros(ing)
  return { slot, name, ingredients: ing, tags, macros: { calories: Math.round(c.kcal), protein: Math.round(c.protein), carbs: Math.round(c.carbs), fat: Math.round(c.fat) } }
}
const SLOTS: MealSlotName[] = ['breakfast', 'lunch', 'dinner', 'snack']
const sum = (c: Partial<Record<MealSlotName, PoolOption>>): MacroTargets => (Object.values(c) as PoolOption[]).reduce(
  (a, o) => ({ calories: a.calories + o.macros.calories, protein: a.protein + o.macros.protein, carbs: a.carbs + o.macros.carbs, fat: a.fat + o.macros.fat }),
  { calories: 0, protein: 0, carbs: 0, fat: 0 })

const porridge = opt('breakfast', 'Porridge', [{ name: 'oats', quantity: 80, unit: 'g' }, { name: 'milk', quantity: 200, unit: 'ml' }])
const chickenRice = opt('lunch', 'Chicken and rice', [{ name: 'chicken breast', quantity: 150, unit: 'g' }, { name: 'white rice', quantity: 120, unit: 'g' }])
const salmon = opt('dinner', 'Salmon and potatoes', [{ name: 'salmon', quantity: 150, unit: 'g' }, { name: 'potato', quantity: 200, unit: 'g' }])
const yoghurt = opt('snack', 'Yoghurt and banana', [{ name: 'greek yoghurt 0%', quantity: 170, unit: 'g' }, { name: 'banana', quantity: 120, unit: 'g' }])
const planChosen = { breakfast: porridge, lunch: chickenRice, dinner: salmon, snack: yoghurt }
const targets: MacroTargets = sum(planChosen)
const planned: AssembledDay = {
  chosen: planChosen, totals: targets, withinTolerance: true, missingSlots: [],
  alternatives: { breakfast: [porridge], lunch: [chickenRice], dinner: [salmon], snack: [yoghurt] },
}
// The swapped-in lunches, one a little bigger and one much bigger than planned.
// RE-ANCHORED 18 Oct 2026 (M59, the 10% bands): 260 g of pasta made a lunch carb-heavy enough that no single re-size of
// the others could put carbs back within 10%, so the day could never land. This lunch has the plan's shape at a
// different size, which is what a re-size can honestly fix (INPUT only: the dish, not the outcome).
// RE-ANCHORED 11 Dec 2026 (the rulebook's Decision 4): a day within 10% of its calories is green and held exactly as
// planned, so the swap that re-sizes must take the day past 10% and stay inside the 25% the others may move: 220 g of
// tuna and 190 g of pasta is 196 kcal over a 1,519 kcal day (13%), inside 25% of the 1,115 kcal left (INPUT only).
const tunaPasta = opt('lunch', 'Tuna pasta', [{ name: 'tuna', quantity: 220, unit: 'g' }, { name: 'pasta', quantity: 190, unit: 'g' }, { name: 'olive oil', quantity: 5, unit: 'g' }])
// The swap the grade calls green: 140 g of tuna and 180 g of pasta, 87 kcal over (6%).
const smallPasta = opt('lunch', 'Small tuna pasta', [{ name: 'tuna', quantity: 140, unit: 'g' }, { name: 'pasta', quantity: 180, unit: 'g' }, { name: 'olive oil', quantity: 5, unit: 'g' }])
const hugeLunch = opt('lunch', 'Big burrito bowl', [{ name: 'chicken breast', quantity: 300, unit: 'g' }, { name: 'white rice', quantity: 450, unit: 'g' }, { name: 'olive oil', quantity: 30, unit: 'g' }])

console.log('\n0. The fixture is real food, and the swaps are what they say')
for (const o of [porridge, chickenRice, salmon, yoghurt, tunaPasta, hugeLunch]) check(`${o.name} is fully costed by the app`, computeMealMacros(o.ingredients).coverage === 1)
check('the plan meets its targets exactly, so any move comes from the swap', dayVerdict(sum(planChosen), targets).onTarget)
check('the big swap would need more than 25% off the others (sanity check on section 3)',
  (targets.calories - hugeLunch.macros.calories) / (targets.calories - chickenRice.macros.calories) < AROUND_EATEN_MIN, hugeLunch.macros.calories)

console.log('\n1. The other meals keep their dishes')
const swap = holdAroundPins({ planned, fixed: { lunch: tunaPasta }, targets })
{
  check('a swap is held (not handed back to the search)', !!swap)
  const names = swap ? SLOTS.map(s => swap.chosen[s]?.name) : []
  check('breakfast, dinner and snack are the same dishes as before; lunch is the swap',
    names.join('|') === ['Porridge', 'Tuna pasta', 'Salmon and potatoes', 'Yoghurt and banana'].join('|'), names)
  check('the swapped lunch is served exactly as chosen, not re-sized', swap?.chosen.lunch === tunaPasta)
}

console.log('\n2. Re-sized together, within about 25%, and the day lands')
{
  const h = swap?.heldAround
  check('it says it re-sized', h?.kind === 'resized', h)
  const f = h?.kind === 'resized' ? h.factor : NaN
  check(`by ONE factor inside ${AROUND_EATEN_MIN}-${AROUND_EATEN_MAX}`, f >= AROUND_EATEN_MIN && f <= AROUND_EATEN_MAX, f)
  check('every held dish carries that factor', ['breakfast', 'dinner', 'snack'].every(s => swap?.chosen[s as MealSlotName]?.heldBy === f))
  check('...and their numbers are the food table\'s for the scaled ingredients',
    ['breakfast', 'dinner', 'snack'].every(s => { const o = swap!.chosen[s as MealSlotName]!; return Math.abs(o.macros.calories - computeMealMacros(o.ingredients).kcal) <= 1 }))
  check('the day is on target after the re-size', !!swap?.withinTolerance && dayVerdict(swap.totals, targets).onTarget, swap?.totals)
  check('the totals are the sum of what is served', !!swap && Math.abs(swap.totals.calories - sum(swap.chosen).calories) < 1e-6)
  const line = h ? heldAroundLine(h) : null
  // RE-ANCHORED 20 Oct 2026 (live test, 19 Oct: "25% smaller" over a breakfast 24% and a snack 35% smaller): the line
  // names what EACH meal really came to, read off the served day against the planned one, never the factor asked for.
  const real = (['breakfast', 'dinner', 'snack'] as MealSlotName[]).map(s => {
    const from = Math.round(planChosen[s as keyof typeof planChosen].macros.calories), to = Math.round(swap!.chosen[s]!.macros.calories)
    const pct = Math.round(Math.abs(to / from - 1) * 100)
    return pct === 0 ? `your ${s} is the same size` : `your ${s} is ${pct}% ${to < from ? 'smaller' : 'bigger'}`
  })
  check('one line says so, naming each meal and the size it REALLY came to',
    line === `To fit around your change, ${real[0]}, ${real[1]} and ${real[2]}. Same dishes.`, { line, real })
  check('...which is not one rounded factor for all three on this fixture (the case the live test caught)',
    new Set(real).size > 1, real)
}

console.log('\n3. Beyond 25%: left as planned, and the gap said')
{
  const far = holdAroundPins({ planned, fixed: { lunch: hugeLunch }, targets })
  check('the dishes and sizes are exactly the plan\'s', !!far && ['breakfast', 'dinner', 'snack'].every(s => far.chosen[s as MealSlotName] === planChosen[s as keyof typeof planChosen]))
  const h = far?.heldAround
  const gap = Math.round(sum(far!.chosen).calories - targets.calories)
  check('it says too far, with the real gap', h?.kind === 'too_far' && h.deltaKcal === gap, { h, gap })
  check('the line says how far over, plainly', heldAroundLine(h!) === `Kept your breakfast, dinner and snack as planned: fitting them around your change would take more than a 25% change. The day is ${Math.abs(gap)} kcal over your target.`, heldAroundLine(h!))
  check('the day is honestly off target', far?.withinTolerance === false)
  // THE SAME MISS AS THE HEADER (1 Nov 2026, whole-app test): the held line carries the day's named miss, and says it.
  // Non-null on both sides: null equals null, which proved nothing (the lead's review, 11 Dec 2026).
  check('the held day carries the header\'s own miss', !!h && 'miss' in h && !!h.miss && !!namedMiss(sum(far!.chosen), targets) && JSON.stringify(h.miss) === JSON.stringify(namedMiss(sum(far!.chosen), targets)), h)
  // Since 11 Dec 2026 the one non-calorie miss the grade names is protein under its floor (never carbs or fat).
  const proteinOnly = heldAroundLine({ kind: 'kept', slots: ['dinner'], deltaKcal: -40, miss: { macro: 'protein', delta: -24 } })
  check('...and a day off on protein alone says protein, never the calorie gap', /24 g under your protein target/.test(proteinOnly ?? '') && !/kcal/.test(proteinOnly ?? ''), proteinOnly)
  // A SWAP THE GRADE CALLS GREEN IS HELD AS PLANNED AND SAYS NOTHING (11 Dec 2026): the same test the eaten-around
  // resize uses, so the header's "on target" and the line under the meals cannot disagree.
  const green = holdAroundPins({ planned, fixed: { lunch: smallPasta }, targets })
  check('a swap 6% over: the others keep their planned sizes, nothing is said', green?.heldAround?.kind === 'none' && heldAroundLine(green.heldAround) === null && ['breakfast', 'dinner', 'snack'].every(s => green.chosen[s as MealSlotName] === planChosen[s as keyof typeof planChosen]), green?.heldAround)
  check('...and that day is past the planner\'s own 5% (so the grade, not the planner, kept it quiet)', !!green && !dayVerdict(green.totals, targets).onTarget, green?.totals)
  // UPWARD TOO: a small swap that would need the others more than 25% BIGGER.
  // Scaling up is never refused by the portion scaler, so only the band stops it.
  const tinyLunch = opt('lunch', 'Rice cakes', [{ name: 'rice cakes', quantity: 20, unit: 'g' }])
  const up = holdAroundPins({ planned, fixed: { lunch: tinyLunch }, targets })
  check('the tiny swap needs more than +25% (sanity check on the next one)', (targets.calories - tinyLunch.macros.calories) / (targets.calories - chickenRice.macros.calories) > AROUND_EATEN_MAX, tinyLunch.macros.calories)
  check('...so the others are left as planned and the gap said, never grown past 25%',
    up?.heldAround?.kind === 'too_far' && ['breakfast', 'dinner', 'snack'].every(s => up.chosen[s as MealSlotName] === planChosen[s as keyof typeof planChosen]), up?.heldAround)
  // ALL OR NONE: a held dish the food table cannot cost is never half-sized.
  const mystery = { ...yoghurt, name: 'Mystery pot', ingredients: [...yoghurt.ingredients, { name: 'zorblax paste', quantity: 30, unit: 'g' }] }
  const half = holdAroundPins({ planned: { ...planned, chosen: { ...planChosen, snack: mystery }, alternatives: { ...planned.alternatives, snack: [mystery] } }, fixed: { lunch: tunaPasta }, targets })
  check('an un-costable held dish: nothing is re-sized, the gap is said',
    half?.heldAround?.kind === 'too_far' && half.chosen.breakfast === porridge && half.chosen.dinner === salmon && half.chosen.snack === mystery, half?.heldAround)
}

console.log('\n4. Undo keeps the planned sizes')
{
  const kept = holdAroundPins({ planned, fixed: { lunch: tunaPasta }, targets, keepSizes: true })
  check('every held dish is the plan\'s own, unsized', !!kept && ['breakfast', 'dinner', 'snack'].every(s => kept.chosen[s as MealSlotName] === planChosen[s as keyof typeof planChosen]))
  check('it says kept, with the gap', kept?.heldAround?.kind === 'kept' && kept.heldAround.deltaKcal === Math.round(sum(kept.chosen).calories - targets.calories), kept?.heldAround)
  check('...and the line offers the way back', /^Kept your breakfast, dinner and snack as planned after your change\. The day is \d+ kcal (over|under) your target\.$/.test(heldAroundLine(kept!.heldAround!) ?? ''), heldAroundLine(kept!.heldAround!))
}

console.log('\n5. Nothing to say when the swap already fits')
{
  const same = holdAroundPins({ planned, fixed: { lunch: chickenRice }, targets })
  check('a swap that lands the day as it is changes no size', !!same && same.heldAround?.kind === 'none' && ['breakfast', 'dinner', 'snack'].every(s => same.chosen[s as MealSlotName] === planChosen[s as keyof typeof planChosen]))
  check('...and says nothing', heldAroundLine(same!.heldAround!) === null)
}

console.log('\n6. One dish, once a day')
{
  const salmonLunch = { ...salmon, slot: 'lunch' as MealSlotName }
  check('a swap to the dish another meal already holds is handed back to the search', holdAroundPins({ planned, fixed: { lunch: salmonLunch }, targets }) === null)
  check('a day with nothing left to hold is handed back too', holdAroundPins({ planned, fixed: { ...planChosen, lunch: tunaPasta }, targets }) === null)
}

console.log('\n7. In the app\'s own day: plan dishes hold, her own re-plans')
{
  // Seven real-food dishes a slot, the shape the tab serves, seeded.
  const rnd = mulberry32(4242)
  const t: MacroTargets = { calories: 2300, protein: 160, carbs: 250, fat: 75 }
  const pools: Partial<Record<MealSlotName, PoolOption[]>> = {}
  for (const [slot, b] of Object.entries(computeSlotBudgets(t, 3, true)) as [MealSlotName, MacroTargets][]) {
    pools[slot] = Array.from({ length: 7 }, (_, i) => makeDish(rnd, slot, i, b)).filter((o): o is PoolOption => o !== null)
  }
  const shape = { mealsPerDay: 3, includeSnacks: true, batchCooking: false }
  const rot = buildRotation(pools, t, [], shape)
  const dates = Array.from({ length: ROTATION_DAYS }, (_, i) => new Date(Date.UTC(2026, 9, 12 + i)).toISOString().slice(0, 10))
  let held = 0, kept = 0, replanned = 0, compared = 0, copyHeld = 0, ownCopyReplanned = 0
  const wrong: string[] = []
  for (const date of dates) {
    const before = assembleRotationDay(rot, date, pools, t, [], {})
    const other = (pools.lunch ?? []).find(o => o.name !== before.chosen.lunch?.name)!
    const after = assembleRotationDay(rot, date, pools, t, [], { lunch: other })
    compared++
    const others = SLOTS.filter(s => s !== 'lunch' && before.chosen[s])
    if (after.heldAround) held++
    if (after.heldAround && !others.every(s => after.chosen[s]?.name === before.chosen[s]?.name)) wrong.push(`${date}: ${others.map(s => `${before.chosen[s]?.name}->${after.chosen[s]?.name}`).join(', ')}`)
    if (others.every(s => after.chosen[s]?.name === before.chosen[s]?.name)) kept++
    // HER OWN meal, the same food: tagged as asked for by name.
    const mine = { ...other, name: `${other.name} (mine)`, tags: ['user-requested'] }
    const own = assembleRotationDay(rot, date, { ...pools, lunch: [...(pools.lunch ?? []), mine] }, t, [], { lunch: mine })
    if (!own.heldAround) replanned++
    // A PLAN DISH RESIZED TO THIS MEAL by a swap or a move ("X (as lunch)"), saved as her request only so a
    // regenerate keeps it: still the plan's own, so the day holds (18 Oct 2026, H36; the card's trial always did).
    const copy = { ...other, name: `${other.name} (as lunch)`, tags: ['user-requested'] }
    const viaCopy = assembleRotationDay(rot, date, { ...pools, lunch: [...(pools.lunch ?? []), copy] }, t, [], { lunch: copy })
    if (viaCopy.heldAround) copyHeld++
    // ...but a resized copy of HER OWN dish is still hers, and re-plans.
    const ownCopy = { ...mine, name: `${mine.name} (as lunch)` }
    const viaOwnCopy = assembleRotationDay(rot, date, { ...pools, lunch: [...(pools.lunch ?? []), mine, ownCopy] }, t, [], { lunch: ownCopy })
    if (!viaOwnCopy.heldAround) ownCopyReplanned++
  }
  check(`all ${ROTATION_DAYS} days were tried`, compared === ROTATION_DAYS, compared)
  check('a swap to one of the plan\'s own dishes holds the day on every date', held === ROTATION_DAYS, held)
  check('...and every other meal keeps its dish, on every date', wrong.length === 0 && kept === ROTATION_DAYS, wrong)
  check('a meal of her own (asked for by name) re-plans the day instead, every time — her 1 Sep rule', replanned === ROTATION_DAYS, replanned)
  check('a plan dish resized to this meal by a swap ("X (as lunch)", saved as her request) still holds the day, every time', copyHeld === ROTATION_DAYS, copyHeld)
  check('...while a resized copy of her own dish re-plans it, every time', ownCopyReplanned === ROTATION_DAYS, ownCopyReplanned)

  // UNDO REACHES EVERY SURFACE THAT SERVES A DAY: serveDates is the one
  // function the tab, its trials and the shopping list call.
  // FOUND, NOT WRITTEN IN (11 Dec 2026): since the hold waits for the grade (past 10%), the date and lunch whose swap
  // re-sizes are searched for; the check below still needs one to exist.
  // Every lunch in this pool is sized to the lunch's share, so swapping one for another keeps the day green and is held
  // quietly; the Undo case needs a plan lunch that is a good deal bigger (1.4x the share, a plan dish, INPUT only).
  const lunchBudget = (computeSlotBudgets(t, 3, true) as Record<MealSlotName, MacroTargets>).lunch
  const scaledBudget = { calories: lunchBudget.calories * 1.4, protein: lunchBudget.protein * 1.4, carbs: lunchBudget.carbs * 1.4, fat: lunchBudget.fat * 1.4 }
  const bigLunches = Array.from({ length: 12 }, (_, i) => makeDish(mulberry32(777 + i), 'lunch', 90 + i, scaledBudget)).filter((o): o is PoolOption => o !== null)
  const undoPools = { ...pools, lunch: [...(pools.lunch ?? []), ...bigLunches] }
  let date = dates[2]
  let pins: Record<string, Partial<Record<MealSlotName, PoolOption>>> = {}
  let normal = serveDates({ dates, pools: undoPools, targets: t, shape, pinsByDate: pins })
  search: for (const dt of dates) for (const big of bigLunches) {
    const p = { [dt]: { lunch: big } }
    const n = serveDates({ dates, pools: undoPools, targets: t, shape, pinsByDate: p })
    if (n.find(x => x.date === dt)?.day.heldAround?.kind === 'resized') { date = dt; pins = p; normal = n; break search }
  }
  const undone = serveDates({ dates, pools: undoPools, targets: t, shape, pinsByDate: pins, keepHeldSizes: [date] })
  const d = (s: typeof normal) => s.find(x => x.date === date)!.day
  check('served with Undo for that date, the day is held at its planned sizes and says so',
    d(undone).heldAround?.kind === 'kept' || (d(normal).heldAround?.kind === 'none' && d(undone).heldAround?.kind === 'none'), [d(normal).heldAround, d(undone).heldAround])
  check('...the fixture is under pressure: without Undo this day was re-sized', d(normal).heldAround?.kind === 'resized', d(normal).heldAround)
  check('...and no other date moves', dates.filter(x => x !== date).every(x => JSON.stringify(normal.find(s => s.date === x)!.day.chosen) === JSON.stringify(undone.find(s => s.date === x)!.day.chosen)))
  check('the rotation index used is the one the tab uses (sanity)', rotationIndexFor(date) >= 0)

  // A LEFTOVER LUNCH IS LAST NIGHT'S DINNER: a swapped dinner leaves it be.
  const shapeOn = { mealsPerDay: 3, includeSnacks: true, batchCooking: true }
  const rotOn = buildRotation(pools, t, [], shapeOn)
  const withLeftover = dates.filter(x => rotOn.leftoverFor(rotationIndexFor(x)).lunch !== undefined)
  check('the sanity check: batch cooking plans a leftover lunch on some days', withLeftover.length > 0, withLeftover.length)
  let leftoverKept = 0
  for (const x of withLeftover) {
    const b = assembleRotationDay(rotOn, x, pools, t, [], {})
    if (b.chosen.lunch?.leftoverFrom !== 'dinner') continue
    const otherDinner = (pools.dinner ?? []).find(o => o.name !== b.chosen.dinner?.name && o.name !== b.chosen.lunch?.name)!
    const a = assembleRotationDay(rotOn, x, pools, t, [], { dinner: otherDinner })
    if (a.heldAround && a.chosen.lunch === b.chosen.lunch) leftoverKept++
  }
  check('a swapped dinner keeps last night\'s leftover as lunch, exactly, on every such day', leftoverKept > 0 && leftoverKept === withLeftover.filter(x => assembleRotationDay(rotOn, x, pools, t, [], {}).chosen.lunch?.leftoverFrom === 'dinner').length, leftoverKept)
}

console.log('\n7b. EVERY plan-dish swap of a week keeps every other meal\'s dish (11 Dec 2026, the lead\'s sweep: verify:first-day)')
{
  // The sign-up day's breakfast swap re-picked lunch: a day whose lunch is RE-MADE (cooked fresh on the sign-up day,
  // or the leftover of a dinner other than the one planned) took its lunch from the day searched WITH the new pin.
  // Section 7 tried one lunch swap a date on ordinary days and could not see it. This tries every slot, every other
  // dish of the plan's own in that slot's pool, every date, on ordinary days AND on re-made-lunch days, and asks the
  // property: no other slot's dish changes. The only swaps left out are ones the hold must hand back (the pinned dish
  // is already on the day in another slot: one dish, once a day), and they are counted.
  const rnd = mulberry32(4242)
  const t: MacroTargets = { calories: 2300, protein: 160, carbs: 250, fat: 75 }
  const pools: Partial<Record<MealSlotName, PoolOption[]>> = {}
  for (const [slot, b] of Object.entries(computeSlotBudgets(t, 3, true)) as [MealSlotName, MacroTargets][]) {
    pools[slot] = Array.from({ length: 7 }, (_, i) => makeDish(rnd, slot, i, b)).filter((o): o is PoolOption => o !== null)
  }
  const every = (Object.values(pools) as PoolOption[][]).flat()
  const dates = Array.from({ length: ROTATION_DAYS }, (_, i) => new Date(Date.UTC(2026, 9, 12 + i)).toISOString().slice(0, 10))
  let tried = 0, triedRemade = 0, skippedDup = 0, leftoversBack = 0
  const moved: string[] = [], lost: string[] = []
  for (const batchCooking of [false, true]) {
    const shape = { mealsPerDay: 3, includeSnacks: true, batchCooking }
    const rot = buildRotation(pools, t, [], shape)
    for (const date of dates) {
      const plannedLeftover = rot.leftoverFor(rotationIndexFor(date)).lunch
      // Ordinary; the sign-up day (no dinner last night: lunch cooked fresh); last night's dinner a different dish.
      const otherDinner = (pools.dinner ?? []).find(o => o.name !== plannedLeftover?.name)
      const cases: { label: string; opts: { previousDinner?: PoolOption | null }; remade: boolean }[] = [
        { label: 'ordinary', opts: {}, remade: false },
        ...(plannedLeftover ? [
          { label: 'sign-up day', opts: { previousDinner: null }, remade: true },
          { label: 'after a swapped dinner', opts: { previousDinner: otherDinner ?? null }, remade: true },
        ] : []),
      ]
      for (const c of cases) {
        const before = assembleRotationDay(rot, date, pools, t, [], {}, c.opts)
        const slots = SLOTS.filter(s => before.chosen[s])
        for (const s of slots) {
          for (const o of pools[s] ?? []) {
            if (o.name === before.chosen[s]!.name) continue
            if (slots.some(x => x !== s && sameDishIn(every, o.name, before.chosen[x]!.name))) { skippedDup++; continue }
            const after = assembleRotationDay(rot, date, pools, t, [], { [s]: o }, c.opts)
            tried++
            if (c.remade) triedRemade++
            // The swapped slot serves the dish he picked (a re-sized copy of it counts): a check on the other slots
            // alone passes a day that quietly ignored the swap.
            if (!after.chosen[s] || !sameDishIn(every, after.chosen[s]!.name, o.name)) lost.push(`${c.label} ${date} ${s} -> ${o.name}: served ${after.chosen[s]?.name}`)
            // THE ONE ALLOWED CHANGE, his 28 Sep "cook once, eat twice": last night's leftovers gave way to tonight's
            // dinner of the same dish, and a dinner swap takes that dish away, so the leftovers come back as lunch. Only
            // the real leftovers of the dinner he actually ate last night, and only on a dinner swap; counted.
            const leftoverBack = (x: MealSlotName) => s === 'dinner' && x === 'lunch' && after.chosen.lunch?.leftoverFrom === 'dinner'
              && before.chosen.lunch?.leftoverFrom !== 'dinner' && !!c.opts.previousDinner && sameDishIn(every, after.chosen.lunch.name, c.opts.previousDinner.name)
            for (const x of slots) if (x !== s && after.chosen[x]?.name !== before.chosen[x]!.name && leftoverBack(x)) leftoversBack++
            const changed = slots.filter(x => x !== s && after.chosen[x]?.name !== before.chosen[x]!.name && !leftoverBack(x))
            if (changed.length) moved.push(`${c.label} ${date} (batch ${batchCooking}) ${s} -> ${o.name}: ${changed.map(x => `${x} ${before.chosen[x]!.name} -> ${after.chosen[x]?.name}`).join('; ')}`)
          }
        }
      }
    }
  }
  check('the sweep tried many swaps, on ordinary days', tried - triedRemade >= 200, { tried, triedRemade })
  check('...and on days whose lunch is re-made (the sign-up day, after a swapped dinner): the case that broke', triedRemade >= 100, triedRemade)
  check('every swap serves the dish he picked, in its slot', lost.length === 0, { count: lost.length, first: lost.slice(0, 4) })
  check('no plan-dish swap, on any date, in any slot, changes another meal\'s dish', moved.length === 0, { count: moved.length, first: moved.slice(0, 4) })
  console.log(`    (${tried} swaps tried, ${triedRemade} on re-made-lunch days, ${skippedDup} left out as one dish twice in a day, ${leftoversBack} brought last night's leftovers back)`)
}

console.log('\n8. Today\'s fit around what was eaten counts from the dish as planned')
{
  // A dish the swap already made 20% bigger can grow at most ~4% more today.
  const big = { ...salmon, heldBy: 1.2 }
  // Lunch eaten 50 kcal light: dinner must grow about 10%, so 1.2 x 1.1 is past 1.25.
  const shown = dayAsShown({ slots: ['lunch', 'dinner'], chosen: { lunch: chickenRice, dinner: big }, eatenBySlot: { lunch: { kcal: chickenRice.macros.calories - 50, protein: 20, carbs: 20, fat: 5 } }, targets: { calories: chickenRice.macros.calories + big.macros.calories, protein: 999, carbs: 999, fat: 999 } })
  check('a re-size that would take a held dish past 25% of its plan is refused', shown.aroundEaten.kind === 'too_far', shown.aroundEaten)
  const plain = dayAsShown({ slots: ['lunch', 'dinner'], chosen: { lunch: chickenRice, dinner: salmon }, eatenBySlot: { lunch: { kcal: chickenRice.macros.calories - 50, protein: 20, carbs: 20, fat: 5 } }, targets: { calories: chickenRice.macros.calories + salmon.macros.calories, protein: 999, carbs: 999, fat: 999 } })
  check('...while the same move on an unheld dish is allowed (sanity check on the one above)', plain.aroundEaten.kind !== 'too_far', plain.aroundEaten)
}

console.log('\n9. The wiring')
{
  const rotation = code('src/lib/meal-rotation.ts')
  check('the day function holds only when no pin is her own (section 7 holds which pins are)', /!live\.some\(\(\[, o\]\) => isHerOwnDish\(o, pools\)\)/.test(rotation) && /holdAroundPins\(\{ planned: plannedDay, fixed, targets, keepSizes: opts\.keepHeldSizes \}\)/.test(rotation))
  check('...and serveDates passes each date\'s Undo through', /keepHeldSizes: kept\.has\(date\)/.test(rotation))
  const grocery = code('src/lib/grocery-store.ts')
  // Four callers since 20 Oct 2026 (M62's refreshGroceryDays beside generate, add and remove).
  check('the shopping list serves the same Undo dates as the screen', (grocery.match(/readKeptHeldSizes\(input\.profileId\)/g) ?? []).length === 4 && /serveDates\(\{[^}]*keepHeldSizes(?:, targetsFor)? \}\)/.test(grocery))
  const hook = code('src/hooks/useMealDays.ts')
  check('the days hook serves its week with the Undo dates, and hands out the switch', /keepHeldSizes: keptHeldSizes \}\)/.test(hook) && /setKeptHeldSizes\(writeKeptHeldSize\(profileId, date, keep\)\)/.test(hook) && /\n\s+keepHeldSizes,\n/.test(hook))
  const mealPlan = code('src/components/MealPlan.tsx')
  check('the meal screen says the line and its Undo calls the switch for THIS date',
    /data-testid="held-around"/.test(mealPlan) && /data-testid="held-around-undo" onClick=\{\(\) => onKeepHeldSizes\(date, true\)\}/.test(mealPlan) && /data-testid="held-around-refit" onClick=\{\(\) => onKeepHeldSizes\(date, false\)\}/.test(mealPlan))
  const app = code('src/App.tsx')
  check('App hands today\'s held state and the switch to the screen', /heldAround=\{mealDays\.today\?\.day\.heldAround\}/.test(app) && /onKeepHeldSizes=\{mealDays\.keepHeldSizes\}/.test(app))
}

console.log('\nNothing said when nothing moved (QA walk, 10 Nov 2026)')
check('every meal rounding to the same size says nothing (no "the same size, the same size" line, no Undo)',
  heldAroundLine({ kind: 'resized', factor: 1.002, slots: ['breakfast', 'lunch'], deltaKcal: 2, sizes: [{ slot: 'breakfast', fromKcal: 500, toKcal: 501 }, { slot: 'lunch', fromKcal: 700, toKcal: 702 }] }) === null)
check('...and a factor that rounds to 0% says nothing either', heldAroundLine({ kind: 'resized', factor: 1.003, slots: ['dinner'], deltaKcal: 2 }) === null)
check('...while one meal that really moved is still said, beside the one that did not', heldAroundLine({ kind: 'resized', factor: 0.9, slots: ['breakfast', 'lunch'], deltaKcal: -60, sizes: [{ slot: 'breakfast', fromKcal: 500, toKcal: 450 }, { slot: 'lunch', fromKcal: 700, toKcal: 701 }] }) === 'To fit around your change, your breakfast is 10% smaller and your lunch is the same size. Same dishes.')

console.log('\n"Your change", always (his ruling 10 Nov 2026): the same line follows an edit, where nothing was swapped')
{
  const every = [
    heldAroundLine({ kind: 'kept', slots: ['lunch'], deltaKcal: 120 }),
    heldAroundLine({ kind: 'too_far', slots: ['lunch', 'dinner'], deltaKcal: -300 }),
    heldAroundLine({ kind: 'resized', factor: 0.9, slots: ['dinner'], deltaKcal: -60 }),
    heldAroundLine({ kind: 'resized', factor: 0.9, slots: ['breakfast', 'lunch'], deltaKcal: -60, sizes: [{ slot: 'breakfast', fromKcal: 500, toKcal: 450 }, { slot: 'lunch', fromKcal: 700, toKcal: 630 }] }),
  ]
  check('all four sentences exist', every.every(l => typeof l === 'string' && l.length > 20), every)
  check('...each says "your change"', every.every(l => /\byour change\b/.test(l ?? '')), every)
  check('...and none says "swap" (it was "your swap" after an edit to an eaten meal)', every.every(l => !/swap/i.test(l ?? '')), every)
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} hold-around-pins check(s) FAILED`); process.exit(1) }
console.log('All hold-around-pins checks passed.')
