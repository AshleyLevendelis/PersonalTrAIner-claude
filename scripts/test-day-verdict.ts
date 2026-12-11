// ---------------------------------------------------------------------------
// Gate: the Nutrition header and the meal engine give ONE answer to "is this
// day on target?".
//
// 9 Oct 2026, the test log's L20. The header read "ON THE NUMBER" with 179 g
// of protein against a 164 g target, and "MACROS OFF" at 181 g. The header had
// its own rule: calories within 30 kcal AND protein within 10% AND carbs
// within 10%, fat not looked at. The engine that CHOSE the day has a different
// one — calories within 5%, protein from 5% under to 15% over, carbs and fat
// within 25% — so the screen could call a day "macros off" that the engine had
// picked precisely because it was on target, and "on the number" with fat 40%
// out.
//
// WHAT THIS HOLDS:
//   1. the verdict is the engine's: for the day the engine actually serves,
//      the header says "on target" exactly when the engine says so, across a
//      grid of days;
//   2. the bands are the ruling's own, checked against written numbers (a
//      check compared with the constant that drives it can only agree with
//      itself);
//   3. an off-target day NAMES what is off and by how much — "protein 26 g
//      over" — never "macros off";
//   4. the header has no rule of its own left.
//
// One exit, at the bottom. Every check runs every time.
// ---------------------------------------------------------------------------

import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import type { MacroTargets } from '../src/lib/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}

async function main() {
  // Loosely typed: on the tree before the fix the verdict was not exported.
  const mg = await import('../src/lib/meal-generation') as unknown as typeof import('../src/lib/meal-generation') & Record<string, unknown>
  const label = mg.dayVerdictLabel as unknown as ((totals: MacroTargets, targets: MacroTargets) => string) | undefined
  const verdict = mg.dayVerdict as unknown as ((totals: MacroTargets, targets: MacroTargets) => { onTarget: boolean; off: { macro: string; delta: number }[] }) | undefined
  const macroOk = mg.macroOnTarget as unknown as ((macro: string, actual: number, target: number) => boolean) | undefined
  const say = (totals: MacroTargets, targets: MacroTargets) => (label ? label(totals, targets) : '(no label function)')
  const T = (calories: number, protein: number, carbs: number, fat: number): MacroTargets => ({ calories, protein, carbs, fat })

  // Sam's targets, from the test log.
  const SAM = T(1697, 164, 150, 49)

  console.log('\n0. The pieces exist\n')
  check('the engine exports one verdict for a day', typeof verdict === 'function')
  check('...one verdict per macro', typeof macroOk === 'function')
  check('...and the words the header prints for it', typeof label === 'function')

  // REWRITTEN 11 Dec 2026 (Ashley, "yes, go ahead with all six changes", the coaching rulebook's Decision 4): the
  // header speaks the GRADE (meal-day-grade.ts: calories within 10%, protein at its 90% floor, carbs and fat never
  // graded); the engine keeps its own tighter planner aim. The property this gate exists for is unchanged: ONE answer
  // to "is this day on target?" wherever it is said. test:meal-bands holds the grade's edges in full.
  const grade = await import('../src/lib/meal-day-grade')

  console.log('\n1. The two readings from the test log get the same answer, and one gram never flips it\n')
  {
    const words = [179, 180, 181, 230].map(p => say(T(1697, p, 150, 49), SAM))
    check('179 g, 180 g and 181 g of protein against 164 g are all on target (protein is a floor)', words.slice(0, 3).every(w => w === 'on target'), words)
    check('...and 230 g (over 1.4x) is a neutral note, never a miss', words[3] === 'on target · protein high', words[3])
    check('148 g is at the 90% floor, 147 g is under it and says so against the target', say(T(1697, 148, 150, 49), SAM) === 'on target' && say(T(1697, 147, 150, 49), SAM) === 'protein 17 g under', [say(T(1697, 148, 150, 49), SAM), say(T(1697, 147, 150, 49), SAM)])
  }

  console.log('\n2. The header agrees with the grade on every day the engine serves, and every day the PLANNER serves reads on target\n')
  {
    const ratios = [0.7, 0.8, 0.94, 0.96, 1, 1.04, 1.06, 1.09, 1.11, 1.14, 1.24, 1.4]
    let cells = 0, plannerOn = 0, gradeOn = 0, gradeOff = 0, disagree = 0, plannerOnNotGreen = 0
    const examples: unknown[] = []
    for (const targets of [SAM, T(2400, 150, 280, 75), T(3040, 190, 380, 85)]) {
      for (const rc of ratios) for (const rp of ratios) for (const rcarb of [0.7, 0.92, 1, 1.08, 1.3]) for (const rf of [0.7, 0.92, 1, 1.08, 1.3]) {
        const macros = T(Math.round(targets.calories * rc), Math.round(targets.protein * rp), Math.round(targets.carbs * rcarb), Math.round(targets.fat * rf))
        const day = mg.assembleDay({ dinner: [{ slot: 'dinner', name: 'One dish', ingredients: [{ name: 'chicken breast', quantity: 100, unit: 'g' }], macros, tags: [] }] } as never, targets)
        cells++
        const ok = grade.gradeDay(day.totals, targets).ok
        if (day.withinTolerance) plannerOn++
        if (ok) gradeOn++; else gradeOff++
        const headerSaysOn = /^on target/.test(say(day.totals, targets))
        if (headerSaysOn !== ok) { disagree++; if (examples.length < 5) examples.push({ totals: day.totals, targets, grade: ok, header: say(day.totals, targets) }) }
        if (day.withinTolerance && !headerSaysOn) plannerOnNotGreen++
      }
    }
    check(`the grid has both kinds of day in it (sanity check on this check): ${gradeOn} on target, ${gradeOff} off, ${plannerOn} the planner would serve`, cells === 10800 && gradeOn > 300 && gradeOff > 1000 && plannerOn > 300, { cells, gradeOn, gradeOff, plannerOn })
    check('"on target" is on the header exactly when the grade says so, every one of 10,800 days', disagree === 0, { disagree, examples })
    check('...and a day inside the planner\'s own aim always reads on target (the planner is the tighter of the two)', plannerOnNotGreen === 0, plannerOnNotGreen)
  }

  console.log('\n3. The bands are the ruling\'s own (written numbers, not the constants)\n')
  {
    // Against 1,697 kcal / 164 g protein, the rulebook's Decision 4: calories within 10% -> 1,528 to 1,866; protein at
    // least 90% -> 148 g; carbs and fat anything.
    const on = (t: MacroTargets) => /^on target/.test(say(t, SAM))
    check('calories: 1,528 and 1,866 are on target', on(T(1528, 164, 150, 49)) && on(T(1866, 164, 150, 49)))
    check('...1,527 and 1,867 are not', !on(T(1527, 164, 150, 49)) && !on(T(1867, 164, 150, 49)), [say(T(1527, 164, 150, 49), SAM), say(T(1867, 164, 150, 49), SAM)])
    check('carbs and fat are never graded: 50 g of carbs and 90 g of fat on an otherwise right day is on target', on(T(1697, 164, 50, 49)) && on(T(1697, 164, 150, 90)) && on(T(1697, 164, 300, 20)))
    check("Sam's own days of the test log are on target now: fat 38 g against 49 g, and protein 186 g against 162 g", on(T(1697, 164, 150, 38)) && on(T(1700, 186, 150, 49)), [say(T(1697, 164, 150, 38), SAM)])
    check('no calorie target at all: nothing to be off', say(T(900, 80, 90, 30), T(0, 0, 0, 0)) === 'on target')
  }

  console.log('\n4. An off day names calories or protein, and by how much; never carbs or fat\n')
  {
    check('calories 200 over (12%): "200 kcal over", with its unit (10 Nov 2026)', say(T(1897, 164, 150, 49), SAM) === '200 kcal over', say(T(1897, 164, 150, 49), SAM))
    check('a miss of a thousand or more is written with its comma: "1,062 kcal under" (the Nutrition walk, 18 Nov 2026)', say(T(635, 164, 150, 49), SAM) === '1,062 kcal under', say(T(635, 164, 150, 49), SAM))
    check('calories 120 over (7%) is on target now', say(T(1817, 164, 150, 49), SAM) === 'on target', say(T(1817, 164, 150, 49), SAM))
    check('protein 31 g under: "protein 31 g under"', say(T(1697, 133, 150, 49), SAM) === 'protein 31 g under', say(T(1697, 133, 150, 49), SAM))
    check('calories AND protein off: the calories are named', say(T(1900, 120, 150, 49), SAM) === '203 kcal over', say(T(1900, 120, 150, 49), SAM))
    check('carbs 50 g under, fat 20 g over: never named', ![T(1697, 164, 100, 49), T(1697, 164, 150, 69), T(1697, 164, 105, 62)].some(t => /carbs|fat/.test(say(t, SAM))))
    check('"macros off" is never said', ![T(1697, 190, 150, 49), T(1697, 164, 100, 49), T(1697, 205, 150, 62), T(1900, 200, 150, 49)].some(t => /macros off/i.test(say(t, SAM))))
    // The PLANNER's own verdict (what the engine serves) still lists every macro outside its aim, worst first: protein
    // 25% over is 5 points past its 1.20; fat 35% over is 10 points past its 25%.
    const v = verdict ? verdict(T(1697, 205, 150, 66), SAM) : null
    check('the planner\'s verdict lists every macro outside its aim, worst first, with its signed difference', !!v && v.onTarget === false && v.off.map(o => o.macro).join() === 'fat,protein' && v.off[0].delta === 17 && v.off[1].delta === 41, v)
    const vOn = verdict ? verdict(T(1697, 190, 170, 55), SAM) : null
    check('...and nothing when the day is inside it (protein 1.16x, carbs and fat 13% over)', !!vOn && vOn.onTarget === true && vOn.off.length === 0, vOn)
  }

  console.log('\n5. The header has no rule of its own\n')
  {
    const ui = strip(readFileSync(join(ROOT, 'src/components/MealPlan.tsx'), 'utf8'))
    const hero = ui.slice(ui.indexOf('function TotalsHero('), ui.indexOf('function formatIngredient('))
    check('the header component was found (sanity check on this check)', hero.length > 400, hero.length)
    check('it prints the grade\'s label', /dayVerdictLabel\(totals, targets\)/.test(hero) || /dayLineFor\(chosen, totals, targets, eaten\)/.test(hero))
    check('...and lights protein at the grade\'s floor', /proteinMet\(totals\.protein, targets\.protein\)/.test(hero))
    check('no percentage, no 30 kcal, no "macros off" of its own', !/0\.1\b|< 30\b|macros off|on the number|withinTolerance/.test(hero), hero.match(/0\.1\b|< 30\b|macros off|on the number|withinTolerance/)?.[0])
    const engine = strip(readFileSync(join(ROOT, 'src/lib/meal-generation.ts'), 'utf8'))
    const dwt = engine.slice(engine.indexOf('function dayWithinTolerance('), engine.indexOf('function dayWithinTolerance(') + 600)
    check('the engine\'s own day check is built from the same per-macro verdict', (dwt.match(/macroOnTarget\(/g) ?? []).length === 4, (dwt.match(/macroOnTarget\(/g) ?? []).length)
    check('the engine\'s label and named miss are the grade\'s, called', /return dayGradeLabel\(totals, targets\)/.test(engine) && /return gradeMiss\(totals, targets\)/.test(engine))
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} check(s) failed\n`); process.exit(1) }
  console.log('One answer to "is this day on target?", on the screen and in the engine.\n')
}

main().catch(err => { console.error(err); process.exit(1) })
