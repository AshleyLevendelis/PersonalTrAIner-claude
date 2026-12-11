// ---------------------------------------------------------------------------
// test:qa-walk — WHAT THE QA WALKER FOUND BY LIVING THROUGH WEEKS OF THE REAL APP (11 Dec 2026, Ashley: "I keep
// finding issues in the app ... I want you to find the issues and fix them").
//
// Each section is one defect found on the whole-app harness page at 390x844, held on a fixture where it BINDS:
//   [1] a carry's metres and a hold's seconds are not reps: they add nothing to a session's volume.
//   [2] the finish card's personal best never prints a bare weight lower than one lifted that session.
//
// A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------
import { setVolumeKg } from '../src/lib/session-derive'
import { sumVolumeAndSets } from '../src/lib/exercise-history'
import { computeSessionPRs, readingFor, EMPTY_PR_RECORD, type PRRecord } from '../src/lib/pr-engine'
import { bestFor } from '../src/lib/hold-best'
import type { ExerciseSetLog } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} — ${JSON.stringify(detail)?.slice(0, 500)}`) }
}

let n = 0
const log = (exercise_name: string, weight_kg: number, reps_completed: number, extra: Partial<ExerciseSetLog> = {}): ExerciseSetLog => ({
  id: `l${++n}`, user_id: 'u', session_id: 's', exercise_id: exercise_name.toLowerCase().replace(/\W+/g, '-'), exercise_name,
  set_number: n, weight_kg, reps_completed, is_bodyweight: weight_kg === 0, is_warmup: false, drop_index: 0, unit: 'kg', rpe: null,
  completed_at: '2026-09-23T10:00:00.000Z', date: '2026-09-23', ...extra,
} as unknown as ExerciseSetLog)

// ---------------------------------------------------------------------------
console.log('\n[1] A CARRY\'S METRES AND A HOLD\'S SECONDS ARE NOT REPS')
// His Squat & Carry day: Suitcase Carry 24 kg for 40 m, twice, counted 1,920 kg into the session's volume.
check('a carry (24 kg for 40 m) adds nothing to volume', setVolumeKg(log('Suitcase Carry', 24, 40)) === 0, setVolumeKg(log('Suitcase Carry', 24, 40)))
check('...nor a farmer\'s carry', setVolumeKg(log("Farmer's Walk", 30, 40)) === 0, setVolumeKg(log("Farmer's Walk", 30, 40)))
check('a loaded timed hold (seconds) adds nothing either', setVolumeKg(log('Farmer Squat Hold (Isometric Carry)', 20, 45)) === 0, setVolumeKg(log('Farmer Squat Hold (Isometric Carry)', 20, 45)))
check('a rep lift still counts reps x load: squat 100 kg x 10 is 1,000', setVolumeKg(log('Barbell Squats', 100, 10)) === 1000)
check('...and a dumbbell pair still both hands: 30 kg each for 8 is 480', setVolumeKg(log('Romanian Deadlifts', 30, 8)) === 480)
check('...and a name the catalogue does not know is counted as logged', setVolumeKg(log('Something I Made Up', 10, 10)) === 100)
const hist = sumVolumeAndSets([
  { weightKg: 100, repsCompleted: 10, exerciseName: 'Barbell Squats' },
  { weightKg: 24, repsCompleted: 40, exerciseName: 'Suitcase Carry' },
])
check('session history counts the same way: the carry adds 0, the sets still count 2', hist.totalVolumeKg === 1000 && hist.totalSets === 2, hist)

// ---------------------------------------------------------------------------
console.log('\n[2] THE SESSION\'S BEST IS THE SET, NEVER A BARE LOWER WEIGHT')
const before: Record<string, PRRecord> = { 'Barbell Squats': { ...EMPTY_PR_RECORD, maxWeight: 110, maxE1RM: 110 * (1 + 11 / 30), date: '2026-09-16' } }
// 112.5 x 14 then 120 x 9 twice, over a best of 110 x 11. The estimate picks 112.5 x 14.
const day = [log('Barbell Squats', 112.5, 14), log('Barbell Squats', 120, 9), log('Barbell Squats', 120, 9)]
const hits = computeSessionPRs(before, day)
const squat = hits.find(h => h.exerciseName === 'Barbell Squats')
check('one record for the squat', hits.length === 1 && !!squat, hits)
const shown = squat ? bestFor(squat.exerciseName, readingFor(squat.result)) : ''
check('it is read as the SET (a best the estimate chose), not a weight', readingFor(squat!.result).kind === 'best_set', readingFor(squat!.result))
check('what is printed carries the reps: never "112.5kg" alone on a day he lifted 120', /112\.5\s*kg/.test(shown) && /14/.test(shown), shown)
// The day with ONE weight: the heaviest set wins outright and stays a plain weight record.
const plain = computeSessionPRs(before, [log('Barbell Squats', 115, 10), log('Barbell Squats', 115, 9)])
check('a day whose winner IS the heaviest load stays a weight record ("115kg")', plain[0] && readingFor(plain[0].result).kind === 'load', plain[0] && readingFor(plain[0].result))
// A lighter set's bodyweight flag never counts as heavier.
const bw = computeSessionPRs({ 'Push-Ups': { ...EMPTY_PR_RECORD, maxReps: 20, date: '2026-09-16' } }, [log('Push-Ups', 0, 25, { is_bodyweight: true })])
check('a bodyweight reps record is untouched', bw[0] && readingFor(bw[0].result).kind === 'reps', bw[0] && readingFor(bw[0].result))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) { console.log('test:qa-walk FAILED'); process.exit(1) }
console.log('test:qa-walk PASSED')
