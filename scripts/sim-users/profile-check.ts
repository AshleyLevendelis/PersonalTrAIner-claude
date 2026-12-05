// ---------------------------------------------------------------------------
// A SIMULATED PERSON IS SOMEBODY THE APP COULD HOLD (the lead's catch, 4 Dec 2026: people.ts picked activity levels
// 'lightly_active' and 'moderately_active', which the app's type does not have, so the calorie targets came out NaN for
// most of the population and no rule could see it). Every enumerated field is checked against the union in
// src/lib/types.ts, READ FROM THE SOURCE at run time so the list cannot drift from the app; injuries and health
// conditions against the setup pickers; kit statements against the kit list; and the calorie targets must be finite.
//
// FOR ANY FIXTURE BUILDER (the lead's ask, 4 Dec 2026): a gate that hand-writes a profile calls
//   assertProfileHoldable(profile, 'test:my-gate fixture')            throws, naming every bad field
//   profileProblems(profile, { targets: false })                        a list, when no body is given on purpose
// so a profile the app could never hold fails loudly instead of measuring something impossible.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { INJURY_OPTIONS } from '../../src/lib/picker-options'
import { HEALTH_CONDITION_OPTIONS } from '../../src/lib/health-conditions'
import { KIT_ITEMS } from '../../src/lib/kit-list'
import { computeTargets } from '../../src/lib/nutrition-targets'
import type { UserProfile } from '../../src/lib/types'

const TYPES_SRC = readFileSync(new URL('../../src/lib/types.ts', import.meta.url), 'utf8')
const literals = (union: string) => [...union.matchAll(/'([^']+)'/g)].map(m => m[1])
/** The string literals of `export type Name = 'a' | 'b'` in types.ts. Empty when the type is not found (a check then fails). */
export function typeValues(name: string): string[] {
  const m = TYPES_SRC.match(new RegExp(`export type ${name} = ([^\\n]+)`))
  return m ? literals(m[1]) : []
}
/** An inline union on a UserProfile field (`preferred_time: 'morning' | 'evening'`). */
function fieldValues(field: string): string[] {
  const m = TYPES_SRC.match(new RegExp(`\\n\\s+${field}\\??: ('[^\\n]+)`))
  return m ? literals(m[1]) : []
}

const ENUM_FIELDS: Record<string, () => string[]> = {
  activity_level: () => typeValues('ActivityLevel'),
  fitness_goal: () => typeValues('FitnessGoal'),
  equipment_access: () => typeValues('EquipmentAccess'),
  training_style: () => typeValues('TrainingStyle'),
  training_experience: () => typeValues('TrainingExperience'),
  session_duration_preference: () => typeValues('SessionDuration'),
  recovery_capacity: () => typeValues('RecoveryCapacity'),
  conditioning_preference: () => typeValues('ConditioningPreference'),
  workout_split_preference: () => typeValues('WorkoutSplit'),
  macro_calculation_mode: () => typeValues('MacroCalculationMode'),
  coaching_persona: () => typeValues('CoachingPersona'),
  start_preference: () => typeValues('StartPreference'),
  preferred_time: () => fieldValues('preferred_time'),
  gender: () => fieldValues('gender'),
}
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** What is wrong with this profile, as the app would hold it. Empty when nothing is. */
export function profileProblems(p: UserProfile, opts: { targets?: boolean } = {}): string[] {
  const out: string[] = []
  const rec = p as unknown as Record<string, unknown>
  for (const [field, allowed] of Object.entries(ENUM_FIELDS)) {
    const ok = allowed()
    if (ok.length === 0) { out.push(`${field}: no type found in types.ts to check against`); continue }
    const v = rec[field]
    if (v != null && !ok.includes(String(v))) out.push(`${field}: '${v}' is not one of ${ok.join(' | ')}`)
  }
  const injuries = new Set(INJURY_OPTIONS.map(o => o.value))
  for (const i of p.injuries ?? []) if (!injuries.has(i)) out.push(`injuries: '${i}' is not a setup choice`)
  const conditions = new Set(HEALTH_CONDITION_OPTIONS.map(o => o.value))
  for (const c of p.health_conditions ?? []) if (!conditions.has(c)) out.push(`health_conditions: '${c}' is not a setup choice`)
  for (const s of (rec.kit_statements as { mode: string; items: string[] }[] | undefined) ?? []) {
    if (!typeValuesFrom('KitMode').includes(s.mode)) out.push(`kit_statements: mode '${s.mode}'`)
    for (const it of s.items) if (!(KIT_ITEMS as readonly string[]).includes(it)) out.push(`kit_statements: item '${it}'`)
  }
  for (const d of p.training_days ?? []) if (!DAYS.includes(d.day)) out.push(`training_days: '${d.day}'`)
  if (opts.targets !== false) {
    const t = computeTargets(p)
    if (!t) out.push('targets: none worked out')
    else for (const [k, v] of Object.entries(t)) if (!Number.isFinite(v) || v <= 0) out.push(`targets: ${k} is ${v}`)
  }
  return out
}

/** Throws when the profile holds a value the app would not accept (see the header). Returns the profile, so a fixture can wrap its literal. */
export function assertProfileHoldable<T extends object>(p: T, where: string, opts: { targets?: boolean } = {}): T {
  const problems = profileProblems(p as unknown as UserProfile, opts)
  if (problems.length) throw new Error(`${where}: a profile the app could not hold: ${problems.join('; ')}`)
  return p
}

const KIT_SRC = readFileSync(new URL('../../src/lib/kit-list.ts', import.meta.url), 'utf8')
function typeValuesFrom(name: string): string[] {
  const m = KIT_SRC.match(new RegExp(`export type ${name} = ([^\\n]+)`))
  return m ? literals(m[1]) : []
}
