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
import { pinHeldWeek, probeNextKg, prescribeLoad, impliedMaxKg, weightForMaxKg, testingWeekFactor, smallestStepKg, smallLoadStepShare, printedWeeklyStepKg, isExternallyLoaded, getLoadIncrementKg, categorize } from '../src/lib/load-prescription'
import { planCalibrationAnchors, calibrationAnchorsFor } from '../src/lib/calibration-anchor'
import { lifterContextOf } from '../src/lib/lifter-context'
import { roundToPlate, loadingMode, getEquipmentFloorKg } from '../src/lib/load-prescription'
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
// THE PRINTED BACKSTOP (the lead's review, 18 Dec 2026), as literals: with no logged set, never more than this share
// above the app's own estimate for the same reps and effort.
const BACKSTOP: Record<string, number> = { beginner: 0.20, novice: 0.15, intermediate: 0.10, advanced: 0.10 }
/** The weight the backstop allows for this row (a fresh estimate at its reps and effort, times the literal share). */
function backstopKg(entry: NonNullable<ReturnType<typeof getExerciseEntry>>, p: UserProfile, ex: Exercise, block: number): number | null {
  const est = prescribeLoad(entry, p, { targetRpeLabel: ex.intensity, repRangeLabel: ex.reps, sets: ex.sets, isFirstBlock: block === 1 }).starting_weight_kg
  return est == null ? null : est * (1 + (BACKSTOP[p.training_experience as string] ?? 0))
}
/**
 * At (or within one smallest step of) the backstop: held there by design until a set is logged. The backstop rounds DOWN
 * to the plate (the lead's third review), and the estimate read here is itself rounded (up to half a step, times the
 * share), so the window is a step and that rounding below the backstop.
 */
const atBackstop = (entry: NonNullable<ReturnType<typeof getExerciseEntry>>, p: UserProfile, ex: Exercise, block: number) => {
  const b = backstopKg(entry, p, ex, block)
  return b != null && ex.suggested_load_kg! >= b - smallestStepKg(entry) * (1 + 0.5 * (1 + (BACKSTOP[p.training_experience as string] ?? 0))) - 1e-9
}
let backstopHeldPairs = 0
const overBackstop: string[] = [], bigStep: string[] = []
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
        // A week at the backstop holds by design (no unlogged runaway); counted so the exemption cannot go vacuous.
        const heldAtBackstop = !(kgB > kgA) && atBackstop(entry, p, b.ex, b.block)
        if (heldAtBackstop) backstopHeldPairs++
        // THE WEEKLY STEP, AS LITERALS (item 4): a main lift's printed step is at most 2.5 kg upper body, 5 kg lower body,
        // a dumbbell pair and an accessory the implement's smallest real step (rounding can add one smallest step).
        if (kgB > kgA && b.ex.load_hold !== 'coherence') {
          const lower = ['hip_hinge', 'knee_dominant', 'single_leg'].includes(entry.movement_pattern)
          const capStep = main && loadingMode(entry) !== 'dumbbell' ? Math.max(smallestStepKg(entry), lower ? 5 : 2.5) : smallestStepKg(entry)
          if (kgB - kgA > capStep + 1e-9) bigStep.push(`${label} ${name} w${a.week} ${kgA} -> ${kgB} (cap ${capStep})`)
        }
        if (!(kgB > kgA) && !heldAtBackstop && !EXPLAINED_HOLDS.has(b.ex.load_hold ?? '')) notUp.push(`${label} ${name} w${a.week} ${kgA}x${a.ex.reps} -> w${b.week} ${kgB}x${b.ex.reps} hold=${b.ex.load_hold ?? '-'}`)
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
    // NO UNLOGGED RUNAWAY: every loading week of a compound stands at most the backstop's share above its estimate.
    if (compound) for (const r of rows) {
      if (r.ex.load_hold === 'coherence') continue
      const b = backstopKg(entry, p, r.ex, r.block)
      if (b != null && r.ex.suggested_load_kg! > roundToPlate(b, loadingMode(entry)) + smallestStepKg(entry) + 1e-9) overBackstop.push(`${label} ${name} w${r.week} ${r.ex.suggested_load_kg}x${r.ex.reps} > backstop ${b.toFixed(1)}`)
    }
    // Block on block, by the max the week stands for at its own reps and effort.
    const firstOf = new Map<number, Row>()
    for (const r of rows) if (!firstOf.has(r.block)) firstOf.set(r.block, r)
    const blocks = [...firstOf.keys()].sort((x, y) => x - y)
    if (main) {
      // The effort is part of the week: a power block asking the same weights at a LOWER effort than the strength block
      // before it (RPE 6-7 against 7-8) is the same max moved faster, not a repeat.
      const sig = (b: number) => rows.filter(r => r.block === b).map(r => `${r.ex.suggested_load_kg}x${r.ex.reps}@${r.ex.intensity}`).join('|')
      // Two blocks both held at the backstop may repeat: the forecast stops there until he logs the lift.
      const blockAtBackstop = (bl: number) => rows.filter(r => r.block === bl).every(r => atBackstop(entry, p, r.ex, r.block))
      for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) if (sig(blocks[i]) === sig(blocks[j]) && !(blockAtBackstop(blocks[i]) && blockAtBackstop(blocks[j]))) identical.push(`${label} ${name} b${blocks[i]}=b${blocks[j]}`)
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
        if (!EXPLAINED_HOLDS.has(b.load_hold ?? '') && !atBackstop(entry, p, b, blocks[i]) && mb < avg - slack) underCarry.push(`${label} ${name} b${blocks[i]} ${b.suggested_load_kg}x${b.reps} (${mb.toFixed(1)}) under b${blocks[i - 1]} avg ${avg.toFixed(1)}`)
        if (!EXPLAINED_HOLDS.has(b.load_hold ?? '') && mb > avg * (1 + g) + slack) runaway.push(`${label} ${name} b${blocks[i]} ${b.suggested_load_kg}x${b.reps} (${mb.toFixed(1)}) over b${blocks[i - 1]} avg ${avg.toFixed(1)} +${g * 100}%`)
        if (!(mb > ma) && !atBackstop(entry, p, b, blocks[i])) notAbove.push(`${label} ${name} b${blocks[i - 1]} ${a.suggested_load_kg}x${a.reps} (${ma.toFixed(1)}) -> b${blocks[i]} ${b.suggested_load_kg}x${b.reps} (${mb.toFixed(1)})`)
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
check(`...the backstop holds some weeks (${backstopHeldPairs} week pairs) and lets most climb (the exemption is not the rule)`, backstopHeldPairs >= 1 && backstopHeldPairs * 3 < pairs, { backstopHeldPairs, pairs })
check('no unlogged printed week of a compound stands more than the backstop above its estimate (10% trained, 15% novice, 20% beginner)', overBackstop.length === 0, overBackstop.slice(0, 5))
check('a main lift\'s printed weekly step is at most 2.5 kg (upper body) or 5 kg (lower body); a pair or an accessory, its smallest step', bigStep.length === 0, bigStep.slice(0, 5))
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
      // (Rep-bumped rows are counted too since 18 Dec 2026: a held week no longer buys reps.)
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

console.log('\n4. prescribeLoad: the estimate is a ceiling only where it is asked to be; past it, one capped step and a backstop')
{
  const p = ashleyBase()
  const bench = getExerciseEntry('Barbell Bench Press')!
  const est = prescribeLoad(bench, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '6-8', sets: 4 }).starting_weight_kg!
  const at = (entry: typeof bench, prev: number, o: Record<string, unknown> = {}) => prescribeLoad(entry, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '6-8', sets: 4, unverifiedPreviousLoadingWeekKg: prev, ...o })
  const capped = at(bench, est + 10).starting_weight_kg
  check('default: a week past the estimate is held at the estimate', capped === est, { est, capped })
  const stepped = at(bench, est, { estimateCeiling: false }).starting_weight_kg
  check('estimateCeiling false: one step past last week (printedWeeklyStepKg)', stepped === est + printedWeeklyStepKg(bench, categorize(bench), est), { est, stepped })
  // THE CAP, as literals: a 140 kg bench's 3.5% rounds to 5 kg and is printed as 2.5; a 220 kg deadlift's to 7.5, printed 5.
  const dl = getExerciseEntry('Deadlifts')!
  check('the weekly step: 2.5 kg for a 140 kg bench (its 3.5% would be 5)', printedWeeklyStepKg(bench, categorize(bench), 140) === 2.5 && getLoadIncrementKg(bench, categorize(bench), 140) === 5, getLoadIncrementKg(bench, categorize(bench), 140))
  check('...5 kg for a 220 kg deadlift (its 3.5% would be 7.5)', printedWeeklyStepKg(dl, categorize(dl), 220) === 5 && getLoadIncrementKg(dl, categorize(dl), 220) === 7.5, getLoadIncrementKg(dl, categorize(dl), 220))
  // A dumbbell pair moves its smallest real step: its percentage step already snaps there (checked at a rack's 50 kg).
  // (Asked of the Dumbbell Bench Press as a tier-1 lift: no main lift in the catalogue is a pair today.)
  const dbp = { ...getExerciseEntry('Dumbbell Bench Press')!, mechanics_tier: 'tier1_compound' as const }
  check('...a dumbbell pair as a main lift, its smallest real step per hand at 50 and 80 kg a hand', [50, 80].every(kg => printedWeeklyStepKg(dbp, categorize(dbp), kg) === smallestStepKg(dbp)), [50, 80].map(kg => [printedWeeklyStepKg(dbp, categorize(dbp), kg), smallestStepKg(dbp)]))
  const raise = getExerciseEntry('Lateral Raises')!
  const rEst = prescribeLoad(raise, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '12-15', sets: 3 }).starting_weight_kg!
  const r = prescribeLoad(raise, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '12-15', sets: 3, unverifiedPreviousLoadingWeekKg: rEst, estimateCeiling: false }).starting_weight_kg
  // An accessory whose smallest step fits under the backstop steps by exactly that step (a cable row: 2.5 on ~60 kg).
  const row = getExerciseEntry('Cable Rows')!
  const cEst = prescribeLoad(row, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '10-12', sets: 3 }).starting_weight_kg!
  const c = prescribeLoad(row, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '10-12', sets: 3, unverifiedPreviousLoadingWeekKg: cEst, estimateCeiling: false }).starting_weight_kg
  check('...and an accessory steps by its smallest real step, never a second plate', cEst * 0.1 >= smallestStepKg(row) && c === cEst + smallestStepKg(row), { c, cEst, step: smallestStepKg(row) })
  // ...and where that step overshoots the backstop (2 kg on a 10 kg raise, 10% allowed), the backstop binds and rounds
  // DOWN (the lead's third review): the week holds at 10, never the 12 the nearest plate gave.
  check('...a step past the backstop rounds DOWN to the plate and holds (a 10 kg raise, 2 kg step, 10% backstop: 10, never 12)', rEst * 0.1 < smallestStepKg(raise) && r === rEst && prescribeLoad(raise, p, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '12-15', sets: 3, unverifiedPreviousLoadingWeekKg: rEst, estimateCeiling: false }).hold === 'ceiling', { r, rEst, step: smallestStepKg(raise) })
  // THE BACKSTOP: advanced, 10%. Far above it, the week is held at the backstop (rounded), and says why.
  const far = at(bench, est * 1.10 - 1, { estimateCeiling: false })
  check('the backstop: a climb never prints more than 10% over an advanced lifter\'s estimate (literal), and is held as "ceiling"',
    far.starting_weight_kg! <= est * 1.10 + smallestStepKg(bench) && far.starting_weight_kg! >= est * 1.10 - smallestStepKg(bench) && far.hold === 'ceiling', { est, kg: far.starting_weight_kg, hold: far.hold })
  check('...and its words do not claim a step or the standards cap', !/goes up|capped by the standards/i.test(far.basis ?? ''), far.basis)
  // A week carried in just over the backstop by rounding holds there; it never drops back below the week before.
  const just = at(bench, est * 1.10 + 2, { estimateCeiling: false }).starting_weight_kg!
  check('...and the backstop never pulls a week below the one before it (holds, never drops)', just >= roundToPlate(est * 1.10 + 2, loadingMode(bench)), { just, prev: est * 1.10 + 2 })
  const climb = at(bench, est, { estimateCeiling: false })
  check('a climbing week no longer says it is "capped by the standards estimate"', !/capped by the standards/i.test(climb.basis ?? '') && /one step/i.test(climb.basis ?? ''), climb.basis)
  // A beginner climbs further before the backstop (20%), a novice 15% (literals, so the table cannot move both sides).
  for (const [lvl, share] of [['beginner', 0.20], ['novice', 0.15]] as const) {
    const pb = ashleyBase({ training_experience: lvl } as Partial<UserProfile>)
    const e = prescribeLoad(bench, pb, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '6-8', sets: 4 }).starting_weight_kg!
    const k = prescribeLoad(bench, pb, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '6-8', sets: 4, unverifiedPreviousLoadingWeekKg: e * (1 + share) - 1, estimateCeiling: false }).starting_weight_kg!
    check(`...a ${lvl}'s backstop is ${share * 100}% over the estimate`, Math.abs(k - e * (1 + share)) <= smallestStepKg(bench), { e, k })
  }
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
  // (the lead's review, 18 Dec 2026): week 2 moves up from what he lifted, at most one session's move (the card's 5% /
  // 10% rule, literals), never past the full estimate.
  check('all Easy, in the plan: week 2 moves up from the printed weight, at most one session\'s move, never past the full estimate',
    !!inter && inter.after != null && inter.full != null && inter.after > (inter.printed2 ?? inter.planned) - 1e-9 && inter.after > inter.planned
      && inter.after <= inter.planned * 1.10 + inter.step && inter.after <= inter.full + inter.step, inter)
  const beg = easyRun(ashleyBase({ training_experience: 'beginner', concurrent_activities: [] } as Partial<UserProfile>), 'weekly-progression|easy-beginner')
  check('a beginner (barred from catching up) keeps the old answer: never the full estimate',
    !!beg && beg.full != null && (beg.after ?? beg.printed2 ?? 0) < beg.full - beg.step, beg)
}

console.log('\n5b. The testing week, all Easy, from what he LIFTED (fixtures; expected values from literals)')
{
  // percentOf1RM written out here (reps + reps left at the RPE, Epley), so the engine's own function is not the judge.
  const pct = (reps: number, rpe: number) => 100 / (1 + (Math.max(1, reps + (10 - rpe)) - 1) / 30)
  const inter = ashleyBase({ training_experience: 'intermediate', concurrent_activities: [] } as Partial<UserProfile>)
  const lifter = lifterContextOf(inter)
  const FACTOR = 0.85 // intermediate, under 60 (literal)
  const run = (name: string, printed: number, lifted: number, reps: string, rpe: string, nextReps: string, nextRpe: string) => {
    const ex = { name, sets: 3, reps, intensity: rpe, suggested_load_kg: printed, load_source: 'estimate' } as Exercise
    const next = { ...ex, reps: nextReps, intensity: nextRpe } as Exercise
    const top = Math.max(...reps.split('-').map(Number))
    const sets: ExerciseSetLog[] = [1, 2, 3].map(n => ({ user_id: 'u', date: '2026-12-14', exercise_name: name, exercise_id: getExerciseId(name), set_number: n, weight_kg: lifted, reps_completed: top, rpe: PROBE_RPE.easy, is_bodyweight: false }) as ExerciseSetLog)
    const week = { week_number: 1, isCalibrationWeek: true, days: [] } as unknown as MesocycleWeek
    const day = { day: 'Monday', exercises: [ex] } as unknown as Parameters<typeof calibrationAnchorsFor>[1]
    return calibrationAnchorsFor(week, day, sets, () => next, lifter)[0]?.liftedKg ?? null
  }
  // A. Bench, lifted the printed 70 kg x 10 (8-10 @ RPE 7), week 2 is 6-8 @ RPE 7-8. Upper body: one session moves 5%
  //    (70 * 0.05 = 3.5 kg, so one 2.5 kg step): 72.5, though the discount taken off would say about 79.
  const a = run('Barbell Bench Press', 70, 70, '8-10', 'RPE 7', '6-8', 'RPE 7-8')
  const aFull = 70 / FACTOR * pct(7, 7.5) / pct(9, 7)
  check('lifted the printed weight: up, but never more than one session\'s move (bench 70 -> 72.5, not the ~79 the discount says)', a === 72.5 && aFull > 76, { a, aFull })
  // B. Squat, lifted the printed 100: lower body 10% (4 steps of 2.5): at most 110, under the discount-off ~113.
  const b = run('Barbell Squats', 100, 100, '8-10', 'RPE 7', '6-8', 'RPE 7-8')
  const bFull = 100 / FACTOR * pct(7, 7.5) / pct(9, 7)
  check('a lower-body lift: at most 10% in one session (squat 100 -> at most 110, under the ~113 the discount says)', b != null && b > 100 && b <= 110 && bFull > 110, { b, bFull })
  // C. Lifted UNDER the printed weight by more than a step (printed 80, lifted 72.5): a lighter choice is its own
  //    evidence; no discount comes off it, so week 2 never reaches the printed 80 (the lowering is calibrationLowersFor's).
  const c = run('Barbell Bench Press', 80, 72.5, '8-10', 'RPE 7', '6-8', 'RPE 7-8')
  check('lifted under the printed weight: no discount taken off his lighter weight (no anchor at or above 80; 72.5 / 0.85 would be 85)', c == null || c <= 75, c)
  // D. The printed weight held up at the implement's floor (an empty 20 kg bar, the estimate under it): the discount
  //    cannot be read off it. Week 2 moves at most one session's move from what he lifted.
  const floor = getEquipmentFloorKg(getExerciseEntry('Barbell Bench Press')!)
  const d = run('Barbell Bench Press', floor, floor, '8-10', 'RPE 7', '6-8', 'RPE 7-8')
  check(`printed at the implement's floor (${floor} kg): at most one step over it (${floor + 2.5})`, d == null || d <= floor + 2.5, { d, floor })
}

console.log('\n6. The roads that re-price a climbed plan: a lower kit limit, and a ban, use the same rules')
{
  const { repriceForCorrectedProfile } = await import('../src/lib/reprice-plan')
  // An intermediate on dumbbells whose printed weeks climbed past the estimate.
  const p = ashleyBase({ training_experience: 'intermediate', equipment_access: 'minimalist', max_dumbbell_kg: 40, concurrent_activities: [] } as Partial<UserProfile>)
  const plan = gen('weekly-progression|reprice', p)
  // Find a dumbbell row printed ABOVE its own estimate (the case the ratio could not see), by property.
  let target: { week: number; ex: Exercise; est: number } | null = null
  for (const w of plan) {
    if (w.is_deload || w.isCalibrationWeek || target) continue
    for (const d of w.days) for (const ex of d.exercises) {
      const entry = getExerciseEntry(ex.name)
      if (target || !entry || ex.suggested_load_kg == null || loadingMode(entry) !== 'dumbbell' || ex.tier === 'tier_0_primer' || ex.weight_set_by_user) continue
      const est = prescribeLoad(entry, p, { targetRpeLabel: ex.intensity, repRangeLabel: ex.reps, sets: ex.sets, isFirstBlock: (w.block_number ?? 1) === 1 }).starting_weight_kg
      // (One step: the backstop rounds DOWN to the plate since the lead's third review, so an intermediate's 10% rarely
      // reaches two dumbbell steps.)
      if (est != null && ex.suggested_load_kg >= est + smallestStepKg(entry)) target = { week: w.week_number, ex, est }
    }
  }
  check('the case binds: a dumbbell week printed at least a step over its own estimate', target != null, target && { name: target.ex.name, kg: target.ex.suggested_load_kg, est: target.est })
  if (target) {
    // The new limit sits between the estimate and the printed weight: the estimate does not move, the stored row must.
    const limit = Math.floor((target.est + target.ex.suggested_load_kg!) / 2)
    const lowered = { ...p, max_dumbbell_kg: limit } as UserProfile
    const r = repriceForCorrectedProfile(plan, p, lowered, plan.map(w => w.week_number))
    const over: string[] = []
    for (const w of r.mesocycle) for (const d of w.days) for (const ex of d.exercises) {
      const entry = getExerciseEntry(ex.name)
      if (entry && loadingMode(entry) === 'dumbbell' && (ex.suggested_load_kg ?? 0) > limit) over.push(`w${w.week_number} ${ex.name} ${ex.suggested_load_kg}`)
    }
    check(`a lower dumbbell limit (${limit} kg, between the estimate and the printed week) brings every stored week down to it`, over.length === 0 && r.changes.length > 0, { over: over.slice(0, 5), changes: r.changes.length })
    const same = repriceForCorrectedProfile(plan, p, p, plan.map(w => w.week_number))
    check('...and an unchanged limit moves nothing (idempotent)', same.changes.length === 0, same.changes.slice(0, 3))
  } else { check('a lower dumbbell limit brings every stored week down to it', false); check('...and an unchanged limit moves nothing (idempotent)', false) }

  // THE BAN ROAD: a main lift banned for a whole plan; its replacement climbs past its estimate week on week inside a
  // block, by at most generation's capped step, never past the backstop (no testing-week price printed flat).
  const { banExerciseFromMesocycle } = await import('../src/lib/mesocycle-edit')
  const pb = ashleyBase({ training_experience: 'intermediate', concurrent_activities: [] } as Partial<UserProfile>)
  const pl = gen('weekly-progression|ban', pb)
  const bannedName = 'Barbell Bench Press'
  console.log = () => {}; console.warn = () => {}
  let after: MesocycleWeek[] = pl
  try { after = await banExerciseFromMesocycle({ mesocycle: pl, profile: { ...pb, id: undefined } as unknown as UserProfile, bannedName, exclusions: [bannedName] } as Parameters<typeof banExerciseFromMesocycle>[0]) } finally { console.log = realLog; console.warn = realWarn }
  const swappedIn = new Map<string, Row[]>()
  for (const w of after) {
    if (w.is_deload || w.isCalibrationWeek) continue
    for (const d of w.days) {
      const before = pl.find(x => x.week_number === w.week_number)?.days.find(x => x.day === d.day)
      d.exercises.forEach((ex, i) => {
        if (before?.exercises[i]?.name !== bannedName || ex.suggested_load_kg == null) return
        if (!swappedIn.has(ex.name)) swappedIn.set(ex.name, [])
        swappedIn.get(ex.name)!.push({ week: w.week_number, block: w.block_number ?? 1, ex })
      })
    }
  }
  let ups = 0, pairsB = 0
  const badStep: string[] = [], overB: string[] = [], flatB: string[] = []
  for (const [name, rows] of swappedIn) {
    const entry = getExerciseEntry(name)!
    const byWeek = new Map<number, Row>()
    for (const r of rows) if (!byWeek.has(r.week) || r.ex.suggested_load_kg! < byWeek.get(r.week)!.ex.suggested_load_kg!) byWeek.set(r.week, r)
    const ws = [...byWeek.keys()].sort((x, y) => x - y)
    for (let i = 1; i < ws.length; i++) {
      const a = byWeek.get(ws[i - 1])!, b = byWeek.get(ws[i])!
      if (a.block !== b.block || b.week !== a.week + 1 || b.ex.load_hold === 'coherence') continue
      pairsB++
      const d = b.ex.suggested_load_kg! - a.ex.suggested_load_kg!
      if (d > 0) ups++
      // A hold is the small-load rule (reps first) or the backstop, never a flat testing-week price.
      else if (!(smallestStepKg(entry) / a.ex.suggested_load_kg! > smallLoadStepShare(entry)) && !atBackstop(entry, pb, b.ex, b.block)) flatB.push(`${name} w${a.week} ${a.ex.suggested_load_kg} -> w${b.week} ${b.ex.suggested_load_kg}`)
      const lower = ['hip_hinge', 'knee_dominant', 'single_leg'].includes(entry.movement_pattern)
      const cap = entry.mechanics_tier === 'tier1_compound' && loadingMode(entry) !== 'dumbbell' ? Math.max(smallestStepKg(entry), lower ? 5 : 2.5) : smallestStepKg(entry)
      if (d > cap + 1e-9) badStep.push(`${name} w${a.week} ${a.ex.suggested_load_kg} -> w${b.week} ${b.ex.suggested_load_kg}`)
    }
    for (const r of rows) {
      const bk = backstopKg(entry, pb, r.ex, r.block)
      if (bk != null && r.ex.suggested_load_kg! > roundToPlate(bk, loadingMode(entry)) + smallestStepKg(entry)) overB.push(`${name} w${r.week} ${r.ex.suggested_load_kg} > ${bk.toFixed(1)}`)
    }
  }
  check(`the ban's replacement climbs week on week inside a block (${ups} of ${pairsB} week pairs up), as generation's lifts do`, pairsB >= 4 && ups >= 2, { ups, pairsB, lifts: [...swappedIn.keys()] })
  check('...and where it holds, it is a small load climbing reps or the backstop, never a flat price', flatB.length === 0, flatB.slice(0, 5))
  check('...by at most generation\'s capped step', badStep.length === 0, badStep.slice(0, 5))
  check('...and never past the backstop', overB.length === 0, overB.slice(0, 5))
}

console.log('\n6b. Reading a weight back to a max: a missing effort is RPE 8, not 6 (no inflated max)')
{
  const none = impliedMaxKg(100, '8', undefined), eight = impliedMaxKg(100, '8', 'RPE 8'), six = impliedMaxKg(100, '8', 'RPE 6')
  // Literal: 8 reps at RPE 8 is 10 to failure, 100 x (1 + 9/30) = 130; at RPE 6, 12 to failure, 136.7.
  check('impliedMaxKg(100, 8 reps, no effort) is 130 (RPE 8), never 136.7 (RPE 6)', none != null && Math.abs(none - 130) < 0.01 && eight === none && six != null && six > none, { none, eight, six })
  const audit = (await import('node:fs')).readFileSync('src/lib/dev-constraint-audit.ts', 'utf8').replace(/\/\/.*$/gm, '')
  check('the constraint audit reads a max with its own written-out formula, never the engine\'s impliedMaxKg / weightForMaxKg', !/\bimpliedMaxKg\s*\(|\bweightForMaxKg\s*\(/.test(audit) && /auditMaxKg\s*\(/.test(audit))
}

console.log('\n7. Who may climb past the estimate in print (printedCeilingHolds, one predicate for generation and the edit roads)')
{
  const { printedCeilingHolds } = await import('../src/lib/lifter-context')
  const base = ashleyBase({ training_experience: 'intermediate', injuries: [], concurrent_activities: [] } as Partial<UserProfile>)
  const squat = getExerciseEntry('Barbell Squats')!, bench = getExerciseEntry('Barbell Bench Press')!
  const holds = (o: Partial<UserProfile>, e = squat, hc = false) => printedCeilingHolds(lifterContextOf({ ...base, ...o } as UserProfile), e, hc)
  const kneeCode = 'knee'
  check('a trained lifter with nothing flagged climbs (the estimate is not a ceiling)', holds({}) === false, holds({}))
  check('a beginner and a novice climb (linear progression; catch-up bars are the card\'s)', holds({ training_experience: 'beginner' } as Partial<UserProfile>) === false && holds({ training_experience: 'novice' } as Partial<UserProfile>) === false)
  check('a level not known holds at the estimate', holds({ training_experience: null } as unknown as Partial<UserProfile>) === true)
  check('an injuries list not read holds', holds({ injuries: null } as unknown as Partial<UserProfile>) === true)
  check('"Other" (an injury the app cannot place) holds', holds({ injuries: ['Something odd in my side'] } as Partial<UserProfile>) === true)
  check('a lift loading a flagged joint holds; one that does not, climbs', holds({ injuries: [kneeCode] } as Partial<UserProfile>) === true && holds({ injuries: [kneeCode] } as Partial<UserProfile>, bench) === false,
    [holds({ injuries: [kneeCode] } as Partial<UserProfile>), holds({ injuries: [kneeCode] } as Partial<UserProfile>, bench), squat.loads_joints])
  check('pregnant holds; a health condition holds', holds({ health_conditions: ['pregnancy'] } as Partial<UserProfile>) === true && holds({}, squat, true) === true)
  // IN THE PLAN: a health condition's printed weeks never stand above the estimate (its sets are capped at RPE 8).
  const hc = ashleyBase({ training_experience: 'intermediate', health_conditions: ['high_blood_pressure'], concurrent_activities: [] } as Partial<UserProfile>)
  const plan = gen('weekly-progression|health', hc)
  let rows = 0
  const over: string[] = []
  for (const w of plan) {
    if (w.is_deload || w.isCalibrationWeek) continue
    for (const d of w.days) for (const ex of d.exercises) {
      const entry = getExerciseEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null || ex.tier === 'tier_0_primer' || !isExternallyLoaded(entry) || entry.prescription_type === 'distance_load') continue
      const est = prescribeLoad(entry, hc, { targetRpeLabel: ex.intensity, repRangeLabel: ex.reps, sets: ex.sets, isFirstBlock: (w.block_number ?? 1) === 1 }).starting_weight_kg
      if (est == null) continue
      rows++
      if (ex.suggested_load_kg > est + smallestStepKg(entry)) over.push(`w${w.week_number} ${ex.name} ${ex.suggested_load_kg} > est ${est}`)
    }
  }
  check(`a health condition: no printed week above its estimate (${rows} rows)`, rows >= 30 && over.length === 0, { rows, over: over.slice(0, 5) })

  // A STATED KETTLEBELL LIMIT, on the re-price road: a single kettlebell row printed at 32 comes down to a new 24 limit.
  const { repriceForCorrectedProfile } = await import('../src/lib/reprice-plan')
  const kb = ashleyBase({ training_experience: 'intermediate', equipment_access: 'minimalist', max_single_implement_kg: 32, concurrent_activities: [] } as Partial<UserProfile>)
  const row = { name: 'Kettlebell Deadlift', sets: 3, reps: '8-10', intensity: 'RPE 7-8', suggested_load_kg: 32, suggested_load: '32 kg' } as Exercise
  const one = [{ week_number: 5, block_number: 2, phase_label: 'Hypertrophy', days: [{ day: 'Monday', exercises: [row] }] }] as unknown as MesocycleWeek[]
  const r = repriceForCorrectedProfile(one, kb, { ...kb, max_single_implement_kg: 24 } as UserProfile, [5])
  const got = r.mesocycle[0].days[0].exercises[0].suggested_load_kg
  check('a stated kettlebell limit lowered to 24 kg brings a 32 kg printed row down to it', got != null && got <= 24 && r.changes.length === 1, { got, changes: r.changes })
}

console.log('\n8. The lead\'s second review: stated lifts, held weeks, not-read lists, the ban\'s holding lifter, the open-time clamp')
{
  const { LEVEL_NOT_READ } = await import('../src/lib/training-level')
  const { INJURIES_NOT_READ } = await import('../src/lib/injuries-known')
  const { HEALTH_NOT_READ } = await import('../src/lib/health-conditions')
  const { printedCeilingHolds } = await import('../src/lib/lifter-context')
  const { printedBackstopShare } = await import('../src/lib/load-prescription')
  const mark = (p: UserProfile, sym: symbol) => { const q = { ...p } as UserProfile; (q as unknown as Record<symbol, boolean>)[sym] = true; return q }
  const squat = getExerciseEntry('Barbell Squats')!

  // NOT READ IS NOT KNOWN: the real path App takes (a filled-in 'novice' marked not read), and the two lists.
  const nov = ashleyBase({ training_experience: 'novice', concurrent_activities: [] } as Partial<UserProfile>)
  check('a level filled in as novice but marked not read: holds at the estimate, and no backstop share', printedCeilingHolds(lifterContextOf(mark(nov, LEVEL_NOT_READ)), squat, false) === true && printedBackstopShare(mark(nov, LEVEL_NOT_READ)) === 0 && printedBackstopShare(nov) === 0.15,
    [printedBackstopShare(mark(nov, LEVEL_NOT_READ)), printedBackstopShare(nov)])
  check('an injuries list marked not read holds', printedCeilingHolds(lifterContextOf(mark(nov, INJURIES_NOT_READ)), squat, false) === true)
  check('a health-conditions list marked not read holds (pregnancy lives there)', printedCeilingHolds(lifterContextOf(mark(nov, HEALTH_NOT_READ)), squat, false) === true && printedCeilingHolds(lifterContextOf(nov), squat, false) === false)
  const { catchUpBarred } = await import('../src/lib/progression-engine')
  const inter = ashleyBase({ training_experience: 'intermediate', concurrent_activities: [] } as Partial<UserProfile>)
  check('...and bars catch-up on the card', catchUpBarred('Barbell Squats', lifterContextOf(mark(inter, HEALTH_NOT_READ))!) === true && catchUpBarred('Barbell Squats', lifterContextOf(inter)!) === false)

  // A generated plan with the health list not read: every printed loaded week at or under its estimate.
  const estOver = (p: UserProfile, plan: MesocycleWeek[], share: number, only?: (n: string) => boolean) => {
    const over: string[] = []; let rows = 0
    for (const w of plan) {
      if (w.is_deload || w.isCalibrationWeek) continue
      for (const d of w.days) for (const ex of d.exercises) {
        const entry = getExerciseEntry(ex.name)
        if (!entry || ex.suggested_load_kg == null || ex.tier === 'tier_0_primer' || !isExternallyLoaded(entry) || entry.prescription_type === 'distance_load' || (only && !only(ex.name))) continue
        const est = prescribeLoad(entry, p, { targetRpeLabel: ex.intensity, repRangeLabel: ex.reps, sets: ex.sets, isFirstBlock: (w.block_number ?? 1) === 1, knownWorkingWeights: (p.skip_calibration_week ? { squat: p.known_squat_kg, bench: p.known_bench_kg, deadlift: p.known_deadlift_kg } : undefined) as never }).starting_weight_kg
        if (est == null) continue
        rows++
        if (ex.suggested_load_kg > roundToPlate(est * (1 + share), loadingMode(entry)) + smallestStepKg(entry) + 1e-9) over.push(`w${w.week_number} ${ex.name} ${ex.suggested_load_kg}x${ex.reps} > est ${est}`)
      }
    }
    return { rows, over }
  }
  const notRead = mark(inter, HEALTH_NOT_READ)
  const nr = estOver(notRead, gen('weekly-progression|health-not-read', notRead), 0)
  check(`health list not read, in the plan: no week above its estimate (${nr.rows} rows)`, nr.rows >= 30 && nr.over.length === 0, nr.over.slice(0, 4))
  // ...and its sets are capped at a health condition's effort (RPE 8), as the plain plan's are not.
  const maxRpe = (plan: MesocycleWeek[]) => Math.max(...plan.flatMap(w => w.days.flatMap(d => d.exercises.map(e => Math.max(...((e.intensity ?? '').match(/\d+(?:\.\d+)?/g) ?? ['0']).map(Number))))))
  const adv = ashleyBase({ fitness_goal: 'hypertrophy', concurrent_activities: [] } as Partial<UserProfile>)
  const nrPlan = gen('weekly-progression|rpe', mark(adv, HEALTH_NOT_READ)), plainPlan = gen('weekly-progression|rpe', adv)
  check('...and its set effort is capped at RPE 8, as a health condition\'s is (the plain plan goes higher)', maxRpe(nrPlan) <= 8 && maxRpe(plainPlan) > 8, [maxRpe(nrPlan), maxRpe(plainPlan)])

  // STATED LIFTS (skip the testing week, his own numbers): the stated number is the estimate. A trained lifter climbs
  // to the backstop over it, by the capped step; a lifter who may not progress freely stays at it.
  const known = (o: Partial<UserProfile>) => ashleyBase({ training_experience: 'advanced', skip_calibration_week: true, known_bench_kg: 110, known_squat_kg: 150, known_deadlift_kg: 190, concurrent_activities: [], ...o } as Partial<UserProfile>)
  const kAdv = known({})
  const planK = gen('weekly-progression|known', kAdv)
  const bars = new Set(['Barbell Bench Press', 'Barbell Squats', 'Deadlifts'])
  const kr = estOver(kAdv, planK, 0.10, n => bars.has(n))
  check(`stated lifts: never past the backstop over the stated number (${kr.rows} rows)`, kr.rows >= 10 && kr.over.length === 0, kr.over.slice(0, 4))
  const bigStepK: string[] = []; let upsK = 0
  for (const [name, rows] of rowsByLift(planK)) {
    if (!bars.has(name)) continue
    const entry = getExerciseEntry(name)!, lower = ['hip_hinge', 'knee_dominant', 'single_leg'].includes(entry.movement_pattern)
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i]
      if (a.block !== b.block || b.week !== a.week + 1) continue
      const d = b.ex.suggested_load_kg! - a.ex.suggested_load_kg!
      if (d > 0) upsK++
      if (d > (lower ? 5 : 2.5) + 1e-9) bigStepK.push(`${name} w${a.week} ${a.ex.suggested_load_kg} -> ${b.ex.suggested_load_kg}`)
    }
  }
  check(`stated lifts climb by the capped step only (2.5 kg upper, 5 kg lower; ${upsK} steps up)`, upsK >= 2 && bigStepK.length === 0, bigStepK.slice(0, 4))
  const kHold = known({ health_conditions: ['high_blood_pressure'] } as Partial<UserProfile>)
  const kh = estOver(kHold, gen('weekly-progression|known-hold', kHold), 0, n => bars.has(n))
  check(`stated lifts, a lifter who may not progress freely (health condition): never above the stated number's estimate (${kh.rows} rows)`, kh.rows >= 10 && kh.over.length === 0, kh.over.slice(0, 4))

  // A HELD WEEK REPEATS: a week at the backstop is the week before, weight AND reps (no rep bump).
  let heldPairs = 0
  const bumped: string[] = []
  // THE SUBJECT IS FOUND BY THE PROPERTY (D1, 21 Dec 2026): the intermediate fixture's held weeks were its testing-week ramp
  // lifts printed AT the estimate; since the ramp is priced at the testing week, they climb instead. Every level is walked
  // and the check needs a held pair somewhere, so it cannot go vacuous.
  for (const { p, key } of (['intermediate', 'advanced', 'novice', 'beginner'] as const).map(level => ({ p: ashleyBase({ training_experience: level, concurrent_activities: [] } as Partial<UserProfile>), key: 'weekly-progression|held' }))) {
    for (const [name, rows] of rowsByLift(gen(key, p))) {
      const entry = getExerciseEntry(name)
      // (A carry walks further at a held weight: distance is its lever, not a rep bump.)
      if (!entry || !isExternallyLoaded(entry) || entry.prescription_type === 'distance_load') continue
      for (let i = 1; i < rows.length; i++) {
        const a = rows[i - 1], b = rows[i]
        if (a.block !== b.block || b.week !== a.week + 1 || b.ex.load_hold !== 'ceiling') continue
        heldPairs++
        if (b.ex.suggested_load_kg === a.ex.suggested_load_kg && b.ex.reps !== a.ex.reps) bumped.push(`${name} w${a.week} ${a.ex.suggested_load_kg}x${a.ex.reps} -> ${b.ex.reps}`)
      }
    }
  }
  check(`a week held at the backstop repeats the week before, reps too (${heldPairs} held pairs)`, heldPairs >= 1 && bumped.length === 0, bumped.slice(0, 4))

  // THE BAN ROAD, HOLDING LIFTER: a health condition's ban replacement never climbs past its estimate.
  const { banExerciseFromMesocycle } = await import('../src/lib/mesocycle-edit')
  // No testing week (his stated bench), and the deadlift family NOT stated: the replacement is unverified and starts AT
  // its estimate, so a climb past it would show (in a plan that tests, it starts at the testing price and never reaches
  // the estimate in 16 weeks: measured, the guard could not bind there).
  const hc = ashleyBase({ training_experience: 'intermediate', health_conditions: ['high_blood_pressure'], skip_calibration_week: true, known_bench_kg: 90, concurrent_activities: [] } as Partial<UserProfile>)
  const hp = gen('weekly-progression|ban-hold', hc)
  console.log = () => {}; console.warn = () => {}
  let hb: MesocycleWeek[] = hp
  // Banned: the deadlift, so the replacement is a big-load lift that WOULD climb past its estimate if allowed.
  const banned = 'Deadlifts'
  try { hb = await banExerciseFromMesocycle({ mesocycle: hp, profile: { ...hc, id: undefined } as unknown as UserProfile, bannedName: banned, exclusions: [banned] } as Parameters<typeof banExerciseFromMesocycle>[0]) } finally { console.log = realLog; console.warn = realWarn }
  const replNames = new Set<string>()
  for (const w of hb) for (const d of w.days) d.exercises.forEach((e, i) => { if (hp.find(x => x.week_number === w.week_number)?.days.find(x => x.day === d.day)?.exercises[i]?.name === banned) replNames.add(e.name) })
  const hbr = estOver(hc, hb, 0, n => replNames.has(n))
  check(`the ban road, a lifter who may not progress freely: the replacement never climbs past its estimate (${hbr.rows} rows, ${[...replNames].join(', ')})`, hbr.rows >= 4 && hbr.over.length === 0, hbr.over.slice(0, 4))

  // A STATED LIFT'S BAN REPLACEMENT CROSSING A BLOCK keeps its max (the cap reads the stated number too): never a drop
  // of more than a step's worth back toward the table at the new block's first week.
  {
    const kp = ashleyBase({ training_experience: 'intermediate', skip_calibration_week: true, known_bench_kg: 90, known_squat_kg: 120, known_deadlift_kg: 150, concurrent_activities: [] } as Partial<UserProfile>)
    const kplan = gen('weekly-progression|ban-hold', kp)
    console.log = () => {}; console.warn = () => {}
    let kb: MesocycleWeek[] = kplan
    try { kb = await banExerciseFromMesocycle({ mesocycle: kplan, profile: { ...kp, id: undefined } as unknown as UserProfile, bannedName: banned, exclusions: [banned] } as Parameters<typeof banExerciseFromMesocycle>[0]) } finally { console.log = realLog; console.warn = realWarn }
    const rowsK: Row[] = []
    for (const w of kb) {
      if (w.is_deload || w.isCalibrationWeek) continue
      for (const d of w.days) d.exercises.forEach((e, i) => { if (e.suggested_load_kg != null && kplan.find(x => x.week_number === w.week_number)?.days.find(x => x.day === d.day)?.exercises[i]?.name === banned) rowsK.push({ week: w.week_number, block: w.block_number ?? 1, ex: e }) })
    }
    const drops: string[] = []; let crossings = 0
    for (let i = 1; i < rowsK.length; i++) {
      const a = rowsK[i - 1], b = rowsK[i]
      if (a.block === b.block) continue
      crossings++
      const ma = impliedMaxKg(a.ex.suggested_load_kg!, a.ex.reps, a.ex.intensity)!, mb = impliedMaxKg(b.ex.suggested_load_kg!, b.ex.reps, b.ex.intensity)!
      if (mb < ma * 0.95) drops.push(`w${a.week} ${a.ex.suggested_load_kg}x${a.ex.reps} (${ma.toFixed(0)}) -> w${b.week} ${b.ex.suggested_load_kg}x${b.ex.reps} (${mb.toFixed(0)})`)
    }
    check(`a stated lift's ban replacement keeps its max across a block (${crossings} crossings)`, crossings >= 1 && drops.length === 0, drops)
  }

  // A REBUILD CARRIES NO EARNED WEIGHT FOR A LIFTER WHOSE HEALTH LIST WAS NOT READ (keep-his-lifts loadRuleApplies).
  const { loadRuleApplies } = await import('../src/lib/keep-his-lifts')
  const lw = { week_number: 6, block_number: 2, days: [] } as unknown as MesocycleWeek
  check('a rebuild carries no earned weight while the health list is not read (and does when it was read)', loadRuleApplies(lw, mark(inter, HEALTH_NOT_READ), 'Barbell Squats', 100) === true && loadRuleApplies(lw, inter, 'Barbell Squats', 100) === false,
    [loadRuleApplies(lw, mark(inter, HEALTH_NOT_READ), 'Barbell Squats', 100), loadRuleApplies(lw, inter, 'Barbell Squats', 100)])

  // NO ADDED WEIGHT (A BELT) WHILE THE HEALTH LIST IS NOT READ: the same gate as pregnancy.
  const { addedLoadAllowance } = await import('../src/lib/load-prescription')
  const pull = getExerciseEntry('Pull-Ups')!
  const allow = (p: UserProfile) => addedLoadAllowance(pull, p, { phase: 'strength', repRangeLabel: '5-7', isDeload: false, isCalibrationWeek: false })
  check('no added weight is offered while the health list is not read (and is for the same lifter when read)', allow(inter) != null && allow(mark(inter, HEALTH_NOT_READ)) == null, [allow(inter), allow(mark(inter, HEALTH_NOT_READ))])

  // THE OPEN-TIME CLAMP: a loading row over his stated limit comes down TO the limit, never to the testing price.
  const { repriceOverCeiling } = await import('../src/lib/ceiling-reconcile')
  const mp = ashleyBase({ training_experience: 'intermediate', equipment_access: 'minimalist', max_dumbbell_kg: 40, concurrent_activities: [] } as Partial<UserProfile>)
  const mplan = gen('weekly-progression|reprice', mp)
  let pick: { week: number; day: string; i: number; kg: number; name: string } | null = null
  for (const w of mplan) {
    if (pick || w.is_deload || w.isCalibrationWeek || w.week_number < 3) continue
    for (const d of w.days) d.exercises.forEach((e, i) => {
      const entry = getExerciseEntry(e.name)
      if (!pick && entry && loadingMode(entry) === 'dumbbell' && e.suggested_load_kg != null && e.suggested_load_kg >= 16 && e.tier !== 'tier_0_primer'
        && e.suggested_load_kg - 2 > (prescribeLoad(entry, mp, { targetRpeLabel: e.intensity, repRangeLabel: e.reps, sets: e.sets, isCalibrationWeek: true }).starting_weight_kg ?? Infinity)) pick = { week: w.week_number, day: d.day, i, kg: e.suggested_load_kg, name: e.name }
    })
  }
  const pk = pick as { week: number; day: string; i: number; kg: number; name: string } | null
  if (pk) {
    // One step under the printed week: the limit is where it lands. The testing week's price would be lower still.
    const limit = pk.kg - 2
    const lowered = { ...mp, max_dumbbell_kg: limit } as UserProfile
    console.log = () => {}; console.warn = () => {}
    let out: MesocycleWeek[] = mplan
    try { out = await repriceOverCeiling(mplan, lowered, 1, () => true, null) } finally { console.log = realLog; console.warn = realWarn }
    const got = out.find(w => w.week_number === pk.week)?.days.find(d => d.day === pk.day)?.exercises[pk.i]?.suggested_load_kg
    check(`the open-time sweep clamps a loading row over the limit TO the limit (${pk.name} ${pk.kg} -> ${got}, limit ${limit}), never to the testing price`, got === limit, { got, limit })
  } else check('the open-time sweep clamps a loading row over the limit TO the limit', false, 'no dumbbell row found')
}

console.log('\n9. The lead\'s third review: a capped stated or carried week holds (rounded down, repeated), the edit roads climb a stated lift')
{
  const { printedCeilingHolds } = await import('../src/lib/lifter-context')
  const { banExerciseFromMesocycle } = await import('../src/lib/mesocycle-edit')
  const { roundDownToPlate, capToPlateKg, improvisedStrapLimitKg } = await import('../src/lib/load-prescription')
  const { LEVEL_NOT_READ } = await import('../src/lib/training-level')
  void printedCeilingHolds
  // LIGHT STATED NUMBERS, so the cap binds: a 40 kg squat and a 30 kg bench (one 5 kg squat step is 12% of 40, past an
  // intermediate's 10%). A free lifter and a holding one (a health condition).
  const light = (o: Partial<UserProfile>) => ashleyBase({ training_experience: 'intermediate', skip_calibration_week: true, known_squat_kg: 40, known_bench_kg: 30, known_deadlift_kg: 50, concurrent_activities: [], ...o } as Partial<UserProfile>)
  const bars = new Set(['Barbell Bench Press', 'Barbell Squats', 'Deadlifts'])
  const kwOf = (p: UserProfile) => ({ squat: p.known_squat_kg, bench: p.known_bench_kg, deadlift: p.known_deadlift_kg }) as never
  for (const { label, p, share } of [
    { label: 'free', p: light({}), share: 0.10 },
    { label: 'holding (health condition)', p: light({ health_conditions: ['high_blood_pressure'] } as Partial<UserProfile>), share: 0 },
  ]) {
    const plan = gen(`weekly-progression|light-stated|${label}`, p)
    let capped = 0, rowsN = 0
    const over: string[] = [], bumped: string[] = [], heldMoved: string[] = []
    for (const [name, rows] of rowsByLift(plan)) {
      if (!bars.has(name)) continue
      const entry = getExerciseEntry(name)!
      for (let i = 0; i < rows.length; i++) {
        const b = rows[i]
        rowsN++
        if (b.ex.load_hold === 'ceiling') capped++
        // TIGHT: never past the cap at all (no step of slack), the bar itself excepted.
        const est = prescribeLoad(entry, p, { targetRpeLabel: b.ex.intensity, repRangeLabel: b.ex.reps, sets: b.ex.sets, isFirstBlock: b.block === 1, knownWorkingWeights: kwOf(p) }).starting_weight_kg!
        const allowed = Math.max(est * (1 + share), getEquipmentFloorKg(entry))
        if (b.ex.suggested_load_kg! > allowed + 1e-9) over.push(`${name} w${b.week} ${b.ex.suggested_load_kg}x${b.ex.reps} > ${allowed.toFixed(2)}`)
        if (i === 0) continue
        const a = rows[i - 1]
        if (a.block !== b.block || b.week !== a.week + 1 || b.ex.load_hold !== 'ceiling') continue
        if (b.ex.suggested_load_kg === a.ex.suggested_load_kg && b.ex.reps !== a.ex.reps) bumped.push(`${name} w${a.week} ${a.ex.suggested_load_kg}x${a.ex.reps} -> ${b.ex.reps}`)
        // (W4, the lead's review of W3 item 6) A held week prints the week before's weight exactly.
        if (b.ex.suggested_load_kg !== a.ex.suggested_load_kg) heldMoved.push(`${name} w${a.week} ${a.ex.suggested_load_kg} -> ${b.ex.suggested_load_kg} held`)
      }
    }
    check(`...a held stated week prints the week before's weight, never a plate more (${label})`, heldMoved.length === 0, heldMoved.slice(0, 4))
    check(`light stated lifts, ${label}: the cap binds (${capped} held rows of ${rowsN})`, capped >= 2, { capped, rowsN })
    check(`...never a kilo past the cap, rounded DOWN (${label})`, over.length === 0, over.slice(0, 4))
    check(`...and a capped week repeats the week before, reps too (${label})`, bumped.length === 0, bumped.slice(0, 4))
  }

  // ROUNDING DOWN, as literals: 44 kg on a bar is 42.5 (the nearest plate is 45); a cap that does not bind leaves it.
  check('a 40 kg stated squat stepped to 45 under a 44 kg cap is 42.5, never 45', capToPlateKg(45, 44, 'barbell').kg === 42.5 && capToPlateKg(45, 44, 'barbell').bound && roundDownToPlate(44, 'barbell') === 42.5 && capToPlateKg(42.5, 44, 'barbell').bound === false,
    [capToPlateKg(45, 44, 'barbell'), capToPlateKg(42.5, 44, 'barbell')])

  // THE EDIT ROADS CLIMB A STATED LIFT (one definition, statedClimbKg): ban the stated squat for a whole plan; its
  // replacement in the squat family steps inside a block (it printed the flat estimate), never past the cap.
  const kp = ashleyBase({ training_experience: 'intermediate', skip_calibration_week: true, known_squat_kg: 120, known_bench_kg: 90, known_deadlift_kg: 150, concurrent_activities: [] } as Partial<UserProfile>)
  const kplan = gen('weekly-progression|stated-ban-climb', kp)
  const bannedS = 'Barbell Squats'
  console.log = () => {}; console.warn = () => {}
  let kb: MesocycleWeek[] = kplan
  try { kb = await banExerciseFromMesocycle({ mesocycle: kplan, profile: { ...kp, id: undefined } as unknown as UserProfile, bannedName: bannedS, exclusions: [bannedS] } as Parameters<typeof banExerciseFromMesocycle>[0]) } finally { console.log = realLog; console.warn = realWarn }
  const repl: Row[] = []
  for (const w of kb) {
    if (w.is_deload || w.isCalibrationWeek) continue
    for (const d of w.days) d.exercises.forEach((e, i) => {
      const entry = getExerciseEntry(e.name)
      if (e.suggested_load_kg != null && entry && hasFamily(entry) && kplan.find(x => x.week_number === w.week_number)?.days.find(x => x.day === d.day)?.exercises[i]?.name === bannedS) repl.push({ week: w.week_number, block: w.block_number ?? 1, ex: e })
    })
  }
  let upsS = 0, downsS = 0, pairsS = 0
  const heldS: string[] = [], unsaid: string[] = []
  const overS: string[] = []
  for (let i = 1; i < repl.length; i++) {
    const a = repl[i - 1], b = repl[i]
    if (a.ex.name !== b.ex.name || a.block !== b.block || b.week !== a.week + 1) continue
    pairsS++
    if (b.ex.suggested_load_kg! > a.ex.suggested_load_kg!) upsS++
    if (b.ex.suggested_load_kg! < a.ex.suggested_load_kg!) downsS++
    const entry = getExerciseEntry(b.ex.name)!
    const est = prescribeLoad(entry, kp, { targetRpeLabel: b.ex.intensity, repRangeLabel: b.ex.reps, sets: b.ex.sets, isFirstBlock: b.block === 1, knownWorkingWeights: kwOf(kp) }).starting_weight_kg!
    if (b.ex.suggested_load_kg === a.ex.suggested_load_kg) {
      heldS.push(`w${a.week}-w${b.week}`)
      // A week may hold for one reason: a plate more is past what the weight he gave stands for at that week's reps and effort, and the row says so.
      // (`est` is that figure to the NEAREST plate; a held weight is rounded down, so 92.5 under a figure printed as 95 has no plate left.)
      if (b.ex.load_hold !== 'ceiling' || b.ex.suggested_load_kg! + 2.5 < est) unsaid.push(`w${b.week} ${b.ex.suggested_load_kg} of ${est} ${b.ex.load_hold}`)
    }
    if (b.ex.suggested_load_kg! > est * 1.10 + 1e-9) overS.push(`${b.ex.name} w${b.week} ${b.ex.suggested_load_kg} > ${(est * 1.1).toFixed(2)}`)
  }
  // MOVED 28 Dec 2026 (the lead's rule: a stated weight is the most a week prints at its reps and effort, exercise-plan.ts holdsAtStated): it
  // asked for a rise every week, which is how 170 kg for ten came back as 170 for 9-11 at RPE 6-7. It climbs as the effort does, and never falls.
  check(`a stated lift's ban replacement climbs with the effort inside a block on the edit road, and never falls (${upsS} of ${pairsS} week pairs up; ${[...new Set(repl.map(r => r.ex.name))].join(', ')})`, pairsS >= 4 && upsS >= 1 && downsS === 0, { upsS, downsS, pairsS })
  // (Weeks 1 to 3: the first block's easy weeks, where the number he gave already covers the work. From there it climbs.)
  check(`...the only weeks that hold are the first block's, 1 to 2 and 2 to 3 (${heldS.join(', ')}), each because a plate more is past the number he gave`, heldS.join() === 'w1-w2,w2-w3' && unsaid.length === 0, { heldS, unsaid })
  check('...never past the cap over the stated number', overS.length === 0, overS.slice(0, 4))

  // THE STRAP CAP READS THE LEVEL AS THE APP KNOWS IT: a level not read gets the beginner's limit.
  const nov = ashleyBase({ training_experience: 'novice' } as Partial<UserProfile>)
  const nr = { ...nov } as UserProfile; (nr as unknown as Record<symbol, boolean>)[LEVEL_NOT_READ] = true
  check('the improvised-load strap limit: a level not read is the beginner\'s (8 kg), a novice read is 12', improvisedStrapLimitKg(nr) === 8 && improvisedStrapLimitKg(nov) === 12, [improvisedStrapLimitKg(nr), improvisedStrapLimitKg(nov)])
  // (W4, the lead's review of W3 item 7) "Too easy" on the card reads the same limit: a level not read never steps a
  // backpack past the beginner's 8 kg; the novice read may reach 12.
  const bagE = getExerciseEntry('Backpack Overhead Press')!
  check('"Too easy" on a backpack: a level not read stops at 8 kg, a novice read climbs past it', probeNextKg(8, 'easy', bagE, nr) === 8 && probeNextKg(8, 'easy', bagE, nov) > 8,
    [probeNextKg(8, 'easy', bagE, nr), probeNextKg(8, 'easy', bagE, nov)])
  const bag = getExerciseEntry('Backpack Overhead Press')
  if (bag) {
    const got = prescribeLoad(bag, nr, { targetRpeLabel: 'RPE 7-8', repRangeLabel: '8-10', sets: 3, forceStartingWeightKg: 30 }).starting_weight_kg
    check(`...and prescribeLoad holds a not-read lifter's ${bag.name} at it (forced 30 -> ${got})`, got != null && got <= 8, got)
  } else check('...a backpack lift exists to check the strap cap on', false)
}

// A BLOCK CARRY THE CAP BINDS IS A HOLD, ROUNDED DOWN: the grid novice's Cable Woodchops (trunk work, a 2.5 kg stack step)
// carries to 16.7 kg under a 17.25 kg cap; the nearest plate (17.5) would stand past it, so it is 15 and held.
{
  const gp = buildProfile(generateAllCombinations().find(c => comboKey(c) === 'full_gym|none|30-45|combat|novice|fat_loss|moderate|love')!)
  const plan = gen('weekly-progression|grid novice combat fat loss', gp)
  const firsts: string[] = [], held: string[] = []
  for (const w of plan) {
    if (w.is_deload || w.isCalibrationWeek || (w.block_number ?? 1) === 1) continue
    if (w.week_number !== Math.min(...plan.filter(x => x.block_number === w.block_number && !x.is_deload && !x.isCalibrationWeek).map(x => x.week_number))) continue
    for (const d of w.days) for (const ex of d.exercises) if (ex.name === 'Cable Woodchops') { firsts.push(`w${w.week_number} ${ex.suggested_load_kg}x${ex.reps} ${ex.load_hold}`); if (ex.load_hold === 'ceiling' && ex.suggested_load_kg! <= 15) held.push(ex.name) }
  }
  check(`a block carry the cap binds is held and rounded down (Cable Woodchops block starts: ${firsts.join(', ')})`, firsts.length >= 2 && held.length === firsts.length, firsts)
}

// THE BAN'S BLOCK CROSSING UNDER THE CAP, ROUNDED DOWN AND HELD. Beginners (20% backstop) whose squat's replacement crosses
// into a block where the carried weight stands past the cap: rare (5 of 108 crossings, 18 Dec 2026), so the people are walked until
// one binds rather than one name being pinned to what a plan happened to hold (a light goblet's price moved on 25 Dec).
{
  const { banExerciseFromMesocycle } = await import('../src/lib/mesocycle-edit')
  const bannedL = 'Barbell Squats'
  const overL: string[] = [], crossings: string[] = []
  const people = generateAllCombinations().filter(c => /^(full_gym|home_gym)\|none\|.*\|beginner\|hypertrophy\|/.test(comboKey(c)))
  for (const c of people) {
    if (crossings.some(x => x.includes(' ceiling '))) break
    const lp = buildProfile(c)
    const lplan = gen('ban-search', lp)
    console.log = () => {}; console.warn = () => {}
    let lb: MesocycleWeek[] = lplan
    try { lb = await banExerciseFromMesocycle({ mesocycle: lplan, profile: { ...lp, id: undefined } as unknown as UserProfile, bannedName: bannedL, exclusions: [bannedL] } as Parameters<typeof banExerciseFromMesocycle>[0]) } finally { console.log = realLog; console.warn = realWarn }
    const rowsL: Row[] = []
    for (const w of lb) {
      if (w.is_deload || w.isCalibrationWeek) continue
      for (const d of w.days) d.exercises.forEach((e, i) => { if (e.suggested_load_kg != null && lplan.find(x => x.week_number === w.week_number)?.days.find(x => x.day === d.day)?.exercises[i]?.name === bannedL) rowsL.push({ week: w.week_number, block: w.block_number ?? 1, ex: e }) })
    }
    for (let i = 1; i < rowsL.length; i++) {
      const a = rowsL[i - 1], b = rowsL[i], entry = getExerciseEntry(b.ex.name)!
      if (a.block === b.block || a.ex.name !== b.ex.name) continue
      const est = prescribeLoad(entry, lp, { targetRpeLabel: b.ex.intensity, repRangeLabel: b.ex.reps, sets: b.ex.sets, isFirstBlock: false }).starting_weight_kg!
      const cap = Math.max(est * 1.2, getEquipmentFloorKg(entry))
      if (b.ex.suggested_load_kg! > cap + 1e-9) overL.push(`w${b.week} ${b.ex.name} ${b.ex.suggested_load_kg} > ${cap.toFixed(2)}`)
      crossings.push(`w${b.week} ${b.ex.name} ${b.ex.suggested_load_kg}x${b.ex.reps} ${b.ex.load_hold} (cap ${cap.toFixed(2)})`)
    }
  }
  check(`the ban's block crossing: never past the cap, rounded DOWN (${crossings.length} crossings: ${crossings.slice(-3).join('; ')})`, crossings.length >= 1 && overL.length === 0, overL.slice(0, 4))
  check('...and a crossing the cap binds is held', crossings.some(c => c.includes(' ceiling ')), crossings)
}

// A DELOAD UNDER A LOWERED LIMIT KEEPS ITS FRACTION, AND A CLAMPED ROW KEEPS ITS PER-SET RAMP (the lead's third review,
// item 5), on both roads: the open-time sweep (repriceOverCeiling) and the kit change (repriceForCorrectedProfile).
{
  const { repriceOverCeiling } = await import('../src/lib/ceiling-reconcile')
  const { repriceForCorrectedProfile } = await import('../src/lib/reprice-plan')
  const mp = ashleyBase({ training_experience: 'intermediate', equipment_access: 'minimalist', max_dumbbell_kg: 40, concurrent_activities: [] } as Partial<UserProfile>)
  const mplan = gen('weekly-progression|reprice', mp)
  // A dumbbell lift in a deload week, with its loading week before it.
  let pick: { name: string; deloadWeek: number; dKg: number; lKg: number } | null = null
  for (const w of mplan) {
    if (pick || !w.is_deload) continue
    for (const d of w.days) for (const e of d.exercises) {
      const entry = getExerciseEntry(e.name)
      if (pick || !entry || loadingMode(entry) !== 'dumbbell' || e.suggested_load_kg == null || e.suggested_load_kg < 14 || e.tier === 'tier_0_primer') continue
      const prev = mplan.find(x => x.week_number === w.week_number - 1)
      const lKg = Math.max(0, ...(prev?.days.flatMap(x => x.exercises).filter(x => x.name === e.name).map(x => x.suggested_load_kg ?? 0) ?? []))
      if (lKg > e.suggested_load_kg + 4) pick = { name: e.name, deloadWeek: w.week_number, dKg: e.suggested_load_kg, lKg }
    }
  }
  const pd = pick as { name: string; deloadWeek: number; dKg: number; lKg: number } | null
  if (pd) {
    // The limit sits just under the deload's weight: the deload row is over it, and so is the loading week.
    const limit = pd.dKg - 2
    const want = limit * (pd.dKg / pd.lKg)
    const lowered = { ...mp, max_dumbbell_kg: limit } as UserProfile
    const deloadOf = (plan: MesocycleWeek[]) => Math.max(...plan.find(w => w.week_number === pd.deloadWeek)!.days.flatMap(d => d.exercises).filter(e => e.name === pd.name).map(e => e.suggested_load_kg ?? 0))
    console.log = () => {}; console.warn = () => {}
    let swept: MesocycleWeek[] = mplan
    try { swept = await repriceOverCeiling(mplan, lowered, 1, () => true, null) } finally { console.log = realLog; console.warn = realWarn }
    const kit = repriceForCorrectedProfile(mplan, mp, lowered, mplan.map(w => w.week_number)).mesocycle
    const near = (kg: number) => kg < limit && Math.abs(kg - want) <= 1 + 1e-9
    check(`the open-time sweep: a deload row over the limit keeps its fraction of the clamped loading weight (${pd.name} w${pd.deloadWeek} ${pd.dKg} of ${pd.lKg}, limit ${limit}: ${deloadOf(swept)}, ~${want.toFixed(1)}), never the limit`, near(deloadOf(swept)), deloadOf(swept))
    check(`the kit change: the same deload row keeps its fraction (${deloadOf(kit)}, ~${want.toFixed(1)})`, near(deloadOf(kit)), deloadOf(kit))
    // (W4, the lead's review of W3 item 9) THE DELOAD ROW UNDER THE LIMIT, its loading week over it: the loading week comes
    // down to the limit, and the deload keeps its share of THAT, never left at nearly the clamped week's weight.
    const limitU = pd.dKg + 2
    const wantU = limitU * (pd.dKg / pd.lKg)
    const loweredU = { ...mp, max_dumbbell_kg: limitU } as UserProfile
    console.log = () => {}; console.warn = () => {}
    let sweptU: MesocycleWeek[] = mplan
    try { sweptU = await repriceOverCeiling(mplan, loweredU, 1, () => true, null) } finally { console.log = realLog; console.warn = realWarn }
    const kitU = repriceForCorrectedProfile(mplan, mp, loweredU, mplan.map(w => w.week_number)).mesocycle
    const nearU = (kg: number) => kg < pd.dKg && Math.abs(kg - wantU) <= 1 + 1e-9
    check(`the open-time sweep: a deload row UNDER the limit after a loading week over it keeps its share of the clamped week (${pd.dKg} of ${pd.lKg}, limit ${limitU}: ${deloadOf(sweptU)}, ~${wantU.toFixed(1)})`, nearU(deloadOf(sweptU)), deloadOf(sweptU))
    check(`the kit change: the same row never stands above its share of the clamped week (${deloadOf(kitU)}, ~${wantU.toFixed(1)})`, deloadOf(kitU) <= wantU + 1 + 1e-9 && deloadOf(kitU) < pd.dKg, deloadOf(kitU))
  } else check('a dumbbell deload row with a heavier loading week exists', false)

  // THE KIT ROAD WHERE THE ESTIMATE DOES NOT MOVE (so the ratio is 1 and only the ceiling rule lowers the row). No
  // generated deload sits above its own estimate (searched, 18 Dec 2026), so the case is a STORED plan written heavier
  // (an older build, kept rows): the loading week at its estimate + 6 kg, the deload at + 4, the new limit at + 2.
  if (pd) {
    const entry = getExerciseEntry(pd.name)!
    const heavy = JSON.parse(JSON.stringify(mplan)) as MesocycleWeek[]
    const dRows = heavy.find(w => w.week_number === pd.deloadWeek)!.days.flatMap(d => d.exercises).filter(e => e.name === pd.name)
    const lRows = heavy.find(w => w.week_number === pd.deloadWeek - 1)!.days.flatMap(d => d.exercises).filter(e => e.name === pd.name)
    const est = prescribeLoad(entry, mp, { targetRpeLabel: dRows[0].intensity, repRangeLabel: dRows[0].reps, sets: dRows[0].sets, isFirstBlock: (heavy.find(w => w.week_number === pd.deloadWeek)!.block_number ?? 1) === 1 }).starting_weight_kg!
    const dKg = est + 4, lKg = est + 6
    for (const e of dRows) { e.suggested_load_kg = dKg; e.per_set_load = e.per_set_load?.map(x => ({ ...x, load_kg: dKg })) }
    for (const e of lRows) { e.suggested_load_kg = lKg; e.per_set_load = e.per_set_load?.map(x => ({ ...x, load_kg: lKg })) }
    const limit = est + 2
    const kit = repriceForCorrectedProfile(heavy, mp, { ...mp, max_dumbbell_kg: limit } as UserProfile, heavy.map(w => w.week_number)).mesocycle
    const got = Math.max(...kit.find(w => w.week_number === pd.deloadWeek)!.days.flatMap(d => d.exercises).filter(e => e.name === pd.name).map(e => e.suggested_load_kg ?? 0))
    const want = limit * (dKg / lKg)
    check(`the kit change, estimate unmoved: a stored deload row over the new limit keeps its fraction (${pd.name} w${pd.deloadWeek} ${dKg} of ${lKg}, est ${est}, limit ${limit}: ${got}, ~${want.toFixed(1)})`, est <= limit && got < limit && Math.abs(got - want) <= 1 + 1e-9, got)
    // (W4, item 9) ...and a stored deload row UNDER the new limit, its loading week over it (estimate unmoved, so only the
    // ceiling rule can move it): loading at the estimate + 8, deload + 4, the limit + 6.
    const heavyU = JSON.parse(JSON.stringify(mplan)) as MesocycleWeek[]
    const dU = est + 4, lU = est + 8, limU = est + 6
    for (const e of heavyU.find(w => w.week_number === pd.deloadWeek)!.days.flatMap(d => d.exercises).filter(e => e.name === pd.name)) { e.suggested_load_kg = dU; e.per_set_load = e.per_set_load?.map(x => ({ ...x, load_kg: dU })) }
    for (const e of heavyU.find(w => w.week_number === pd.deloadWeek - 1)!.days.flatMap(d => d.exercises).filter(e => e.name === pd.name)) { e.suggested_load_kg = lU; e.per_set_load = e.per_set_load?.map(x => ({ ...x, load_kg: lU })) }
    const kitHU = repriceForCorrectedProfile(heavyU, mp, { ...mp, max_dumbbell_kg: limU } as UserProfile, heavyU.map(w => w.week_number)).mesocycle
    const gotHU = Math.max(...kitHU.find(w => w.week_number === pd.deloadWeek)!.days.flatMap(d => d.exercises).filter(e => e.name === pd.name).map(e => e.suggested_load_kg ?? 0))
    const wantHU = limU * (dU / lU)
    check(`the kit change, estimate unmoved: a stored deload row UNDER the new limit after a loading week over it keeps its share (${dU} of ${lU}, limit ${limU}: ${gotHU}, ~${wantHU.toFixed(1)})`, gotHU < dU && Math.abs(gotHU - wantHU) <= 1 + 1e-9, gotHU)
  }

  // THE PER-SET RAMP STAYS: a strength-phase compound clamped to the limit still ramps its sets (the phase goes in).
  // (A strength goal on dumbbells: its Maximal Strength block ramps the sets, 22/24/26/28 on the floor press, measured.)
  const sp = ashleyBase({ training_experience: 'intermediate', equipment_access: 'minimalist', max_dumbbell_kg: 40, fitness_goal: 'hypertrophy', concurrent_activities: [] } as Partial<UserProfile>)
  const splan = gen('weekly-progression|reprice', sp)
  let rp: { week: number; day: string; i: number; name: string; kg: number } | null = null
  for (const w of splan) {
    if (rp || w.is_deload || w.isCalibrationWeek) continue
    for (const d of w.days) d.exercises.forEach((e, i) => {
      if (!rp && e.name === 'Dumbbell Floor Press' && e.suggested_load_kg != null && (e.per_set_load?.length ?? 0) > 1 && new Set(e.per_set_load!.map(x => x.load_kg)).size > 1) rp = { week: w.week_number, day: d.day, i, name: e.name, kg: e.suggested_load_kg }
    })
  }
  const r0 = rp as { week: number; day: string; i: number; name: string; kg: number } | null
  if (r0) {
    const limitedBar = { ...sp, max_dumbbell_kg: r0.kg - 4 } as UserProfile
    console.log = () => {}; console.warn = () => {}
    let out: MesocycleWeek[] = splan
    try { out = await repriceOverCeiling(splan, limitedBar, 1, () => true, null) } finally { console.log = realLog; console.warn = realWarn }
    const row = out.find(w => w.week_number === r0.week)!.days.find(d => d.day === r0.day)!.exercises[r0.i]
    const kitRow = repriceForCorrectedProfile(splan, sp, limitedBar, splan.map(w => w.week_number)).mesocycle.find(w => w.week_number === r0.week)!.days.find(d => d.day === r0.day)!.exercises[r0.i]
    const ramps = (e: Exercise) => new Set((e.per_set_load ?? []).map(x => x.load_kg)).size > 1
    check(`a ramping ${r0.name} clamped to a lower limit keeps its per-set ramp, on the sweep (${row.suggested_load_kg} kg, ${(row.per_set_load ?? []).map(x => x.load_kg).join('/')})`, row.suggested_load_kg! <= r0.kg - 4 && ramps(row), row.per_set_load)
    check(`...and on the kit change (${kitRow.suggested_load_kg} kg, ${(kitRow.per_set_load ?? []).map(x => x.load_kg).join('/')})`, kitRow.suggested_load_kg! <= r0.kg - 4 && ramps(kitRow), kitRow.per_set_load)
    // (W4, the lead's review of W3 item 9) THE EDIT ROADS PASS THE PHASE: the same lift rebuilt through the swap / ban road
    // in that strength week ramps its sets as generation's row does.
    const { buildReplacementSlot, calibrates } = await import('../src/lib/mesocycle-edit')
    const wk = splan.find(w => w.week_number === r0.week)!
    const orig = wk.days.find(d => d.day === r0.day)!.exercises[r0.i]
    console.log = () => {}; console.warn = () => {}
    let edited: Exercise = orig
    try { edited = await buildReplacementSlot(orig, getExerciseEntry(r0.name)!, sp, wk, false, calibrates(splan), undefined, null) } finally { console.log = realLog; console.warn = realWarn }
    check(`the swap / ban road in a strength week ramps its sets as generation does (${(edited.per_set_load ?? []).map(x => x.load_kg).join('/')})`, ramps(edited), edited.per_set_load)
  } else check('a ramping dumbbell floor press row exists', false)
}

// THE HEALTH LIST NOT READ IS CAUTIOUS IN CONDITIONING TOO (the lead's third review, item 2): RPE 7, no max-effort format,
// the capped interval dose, no jumps; the same as a condition, and the plain profile (read, none) is not.
{
  const { HEALTH_NOT_READ } = await import('../src/lib/health-conditions')
  const { hiitKindFor, rpeFor } = await import('../src/lib/workout-types')
  const { intervalSession } = await import('../src/lib/cardio-days')
  const { conditioningWeekFor } = await import('../src/lib/conditioning-week')
  const { jumpsHeldBack } = await import('../src/lib/jump-gates')
  const plain = ashleyBase({ training_experience: 'intermediate', age: 35, fitness_goal: 'fat_loss', concurrent_activities: [], training_base_weeks: 4 } as Partial<UserProfile>)
  const nr = { ...plain } as UserProfile; (nr as unknown as Record<symbol, boolean>)[HEALTH_NOT_READ] = true
  const ctx = { weekInBlock: 2, blockIndex: 2, isDeload: false }
  check('workout formats: a health list not read gets EMOM at RPE 7 (the plain profile gets a harder format at 8)',
    hiitKindFor(nr, 2) === 'emom' && rpeFor('hiit', nr, ctx) === 7 && hiitKindFor(plain, 2) !== 'emom' && rpeFor('hiit', plain, ctx) === 8,
    [hiitKindFor(nr, 2), rpeFor('hiit', nr, ctx), hiitKindFor(plain, 2), rpeFor('hiit', plain, ctx)])
  const iNr = intervalSession(nr, 2, 2, false), iPlain = intervalSession(plain, 2, 2, false)
  check('cardio intervals: a health list not read is capped (RPE 7, 30 s work, 90 s easy) as a condition is',
    iNr.targetRpe === 7 && iNr.rounds?.workSeconds === 30 && iNr.rounds?.restSeconds === 90 && iPlain.targetRpe === 8,
    [iNr.targetRpe, iNr.rounds, iPlain.targetRpe])
  const sportP = { ...plain, concurrent_activities: [{ name: 'Muay Thai', intensity: 0.8, days: ['Saturday'], movement_demands: [] }] } as unknown as UserProfile
  const sportNr = { ...sportP } as UserProfile; (sportNr as unknown as Record<symbol, boolean>)[HEALTH_NOT_READ] = true
  const shape = (['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const).map(d => ({ day: d, kind: (d === 'Monday' || d === 'Friday') ? 'upper' : 'rest' }))
  const cw = (p: UserProfile) => JSON.stringify(conditioningWeekFor(p as never, shape as never, 'Muay Thai'))
  check('the sport conditioning week: a health list not read is "never all-out" at RPE 7, as a condition is (the plain one reaches 8)',
    !/about 8 out of 10/.test(cw(sportNr)) && /about 7 out of 10, never all-out/.test(cw(sportNr)) && /about 8 out of 10/.test(cw(sportP)),
    [cw(sportNr).slice(0, 200), cw(sportP).slice(0, 200)])
  check('jumps: a health list not read holds them back (not known)', jumpsHeldBack(nr as never, { blockIndex: 2 }) === 'not_known' && jumpsHeldBack(plain as never, { blockIndex: 2 }) !== 'not_known',
    [jumpsHeldBack(nr as never, { blockIndex: 2 }), jumpsHeldBack(plain as never, { blockIndex: 2 })])
  // ...and the plan's own goal conditioning (getConditioningProfile): no recommended cardio above RPE 7 when not read.
  const maxCardioRpe = (plan: MesocycleWeek[]) => Math.max(0, ...plan.flatMap(w => w.days.map(d => (d.recommendedCardio as { targetRpe?: number } | undefined)?.targetRpe ?? 0)))
  // (A grid profile whose goal conditioning reaches RPE 8: a fat-loss dedicated day, measured 18 Dec 2026.)
  const cp = { ...buildProfile(generateAllCombinations().find(c => comboKey(c) === 'bodyweight|wrists|30-45|combat|intermediate|fat_loss|moderate|avoid')!), training_base_weeks: 4 }
  const cnr = { ...cp } as UserProfile; (cnr as unknown as Record<symbol, boolean>)[HEALTH_NOT_READ] = true
  const pPlan = gen('weekly-progression|conditioning-nr', cp), nPlan = gen('weekly-progression|conditioning-nr', cnr)
  check('the plan\'s goal conditioning: a health list not read never above RPE 7 (the plain plan goes higher)', maxCardioRpe(nPlan) > 0 && maxCardioRpe(nPlan) <= 7 && maxCardioRpe(pPlan) > 7, [maxCardioRpe(nPlan), maxCardioRpe(pPlan)])
}

/** Grid people and the lift banned, found by scanning: the replacement stood a pair of dumbbells over the estimate for two weeks. */
const BANNED_AT_THE_CEILING: [number, string][] = [[3673, 'Neutral-Grip Dumbbell Press'], [4328, 'Dumbbell Floor Press']]

// A HOLDING LIFTER AT THE ESTIMATE BUYS NO REP (heldAtEstimate's second half: a week with no 'ceiling' mark of its own,
// the weight at or over a fresh estimate, the same as the week before). A grid novice with a health condition, found by
// switching that half off and scanning 256 of them: hers is the hip thrust that then buys reps in weeks 14 and 15.
// Compounds only: a held isolation move buys reps by the lead's 19 Dec decision (repsFirstWhenHeld).
{
  const hp = { ...buildProfile(generateAllCombinations().find(c => comboKey(c) === 'full_gym|none|45-60|bodybuilding|novice|fat_loss|moderate|tolerate')!), health_conditions: ['high_blood_pressure'] } as UserProfile
  const plan = gen('weekly-progression|holding-repeat', hp)
  let atEst = 0, unmarked = 0
  const bought: string[] = []
  for (const w of plan) {
    if (w.is_deload || w.isCalibrationWeek) continue
    for (const d of w.days) for (const ex of d.exercises) {
      const entry = getExerciseEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null || !isExternallyLoaded(entry) || entry.prescription_type === 'distance_load' || entry.mechanics_tier === 'tier3_isolation' || !categorize(entry)) continue
      if (smallestStepKg(entry) / ex.suggested_load_kg > smallLoadStepShare(entry)) continue
      const est = prescribeLoad(entry, hp, { targetRpeLabel: ex.intensity, repRangeLabel: ex.reps, sets: ex.sets, isFirstBlock: (w.block_number ?? 1) === 1 }).starting_weight_kg
      if (est == null || ex.suggested_load_kg < est) continue
      atEst++
      if (ex.load_hold !== 'ceiling') unmarked++
      if (ex.rep_bump === 'bought') bought.push(`w${w.week_number} ${ex.name} ${ex.suggested_load_kg}x${ex.reps} (est ${est})`)
    }
  }
  check(`a holding lifter at the estimate buys no rep (${atEst} rows at it, ${unmarked} of them held by that half alone)`, atEst >= 5 && unmarked >= 1 && bought.length === 0, bought.slice(0, 4))
  // (W4, the lead's CSCS decision on W3's note) A HELD TRUNK OR ISOLATION MOVE CLIMBS REPS, THEN HOLDS: never frozen with no
  // lever ('held'), and its reps are bought only where the weight still fits the estimate at them (3 bought here, measured).
  let isoHeld = 0, isoBought = 0
  const isoOver: string[] = []
  // (Its own person, the one this was measured on: the lifter above is chosen for a compound.)
  const ip = { ...buildProfile(generateAllCombinations().find(c => comboKey(c) === 'full_gym|none|60-90|hybrid|novice|functional|low|tolerate')!), health_conditions: ['high_blood_pressure'] } as UserProfile
  const isoPlan = gen('weekly-progression|holding-repeat', ip)
  for (const w of isoPlan) {
    if (w.is_deload || w.isCalibrationWeek) continue
    for (const d of w.days) for (const ex of d.exercises) {
      const entry = getExerciseEntry(ex.name)
      if (!entry || entry.mechanics_tier !== 'tier3_isolation' || ex.suggested_load_kg == null) continue
      // (Frozen where one more rep still fitted the estimate; a repeat because no rep fits is the ceiling doing its job, 27 Dec 2026.)
      if (ex.rep_bump === 'held' && (prescribeLoad(entry, ip, { targetRpeLabel: ex.intensity, repRangeLabel: ex.reps.replace(/\d+/g, n => String(Number(n) + 1)), sets: ex.sets, isFirstBlock: (w.block_number ?? 1) === 1 }).starting_weight_kg ?? 0) >= ex.suggested_load_kg) isoHeld++
      if (ex.rep_bump !== 'bought') continue
      isoBought++
      const est = prescribeLoad(entry, ip, { targetRpeLabel: ex.intensity, repRangeLabel: ex.reps, sets: ex.sets, isFirstBlock: (w.block_number ?? 1) === 1 }).starting_weight_kg
      if (est != null && ex.suggested_load_kg > est + 1e-9) isoOver.push(`w${w.week_number} ${ex.name} ${ex.suggested_load_kg}x${ex.reps} > est ${est}`)
    }
  }
  check(`a held isolation move climbs reps rather than freezing (${isoBought} reps bought, ${isoHeld} frozen)`, isoBought >= 2 && isoHeld === 0, { isoBought, isoHeld })
  check('...and never past its estimate at the reps it buys (a holding lifter)', isoOver.length === 0, isoOver.slice(0, 4))

  // THE CEILING HOLDS ON EVERY ROAD, EVERY LIFT, EVERY LOADING WEEK (27 Dec 2026): the never-drops floor and the reps a held weight
  // climbs by put a plate over the estimate on 1 row in 45 for people with a health condition. Grid people, and two bans.
  const grid = generateAllCombinations()
  const overIn = (person: UserProfile, weeks: MesocycleWeek[], before?: MesocycleWeek[]) => {
    const over: string[] = []; let rows = 0, repeats = 0
    weeks.forEach((w, wi) => { if (!w.is_deload && !w.isCalibrationWeek) w.days.forEach((d, di) => d.exercises.forEach(ex => {
      const entry = getExerciseEntry(ex.name)
      if (!entry || ex.suggested_load_kg == null || ex.tier === 'tier_0_primer' || entry.prescription_type === 'distance_load' || !isExternallyLoaded(entry) || !categorize(entry)) return
      if (before?.[wi].days[di].exercises.some(x => x.name === ex.name)) return
      rows++; if (ex.rep_bump === 'held' && ex.load_hold) repeats++
      const est = prescribeLoad(entry, person, { targetRpeLabel: ex.intensity, repRangeLabel: ex.reps, sets: ex.sets, isFirstBlock: (w.block_number ?? 1) === 1 }).starting_weight_kg
      if (est != null && ex.suggested_load_kg > est + 1e-9) over.push(`w${w.week_number} ${ex.name} ${ex.suggested_load_kg}x${ex.reps} > est ${est}`)
    })) })
    return { over, rows, repeats }
  }
  const people = grid.filter(c => /^(full_gym|home_gym|minimalist)\|/.test(comboKey(c))).filter((_, i) => i % 211 === 79)
  let rows = 0, repeats = 0
  const over: string[] = []
  for (const c of people) {
    const person = { ...buildProfile(c), health_conditions: ['high_blood_pressure'] } as UserProfile
    const r = overIn(person, gen(`weekly-progression|ceiling|${comboKey(c)}`, person))
    rows += r.rows; repeats += r.repeats; over.push(...r.over.map(o => `${comboKey(c)}: ${o}`))
  }
  check(`a health condition: no printed loading week stands over the estimate at its own reps and effort (${people.length} people, ${rows} rows, ${repeats} held as a repeat)`, rows > 2000 && repeats >= 5 && over.length === 0, over.slice(0, 4))

  const { banExerciseFromMesocycle } = await import('../src/lib/mesocycle-edit')
  let banRows = 0
  const banOver: string[] = []
  for (const [i, name] of BANNED_AT_THE_CEILING) {
    const person = { ...buildProfile(grid.filter(c => /^(full|home)/.test(comboKey(c)))[i]), id: undefined, health_conditions: ['high_blood_pressure'] } as unknown as UserProfile
    const before = gen(`s${i}`, person)
    console.log = () => {}; console.warn = () => {}
    try {
      const r = overIn(person, await banExerciseFromMesocycle({ mesocycle: before, profile: person, bannedName: name, exclusions: [name] } as Parameters<typeof banExerciseFromMesocycle>[0]), before)
      banRows += r.rows; banOver.push(...r.over)
    } finally { console.log = realLog; console.warn = realWarn }
  }
  check(`...nor a ban's replacement, held at one weight while its reps climb (${banRows} rows)`, banRows >= 4 && banOver.length === 0, banOver.slice(0, 4))
}

// 10. THE LEAD'S REVIEW OF W3 (19 Dec 2026), item 6: A HELD WEEK EQUALS THE WEEK BEFORE, EXACTLY, on every road. Every
// 73rd grid profile, each slot's consecutive loading weeks in one block: a week marked held ('ceiling') prints the week
// before's weight. Measured before the fix (every 37th): 493 of 2,221 held weeks differed, all a plate or two up.
console.log('\n10. The lead\'s review of W3')
{
  const combos = generateAllCombinations().filter((_, i) => i % 73 === 0)
  let held = 0
  const differ: string[] = []
  for (const c of combos) {
    const plan = gen(comboKey(c), buildProfile(c))
    const last = new Map<string, { w: number; b: number; kg: number }>()
    for (const w of plan) {
      if (w.is_deload || w.isCalibrationWeek) continue
      for (const d of w.days) for (const e of d.exercises) {
        if (e.suggested_load_kg == null) continue
        const k = `${d.day}|${e.name}`, a = last.get(k)
        if (a && a.b === (w.block_number ?? 1) && a.w === w.week_number - 1 && e.load_hold === 'ceiling') {
          held++
          if (e.suggested_load_kg !== a.kg) differ.push(`${comboKey(c)} ${e.name} w${a.w} ${a.kg} -> ${e.suggested_load_kg}`)
        }
        last.set(k, { w: w.week_number, b: w.block_number ?? 1, kg: e.suggested_load_kg })
      }
    }
  }
  check(`every held week prints the week before's weight (${held} held pairs over ${combos.length} profiles)`, held >= 100 && differ.length === 0, differ.slice(0, 4))
  // The rule itself, as literals: held at the week before; a cap that still lets it rise is a climb; a ceiling brings it down.
  check('pinHeldWeek: a cap at or under last week holds AT last week; a cap that lets it rise is a climb; a lower ceiling comes down',
    JSON.stringify(pinHeldWeek(100, true, 100)) === '{"kg":100,"bound":true}' && JSON.stringify(pinHeldWeek(102.5, true, 100)) === '{"kg":102.5,"bound":false}'
      && JSON.stringify(pinHeldWeek(97.5, true, 100)) === '{"kg":97.5,"bound":true}' && JSON.stringify(pinHeldWeek(105, false, 100)) === '{"kg":105,"bound":false}',
    [pinHeldWeek(100, true, 100), pinHeldWeek(102.5, true, 100), pinHeldWeek(97.5, true, 100)])
}

// 10b. (W4, item 8) A HEALTH LIST NOT READ REACHES THE COACH AS "not known", and the coach reads it as cautious.
{
  const { readFileSync } = await import('node:fs')
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  const server = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  const { HEALTH_LIST_NOT_KNOWN: clientWords } = await import('../src/lib/health-conditions')
  const nk = await import('../supabase/functions/chat-gemini/health-not-known.ts')
  check('the chat sends "not known" for the conditions AND pregnancy when the list was not read, never none / false',
    /health_conditions:\s*healthConditionsKnown\(profile\)\s*\?[^\n]*:\s*HEALTH_LIST_NOT_KNOWN/.test(chat) && /pregnant:\s*healthConditionsKnown\(profile\)\s*\?[^\n]*:\s*HEALTH_LIST_NOT_KNOWN/.test(chat))
  check('...in the same words the coach\'s server listens for', clientWords === nk.HEALTH_LIST_NOT_KNOWN && nk.healthListNotKnown({ health_conditions: clientWords }) && nk.healthListNotKnown({ pregnant: clientWords }) && !nk.healthListNotKnown({ health_conditions: '', pregnant: false }))
  check('the server: "not known" never reads as PREGNANT (a strict true), and gets the cautious line in place of "none"',
    /\$\{context\.pregnant === true \? `- THEY ARE PREGNANT/.test(server) && /\$\{healthListNotKnown\(context\) \? `- \$\{HEALTH_NOT_KNOWN_LINE\}` : `- What a doctor has said to watch/.test(server)
      && /no harder than 7 out of 10/.test(nk.HEALTH_NOT_KNOWN_LINE) && /sprint, jump or impact/.test(nk.HEALTH_NOT_KNOWN_LINE))
  check('the rulebook\'s RPE 7 / no sprints or jumps line covers a list NOT KNOWN', /A HEALTH CONDITION OR A PREGNANCY CHANGES LINE 2 AND 3:[^\n]*health list is NOT KNOWN[^\n]*no harder than 7 out of 10[^\n]*sprint, jump/.test(server))
}

// 10c. (W4, item 8) PREGNANCY NOT KNOWN: no strength or power block, as pregnant (the plain profile keeps one).
{
  const { phaseSequenceFor } = await import('../src/lib/exercise-plan')
  const { HEALTH_NOT_READ } = await import('../src/lib/health-conditions')
  const plainP = ashleyBase({ training_experience: 'intermediate', fitness_goal: 'hypertrophy' } as Partial<UserProfile>)
  const nrP = { ...plainP } as UserProfile; (nrP as unknown as Record<symbol, boolean>)[HEALTH_NOT_READ] = true
  const heavy = (q: UserProfile) => phaseSequenceFor(q).filter(x => x === 'strength' || x === 'power')
  check('a health list not read: no strength or power block (the plain profile has one)', heavy(plainP).length > 0 && heavy(nrP).length === 0, [phaseSequenceFor(plainP), phaseSequenceFor(nrP)])
}

// 10d. (W4, item 10) WHERE THE ESTIMATE IS THE CAP AND THE STEP REACHES IT, IT ROUNDS DOWN. A grid beginner with a health
// condition (a holding lifter), bench at 8-10, RPE 6-7: the estimate prints as 30 (its nearest plate, measured 19 Dec
// 2026: the raw figure sits under 30), so a week stepping from 27.5 holds at 27.5, never the 30 past the cap.
{
  const hp = { ...buildProfile(generateAllCombinations().find(c => comboKey(c) === 'full_gym|none|30-45|functional|beginner|hypertrophy|low|love')!), health_conditions: ['blood_thinners'] } as UserProfile
  // (Blood thinners since 28 Dec 2026: they hold at the estimate too, and do not price it lighter as high blood pressure now does.)
  const bench = getExerciseEntry('Barbell Bench Press')!
  const est = prescribeLoad(bench, hp, { targetRpeLabel: 'RPE 6-7', repRangeLabel: '8-10', sets: 3, isFirstBlock: false }).starting_weight_kg
  const stepped = prescribeLoad(bench, hp, { targetRpeLabel: 'RPE 6-7', repRangeLabel: '8-10', sets: 3, isFirstBlock: false, unverifiedPreviousLoadingWeekKg: 27.5 })
  check('a holding lifter stepping into an estimate that rounds UP holds a plate under it (27.5, never 30)', est === 30 && stepped.starting_weight_kg === 27.5 && stepped.hold === 'ceiling', [est, stepped.starting_weight_kg, stepped.hold])
  // ...and the rounding alone never drops a week below the one before: from 30 (at the nearest plate) it holds at 30.
  const fromAt = prescribeLoad(bench, hp, { targetRpeLabel: 'RPE 6-7', repRangeLabel: '8-10', sets: 3, isFirstBlock: false, unverifiedPreviousLoadingWeekKg: 30 })
  check('...and a week already at the estimate\'s nearest plate holds there, never a plate down for the rounding', fromAt.starting_weight_kg === 30, fromAt.starting_weight_kg)
}

function hasFamily(entry: NonNullable<ReturnType<typeof getExerciseEntry>>): boolean {
  return ['squat', 'goblet_squat', 'bench', 'deadlift'].includes(categorize(entry) ?? '')
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} weekly-progression check(s) FAILED`); process.exit(1) }
console.log('All weekly-progression checks passed.')
