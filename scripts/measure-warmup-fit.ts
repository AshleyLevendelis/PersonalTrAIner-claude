// ---------------------------------------------------------------------------
// HOW MANY TRAINING DAYS OPEN WITH A WARM-UP DRILL THAT DOES NOT SUIT THE DAY (4 Dec 2026, his Upper Pull & Core day
// in week 3: "Ankle Alphabet · 3 × 30-45s" as its only warm-up, with no injury). Every 8th grid profile, seeded, every
// week of the plan (the leak was in the block rotation, so week 1 alone cannot see it).
//
// A drill in the warm-up slot is OFF THE DAY when its primer_pattern_affinity shares no pattern with the day's own
// lifts, or it has none (an injury drill). A drill indicated for one of the profile's flagged joints is the injury
// rehab slot (a separate route, his ruling): counted apart, and fingerprinted so before and after can be compared.
// ---------------------------------------------------------------------------
import { createHash } from 'crypto'
import { generateMesocycle, setRandomSource, resetRandomSource, getFlaggedJoints } from '../src/lib/exercise-plan'
import { getExerciseEntry, isIndicatedFor } from '../src/lib/exercise-db'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'

const quiet = <T,>(fn: () => T): T => {
  const d = console.debug, w = console.warn, l = console.log
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}
  try { return fn() } finally { console.debug = d; console.warn = w; console.log = l }
}
let plans = 0, days = 0, offDay = 0, offDayUninjured = 0, rehabSlots = 0
const offExamples = new Map<string, number>()
const rehabPrint = createHash('sha1')
const combos = generateAllCombinations().filter((_, i) => i % 8 === 0)
for (const c of combos) {
  const profile = buildProfile(c)
  const plan = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(profile) } finally { resetRandomSource() } })
  plans++
  const joints = getFlaggedJoints(profile.injuries ?? [])
  for (const w of plan) for (const d of w.days) {
    const entries = d.exercises.map(e => ({ e, en: getExerciseEntry(e.name) }))
    const dayPatterns = new Set(entries.filter(x => x.en && x.en.mechanics_tier !== 'primer').map(x => x.en!.movement_pattern))
    if (dayPatterns.size === 0) continue
    days++
    let off = false
    for (const { e, en } of entries) {
      if (!en || en.mechanics_tier !== 'primer') continue
      if (isIndicatedFor(en, joints)) { rehabSlots++; rehabPrint.update(`${comboKey(c)}|${w.week_number}|${d.day}|${e.name};`); continue }
      const fits = (en.primer_pattern_affinity ?? []).some(p => dayPatterns.has(p))
      if (!fits) { off = true; const k = `${e.name} on ${d.focus}`; offExamples.set(k, (offExamples.get(k) ?? 0) + 1) }
    }
    if (off) { offDay++; if (joints.size === 0) offDayUninjured++ }
  }
}
console.log(`${plans} plans, ${days} training days (every week)`)
console.log(`days with a warm-up drill that does not suit the day: ${offDay} (${(100 * offDay / days).toFixed(2)}%), ${offDayUninjured} of them with no injury`)
console.log(`injury rehab slots (a drill indicated for a flagged joint): ${rehabSlots}, fingerprint ${rehabPrint.digest('hex').slice(0, 12)}`)
for (const [k, n] of [...offExamples].sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`  ${n} x ${k}`)
