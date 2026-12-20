// How many generated weeks carry a progression note that the week's own main-lift weights contradict (P1, 20 Dec 2026).
// "Load goes up" with no main lift heavier than the week before is a false claim; "weight holds flat" with a main lift
// heavier is a false claim the other way. Sample: every Nth grid combination (STRIDE, default 37), seeded as test:quality.
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'
import { mainLiftWeekChange } from '../src/lib/week-progress-truth'
const STRIDE = Number(process.env.STRIDE ?? 37)
const combos = generateAllCombinations().filter((_, i) => i % STRIDE === 0)
const log = console.log, warn = console.warn
let plans = 0, weeks = 0, loadClaims = 0, falseLoad = 0, plansFalseLoad = 0, holdClaims = 0, falseHold = 0
for (const c of combos) {
  console.log = () => {}; console.warn = () => {}
  let m
  try { setRandomSource(seededRngFromKey(comboKey(c))); m = generateMesocycle(buildProfile(c)) } finally { resetRandomSource(); console.log = log; console.warn = warn }
  plans++
  let any = false
  for (let i = 1; i < m.length; i++) {
    weeks++
    const note = m[i].coach_note ?? ''
    const ch = mainLiftWeekChange(m[i - 1], m[i])
    if (/Load goes up/.test(note)) { loadClaims++; if (ch !== 'up') { falseLoad++; any = true } }
    if (/Weight (still )?holds flat/.test(note)) { holdClaims++; if (ch === 'up') falseHold++ }
  }
  if (any) plansFalseLoad++
}
log(`plans ${plans} (every ${STRIDE}th of the grid), weeks after week 1: ${weeks}`)
log(`"Load goes up" weeks: ${loadClaims}; false (no main lift heavier than the week before): ${falseLoad}; plans with one: ${plansFalseLoad} of ${plans}`)
log(`"Weight holds flat" weeks: ${holdClaims}; false (a main lift heavier): ${falseHold}`)
