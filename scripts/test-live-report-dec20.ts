// ---------------------------------------------------------------------------
// HIS LIVE REPORT OF 20 DEC 2026 (a Sunday rest day, week 5 of 16):
//   1. "I asked for a hotel workout but it wasn't added to my exercises." The chat said "started, on Exercise", and the
//      workout was there: under the whole rest-day card, ~1,350 px down an 844 px screen. A workout of his going on now
//      is drawn at the top of Exercise (isOwnWorkoutNow, OwnWorkoutNow). And the circuit's timer pill said "Start · 5 × 2
//      · Start · 10s countdown": it now says what the timer runs (circuitPillShape).
//   2. "See what changes" on the plan update was a wall of text: one summary line and the counts on the card, the day by
//      day behind Details, and a cardio session said by its name, never "Zone 2 ... ~60-70% max HR ... to ...".
//   3. The forecast of the weeks ahead read circuit stations as strength sets (historyRows, `progression`).
// The screen half is verify:live-report-dec20 (rest day) and verify:plan-update (the card).
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { isOwnWorkoutNow, type OwnWorkout } from '../src/lib/own-workout'
import { circuitPillShape, circuitRoundConfig } from '../src/lib/circuit-score'
import { startLabel } from '../src/lib/round-setup'
import { cardioShortName, describeShapeChanges, summariseUpdate, PLAN_UPDATE_WORDS } from '../src/lib/plan-update'
import { historyRows } from '../src/lib/exercise-history'
import type { MesocycleWeek, WorkoutDay } from '../src/lib/types'

let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

console.log('\n1. His own workout going on now is at the top of Exercise')
{
  const w = (over: Partial<OwnWorkout>): OwnWorkout => ({ id: 'a', date: '2026-12-20', name: '15-minute circuit', mode: 'live', startedAtIso: '2026-12-20T22:40:00Z', finishedAtIso: null, items: [], ...over })
  check('started today, not finished: going on now', isOwnWorkoutNow(w({}), '2026-12-20'))
  check('finished: not', !isOwnWorkoutNow(w({ finishedAtIso: '2026-12-20T23:00:00Z' }), '2026-12-20'))
  check('logged after the fact: not', !isOwnWorkoutNow(w({ mode: 'after' }), '2026-12-20'))
  check('started yesterday: not (it stays on its own day)', !isOwnWorkoutNow(w({ date: '2026-12-19' }), '2026-12-20'))
  const panel = strip(readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8'))
  const nowAt = panel.search(/<OwnWorkoutNow\s/)
  const restAt = panel.indexOf('<RestDayCard')
  check('Exercise draws it ABOVE the rest-day card (and every other day card)', nowAt > 0 && restAt > 0 && nowAt < restAt, { nowAt, restAt })
  const day = strip(readFileSync('src/components/exercise/OwnWorkoutDay.tsx', 'utf8'))
  check('...and the day\'s own list leaves it out, so it is never listed twice', /const listed = done\.filter\(w => !isOwnWorkoutNow\(w, today\) && !atTop\(w\.name\)\)/.test(day) && /\{listed\.map\(w =>/.test(day))
}

console.log('\n2. The circuit\'s timer pill says what the timer runs')
{
  const c = { name: '15-minute circuit', date: '2026-12-20', stations: 5, rounds: 2, workSeconds: 40, restSeconds: 20 }
  const shape = circuitPillShape(c)
  check('a rounds circuit: moves by rounds, its seconds on and off', shape === '5 moves × 2 rounds · 40s on, 20s off', shape)
  const pill = `${shape} · ${startLabel(10)}`
  check('the pill says "Start" once', (pill.match(/\bStart\b/g) ?? []).length === 1, pill)
  // The rounds are what the timer RUNS: the config's intervals divided by the moves.
  const cfg = circuitRoundConfig(c, 10)
  check('the numbers are the timer\'s: 5 x 2 = its 10 intervals of 40 s on, 20 s off', cfg.rounds === 10 && cfg.workSeconds === 40 && cfg.restSeconds === 20, cfg)
  const named = circuitPillShape({ ...c, stations: 4, rounds: 3, names: ['Squat', 'Push-up', 'Row', 'Plank'] })
  check('named stations: 4 moves × 3 rounds', /^4 moves × 3 rounds · 40s on, 20s off$/.test(named), named)
  check('one round is "1 round"', /^5 moves × 1 round · /.test(circuitPillShape({ ...c, rounds: 1 })), circuitPillShape({ ...c, rounds: 1 }))
  const scored = (format: 'amrap' | 'emom' | 'fortime') => circuitPillShape({ ...c, scored: { format, names: ['A', 'B', 'C'], targets: ['10', '10', '10'], blockMinutes: 12 } } as never)
  check('an AMRAP says its format and minutes', scored('amrap') === 'AMRAP 12 min', scored('amrap'))
  check('an EMOM says its minutes', scored('emom') === 'EMOM 12 min', scored('emom'))
  check('a For Time says its cap', scored('fortime') === 'For time · 12 min cap', scored('fortime'))
  check('no scored pill says "Start" itself', !['amrap', 'emom', 'fortime'].some(f => /Start/.test(scored(f as never))))
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('the chat\'s pill is the shape then the countdown\'s own Start', /`\$\{circuitPillShape\(cc\)\} · \$\{startLabel\(intervalLeadIn\)\}`/.test(chat))
}

console.log('\n3. The plan update\'s card: one line, numbers on tap; cardio by its name')
{
  const OLD = 'Zone 2 Aerobic Base (walking, cycling, swimming) — conversational pace, ~60-70% max HR'
  const NEW = 'Easy Aerobic Base (walking, cycling, swimming) — conversational pace: you can talk in full sentences'
  check('a cardio name has no zone, heart rate or bracket', cardioShortName(OLD) === 'Aerobic Base', cardioShortName(OLD))
  check('...the new name reads as itself', cardioShortName(NEW) === 'Easy Aerobic Base', cardioShortName(NEW))
  const lift = (n: number): WorkoutDay['exercises'] => Array.from({ length: n }, (_, i) => ({ name: `Lift ${i}`, sets: 3, reps: '8-10', rest: '90s', intensity: 'RPE 7' } as never))
  const day = (name: string, exercises: number, cardio: string | null, mins = 39): WorkoutDay => ({ day: name, focus: 'Full Body', exercises: lift(exercises), ...(cardio ? { recommendedCardio: { activity: cardio, duration: mins, targetRpe: 4, timing: 'post_session', reason: '' } } : {}) } as never)
  const week = (n: number, days: WorkoutDay[]): MesocycleWeek => ({ week_number: n, block_number: 2, week_in_block: 2, days } as never)
  const before = [week(6, [day('Monday', 5, OLD), day('Wednesday', 5, null), day('Friday', 6, null)])]
  const after = [week(6, [day('Monday', 6, NEW), day('Wednesday', 6, null), day('Friday', 6, null)])]
  const lines = describeShapeChanges(before, after, undefined).join(' ')
  check('the day by day never joins two long descriptions with "to", nor says max HR or Zone', !/max HR|Zone \d/.test(lines) && !/sentences, \d+ min/.test(lines), lines)
  check('...a cardio change is said by its name', /cardio becomes Easy Aerobic Base, 39 min/.test(lines), lines)
  const sameName = describeShapeChanges([week(6, [day('Monday', 5, OLD, 30)])], [week(6, [day('Monday', 5, OLD, 40)])], undefined).join(' ')
  check('...the same session, longer, says its minutes', /Aerobic Base 30 to 40 min/.test(sameName), sameName)
  const s = summariseUpdate(before, after, { liveWeek: 6, today: '2026-01-01', planCreatedAt: undefined }, 2)
  check('the summary is one line: the typical session before and after', /^Your sessions ahead go from 5 to 6 exercises, about \d+ to \d+ min, on average\.$/.test(s.summary), s.summary)
  check('the counts: what changes, what stays, what is new', s.counts === '2 sessions change · 1 stays the same · 2 new exercises', s.counts)
  check('nothing new: the counts say none', summariseUpdate(before, after, { liveWeek: 6, today: '2026-01-01', planCreatedAt: undefined }, 0).counts === '2 sessions change · 1 stays the same')
  check('the same shape: the summary says it plainly', PLAN_UPDATE_WORDS.summary([6, 6], [40, 40]) === 'Your sessions ahead get the latest session shape.')
  const card = strip(readFileSync('src/components/exercise/PlanUpdateLine.tsx', 'utf8'))
  check('the card draws the summary and the counts, and the day by day only behind Details', /plan-update-summary/.test(card) && /plan-update-counts/.test(card) && /\{details && \(/.test(card) && card.indexOf('{details && (') < card.indexOf('plan-update-changes'))
}

console.log('\n4. The forecast never reads a circuit set as a strength set')
{
  const row = (over: Record<string, unknown>) => ({ session_id: 's1', completed_at: '2026-12-14T10:00:00Z', exercise_id: 'shoulder_press_machine', set_number: 1, weight_kg: 45, reps_completed: 8, rpe: null, is_bodyweight: false, drop_index: 0, ...over })
  const data = [row({}), row({ set_number: 2, weight_kg: 100, circuit: true })]
  check('for progression, a circuit set is left out', historyRows(data, 'u1', { progression: true }).map(r => r.weight_kg).join() === '45')
  check('history and bests still show it', historyRows(data, 'u1').map(r => r.weight_kg).join() === '45,100')
  const rf = strip(readFileSync('src/lib/reforecast.ts', 'utf8'))
  check('the forecast reads history for progression', /getExerciseHistory\(profileId, getExerciseId\(name\), 60, \{ strict: true, localDates: true, progression: true \}\)/.test(rf))
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
