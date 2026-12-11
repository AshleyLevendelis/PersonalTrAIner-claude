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

const { getExerciseEntry, warmupSuitsDay, REHAB_ONLY, isIndicatedFor, dayLiftPatterns, isPulseRaiser, getSmartReplacements } = await import('../src/lib/exercise-db')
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
check('3d. an ankle-flagged trainee swapping his ankle rehab drill is offered ankle drills ONLY (the slot exists for the joint)', ankleSwap.length > 0 && ankleSwap.every(x => isIndicatedFor(x, new Set(['ankle']))), ankleSwap.map(x => x.name))
const ankleAll = getReplacementCandidates('Banded Ankle Dorsiflexion', ankle, []).map(c => c.exercise)
check('3d2. ...and every option is a warm-up drill: a rehab slot is never offered a lift', ankleAll.length > 0 && ankleAll.every(x => x.mechanics_tier === 'primer'), ankleAll.filter(x => x.mechanics_tier !== 'primer').map(x => x.name))
const legDay = dayLiftPatterns(['Barbell Squats', 'Romanian Deadlifts', 'Band Pull-Aparts'])
check('3e. the day\'s patterns are its LIFTS\' patterns, warm-up drills left out', legDay.includes('knee_dominant') && legDay.includes('hip_hinge') && !legDay.includes('activation'), legDay)
const onLegs = getReplacementCandidates('Band Pull-Aparts', base, [], undefined, legDay).map(c => c.exercise).filter(x => x.mechanics_tier === 'primer')
check('3f. told the day (a leg day), a warm-up swap offers drills for THAT day, not the outgoing drill\'s own', onLegs.length > 0 && onLegs.every(x => warmupSuitsDay(x, legDay)) && onLegs.some(x => !isPulseRaiser(x) && !(x.primer_pattern_affinity ?? []).includes('horizontal_pull')), onLegs.map(x => x.name))
// A pool with no drill for the day: a warm-up never falls through to a lift or to cross-training.
const thinPool = [e('Band Pull-Aparts'), e('Lateral Step Touches'), e('Barbell Squats'), e('Push-Ups'), e('Plank')].filter(Boolean)
const thin = getSmartReplacements('Band Pull-Aparts', thinPool as never, 'intermediate', [], [], ['knee_dominant']).map(r => r.exercise)
check('3g. nothing suits the day: a whole-body pulse raiser, never a lift or cross-training', thin.length > 0 && thin.every(x => isPulseRaiser(x)), thin.map(x => x.name))
// EVERY SWAP ROUTE IS TOLD THE DAY (the lead's re-review, SHOULD 2): the coach's list, its pick, the name fallback, the
// automatic pick, a ban. Each asked on a leg day for Band Pull-Aparts' replacement: a drill for THAT day.
{
  const { swapListFor, coachSwapPick } = await import('../src/lib/coach-swap-pick')
  const { swapNameFallback } = await import('../src/lib/swap-name-fallback')
  const { pickAutomaticReplacement, banExerciseFromMesocycle } = await import('../src/lib/mesocycle-edit')
  const legDrills = (names: string[]) => names.map(n => getExerciseEntry(n)).filter(x => x?.mechanics_tier === 'primer')
  const fitsLegs = (names: string[]) => { const d = legDrills(names); return d.length > 0 && d.every(x => warmupSuitsDay(x!, legDay)) }
  const coachList = swapListFor('Band Pull-Aparts', { profile: base, exclusions: [], dayPatterns: legDay })
  check('3i. the coach\'s swap list on a leg day: drills for the leg day', fitsLegs(coachList), coachList)
  const coachPick = coachSwapPick({ picked: 'Ankle Alphabet', outgoing: 'Band Pull-Aparts', userSaid: 'swap the pull aparts', profile: base, exclusions: [], dayPatterns: legDay })
  check('3j. the coach\'s pick, nothing named, on a leg day: a drill for the leg day', fitsLegs([coachPick.name]), coachPick)
  const fb = swapNameFallback({ typed: 'zzz', oldExercise: 'Band Pull-Aparts', resolution: { resolution: 'unknown' } as never, profile: base, exclusions: [], dayPatterns: legDay })
  check('3k. the name fallback\'s alternatives on a leg day: drills for the leg day', fitsLegs(fb.offered), fb.offered)
  const auto = pickAutomaticReplacement('Band Pull-Aparts', base, [], new Set(['Barbell Squats', 'Romanian Deadlifts']), new Set(), legDay)
  check('3l. the automatic pick on a leg day: a drill for the leg day', !!auto && fitsLegs([auto.exercise.name]), auto?.exercise.name)
  const legWeek = [{ week_number: 1, phase_label: 'Hypertrophy', is_deload: false, days: [{ day: 'Monday', focus: 'Lower Body', exercises: [
    { name: 'Band Pull-Aparts', sets: 2, reps: '10', rest: '30s', tier: 'tier_0_primer' },
    { name: 'Barbell Squats', sets: 4, reps: '6-8', rest: '150s', tier: 'tier_1_primary', suggested_load_kg: 80 },
    { name: 'Romanian Deadlifts', sets: 3, reps: '8-10', rest: '120s', tier: 'tier_2_secondary', suggested_load_kg: 70 }] }] }]
  const banned = quiet(() => banExerciseFromMesocycle({ mesocycle: legWeek as never, profile: base, bannedName: 'Band Pull-Aparts', exclusions: ['Band Pull-Aparts'], isProtected: null }))
  const bannedNames = (await banned)[0].days[0].exercises.map((x: { name: string }) => x.name)
  check('3m. a ban of Band Pull-Aparts on a leg day: its replacement is a drill for the leg day', !bannedNames.includes('Band Pull-Aparts') && fitsLegs(bannedNames), bannedNames)
}
const none = getSmartReplacements('Band Pull-Aparts', [e('Band Pull-Aparts'), e('Barbell Squats'), e('Push-Ups')] as never, 'intermediate', [], [], ['knee_dominant']).map(r => r.exercise)
check('3h. ...and with no pulse raiser either, an empty list rather than other work', none.length === 0, none.map(x => x.name))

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

console.log('\n4c. Plans: every day\'s warm-up suits its own LIFTS (the one definition), and every day has one')
let notOwn = 0, bare = 0
const nEx: string[] = []
for (const c of combos) {
  const plan = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(buildProfile(c)) } finally { resetRandomSource() } })
  for (const w of plan) for (const d of w.days) {
    const pats = dayLiftPatterns(d.exercises.map(x => x.name))
    if (pats.length === 0) continue
    const prim = d.exercises.map(x => getExerciseEntry(x.name)).filter((x): x is NonNullable<typeof x> => !!x && x.mechanics_tier === 'primer')
    if (prim.length === 0) bare++
    if (prim.some(p => !warmupSuitsDay(p, pats))) { notOwn++; if (nEx.length < 4) nEx.push(`${d.focus}: ${prim.map(p => p.name).join(', ')}`) }
  }
}
check('4c. no uninjured day\'s warm-up misses its own lifts\' patterns', notOwn === 0, { notOwn, nEx })
check('4d. ...and no day is left without a warm-up drill', bare === 0, { bare })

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

console.log('\n5a. Generation rechecks the warm-up against the day\'s LIFTS (measured offenders, named by the grid with the recheck off)')
for (const key of ['full_gym|none|30-45|functional|intermediate|hypertrophy|high|avoid', 'full_gym|lower_back|45-60|functional|intermediate|hypertrophy|moderate|tolerate']) {
  const c = generateAllCombinations().find(x => comboKey(x) === key)
  const prof = c ? buildProfile(c) : null
  const plan = prof ? quiet(() => { setRandomSource(seededRngFromKey(key)); try { return generateMesocycle(prof) } finally { resetRandomSource() } }) : []
  const joints = prof ? getFlaggedJoints(prof.injuries ?? []) : new Set<string>()
  const mon = plan.find(w => w.week_number === 1)?.days.find(d => d.day === 'Monday')
  const pats = mon ? dayLiftPatterns(mon.exercises.map(x => x.name)) : []
  const prim = (mon?.exercises ?? []).map(x => getExerciseEntry(x.name)).filter((x): x is NonNullable<typeof x> => !!x && x.mechanics_tier === 'primer' && !isIndicatedFor(x, joints))
  check(`5a. ${key}, week 1 Monday: its warm-up suits its own lifts (it held Medicine Ball Slams / Box Jumps)`, !!mon && prim.length > 0 && prim.every(p => warmupSuitsDay(p, pats)), { prim: prim.map(p => p.name), pats })
}

console.log('\n5b. A rebuild picks a warm-up for the day\'s lifts, not for the drill it replaces')
{
  const { rebuildDayAroundMainLift } = await import('../src/lib/session-rebuild')
  // A FUNCTIONAL week (11 Dec 2026): a hypertrophy or fat-loss squat day now holds a chest press or a row ("Squat &
  // Legs"), so the base profile's week has no pure leg day left; a functional week keeps its Squat & Carry.
  const legBase = { ...base, fitness_goal: 'functional' } as typeof base
  const plan = quiet(() => { setRandomSource(seededRngFromKey('warmup-rebuild')); try { return generateMesocycle(legBase) } finally { resetRandomSource() } })
  // A pure leg day: no pull and (since 11 Dec 2026, when the low-recovery trim changed this plan's days) no press either,
  // so a pulling or pressing drill cannot be a fair choice for it.
  const isLegDay = (d: { exercises: { name: string }[] }) => { const pats = dayLiftPatterns(d.exercises.map(x => x.name)); return pats.includes('knee_dominant') && !pats.some(p => /pull|push/.test(p)) }
  const wk = plan.find(w => !w.is_deload && !w.isCalibrationWeek && w.days.some(isLegDay))
  const legDayRow = wk?.days.find(isLegDay)
  // INPUT: the leg day's warm-up slot holds a PULL day's drill (Band Pull-Aparts), as an old plan could.
  const pi = legDayRow ? legDayRow.exercises.findIndex(x => getExerciseEntry(x.name)?.mechanics_tier === 'primer') : -1
  if (legDayRow && pi >= 0) legDayRow.exercises[pi] = { ...legDayRow.exercises[pi], name: 'Band Pull-Aparts' }
  const r = wk && legDayRow && pi >= 0 ? await quiet(() => rebuildDayAroundMainLift({ mesocycle: plan, profile: legBase, weekNumber: wk.week_number, dayName: legDayRow.day, exclusions: [] })) : null
  const after = r?.mesocycle?.find(w => w.week_number === wk!.week_number)?.days.find(d => d.day === legDayRow!.day)
  const newPrimer = after?.exercises.map(x => getExerciseEntry(x.name)).find(x => x?.mechanics_tier === 'primer')
  const pats = after ? dayLiftPatterns(after.exercises.map(x => x.name)) : []
  check('5b. a leg day whose warm-up slot held Band Pull-Aparts is rebuilt with a drill for the leg day', !!newPrimer && newPrimer.name !== 'Band Pull-Aparts' && warmupSuitsDay(newPrimer, pats) && !(newPrimer.primer_pattern_affinity ?? []).every(p => /pull|push/.test(p)), { day: legDayRow?.day, newPrimer: newPrimer?.name, pats })
}

console.log('\n6. A THIN POOL: bodyweight kit and a knee (the lead\'s fixture): every day still opens with a drill, never other work')
{
  const thinCombo = generateAllCombinations().find(c => c.equipment === 'bodyweight' && c.injuries.length === 1 && c.injuries[0] === 'knees')
  const prof = thinCombo ? buildProfile(thinCombo) : null
  const plan = prof ? quiet(() => { setRandomSource(seededRngFromKey(comboKey(thinCombo!))); try { return generateMesocycle(prof) } finally { resetRandomSource() } }) : []
  const knee = prof ? getFlaggedJoints(prof.injuries ?? []) : new Set<string>()
  let tDays = 0, tBare = 0, tOff = 0
  for (const w of plan) for (const d of w.days) {
    const pats = dayLiftPatterns(d.exercises.map(x => x.name))
    if (pats.length === 0) continue
    tDays++
    const prim = d.exercises.map(x => getExerciseEntry(x.name)).filter((x): x is NonNullable<typeof x> => !!x && x.mechanics_tier === 'primer')
    if (prim.length === 0) tBare++
    if (prim.some(p => !isIndicatedFor(p, knee) && !warmupSuitsDay(p, pats))) tOff++
  }
  check(`6a. ${thinCombo ? comboKey(thinCombo) : 'missing'}: ${tDays} days, each with a warm-up drill, each suiting the day or the knee`, !!thinCombo && tDays > 20 && tBare === 0 && tOff === 0, { tDays, tBare, tOff })
}

console.log('\n7. Never two drills doing one job (the lead\'s re-review of 4a53d10, SHOULD 7)')
{
  // Measured: with a shoulder flagged, the ordinary warm-up slot rotated at the block change to another shoulder drill
  // beside the day's rehab slot (Band Pull-Aparts + Band Face Pulls), 236 days in the every-8th grid, all in these
  // full-gym functional and hybrid profiles. Every week of every one, seeded.
  const keys = generateAllCombinations().filter((_, i) => i % 8 === 0).filter(c => /^full_gym\|shoulders\|(30-45|45-60|60-90)\|(functional|hybrid)/.test(comboKey(c)))
  let covered = 0, doubled = 0
  for (const c of keys) {
    const profile = buildProfile(c)
    const joints = getFlaggedJoints(profile.injuries ?? [])
    const plan = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(profile) } finally { resetRandomSource() } })
    for (const w of plan) for (const d of w.days) for (const j of joints) {
      const n = d.exercises.filter(e => { const en = getExerciseEntry(e.name); return en?.mechanics_tier === 'primer' && isIndicatedFor(en, new Set([j])) }).length
      if (n >= 1) covered++
      if (n >= 2) doubled++
    }
  }
  check(`7a. ${keys.length} shoulder profiles, every week: ${covered} days carry a drill for the shoulder, ${doubled} carry two`, keys.length === 12 && covered > 500 && doubled === 0, { covered, doubled })
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
