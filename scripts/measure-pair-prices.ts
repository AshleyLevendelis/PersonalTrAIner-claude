// ---------------------------------------------------------------------------
// WHAT A DUMBBELL PAIR IS PRICED AT, BY CATEGORY AND EXPERIENCE (4 Dec 2026, his shrugs: ~38 kg per hand for 2 x 15-18
// in week 3 on an advanced profile, too heavy). Every 37th grid profile (37 shares no factor with the grid; every 16th was all beginners), seeded, every loading week: the per-hand
// figure of every dumbbell-pair slot in the isolation categories priced from a bar's figure, plus the categories left
// alone, so a before/after run shows exactly which numbers moved.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { categorize, loadingMode } from '../src/lib/load-prescription'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'

const quiet = <T,>(fn: () => T): T => {
  const d = console.debug, w = console.warn, l = console.log
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}
  try { return fn() } finally { console.debug = d; console.warn = w; console.log = l }
}
const buckets = new Map<string, number[]>()
const combos = generateAllCombinations().filter((_, i) => i % 37 === 0)
for (const c of combos) {
  const profile = buildProfile(c)
  const plan = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(profile) } finally { resetRandomSource() } })
  for (const w of plan) {
    if (w.is_deload || w.isCalibrationWeek) continue
    for (const d of w.days) for (const ex of d.exercises) {
      const e = getExerciseEntry(ex.name)
      if (!e || ex.suggested_load_kg == null) continue
      const cat = categorize(e)
      if (!cat || !/^(shrug|isolation_|carry|bench|row|overhead)/.test(cat)) continue
      const key = `${cat.padEnd(20)} ${loadingMode(e).padEnd(16)} ${c.experience}`
      buckets.set(key, [...(buckets.get(key) ?? []), ex.suggested_load_kg])
    }
  }
}
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)] }
console.log(`${combos.length} plans; per-hand or total working weight, loading weeks: median [min-max] (slots)`)
for (const [k, v] of [...buckets].sort()) console.log(`${k.padEnd(52)} ${String(med(v)).padStart(6)} [${Math.min(...v)}-${Math.max(...v)}] (${v.length})`)
