// ---------------------------------------------------------------------------
// DOES THE PRINTED PLAN GO UP WEEK BY WEEK? A measurement, not a gate (17 Dec 2026, docs/plans/weekly-progression.md).
//
// Generates the 16-week plan, seeded, for the six Ashley-like profiles (and, with --grid=N, every Nth plan of the
// quality grid) and reads every LOADED lift (a kg on the card, not a warm-up drill) the way he would read the week view:
//   - inside a block, one loading week to the next: went UP, HELD (and whether the reps climbed instead), or went DOWN;
//     a hold is split by whether one step is a small-load step (over smallLoadStepShare of the weight: reps first is
//     right there) or a big-load step (a coach would add the weight);
//   - block on block: the best estimated max (Epley at the range's middle) in each block against the block before it,
//     per lift seen in both: ROSE / SAME / FELL;
//   - a block identical to an earlier one (same kg and reps every loading week) for the same lift.
// Prints the base profile's bench press and back squat week by week, as the plan doc does.
//
// Usage: npx tsx scripts/measure-printed-progression.ts [--grid=37]
// ---------------------------------------------------------------------------
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { isExternallyLoaded, smallestStepKg, smallLoadStepShare } from '../src/lib/load-prescription'
import { ashleyProfiles } from './measure-ashley-profiles'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

const realLog = console.log, realWarn = console.warn
function gen(key: string, profile: UserProfile): MesocycleWeek[] {
  setRandomSource(seededRngFromKey(key)); console.log = () => {}; console.warn = () => {}
  try { return generateMesocycle(profile) } finally { console.log = realLog; console.warn = realWarn; resetRandomSource() }
}

const mid = (reps: string): number | null => {
  const m = String(reps).match(/(\d+)\s*[-–]\s*(\d+)/)
  if (m) return (Number(m[1]) + Number(m[2])) / 2
  const n = String(reps).match(/^(\d+)$/)
  return n ? Number(n[1]) : null
}
const e1 = (kg: number, reps: string) => { const r = mid(reps); return r == null ? null : kg * (1 + r / 30) }

interface WeekRead { week: number; block: number; deload: boolean; testing: boolean; kg: number; reps: string }
/** One reading per lift per week: its heaviest slot (a light second day never stands for the lift). */
function readLifts(plan: MesocycleWeek[]): Map<string, WeekRead[]> {
  const out = new Map<string, WeekRead[]>()
  for (const w of plan) {
    const seen = new Map<string, WeekRead>()
    for (const d of w.days ?? []) for (const ex of d.exercises ?? []) {
      if (ex.tier === 'tier_0_primer') continue
      const kg = ex.suggested_load_kg
      if (kg == null || !(kg > 0)) continue
      const entry = getExerciseEntry(ex.name)
      if (!entry || !isExternallyLoaded(entry)) continue
      const prev = seen.get(ex.name)
      if (prev && prev.kg >= kg) continue
      seen.set(ex.name, { week: w.week_number, block: w.block_number ?? 1, deload: !!w.is_deload, testing: !!w.isCalibrationWeek, kg, reps: ex.reps })
    }
    for (const [n, r] of seen) { if (!out.has(n)) out.set(n, []); out.get(n)!.push(r) }
  }
  return out
}

const tally = { up: 0, heldRepsClimbed: 0, heldFlat: 0, down: 0, heldBigStep: 0, heldSmallStep: 0, heldBigStepReps: 0,
  blockRose: 0, blockSame: 0, blockFell: 0, identicalBlocks: 0, identicalMain: 0, identicalCompound: 0, compoundUp: 0, compoundHeld: 0, compoundDown: 0 }
const heldBigExamples = new Map<string, number>()
const fellExamples: string[] = []
const identicalMainExamples: string[] = []

function measure(plan: MesocycleWeek[], label: string) {
  for (const [name, reads] of readLifts(plan)) {
    const entry = getExerciseEntry(name)!
    const compound = entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'tier2_compound'
    const loading = reads.filter(r => !r.deload && !r.testing)
    for (let i = 1; i < loading.length; i++) {
      const a = loading[i - 1], b = loading[i]
      if (a.block !== b.block || b.week !== a.week + 1) continue
      if (b.kg > a.kg) { tally.up++; if (compound) tally.compoundUp++ }
      else if (b.kg < a.kg) { tally.down++; if (compound) tally.compoundDown++ }
      else {
        if (compound) tally.compoundHeld++
        if (b.reps !== a.reps) tally.heldRepsClimbed++; else tally.heldFlat++
        const step = smallestStepKg(entry)
        if (step / a.kg > smallLoadStepShare(entry)) tally.heldSmallStep++
        else {
          tally.heldBigStep++
          if (b.reps !== a.reps) tally.heldBigStepReps++
          heldBigExamples.set(name, (heldBigExamples.get(name) ?? 0) + 1)
        }
      }
    }
    // Block on block, by best estimated max.
    const byBlock = new Map<number, WeekRead[]>()
    for (const r of loading) { if (!byBlock.has(r.block)) byBlock.set(r.block, []); byBlock.get(r.block)!.push(r) }
    const blocks = [...byBlock.keys()].sort((x, y) => x - y)
    const best = (rs: WeekRead[]) => Math.max(...rs.map(r => e1(r.kg, r.reps) ?? 0))
    for (let i = 1; i < blocks.length; i++) {
      if (blocks[i] !== blocks[i - 1] + 1) continue
      const p = best(byBlock.get(blocks[i - 1])!), c = best(byBlock.get(blocks[i])!)
      if (!(p > 0) || !(c > 0)) continue
      if (c > p * 1.005) tally.blockRose++
      else if (c < p * 0.995) { tally.blockFell++; if (fellExamples.length < 12) fellExamples.push(`${label} ${name} b${blocks[i - 1]}->b${blocks[i]} ${p.toFixed(1)}->${c.toFixed(1)}`) }
      else tally.blockSame++
    }
    for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
      const sig = (rs: WeekRead[]) => rs.map(r => `${r.kg}x${r.reps}`).join('|')
      if (sig(byBlock.get(blocks[i])!) === sig(byBlock.get(blocks[j])!)) {
        tally.identicalBlocks++
        if (compound) tally.identicalCompound++
        if (entry.mechanics_tier === 'tier1_compound') { tally.identicalMain++; if (identicalMainExamples.length < 8) identicalMainExamples.push(`${label} ${name} b${blocks[i]}=b${blocks[j]} ${sig(byBlock.get(blocks[i])!)}`) }
      }
    }
  }
}

function printLift(plan: MesocycleWeek[], name: string) {
  const reads = readLifts(plan).get(name)
  if (!reads) { realLog(`  ${name}: not in this plan`); return }
  realLog(`  ${name}: ` + reads.map(r => `${r.week}${r.testing ? 'c' : r.deload ? 'd' : ''} ${r.kg}x${r.reps}`).join('  '))
}

const ash = ashleyProfiles()
realLog('Printed plan, week by week (c = testing week, d = deload):')
for (const p of ash) {
  const plan = gen(p.key, p.profile)
  if (p.label === 'base' || p.label === 'intermediate') {
    realLog(` ${p.label}`)
    for (const n of ['Barbell Bench Press', 'Barbell Squats', 'Front Squat', 'Trap Bar Deadlift', 'Deadlifts', 'Push Press', 'Renegade Row', 'Lateral Raises', 'Skull Crushers']) printLift(plan, n)
  }
  measure(plan, p.label)
}

const gridArg = process.argv.find(a => a.startsWith('--grid='))
let gridPlans = 0
if (gridArg) {
  const stride = Math.max(1, Number(gridArg.split('=')[1]) || 37)
  const combos = generateAllCombinations().filter((_, i) => i % stride === 0)
  for (const c of combos) { measure(gen(comboKey(c), buildProfile(c)), comboKey(c)); gridPlans++ }
}

realLog(`\nPlans: ${ash.length} Ashley-like${gridPlans ? ` + ${gridPlans} grid` : ''}`)
const pairs = tally.up + tally.heldRepsClimbed + tally.heldFlat + tally.down
realLog(`Loading week -> next loading week in a block (${pairs} lift-week pairs): up ${tally.up}, held ${tally.heldRepsClimbed + tally.heldFlat} (reps climbed ${tally.heldRepsClimbed}, flat ${tally.heldFlat}), down ${tally.down}`)
realLog(`  compounds only: up ${tally.compoundUp}, held ${tally.compoundHeld}, down ${tally.compoundDown}`)
realLog(`  holds where one step is a small-load step (over its small-load line, 8% or 12% for a main lift): ${tally.heldSmallStep}; big-load holds: ${tally.heldBigStep} (reps climbed on ${tally.heldBigStepReps})`)
realLog(`Block on block, best estimated max: rose ${tally.blockRose}, same ${tally.blockSame}, fell ${tally.blockFell}`)
realLog(`Blocks identical to an earlier block (same lift, same kg and reps every loading week): ${tally.identicalBlocks} (compounds ${tally.identicalCompound}, main lifts ${tally.identicalMain})`)
if (identicalMainExamples.length) realLog(`  main-lift examples:\n    ${identicalMainExamples.join('\n    ')}`)
const top = [...heldBigExamples.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
realLog(`Big-load holds by lift: ${top.map(([n, c]) => `${n} ${c}`).join(', ') || 'none'}`)
if (fellExamples.length) realLog(`Blocks that fell (first ${fellExamples.length}):\n  ${fellExamples.join('\n  ')}`)
