// ---------------------------------------------------------------------------
// test:fixture-values — NO GATE BUILDS A PERSON THE APP COULD NOT HOLD (the lead's ask, 4 Dec 2026, after the simulator
// drew activity levels the app does not have and got NaN calorie targets). Every hand-written `field: 'value'` in
// scripts/ and .tour-harness/ for an enumerated profile field must be a value src/lib/types.ts allows (read from the
// source at run time, profile-check.ts). A fixture that deliberately feeds an OLD stored value to the app's read path
// marks the line `// legacy value` and must sit beside a check that the app maps it to a real one; a check that plants a
// wrong value ON PURPOSE (to prove a detector catches it) marks it `// impossible on purpose`. Values in a loop over a
// field (`for (const session_duration_preference of ['30', ...])`) are read too.
// A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync, readdirSync } from 'node:fs'
import { typeValues } from './sim-users/profile-check'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} — ${JSON.stringify(detail)?.slice(0, 1200)}`) }
}

export const FIELD_TYPES: Record<string, string> = {
  activity_level: 'ActivityLevel', fitness_goal: 'FitnessGoal', equipment_access: 'EquipmentAccess',
  training_style: 'TrainingStyle', training_experience: 'TrainingExperience', session_duration_preference: 'SessionDuration',
  recovery_capacity: 'RecoveryCapacity', conditioning_preference: 'ConditioningPreference', workout_split_preference: 'WorkoutSplit',
  coaching_persona: 'CoachingPersona', start_preference: 'StartPreference', macro_calculation_mode: 'MacroCalculationMode',
}

export interface BadValue { file: string; line: number; field: string; value: string; legacy: boolean }
const MARKED = /\/\/\s*(legacy value|impossible on purpose)/i
/** Every `field: 'value'` for an enumerated field whose value the type does not allow. */
export function scanText(file: string, text: string): BadValue[] {
  const out: BadValue[] = []
  const lines = text.split('\n')
  for (const [field, type] of Object.entries(FIELD_TYPES)) {
    const ok = typeValues(type)
    const re = new RegExp(`\\b${field}\\s*:\\s*'([^']*)'`, 'g')
    const loop = new RegExp(`for \\(const ${field} of \\[([^\\]]*)\\]`, 'g')
    lines.forEach((l, i) => {
      const values = [...[...l.matchAll(re)].map(m => m[1]), ...[...l.matchAll(loop)].flatMap(m => [...m[1].matchAll(/'([^']*)'/g)].map(x => x[1]))]
      for (const v of values) if (!ok.includes(v)) out.push({ file, line: i + 1, field, value: v, legacy: MARKED.test(l) })
    })
  }
  return out
}

const files: [string, string][] = []
for (const dir of ['scripts', 'scripts/sim-users', '.tour-harness']) {
  for (const f of readdirSync(dir)) if (/\.(ts|tsx|mjs)$/.test(f) && f !== 'test-fixture-values.ts') files.push([`${dir}/${f}`, readFileSync(`${dir}/${f}`, 'utf8')])
}

console.log('1. The detector')
for (const t of Object.values(FIELD_TYPES)) check(`1a. ${t} found in types.ts`, typeValues(t).length > 0)
check('1b. an impossible value is found, and not marked', (() => { const b = scanText('x', "  activity_level: 'lightly_active',"); return b.length === 1 && !b[0].legacy })())
check('1c. a real value is not', scanText('x', "  activity_level: 'light', fitness_goal: 'hypertrophy'").length === 0)
check('1e. a value in a loop over the field is read', scanText('x', "for (const session_duration_preference of ['30', '45-60']) {").length === 1)
check('1f. a value planted on purpose is marked', scanText('x', "  x({ activity_level: 'nope' }) // impossible on purpose").every(b => b.legacy))
check('1d. a line marked legacy is found and marked', scanText('x', "  fitness_goal: 'build_muscle', // legacy value").every(b => b.legacy))

console.log('\n2. Every fixture')
const all = files.flatMap(([f, t]) => scanText(f, t))
const bad = all.filter(b => !b.legacy)
check(`2a. ${files.length} files: no impossible profile value outside a marked legacy line`, bad.length === 0, bad.map(b => `${b.file}:${b.line} ${b.field} '${b.value}'`))
check(`2b. the scan reached the fixtures (${files.length} files, over 500)`, files.length > 500)
check('2c. the grader\'s planted wrong word is found, marked', all.some(b => b.file.endsWith('test-coach-exam-grader.ts') && b.legacy))
console.log(`  (${all.filter(b => b.legacy).length} marked legacy or impossible on purpose)`)
for (const b of bad) console.log(`    ${b.file}:${b.line} ${b.field} '${b.value}'`)

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
