// ---------------------------------------------------------------------------
// HARD STOPS MEANS HIS HARD STOPS (the lead's #4, 12 Dec 2026; keep-his-lifts.ts hardStopFor). A rebuild keeps a lift
// of his unless one of HIS hard stops (his rulings of 28 Nov 2026) rules it out: his never-again list, a joint his
// injuries list or a running ease-off protects, kit he does not have, her pregnancy rules. The generator's level, skill
// and style gates choose what the plan PICKS and never what he may keep; it had used the generator's pool, so a lift
// above his level, a machine version and a near-copy he chose were all "ruled out" and replaced.
//   1. a lift outside his level's pool, with his kit: kept (the fixture binds: the pool leaves it out)
//   2. a machine version he chose: kept with the kit; stopped for kit without it
//   3. a near-copy he chose: kept; stopped as a ban when its parent is on his never-again list
//   4. each stop names its reason: ban, injury, kit, pregnancy; nothing is ever 'level'
//   5. source: no pool in the stop, and 'level' is no stand-in reason
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { hardStopFor, hardStops } from '../src/lib/keep-his-lifts'
import { getConstrainedPool } from '../src/lib/exercise-plan'
import { EXERCISE_DATABASE, getExerciseEntry } from '../src/lib/exercise-db'
import { ensureNearCopies } from '../src/lib/near-copies-loader'
import { MACHINE_VERSIONS } from '../src/lib/exercise-machine-versions'
import { NEAR_COPIES } from '../src/lib/exercise-near-copies'
import { pregnancyExclusion } from '../src/lib/pregnancy-rules'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const him = {
  id: 'p-stops', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  equipment_access: 'full_gym', injuries: [], training_style: 'functional', training_experience: 'beginner',
  session_duration_preference: '45-60', health_conditions: [], due_date: null,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Friday'].includes(d) })),
} as unknown as UserProfile
const weeks: MesocycleWeek[] = [{ week_number: 1, block_number: 1, days: [] } as unknown as MesocycleWeek]

async function main() {
  await ensureNearCopies()
  const stop = hardStopFor(weeks, { exclusions: [], planCreatedAt: undefined })
  const keep = hardStops(weeks, { exclusions: [], planCreatedAt: undefined })

  console.log('\n1. A lift above his level, with his kit, stays')
  const pool = new Set(getConstrainedPool(him, [], { skipStyle: true }).map(e => e.name.toLowerCase()))
  const aboveLevel = EXERCISE_DATABASE.find(e => !e.retired && !e.log_only && !pool.has(e.name.toLowerCase()) && stop(him, 1, e.name) === null && (e.equipment ?? []).length > 0)
  check('the fixture binds: a lift his beginner pool leaves out, that no hard stop rules out', !!aboveLevel, aboveLevel?.name)
  check('...is kept by a rebuild', !!aboveLevel && keep(him, 1, aboveLevel.name))

  console.log('\n2. A machine version he chose')
  const machine = MACHINE_VERSIONS.map(([n]) => getExerciseEntry(n)).find(e => !!e && !pool.has(e.name.toLowerCase()))
  check('the fixture binds: a machine version the generator never picks (not in any pool)', !!machine && !getConstrainedPool({ ...him, training_experience: 'advanced' } as UserProfile, [], { skipStyle: true }).some(e => e.name === machine.name), machine?.name)
  check('...is kept with a full gym', !!machine && keep(him, 1, machine.name))
  const atHome = { ...him, equipment_access: 'bodyweight', kit_statements: [] } as unknown as UserProfile
  check('...and stopped for kit at home with no kit', !!machine && stop(atHome, 1, machine.name) === 'kit', machine && stop(atHome, 1, machine.name))

  console.log('\n3. A near-copy he chose')
  const near = NEAR_COPIES.map(([n, parent]) => ({ e: getExerciseEntry(n), parent })).find(x => !!x.e && x.e.log_only && stop(him, 1, x.e.name) === null)
  check('the fixture binds: a near-copy the app knows, log-only, not in his pool', !!near && !pool.has(near.e!.name.toLowerCase()), near?.e?.name)
  check('...is kept', !!near && keep(him, 1, near.e!.name))
  const banParent = hardStopFor(weeks, { exclusions: [near?.parent ?? '-'], planCreatedAt: undefined })
  check('...and stopped as a ban when the lift it is a version of is on his never-again list', !!near && banParent(him, 1, near.e!.name) === 'ban')

  console.log('\n4. Each stop names its reason')
  check('a lift on his never-again list: ban', hardStopFor(weeks, { exclusions: ['Barbell Squats'], planCreatedAt: undefined })(him, 1, 'Barbell Squats') === 'ban')
  const shoulders = { ...him, injuries: ['shoulders'] } as unknown as UserProfile
  check('a press with his shoulder on the injuries list: injury', stop(shoulders, 1, 'Overhead Press') === 'injury', stop(shoulders, 1, 'Overhead Press'))
  check('...and the same press with no injury stays', stop(him, 1, 'Overhead Press') === null)
  check('a barbell lift with no kit at home: kit', stop(atHome, 1, 'Barbell Squats') === 'kit')
  const pregnant = { ...him, gender: 'female', health_conditions: ['pregnancy'] } as unknown as UserProfile
  const jump = EXERCISE_DATABASE.find(e => !e.retired && pregnancyExclusion(e) === 'impact' && stop(him, 1, e.name) === null)
  check('a jumping move while pregnant: pregnancy', !!jump && stop(pregnant, 1, jump.name) === 'pregnancy', jump?.name)
  const reasons = new Set(EXERCISE_DATABASE.filter(e => !e.retired).flatMap(e => [stop(atHome, 1, e.name), stop(shoulders, 1, e.name), stop(pregnant, 1, e.name)]))
  check('across the catalogue the reasons are only ban, injury, kit, pregnancy or the health tick (or none)', [...reasons].every(r => r === null || ['ban', 'injury', 'kit', 'pregnancy', 'health'].includes(r)), [...reasons])

  console.log('\n5. Source')
  const src = strip(readFileSync('src/lib/keep-his-lifts.ts', 'utf8'))
  check('no generator pool decides what he may keep', !/getConstrainedPool\(/.test(src))
  check("'level' is no stand-in reason", !/'level'/.test(strip(readFileSync('src/lib/types.ts', 'utf8')).match(/export type StandInReason[^\n]*/)?.[0] ?? "'level'"))

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
