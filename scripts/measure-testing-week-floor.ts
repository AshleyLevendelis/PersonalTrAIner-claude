// measure:testing-week-floor — how light the testing week prices hand-held weights (beta prep, 1 Dec 2026).
// Week 1 (the testing week) and week 2, every dumbbell or single-bell working slot, across a grid of people with no
// known lifts: how many sit on the 2 kg floor, and their median. Run before and after a change to the testing-week price.
import { generateMesocycle, setRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { loadingMode } from '../src/lib/load-prescription'
const rows: { w: number; kg: number; mode: string }[] = []
let plans = 0
for (const equipment of ['full_gym', 'home_gym', 'minimalist']) for (const exp of ['beginner', 'novice', 'intermediate', 'advanced'])
  for (const gender of ['female', 'male']) for (const goal of ['fat_loss', 'hypertrophy', 'functional']) for (const age of [30, 66]) {
    const kg = gender === 'female' ? 63 : 82
    const p: any = { id: 'm', age, gender, weight_kg: kg, height_cm: 170, activity_level: 'moderate', fitness_goal: goal, training_experience: exp, equipment_access: equipment, training_style: 'hybrid',
      training_days: ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((d, i) => ({ day: d, available: [0, 2, 4].includes(i) })),
      session_duration_preference: '45-60', injuries: [], dietary_preferences: [], recovery_capacity: 'moderate', conditioning_preference: 'tolerate' }
    setRandomSource(seededRngFromKey(`${equipment}${exp}${gender}${goal}${age}`))
    const weeks = generateMesocycle(p); plans++
    for (const w of [0, 1]) for (const d of weeks[w].days) for (const ex of d.exercises) {
      const e = getExerciseEntry(ex.name)
      if (!e || ex.tier === 'tier_0_primer' || e.mechanics_tier === 'primer' || ex.suggested_load_kg == null) continue
      const mode = loadingMode(e)
      if (mode === 'dumbbell' || mode === 'single_implement') rows.push({ w: w + 1, kg: ex.suggested_load_kg, mode })
    }
  }
for (const w of [1, 2]) {
  const r = rows.filter(x => x.w === w).map(x => x.kg).sort((a, b) => a - b)
  console.log(`week ${w}: ${r.length} hand-held slots over ${plans} plans; at 2 kg or less: ${r.filter(k => k <= 2).length} (${(100 * r.filter(k => k <= 2).length / r.length).toFixed(1)}%); median ${r[Math.floor(r.length / 2)]} kg`)
}
