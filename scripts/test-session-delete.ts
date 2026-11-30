// test:session-delete — the words and the count for deleting a whole session (his ruling 29 Nov 2026, "Delete, with
// Undo"), and the testing-week sentence (the lead's trace, 29 Nov 2026: a testing-week session's weights stay in the
// plan after it is deleted, so the question says so before the tap). The writes are driven by verify:session-delete.
import { workingSetCount, deleteSessionQuestion } from '../src/lib/session-delete-words'
import { isTestingWeekDate } from '../src/lib/calibration-anchor'
import type { MesocycleWeek } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, ok: boolean, got?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}${got === undefined ? '' : ` — ${JSON.stringify(got)}`}`) }
}

console.log('\n1. One count: working sets, no build-ups, no drops')
const sets = [
  { is_warmup: true, drop_index: 0 }, { is_warmup: false, drop_index: 0 }, { is_warmup: false, drop_index: 0 },
  { is_warmup: false, drop_index: 0 }, { is_warmup: false, drop_index: 1 }, { is_warmup: false, drop_index: 2 }, { is_warmup: false },
]
check('1a. a build-up and two drops are not counted', workingSetCount(sets) === 4, workingSetCount(sets))
check('1b. a missing drop index is a set', workingSetCount([{ is_warmup: false }]) === 1)

console.log('\n2. The question')
check('2a. plain', deleteSessionQuestion('Monday 14 Sep', 3, false) === "Delete Monday 14 Sep's session, 3 sets?")
check('2b. one set, with cardio', deleteSessionQuestion('Monday 14 Sep', 1, true) === "Delete Monday 14 Sep's session, 1 set? Its cardio stays.")
check('2c. a testing-week session says its weights stay', deleteSessionQuestion('Monday 14 Sep', 3, false, true) === "Delete Monday 14 Sep's session, 3 sets? The weights it set for your next weeks stay as they are.")

console.log('\n3. Which dates are the testing week')
const week = (n: number, cal = false) => ({ week_number: n, block_number: 1, days: [], ...(cal ? { isCalibrationWeek: true } : {}) }) as unknown as MesocycleWeek
const meso = [week(1, true), week(2), week(3), week(4)]
const start = '2026-09-07T08:00:00' // a Monday
check('3a. a date in week 1 (the testing week) is', isTestingWeekDate(meso, start, '2026-09-09') === true)
check('3b. a date in week 2 is not', isTestingWeekDate(meso, start, '2026-09-16') === false)
check('3c. a plan with no testing week has none', isTestingWeekDate([week(1), week(2)], start, '2026-09-09') === false)
check('3d. no plan, no testing week', isTestingWeekDate(undefined, start, '2026-09-09') === false && isTestingWeekDate(meso, undefined, '2026-09-09') === false)

console.log(`\n${ran} checks ran.`)
if (failed > 0) { console.log(`${failed} FAILED`); process.exit(1) }
