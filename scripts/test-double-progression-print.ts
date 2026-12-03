// ---------------------------------------------------------------------------
// test:double-progression-print — A NEVER-LOGGED LIFT HELD AT ITS ESTIMATE STILL PROGRESSES ON THE PAGE (3 Dec 2026,
// B2; the lead's CSCS call). It buys a rep a week; once all three are bought, the weight steps up one increment (10% or
// less) and the reps go back to the week's own range. A carry does the same with its extra metres. frozen_week had
// risen 3,170 -> 4,568 plans once the testing week started at 0.85 of the estimate.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'
import type { MesocycleWeek } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) } }
const q = <T,>(f: () => T) => { const a = [console.log, console.warn, console.debug]; console.log = console.warn = console.debug = () => {}; try { return f() } finally { [console.log, console.warn, console.debug] = a } }
const low = (r: string) => Number(/^(\d+)/.exec(r)?.[1] ?? NaN)

let plans = 0, frozenPlans = 0, steps = 0
const bad: string[] = []
for (const c of generateAllCombinations().filter((_, i) => i % 47 === 0)) {
  const plan: MesocycleWeek[] = q(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(buildProfile(c)) } finally { resetRandomSource() } })
  plans++
  let frozen = false
  const loading = plan.filter(w => !w.is_deload)
  for (let i = 1; i < loading.length; i++) {
    const a = loading[i - 1], b = loading[i]
    for (const d of b.days) {
      const prev = a.days.find(x => x.day === d.day)
      d.exercises.forEach((e, j) => {
        const p = prev?.exercises[j]
        if (!p || p.name !== e.name) return
        if (e.rep_bump === 'stepped') {
          steps++
          const up = (e.suggested_load_kg ?? 0) - (p.suggested_load_kg ?? 0)
          if (!(up > 0) || up > (p.suggested_load_kg ?? 0) * 0.10 + 1e-9 || !(low(e.reps) <= low(p.reps))) bad.push(`${e.name} W${a.week_number}->${b.week_number}: ${p.reps}@${p.suggested_load_kg} -> ${e.reps}@${e.suggested_load_kg}`)
        }
        if (a.block_number === b.block_number && e.tier !== 'tier_0_primer' && e.prescription_type !== 'steady_state'
          && (p.suggested_load_kg ?? null) === (e.suggested_load_kg ?? null) && p.reps === e.reps) frozen = true
      })
    }
  }
  if (frozen) frozenPlans++
}
console.log(`  ${plans} plans, ${steps} stepped weeks, ${frozenPlans} plans with a frozen week`)
check('lifts at their estimate step their weight once the reps are bought (the case binds)', steps >= 20, steps)
check('every step is up, 10% or less, and the reps go back down (never up) with it', bad.length === 0, bad.slice(0, 4))
// MEASURED 3 Dec 2026 on this 1-in-47 sample of 197 plans: 75 with a frozen week before the 0.85 testing week
// (81c28d2), 77 after this change; without it the 0.85 week reads about 96 (the full grid's 3,170 -> 4,568).
check('frozen weeks stay where they were before the 0.85 testing week (80 or fewer of 197 on this sample)', plans === 197 && frozenPlans <= 80, { frozenPlans, plans })

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('A held lift still progresses on the page: reps first, then a step.')
