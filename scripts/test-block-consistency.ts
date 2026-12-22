/**
 * Step 5 gate — block-consistency.ts pure attendance + volume-hold logic.
 *
 * Exercises Ashley's own corrections directly: this only ever HOLDS volume
 * (never cuts below what it already was), the attendance bar is exactly
 * two-thirds (below triggers, exactly two-thirds does not), and matching is
 * positional (day + slot index), never by exercise name, since exercise
 * identity rotates between blocks by design.
 *
 * [6] (22 Dec 2026) runs the REAL sweep on the harness's fake store: a read that failed is NOT KNOWN, never "he missed
 * everything", so nothing is held, saved or said, and the next open decides once the read lands.
 */
// --- Environment shims (before any lib module runs) ---
const storeMap = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: (k: string) => storeMap.get(k) ?? null, setItem: (k: string, v: string) => { storeMap.set(k, String(v)) }, removeItem: (k: string) => { storeMap.delete(k) }, clear: () => { storeMap.clear() }, key: (i: number) => [...storeMap.keys()][i] ?? null, get length() { return storeMap.size } },
  configurable: true,
})
;(globalThis as unknown as { window: unknown }).window = globalThis
import { didBlockMissAttendance, countScheduledDays, holdVolumeAtPrevious, checkForConsistencyHold } from '../src/lib/block-consistency'
import { setSupabaseClient } from '../src/lib/supabase'
import type { WorkoutDay, Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
function check(label: string, condition: boolean, extra?: unknown) {
  ran++
  if (condition) {
    console.log(`  ok: ${label}`)
  } else {
    failures++
    console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`)
  }
}

function ex(overrides: Partial<Exercise>): Exercise {
  return { name: 'Placeholder', sets: 3, reps: '8-10', rest: '90s', substitution: '', ...overrides }
}
function day(dayName: string, exercises: Exercise[]): WorkoutDay {
  return { day: dayName, focus: 'Test', exercises }
}

async function main() {
  console.log('[1] didBlockMissAttendance — the exact two-thirds boundary')
  check('2 of 3 attended (exactly two-thirds) — does NOT trigger', !didBlockMissAttendance(3, 2))
  check('4 of 6 attended (exactly two-thirds) — does NOT trigger', !didBlockMissAttendance(6, 4))
  check('3 of 6 attended (half) — DOES trigger', didBlockMissAttendance(6, 3))
  check('1 of 3 attended — DOES trigger', didBlockMissAttendance(3, 1))
  check('full attendance never triggers', !didBlockMissAttendance(8, 8))
  check('zero attendance on a real schedule triggers', didBlockMissAttendance(8, 0))
  check('a block with nothing scheduled never triggers (no divide-by-zero)', !didBlockMissAttendance(0, 0))

  console.log('[2] countScheduledDays — pure date-range + weekday counting')
  const mwf = new Set(['Monday', 'Wednesday', 'Friday'])
  // 2026-01-01 is a Thursday; a 28-day block (4 weeks) should contain exactly 4 of each weekday.
  const count = countScheduledDays('2026-01-01', '2026-01-29', mwf)
  check('4-week block with a 3-day/week split has exactly 12 scheduled days', count === 12, count)
  const zeroRange = countScheduledDays('2026-01-01', '2026-01-01', mwf)
  check('an empty range counts zero', zeroRange === 0, zeroRange)
  const everyDay = countScheduledDays('2026-01-01', '2026-01-08', new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']))
  check('a full 7-day range with every weekday scheduled counts 7', everyDay === 7, everyDay)

  console.log('[3] holdVolumeAtPrevious — only ever caps an increase, never forces one')
  const previous: WorkoutDay[] = [
    day('Monday', [ex({ name: 'Barbell Bench Press', sets: 3 }), ex({ name: 'Incline DB Press', sets: 3 })]),
  ]
  const newHigher: WorkoutDay[] = [
    day('Monday', [ex({ name: 'Barbell Bench Press', sets: 4 }), ex({ name: 'Incline DB Press', sets: 3 })]),
  ]
  const held = holdVolumeAtPrevious(newHigher, previous)
  check('a slot that would increase (3 -> 4) is capped back to 3', held[0].exercises[0].sets === 3, held)
  check('a slot that was already equal (3 -> 3) is untouched', held[0].exercises[1].sets === 3, held)

  const newLower: WorkoutDay[] = [
    day('Monday', [ex({ name: 'Barbell Bench Press', sets: 2 })]),
  ]
  const heldLower = holdVolumeAtPrevious(newLower, [day('Monday', [ex({ name: 'Barbell Bench Press', sets: 3 })])])
  check('a slot that would already be LOWER (3 -> 2) is left alone, never forced back up', heldLower[0].exercises[0].sets === 2, heldLower)

  console.log('[4] holdVolumeAtPrevious — matches by day + slot position, never by exercise name')
  const previousRotated: WorkoutDay[] = [day('Monday', [ex({ name: 'Trap Bar Deadlift', sets: 3 })])]
  const newRotated: WorkoutDay[] = [day('Monday', [ex({ name: 'Barbell Deadlift', sets: 5 })])]
  const heldRotated = holdVolumeAtPrevious(newRotated, previousRotated)
  check('a rotated exercise in the SAME slot is still held (position match, not name match)', heldRotated[0].exercises[0].sets === 3, heldRotated)

  console.log('[5] holdVolumeAtPrevious — mismatched days/slots handled without crashing')
  const newWithExtraDay: WorkoutDay[] = [
    day('Monday', [ex({ name: 'A', sets: 5 })]),
    day('Tuesday', [ex({ name: 'B', sets: 5 })]), // no Tuesday in the previous block at all
  ]
  const previousMondayOnly: WorkoutDay[] = [day('Monday', [ex({ name: 'A', sets: 3 })])]
  const heldPartial = holdVolumeAtPrevious(newWithExtraDay, previousMondayOnly)
  check('the matched day (Monday) is still held', heldPartial[0].exercises[0].sets === 3, heldPartial)
  check('a day with no previous-block counterpart (Tuesday) is left completely alone', heldPartial[1].exercises[0].sets === 5, heldPartial)

  const newWithExtraSlot: WorkoutDay[] = [day('Monday', [ex({ name: 'A', sets: 5 }), ex({ name: 'B (unplanned add)', sets: 4 })])]
  const previousOneSlot: WorkoutDay[] = [day('Monday', [ex({ name: 'A', sets: 3 })])]
  const heldExtraSlot = holdVolumeAtPrevious(newWithExtraSlot, previousOneSlot)
  check('slot 0 (has a counterpart) is held', heldExtraSlot[0].exercises[0].sets === 3, heldExtraSlot)
  check('slot 1 (no counterpart in the shorter previous day) is left alone', heldExtraSlot[0].exercises[1].sets === 4, heldExtraSlot)

  console.log('[6] the sweep — a failed read of past sessions is not known, never "none"')
  const { makeFakeSupabase } = await import('../.tour-harness/fake-supabase')
  const PID = '00000000-0000-4000-8000-0000000000aa'
  const CREATED = '2026-10-05T12:00:00.000Z' // a Monday; block 2 begins 2 November
  const NOW = new Date('2026-11-03T12:00:00.000Z')
  const TRAIN = ['Monday', 'Wednesday', 'Friday']
  const plan = (): MesocycleWeek[] => Array.from({ length: 8 }, (_, i) => ({
    week_number: i + 1, block_number: i < 4 ? 1 : 2, week_in_block: (i % 4) + 1, phase: 'hypertrophy', coach_note: 'Week note.',
    days: TRAIN.map(d => day(d, [ex({ sets: i < 4 ? 3 : 5 })])),
  } as unknown as MesocycleWeek))
  // Every scheduled date of block 1 (12), and the first four of them.
  const blockDates = Array.from({ length: 28 }, (_, i) => new Date(Date.parse(CREATED) + i * 86400000).toISOString().slice(0, 10))
    .filter(d => TRAIN.includes(new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })))
  const globals = globalThis as unknown as { __failRead?: (t: string) => boolean }
  const sweep = async (dates: string[], failed: boolean) => {
    const db = { workout_sessions: dates.map((date, i) => ({ id: `s${i}`, profile_id: PID, date })), mesocycle_weeks: [] as unknown[] }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setSupabaseClient(makeFakeSupabase(db as any) as any)
    const run = async (failing: boolean) => {
      globals.__failRead = failing ? t => t === 'workout_sessions' : undefined
      const quiet = console.error
      if (failing) console.error = () => {}
      const r = await checkForConsistencyHold(PID, plan(), {} as UserProfile, CREATED, NOW).catch(() => null)
      console.error = quiet
      globals.__failRead = undefined
      return { sets: (r?.mesocycle ?? plan())[4].days[0].exercises[0].sets, said: r?.messages.length ?? -1, changed: !!r?.mesocycle, saved: db.mesocycle_weeks.length }
    }
    return { first: await run(failed), run }
  }
  check('(binds: block 1 schedules 12 sessions)', blockDates.length === 12, blockDates)
  const readMissed = await sweep(blockDates.slice(0, 4), false)
  check('read, 4 of 12 trained: the sets hold at the last block (3, not 5), said once, saved', readMissed.first.sets === 3 && readMissed.first.said === 1 && readMissed.first.saved === 4, readMissed.first)
  const readNone = await sweep([], false)
  check('read, none trained: a real zero still holds', readNone.first.sets === 3 && readNone.first.said === 1, readNone.first)
  const readAll = await sweep(blockDates, false)
  check('read, all trained: the block steps up (5) and nothing is said', readAll.first.sets === 5 && readAll.first.said === 0 && !readAll.first.changed, readAll.first)
  const unread = await sweep(blockDates, true)
  check('NOT READ, all trained: the sets are not held', unread.first.sets === 5 && !unread.first.changed, unread.first)
  check('...nothing is said about it', unread.first.said === 0, unread.first)
  check('...nothing is saved (no note marks this block as decided)', unread.first.saved === 0, unread.first)
  const later = await sweep(blockDates.slice(0, 4), true)
  const again = await later.run(false)
  check('NOT READ, then read on the next open: it is decided then, on the real count (4 of 12 holds)', !later.first.changed && later.first.saved === 0 && again.sets === 3 && again.said === 1 && again.saved === 4, { first: later.first, again })

  console.log(`\n${ran} checks ran.\n${failures === 0 ? 'PASS' : 'FAIL'} — ${failures} failure(s)`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch(err => { console.error('  FAIL: the gate crashed —', err); process.exit(1) })
