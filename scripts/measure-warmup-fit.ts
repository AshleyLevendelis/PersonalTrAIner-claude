// ---------------------------------------------------------------------------
// HOW MANY TRAINING DAYS OPEN WITH A WARM-UP DRILL THAT DOES NOT SUIT THE DAY (4 Dec 2026, his Upper Pull & Core day
// in week 3: "Ankle Alphabet · 3 × 30-45s" as its only warm-up, with no injury). Every 8th grid profile, seeded, every
// week of the plan (the leak was in the block rotation, so week 1 alone cannot see it).
//
// A drill in the warm-up slot is OFF THE DAY when its primer_pattern_affinity shares no pattern with the day's own
// lifts, or it has none (an injury drill). A whole-body pulse raiser (affinity 'cardio') is general prep, counted apart. A drill indicated for one of the profile's flagged joints is the injury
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
let doubled = 0
const planPrint = createHash('sha1')
let plans = 0, days = 0, primerless = 0, offDay = 0, offDayUninjured = 0, rehabSlots = 0, injuredDays = 0, rehabCovered = 0, generalDays = 0, injuryDrillDays = 0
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
    let off = false, general = false, injuryDrill = false
    // A DAY WITH NO WARM-UP DRILL AT ALL (the lead's review): a fit-only rule must not buy fewer wrong drills with more
    // days that have none.
    if (!entries.some(x => x.en?.mechanics_tier === 'primer')) primerless++
    // THE INJURY ROUTE (his ruling, not touched here): every session of someone with a flagged joint carries a drill
    // indicated for it, a knee's on leg days only. Counted as covered days, whichever slot holds the drill.
    planPrint.update(`${comboKey(c)}|${w.week_number}|${d.day}|${d.exercises.map(e => `${e.name}:${e.sets}:${e.reps}:${e.suggested_load_kg ?? ''}`).join(',')};`)
    // TWO DRILLS DOING ONE JOB (the lead's re-review, SHOULD 7): a day carrying two drills for the same flagged joint.
    if ([...joints].some(j => entries.filter(x => x.en?.mechanics_tier === 'primer' && isIndicatedFor(x.en, new Set([j]))).length >= 2)) doubled++
    if (joints.size > 0) {
      injuredDays++
      if (entries.some(x => x.en && isIndicatedFor(x.en, joints))) rehabCovered++
    }
    for (const { e, en } of entries) {
      if (!en || en.mechanics_tier !== 'primer') continue
      if (isIndicatedFor(en, joints)) { rehabSlots++; rehabPrint.update(`${comboKey(c)}|${w.week_number}|${d.day}|${e.name};`); continue }
      const aff = en.primer_pattern_affinity ?? []
      const fits = aff.some(p => dayPatterns.has(p))
      // A whole-body pulse raiser (affinity 'cardio': step touches, marches, swings) is general prep for any day.
      if (!fits && aff.includes('cardio')) { general = true; continue }
      if (aff.length === 0) injuryDrill = true
      if (!fits) { off = true; const k = `${e.name} on ${d.focus}`; offExamples.set(k, (offExamples.get(k) ?? 0) + 1) }
    }
    if (off) { offDay++; if (joints.size === 0) offDayUninjured++ }
    if (general) generalDays++
    if (injuryDrill) injuryDrillDays++
  }
}
console.log(`${plans} plans, ${days} training days (every week)`)
console.log(`days with a warm-up drill that does not suit the day: ${offDay} (${(100 * offDay / days).toFixed(2)}%), ${offDayUninjured} of them with no injury`)
console.log(`  of which an injury drill (no warm-up pattern at all, e.g. Ankle Alphabet) in the ordinary slot: ${injuryDrillDays}`)
console.log(`days with no warm-up drill at all: ${primerless} (${(100 * primerless / days).toFixed(2)}%)`)
console.log(`days on a general pulse-raiser (step touches, marches) that is not specific to the day: ${generalDays}`)
console.log(`injured profiles' days carrying a drill indicated for a flagged joint: ${rehabCovered} of ${injuredDays}`)
console.log(`injury rehab slots (a drill indicated for a flagged joint): ${rehabSlots}, fingerprint ${rehabPrint.digest('hex').slice(0, 12)}`)
console.log(`days with two warm-up drills for the same flagged joint: ${doubled}`)
console.log(`whole-plan fingerprint (names, sets, reps, loads): ${planPrint.digest('hex').slice(0, 12)}`)
for (const [k, n] of [...offExamples].sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`  ${n} x ${k}`)
