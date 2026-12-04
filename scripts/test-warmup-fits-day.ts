// ---------------------------------------------------------------------------
// A DAY'S WARM-UP DRILL SUITS THE DAY (4 Dec 2026, his Upper Pull & Core day in week 3 opened with "Ankle Alphabet ·
// 3 × 30-45s", and he has no injury). Three routes reached it: the ordinary slot's affinity-else-ANY fallback, the
// block rotation within the 'conditioning' group (Band Pull-Aparts beside ankle, wrist and hip drills), and the swap
// list (every drill's pattern is 'activation', so it tied and won by catalogue order). CSCS (the lead's): only drills
// that suit the day's patterns, a whole-body pulse raiser as general prep, never an injury drill; the injury rehab
// slot (a real flagged joint) is a separate route and unchanged.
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

const { getExerciseEntry, warmupSuitsDay, REHAB_ONLY, isIndicatedFor } = await import('../src/lib/exercise-db')
const { getConstrainedPool, generateMesocycle, setRandomSource, resetRandomSource, getFlaggedJoints } = await import('../src/lib/exercise-plan')
const { getReplacementCandidates } = await import('../src/lib/mesocycle-edit')
const { seededRngFromKey } = await import('../src/lib/seeded-random')
const { buildProfile, comboKey, generateAllCombinations } = await import('./quality-grid')
const e = (n: string) => getExerciseEntry(n)!

console.log('1. The rule')
const pull = ['vertical_pull', 'horizontal_pull', 'core']
const legs = ['knee_dominant', 'hip_hinge']
check('1a. Ankle Alphabet suits no day (an injury drill)', !warmupSuitsDay(e('Ankle Alphabet'), pull) && !warmupSuitsDay(e('Ankle Alphabet'), legs))
check('1b. Band Pull-Aparts suits a pull day', warmupSuitsDay(e('Band Pull-Aparts'), pull))
check('1c. a clamshell suits a leg day, not a pull day', warmupSuitsDay(e('Clamshell'), legs) && !warmupSuitsDay(e('Clamshell'), pull))
check('1d. a pulse raiser (step touches) suits any day', warmupSuitsDay(e('Lateral Step Touches'), pull) && warmupSuitsDay(e('Lateral Step Touches'), legs))
check('1e. wrist circles and the balance hold suit no ordinary day', !warmupSuitsDay(e('Wrist Circles'), pull) && !warmupSuitsDay(e('Single-Leg Balance Hold'), legs))

console.log('\n2. Ankle Alphabet is rehab only')
const base = buildProfile(generateAllCombinations().find(c => c.injuries.length === 0 && c.equipment === 'full_gym')!)
const ankle = { ...base, injuries: ['ankles'] }
check('2a. on the rehab-only list', REHAB_ONLY.has('Ankle Alphabet'))
check('2b. out of an uninjured pool', !getConstrainedPool(base).some(x => x.name === 'Ankle Alphabet'))
const anklePool = getConstrainedPool(ankle)
check('2c. ...and in an ankle-flagged one (the injury route still reaches it)', getFlaggedJoints(ankle.injuries).has('ankle') && anklePool.some(x => x.name === 'Ankle Alphabet'), [...getFlaggedJoints(ankle.injuries)])

console.log('\n3. A swap offers drills for the same day')
const swapNames = (name: string, profile = base) => getReplacementCandidates(name, profile, []).map(c => c.exercise).filter(x => x.mechanics_tier === 'primer')
const pa = swapNames('Band Pull-Aparts')
check('3a. swapping Band Pull-Aparts offers drills (the list is not empty)', pa.length >= 2, pa.map(x => x.name))
check('3b. ...every one suits the pull-aparts\' own day, none an injury or leg drill', pa.every(x => warmupSuitsDay(x, e('Band Pull-Aparts').primer_pattern_affinity!)) && !pa.some(x => /Ankle|Clamshell|Hip Abduction|Balance Hold|Wrist/.test(x.name)), pa.map(x => x.name))
const ws = swapNames('Wrist Circles')
check('3c. swapping an injury drill (wrist circles) on an uninjured plan offers general prep, never another injury drill', ws.length > 0 && ws.every(x => (x.primer_pattern_affinity ?? []).length > 0), ws.map(x => x.name))
const ankleSwap = swapNames('Banded Ankle Dorsiflexion', ankle)
check('3d. an ankle-flagged trainee swapping his ankle rehab drill is still offered ankle drills', ankleSwap.some(x => isIndicatedFor(x, new Set(['ankle']))), ankleSwap.map(x => x.name))

console.log('\n4. Plans, every week, seeded (every 24th uninjured grid profile)')
const combos = generateAllCombinations().filter(c => c.injuries.length === 0).filter((_, i) => i % 24 === 0)
let days = 0, off = 0, affinityless = 0
const examples: string[] = []
for (const c of combos) {
  const plan = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(buildProfile(c)) } finally { resetRandomSource() } })
  for (const w of plan) for (const d of w.days) {
    const ents = d.exercises.map(x => getExerciseEntry(x.name)).filter((x): x is NonNullable<typeof x> => !!x)
    const patterns = ents.filter(x => x.mechanics_tier !== 'primer').map(x => x.movement_pattern)
    if (patterns.length === 0) continue
    days++
    const primers = ents.filter(x => x.mechanics_tier === 'primer')
    if (primers.some(x => (x.primer_pattern_affinity ?? []).length === 0)) affinityless++
    // The day's lifts or a pulse raiser; the plan's own track may name a pattern its lifts left out (a full-body day),
    // so a drill for the other half of the body is the defect, read off the day's lifts.
    const upper = new Set(['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'])
    const lower = new Set(['knee_dominant', 'hip_hinge', 'single_leg'])
    const dayHalf = { up: patterns.some(p => upper.has(p)), low: patterns.some(p => lower.has(p)) }
    const wrongHalf = primers.some(x => {
      const a = x.primer_pattern_affinity ?? []
      if (a.length === 0 || a.includes('cardio')) return false
      return (a.every(p => upper.has(p)) && !dayHalf.up) || (a.every(p => lower.has(p)) && !dayHalf.low)
    })
    if (wrongHalf) { off++; if (examples.length < 4) examples.push(`${d.focus}: ${primers.map(p => p.name).join(', ')}`) }
  }
}
check(`4a. ${combos.length} uninjured plans, ${days} days: none opens with an injury drill`, combos.length >= 40 && days > 2000 && affinityless === 0, { affinityless })
check('4b. ...and none with a drill for the other half of the body', off === 0, { off, examples })

console.log('\n5. Injured plans: the fallback, where the day\'s own drills were taken by the injury (every 48th injured profile)')
// The ordinary slot falls back when the injury removed every drill that suits the day. It used to take ANY drill: a knee
// gave a wrist drill to a squat day. An injury drill may stand there only for the joint it treats.
const injured = generateAllCombinations().filter(c => c.injuries.length > 0).filter((_, i) => i % 48 === 0)
let iDays = 0, foreign = 0
const iEx: string[] = []
for (const c of injured) {
  const profile = buildProfile(c)
  const joints = getFlaggedJoints(profile.injuries ?? [])
  const plan = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(profile) } finally { resetRandomSource() } })
  for (const w of plan) for (const d of w.days) {
    const ents = d.exercises.map(x => getExerciseEntry(x.name)).filter((x): x is NonNullable<typeof x> => !!x)
    if (!ents.some(x => x.mechanics_tier !== 'primer')) continue
    iDays++
    const bad = ents.filter(x => x.mechanics_tier === 'primer' && (x.primer_pattern_affinity ?? []).length === 0 && !isIndicatedFor(x, joints))
    if (bad.length) { foreign++; if (iEx.length < 4) iEx.push(`${c.injuries.join('+')} / ${d.focus}: ${bad.map(b => b.name).join(', ')}`) }
  }
}
check(`5a. ${injured.length} injured plans, ${iDays} days: no injury drill for a joint he has NOT flagged`, injured.length >= 40 && iDays > 2000 && foreign === 0, { foreign, iEx })

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
