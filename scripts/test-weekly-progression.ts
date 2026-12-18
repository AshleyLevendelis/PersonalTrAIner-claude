// ---------------------------------------------------------------------------
// WEIGHTS THAT GO UP WEEK BY WEEK (17 Dec 2026, docs/plans/weekly-progression.md steps 1, 4, 5 and 7; the rulebook's
// Decision 1, his 11 Dec "yes, go ahead with all six changes": the estimate is a hypothesis, not a ceiling).
//
//   1. The printed plan, for a lifter who may progress freely: a main lift whose smallest step is a big-load step goes
//      UP every loading week inside a block with its reps HELD; no main lift repeats an earlier block; each block's
//      first week stands for a higher max than the block before's; the back squat after a front-squat block carries
//      the gain (step 5).
//   2. A small load (one step over its small-load line (smallLoadStepShare: 8%, 12% for a main lift)) climbs reps first, its weight held in the block,
//      and the next block starts heavier (step 7: it carries its block forward, never re-priced from the table).
//   3. For a lifter the app may not progress freely (pregnant here), the estimate is still a ceiling on every week.
//   4. prescribeLoad itself: estimateCeiling false steps past the estimate; the default still stops at it.
//   5. The testing week (step 4): every set Easy on a lift it priced light sets week 2 at the full estimate, not one
//      step over the discounted price; for a lifter barred from catching up, never.
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource, carriedBlockMaxKg } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import { prescribeLoad, impliedMaxKg, weightForMaxKg, testingWeekFactor, smallestStepKg, smallLoadStepShare, isExternallyLoaded, getLoadIncrementKg, categorize } from '../src/lib/load-prescription'
import { planCalibrationAnchors } from '../src/lib/calibration-anchor'
import { MAIN_LIFT_VARIATIONS } from '../src/lib/main-lift-variation'
import { PROBE_RPE } from '../src/lib/lift-effort'
import { ashleyBase } from './measure-ashley-profiles'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'
import type { MesocycleWeek, UserProfile, ExerciseSetLog, Exercise } from '../src/lib/types'

let failures = 0, ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 400)}`}`) }
}
const realLog = console.log, realWarn = console.warn
function gen(key: string, p: UserProfile): MesocycleWeek[] {
  setRandomSource(seededRngFromKey(key)); console.log = () => {}; console.warn = () => {}
  try { return generateMesocycle(p) } finally { console.log = realLog; console.warn = realWarn; resetRandomSource() }
}

interface Row { week: number; block: number; ex: Exercise }
/** Every loading week's row of each lift (its heaviest slot that week), testing week and deloads left out. */
function rowsByLift(plan: MesocycleWeek[]): Map<string, Row[]> {
  const out = new Map<string, Row[]>()
  for (const w of plan) {
    if (w.is_deload || w.isCalibrationWeek) continue
    const seen = new Map<string, Exercise>()
    for (const d of w.days) for (const ex of d.exercises) {
      if (ex.suggested_load_kg == null || ex.tier === 'tier_0_primer') continue
      const prev = seen.get(ex.name)
      if (!prev || (ex.suggested_load_kg ?? 0) > (prev.suggested_load_kg ?? 0)) seen.set(ex.name, ex)
    }
    for (const [n, ex] of seen) { if (!out.has(n)) out.set(n, []); out.get(n)!.push({ week: w.week_number, block: w.block_number ?? 1, ex }) }
  }
  return out
}
const EXPLAINED_HOLDS = new Set(['stated_limit', 'implement', 'coherence', 'matched', 'floor'])

console.log('\n1. The printed plan climbs, a step a loading week, reps held, block above block')
const free: { label: string; p: UserProfile }[] = [
  { label: 'Ashley-like advanced', p: ashleyBase() },
  { label: 'Ashley-like intermediate', p: ashleyBase({ training_experience: 'intermediate' }) },
  { label: 'novice, hypertrophy, full body', p: ashleyBase({ training_experience: 'novice', fitness_goal: 'hypertrophy', workout_split_preference: 'full_body', concurrent_activities: [] } as Partial<UserProfile>) },
  // A beginner woman: light main lifts (a 30 kg deadlift, where one 2.5 kg step is 8-12%) still climb by load.
  { label: 'beginner woman', p: ashleyBase({ gender: 'female', weight_kg: 60, height_cm: 165, age: 30, training_experience: 'beginner', fitness_goal: 'hypertrophy', concurrent_activities: [] } as Partial<UserProfile>) },
  // A grid profile whose block-4 bench the old 25% band pulled back to the table (measured, 17 Dec 2026).
  { label: 'grid novice combat fat loss', p: buildProfile(generateAllCombinations().find(c => comboKey(c) === 'full_gym|none|30-45|combat|novice|fat_loss|moderate|love')!) },
  // A goal that progresses its accessories by reps or holds them ('maintain'): its loaded compounds still climb by load.
  { label: 'intermediate, functional', p: ashleyBase({ training_experience: 'intermediate', fitness_goal: 'functional', training_style: 'functional', concurrent_activities: [] } as Partial<UserProfile>) },
]
let pairs = 0, smallPairs = 0, blockPairs = 0, compoundPairs = 0, lightMainPairs = 0
const runaway: string[] = [], underCarry: string[] = []
const notUp: string[] = [], repCreep: string[] = [], identical: string[] = [], notAbove: string[] = [], smallMoved: string[] = [], smallNotCarried: string[] = []
let squatCarry: { b1: number; b3: number; gain: number; lift: string } | null = null
// The level's block gain, as the engine's BLOCK_GAIN_BY_LEVEL states it (written here as literals so a change to it shows).
const BLOCK_GAIN: Record<string, number> = { beginner: 0.05, novice: 0.035, intermediate: 0.02, advanced: 0.01 }
for (const { label, p } of free) {
  const plan = gen(`weekly-progression|${label}`, p)
  for (const [name, rows] of rowsByLift(plan)) {
    const entry = getExerciseEntry(name)
    if (!entry || !isExternallyLoaded(entry) || entry.prescription_type === 'distance_load') continue
    const main = entry.mechanics_tier === 'tier1_compound'
    const compound = main || entry.mechanics_tier === 'tier2_compound'
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i]
      if (a.block !== b.block || b.week !== a.week + 1) continue
      const kgA = a.ex.suggested_load_kg!, kgB = b.ex.suggested_load_kg!
      const small = smallestStepKg(entry) / kgA > smallLoadStepShare(entry)
      if (compound && !small) {
        pairs++
        if (main && smallestStepKg(entry) / kgA > 0.08) lightMainPairs++
        if (!main) compoundPairs++
        if (!(kgB > kgA) && !EXPLAINED_HOLDS.has(b.ex.load_hold ?? '')) notUp.push(`${label} ${name} w${a.week} ${kgA}x${a.ex.reps} -> w${b.week} ${kgB}x${b.ex.reps} hold=${b.ex.load_hold ?? '-'}`)
        const lowOf = (r: string) => Number((r.match(/\d+/) ?? ['0'])[0])
        // (A weight the coherence pass set is its decision, not the progression's: related lifts kept in proportion.)
        if (kgB > kgA && lowOf(b.ex.reps) > lowOf(a.ex.reps) && b.ex.load_hold !== 'coherence') repCreep.push(`${label} ${name} w${a.week} ${a.ex.reps} -> ${b.ex.reps}`)
      }
      if (small && entry.mechanics_tier !== 'tier1_compound') {
        smallPairs++
        // (Double progression: once the reps have climbed to the bump's cap the weight may step; and a week the coherence
        // pass held under its own figure may return to it.)
        const repsFirstThenStep = kgB > kgA && (b.ex.rep_bump === 'capped' || a.ex.load_hold === 'coherence')
        if (kgB !== kgA && !repsFirstThenStep && !EXPLAINED_HOLDS.has(b.ex.load_hold ?? '')) smallMoved.push(`${label} ${name} w${a.week} ${kgA} -> ${kgB}`)
      }
    }
    // Block on block, by the max the week stands for at its own reps and effort.
    const firstOf = new Map<number, Row>()
    for (const r of rows) if (!firstOf.has(r.block)) firstOf.set(r.block, r)
    const blocks = [...firstOf.keys()].sort((x, y) => x - y)
    if (main) {
      // The effort is part of the week: a power block asking the same weights at a LOWER effort than the strength block
      // before it (RPE 6-7 against 7-8) is the same max moved faster, not a repeat.
      const sig = (b: number) => rows.filter(r => r.block === b).map(r => `${r.ex.suggested_load_kg}x${r.ex.reps}@${r.ex.intensity}`).join('|')
      for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) if (sig(blocks[i]) === sig(blocks[j])) identical.push(`${label} ${name} b${blocks[i]}=b${blocks[j]}`)
      for (let i = 1; i < blocks.length; i++) {
        if (blocks[i] !== blocks[i - 1] + 1) continue
        const a = firstOf.get(blocks[i - 1])!.ex, b = firstOf.get(blocks[i])!.ex
        const ma = impliedMaxKg(a.suggested_load_kg!, a.reps, a.intensity), mb = impliedMaxKg(b.suggested_load_kg!, b.reps, b.intensity)
        if (ma == null || mb == null) continue
        blockPairs++
        // ...AND NEVER RUNS AWAY: no more than the block before's average max plus a block's gain (one smallest step of
        // rounding, as a max). The carry is the block's average, not its best week, by design.
        const prevMaxes = rows.filter(r => r.block === blocks[i - 1]).map(r => impliedMaxKg(r.ex.suggested_load_kg!, r.ex.reps, r.ex.intensity)).filter((x): x is number => x != null)
        const avg = prevMaxes.reduce((x, y) => x + y, 0) / prevMaxes.length
        const slack = impliedMaxKg(smallestStepKg(entry), b.reps, b.intensity) ?? 0
        const g = BLOCK_GAIN[p.training_experience as string] ?? 0
        // ...and never under the block before's average loading week (the testing week's light probe is not part of it).
        if (!EXPLAINED_HOLDS.has(b.load_hold ?? '') && mb < avg - slack) underCarry.push(`${label} ${name} b${blocks[i]} ${b.suggested_load_kg}x${b.reps} (${mb.toFixed(1)}) under b${blocks[i - 1]} avg ${avg.toFixed(1)}`)
        if (!EXPLAINED_HOLDS.has(b.load_hold ?? '') && mb > avg * (1 + g) + slack) runaway.push(`${label} ${name} b${blocks[i]} ${b.suggested_load_kg}x${b.reps} (${mb.toFixed(1)}) over b${blocks[i - 1]} avg ${avg.toFixed(1)} +${g * 100}%`)
        if (!(mb > ma)) notAbove.push(`${label} ${name} b${blocks[i - 1]} ${a.suggested_load_kg}x${a.reps} (${ma.toFixed(1)}) -> b${blocks[i]} ${b.suggested_load_kg}x${b.reps} (${mb.toFixed(1)})`)
      }
    }
    // A small load carries its block: the next block's first week stands for at least the block's average max.
    if (!main) {
      for (let i = 1; i < blocks.length; i++) {
        if (blocks[i] !== blocks[i - 1] + 1) continue
        const prev = rows.filter(r => r.block === blocks[i - 1])
        if (!prev.every(r => smallestStepKg(entry) / r.ex.suggested_load_kg! > smallLoadStepShare(entry))) continue
        const maxes = prev.map(r => impliedMaxKg(r.ex.suggested_load_kg!, r.ex.reps, r.ex.intensity)).filter((x): x is number => x != null)
        const b = firstOf.get(blocks[i])!.ex
        const mb = impliedMaxKg(b.suggested_load_kg!, b.reps, b.intensity)
        if (maxes.length === 0 || mb == null || EXPLAINED_HOLDS.has(b.load_hold ?? '')) continue
        const avg = maxes.reduce((x, y) => x + y, 0) / maxes.length
        // Rounding to the implement can take up to half its smallest step off, as a max.
        const slack = impliedMaxKg(smallestStepKg(entry), b.reps, b.intensity) ?? 0
        if (mb < avg - slack) smallNotCarried.push(`${label} ${name} b${blocks[i]} ${b.suggested_load_kg}x${b.reps} (${mb.toFixed(1)}) under b${blocks[i - 1]} avg ${avg.toFixed(1)}`)
      }
    }
    // THE VARIATION CARRY (step 5): a main lift in blocks 1 and 3 with its close variation in block 2 between them.
    const partner = (MAIN_LIFT_VARIATIONS[name] ?? []).find(v => plan.some(w => w.block_number === 2 && w.days.some(d => d.exercises.some(e => e.name === v))))
    if (!squatCarry && main && partner && blocks.includes(1) && blocks.includes(3) && !blocks.includes(2) && !EXPLAINED_HOLDS.has(firstOf.get(3)!.ex.load_hold ?? '')) {
      const b1 = rows.filter(r => r.block === 1).map(r => impliedMaxKg(r.ex.suggested_load_kg!, r.ex.reps, r.ex.intensity)!)
      const b3 = firstOf.get(3)!.ex
      const gain = BLOCK_GAIN[p.training_experience as string] ?? 0
      squatCarry = { b1: b1.reduce((x, y) => x + y, 0) / b1.length, b3: impliedMaxKg(b3.suggested_load_kg!, b3.reps, b3.intensity)!, gain, lift: `${label} ${name} (${partner} in block 2)` } as typeof squatCarry
    }
  }
}
check(`the case binds: big-load compound week pairs (${pairs}, ${compoundPairs} of them secondary compounds) and main-lift block pairs (${blockPairs})`, pairs >= 40 && compoundPairs >= 10 && blockPairs >= 10, { pairs, compoundPairs, blockPairs })
check(`the case binds: light main lifts, one step 8-12% of the weight (${lightMainPairs} week pairs), climb by load too (a beginner's linear progression)`, lightMainPairs >= 2, lightMainPairs)
check('a loaded compound goes UP every loading week inside a block, whatever the goal (or names what holds it)', notUp.length === 0, notUp.slice(0, 5))
check('...with its reps held as the weight goes up (no rep creep)', repCreep.length === 0, repCreep.slice(0, 5))
check('no main lift repeats an earlier block, kg, reps and effort', identical.length === 0, identical.slice(0, 5))
check('each block\'s first week stands for a higher max than the block before\'s', notAbove.length === 0, notAbove.slice(0, 5))
check('...never under the block before\'s average loading week (the testing week\'s light probe is not carried)', underCarry.length === 0, underCarry.slice(0, 5))
check('...and never above the block before\'s average max plus one block\'s gain (the forecast does not run away)', runaway.length === 0, runaway.slice(0, 5))
// Two blocks of gain, less the rounding of the implement (half its smallest step as a max, at most about 2%).
check('a main lift back after its close variation\'s block carries the gain for both blocks (step 5)',
  squatCarry != null && squatCarry.b3 > squatCarry.b1 * (1 + squatCarry.gain * 1.5), squatCarry)

{
  const c = (o: Partial<Parameters<typeof carriedBlockMaxKg>[0]>) => carriedBlockMaxKg({ basisKg: 100, lastBlock: 1, block: 3, partnerTrained: true, level: 'intermediate', ceilingHolds: false, ...o })
  check('the carry: two blocks of gain after a close variation\'s block (100 -> 104.04 for an intermediate)', Math.abs(c({}) - 104.04) < 0.001, c({}))
  check('...one block\'s for a lift simply away from the plan', Math.abs(c({ partnerTrained: false }) - 102) < 0.001, c({ partnerTrained: false }))
  check('...none where the estimate stays a ceiling, or the level is not known', c({ ceilingHolds: true }) === 100 && c({ level: null }) === 100, [c({ ceilingHolds: true }), c({ level: null })])
  check('...and by level: a beginner\'s block earns 5%, an advanced lifter\'s 1%', Math.abs(c({ level: 'beginner', block: 2 }) - 105) < 0.001 && Math.abs(c({ level: 'advanced', block: 2 }) - 101) < 0.001, [c({ level: 'beginner', block: 2 }), c({ level: 'advanced', block: 2 })])
}

console.log('\n2. A small load climbs reps first inside the block, and carries the block forward')
check(`the case binds: small-load week pairs (${smallPairs})`, smallPairs >= 20, smallPairs)
check('a small load\'s weight holds inside a block (reps first)', smallMoved.length === 0, smallMoved.slice(0, 5))
check('...and its next block starts from the block it finished, never back at the table', smallNotCarried.length === 0, smallNotCarried.slice(0, 5))

console.log('\n3. A lifter the app may not progress freely keeps the estimate as the ceiling (pregnant)')
{
  const preg = ashleyBase({ gender: 'female', weight_kg: 68, height_cm: 168, training_experience: 'intermediate', health_conditions: ['pregnancy'], concurrent_activities: [] } as Partial<UserProfile>)
  const plan = gen('weekly-progression|pregnant', preg)
  let rows = 0, atEstimate = 0
  const over: string[] = []
  for (const w of plan) {
    if (w.is_deload || w.isCalibrationWeek) continue
    for (const d of w.days) for (const ex of d.exercises) {
      const entry = getExerciseEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null || ex.tier === 'tier_0_primer' || !isExternallyLoaded(entry) || entry.prescription_type === 'distance_load') continue
      // A row whose reps the frozen-load bump bought keeps last week's weight by design (buying a rep never costs
      // weight), so its estimate at the bumped reps is lower: it is not a step past the ceiling.
      if (ex.rep_bump) continue
      const est = prescribeLoad(entry, preg, { targetRpeLabel: ex.intensity, repRangeLabel: ex.reps, sets: ex.sets, isFirstBlock: (w.block_number ?? 1) === 1 }).starting_weight_kg
      if (est == null) continue
      rows++
      if (ex.suggested_load_kg === est) atEstimate++
      if (ex.suggested_load_kg > est + smallestStepKg(entry)) over.push(`w${w.week_number} ${ex.name} ${ex.suggested_load_kg} > est ${est}`)
    }
  }
  check(`the case binds: her loaded rows (${rows}), some at the estimate (${atEstimate})`, rows >= 50 && atEstimate >= 5, { rows, atEstimate })
  check('no week prints a lift above its estimate for her', over.length === 0, over.slice(0, 5))
}

console.log('\n4. prescribeLoad: the estimate is a ceiling only where it is asked to be')
{
  const p = ashleyBase()
  const bench = getExerciseEntry('Barbell Bench Press')!
  const est = prescribeLoad(bench, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '6-8', sets: 4 }).starting_weight_kg!
  const prev = est + 10
  const capped = prescribeLoad(bench, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '6-8', sets: 4, unverifiedPreviousLoadingWeekKg: prev }).starting_weight_kg
  const stepped = prescribeLoad(bench, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '6-8', sets: 4, unverifiedPreviousLoadingWeekKg: prev, estimateCeiling: false }).starting_weight_kg
  check('default: a week past the estimate is held at the estimate', capped === est, { est, capped })
  check('estimateCeiling false: one real step past last week (the main lift\'s percentage step)', stepped === prev + getLoadIncrementKg(bench, categorize(bench), prev), { prev, stepped })
  const raise = getExerciseEntry('Lateral Raises')!
  const r = prescribeLoad(raise, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '12-15', sets: 3, unverifiedPreviousLoadingWeekKg: 40, estimateCeiling: false }).starting_weight_kg
  check('...and an accessory steps by its smallest real step, never a second plate', r === 40 + smallestStepKg(raise), { r, step: smallestStepKg(raise) })
}

console.log('\n5. The testing week: all Easy on a lift priced light sets week 2 at the full estimate')
function easyRun(p: UserProfile, key: string) {
  const plan = gen(key, p)
  const cal = plan.find(w => w.isCalibrationWeek)
  for (const d of cal?.days ?? []) for (let i = 0; i < d.exercises.length; i++) {
    const ex = d.exercises[i]
    const entry = getExerciseEntry(ex.name)
    if (!entry || ex.suggested_load_kg == null || !(ex.suggested_load_kg > 0) || ex.tier === 'tier_0_primer' || !isExternallyLoaded(entry)) continue
    if (ex.calibration_ramp || ex.load_source !== 'estimate' || entry.prescription_type !== 'reps' && entry.prescription_type != null) continue
    const w2 = plan.find(w => w.week_number === cal!.week_number + 1)?.days.find(x => x.day === d.day)?.exercises[i]
    if (!w2 || w2.name !== ex.name) continue
    // THE FULL ESTIMATE IS THE TESTING PRICE WITH ITS DISCOUNT TAKEN OFF, at week 2's reps and effort: the plan's own
    // number for the lift (coherence and every clamp already in it), not a fresh table read.
    const max0 = impliedMaxKg(ex.suggested_load_kg / testingWeekFactor(p), ex.reps, ex.intensity)
    const full0 = max0 == null ? null : weightForMaxKg(max0, w2.reps, w2.intensity)
    const step0 = getLoadIncrementKg(entry, categorize(entry), ex.suggested_load_kg)
    // A LIFT WHERE THE TWO ANSWERS DIFFER: the full estimate more than two steps over the testing price (found, not assumed).
    if (full0 == null || !(full0 > ex.suggested_load_kg + 2 * step0)) continue
    const top = Math.max(...(ex.reps.match(/\d+/g) ?? ['10']).map(Number))
    const sets: ExerciseSetLog[] = [1, 2, 3].map(n => ({ user_id: 'u', date: '2026-12-14', exercise_name: ex.name, exercise_id: getExerciseId(ex.name), set_number: n, weight_kg: ex.suggested_load_kg!, reps_completed: top, rpe: PROBE_RPE.easy, is_bodyweight: false }) as ExerciseSetLog)
    const r = planCalibrationAnchors(plan, p, cal!.week_number, d.day, sets)
    const after = r.next.find(w => w.week_number === cal!.week_number + 1)?.days.find(x => x.day === d.day)?.exercises[i]
    return { name: ex.name, planned: ex.suggested_load_kg, printed2: w2.suggested_load_kg, after: after?.suggested_load_kg ?? null, full: full0, step: getLoadIncrementKg(entry, categorize(entry), ex.suggested_load_kg) }
  }
  return null
}
{
  const inter = easyRun(ashleyBase({ training_experience: 'intermediate', concurrent_activities: [] } as Partial<UserProfile>), 'weekly-progression|easy-intermediate')
  check('the case binds: an intermediate\'s testing week holds a lift priced light (under the full estimate by more than two steps)',
    !!inter && inter.full != null && inter.planned + 2 * inter.step < inter.full, inter)
  check('all Easy: week 2 lands at the full estimate (within one step), not one step over the testing price',
    !!inter && inter.after != null && inter.full != null && inter.after >= inter.full - inter.step && inter.after > inter.planned + inter.step, inter)
  const beg = easyRun(ashleyBase({ training_experience: 'beginner', concurrent_activities: [] } as Partial<UserProfile>), 'weekly-progression|easy-beginner')
  check('a beginner (barred from catching up) keeps the old answer: never the full estimate',
    !!beg && beg.full != null && (beg.after ?? beg.printed2 ?? 0) < beg.full - beg.step, beg)
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} weekly-progression check(s) FAILED`); process.exit(1) }
console.log('All weekly-progression checks passed.')
