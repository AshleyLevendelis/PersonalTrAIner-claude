// ---------------------------------------------------------------------------
// MEASURE: the fat-loss calorie target across a grid of bodies (rank 18 of the coaching rulebook, 11 Dec 2026).
//
// For every age x sex x weight x height x activity, the target the app sets on a fat-loss goal, read through the
// shipped path (getMacroDerivation, the numbers "How your targets are set" shows). Prints a summary and a table of
// representative rows, so the same script run before and after a change gives a before/after.
//
// "Implied loss a week" uses the static 7,700 kcal a kilo, which the rulebook (N1) says OVERESTIMATES loss over time:
// it is what a starting estimate aims at, never a forecast.
//
// Usage: npm run measure:fat-loss-targets
// ---------------------------------------------------------------------------
import { getMacroDerivation } from '../src/lib/macro-calculator'
import type { UserProfile, ActivityLevel } from '../src/lib/types'

const base = (o: Partial<UserProfile>): UserProfile => ({
  age: 34, gender: 'female', height_cm: 165, weight_kg: 62, activity_level: 'moderate',
  fitness_goal: 'fat_loss', preferred_time: 'morning', bmr: 0, tdee: 0,
  equipment_access: 'full_gym', injuries: [], training_style: 'hybrid',
  training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'upper_lower', training_days: [], weekly_schedule: {},
  dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate', ...o,
} as UserProfile)

const KCAL_PER_KG = 7700
const AGES = [18, 25, 35, 50, 65, 75]
const ACT: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active']
const BODIES: { g: 'male' | 'female'; w: number; heights: number[] }[] = [
  ...[45, 52, 60, 68, 80, 95, 115, 140].map(w => ({ g: 'female' as const, w, heights: [152, 163, 175] })),
  ...[55, 65, 75, 85, 100, 120, 150].map(w => ({ g: 'male' as const, w, heights: [165, 178, 190] })),
]

interface Row { label: string; g: string; w: number; bmi: number; bmr: number; tdee: number; target: number; deficit: number; pctTdee: number; pctBwWeek: number; belowBmr: boolean; belowMin: boolean; floor: string }
const rows: Row[] = []
for (const b of BODIES) for (const h of b.heights) for (const age of AGES) for (const a of ACT) {
  const d = getMacroDerivation(base({ gender: b.g, weight_kg: b.w, height_cm: h, age, activity_level: a }))
  if (!d) continue
  // The calorie TARGET before the split re-derives it from grams: tdee + surplusKcal is the shown total; the goal's own
  // number is read through `goalTargetKcal` when the derivation carries it (after), else the shown total (before).
  const target = (d as unknown as { goalTargetKcal?: number }).goalTargetKcal ?? d.target.calories
  const deficit = d.tdee - target
  const min = b.g === 'male' ? 1800 : 1400
  rows.push({
    label: `${b.g === 'male' ? 'M' : 'F'} ${b.w}kg ${h}cm ${age}y ${a}`, g: b.g, w: b.w, bmi: Math.round(b.w / (h / 100) ** 2 * 10) / 10,
    bmr: d.bmr, tdee: d.tdee, target, deficit, pctTdee: Math.round(deficit / d.tdee * 1000) / 10,
    pctBwWeek: Math.round(deficit * 7 / KCAL_PER_KG / b.w * 1000) / 10,
    belowBmr: target < d.bmr, belowMin: target < min && target < d.tdee,
    floor: String((d as unknown as { floor?: { kind?: string } | null }).floor?.kind ?? ''),
  })
}

const pct = (n: number) => `${Math.round(n / rows.length * 1000) / 10}%`
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }
console.log(`\n${rows.length} fat-loss bodies (ages ${AGES.join('/')}, ${ACT.join('/')}).`)
console.log(`  target below BMR:                     ${rows.filter(r => r.belowBmr).length} (${pct(rows.filter(r => r.belowBmr).length)})`)
console.log(`  target below 1,400 F / 1,800 M:       ${rows.filter(r => r.belowMin).length} (${pct(rows.filter(r => r.belowMin).length)})`)
console.log(`  implied loss over 1% a week:          ${rows.filter(r => r.pctBwWeek > 1.0).length}`)
console.log(`  implied loss 0.25-0.75% a week:       ${rows.filter(r => r.pctBwWeek >= 0.25 && r.pctBwWeek <= 0.75).length} (${pct(rows.filter(r => r.pctBwWeek >= 0.25 && r.pctBwWeek <= 0.75).length)})`)
console.log(`  deficit over 25% of maintenance:      ${rows.filter(r => r.pctTdee > 25).length}`)
console.log(`  no deficit at all (floor = upkeep):   ${rows.filter(r => r.deficit <= 0).length}`)
console.log(`  median deficit ${median(rows.map(r => r.deficit))} kcal, median implied ${median(rows.map(r => r.pctBwWeek))}% a week`)
for (const g of ['female', 'male']) {
  const gs = rows.filter(r => r.g === g)
  console.log(`  ${g}: median implied ${median(gs.map(r => r.pctBwWeek))}%/wk; range ${Math.min(...gs.map(r => r.pctBwWeek))}-${Math.max(...gs.map(r => r.pctBwWeek))}%/wk`)
}
const floors = new Map<string, number>()
for (const r of rows) if (r.floor) floors.set(r.floor, (floors.get(r.floor) ?? 0) + 1)
if (floors.size) console.log(`  floors binding: ${[...floors].map(([k, v]) => `${k} ${v}`).join(', ')}`)

console.log('\nRepresentative rows (35y unless named):')
console.log('  body                               BMR   upkeep target deficit  %upkeep  %BW/wk  floor')
const pick = rows.filter(r => /(35y|18y|75y) (sedentary|moderate)$/.test(r.label) && /(163cm|178cm)/.test(r.label))
for (const r of pick) console.log(`  ${r.label.padEnd(34)} ${String(r.bmr).padStart(5)} ${String(r.tdee).padStart(6)} ${String(r.target).padStart(6)} ${String(r.deficit).padStart(7)} ${String(r.pctTdee).padStart(8)} ${String(r.pctBwWeek).padStart(7)}  ${r.floor}`)
