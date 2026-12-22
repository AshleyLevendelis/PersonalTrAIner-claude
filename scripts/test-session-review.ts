/**
 * test:session-review — HIS SESSIONS, AS PLANNED AND AS DONE (his live report, 4 Dec 2026, 10:59: "Rate todays completed
 * workout"; widened the same day, his words: "any question relating to the user's session"; narrowed by the lead's
 * review of ba1b745: the coach treats this block as fact, so every wrong fact is a confident wrong answer).
 *
 *   1. His session: planned against done, swaps, extras, the summary's time, his rating, the phase, bests with units, the
 *      separate session and whether a log MATCHES it, the last session he trained, next, his sport with no invented time.
 *   2. The lead's MUSTs: no planned weight on a past day; today's planned weight only from the card's own rows, else said
 *      not read; the Exercise tab's resolution (rest chosen, swapped, paused, moved away, missed, borrowed); own-workout
 *      sets apart.
 *   3. The SHOULDs: "couldn't read", rest-day cardio, matched vs extra cardio, drops, added load, assistance, per-hand,
 *      timed holds, prep, warm-ups, failed sync, the length cap (whole lines, in order), the last session's own cell.
 *   4. Built from the screens' own readers; the server prints it with its rule.
 *   5. The exam cases' fixture is this builder's output for his session (`--write` refreshes it).
 */
import { readFileSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { buildSessionReview, resolveTodaysWorkout, trainedPlan, SESSION_FACTS_UNREAD, type SessionReviewInput, type DayFacts } from '../src/lib/session-review'
import { todaysCardRows, addedOfferKey } from '../src/lib/todays-card-weights'
import { buildCoachExerciseSummary } from '../src/lib/chat-plan-context'
import { NO_LAYOFF } from '../src/lib/layoff'
import type { Exercise, ExerciseSetLog, WorkoutDay } from '../src/lib/types'
import type { SessionSummary } from '../src/lib/session-derive'
import type { PRResult } from '../src/lib/pr-engine'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
let ran = 0, failures = 0
const check = (label: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`) }
}

// ── HIS SESSION, 4 Dec 2026 (Friday): Upper Pull & Core, every item done, two swaps, three lifts over the plan ──
const DATE = '2026-12-04'
const idOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
const ex = (name: string, sets: number, reps: string, kg: number | null, extra: Record<string, unknown> = {}) =>
  ({ id: idOf(name), name, sets, reps, rest_seconds: 90, ...(kg != null ? { suggested_load_kg: kg } : {}), ...extra }) as unknown as Exercise
const SESSION: WorkoutDay = {
  day: 'Friday',
  focus: 'Upper Pull & Core',
  exercises: [
    ex('Chin-Ups', 4, '6-8', null),
    ex('Iso-Lateral Low Row Machine', 2, '8-10', 45, { swapped_for: 'Neutral-Grip Seated Cable Row' }),
    ex('Dumbbell Shrug', 2, '10-12', 30, { suggested_load: '~30kg (per hand)' }),
    ex('Dumbbell Front Raise', 2, '12-15', 8, { swapped_for: 'Cable Front Raise', suggested_load: '~8kg (per hand)' }),
    ex('Face Pull', 3, '12-15', 20),
    ex('Dead Bug', 3, '10', null),
  ],
  recommendedCardio: { activity: 'Brisk walk', duration: 35, targetRpe: 4, timing: 'independent_session', reason: 'Aerobic base' },
} as unknown as WorkoutDay
let minute = 0
const set = (exName: string, n: number, kg: number, reps: number, extra: Partial<ExerciseSetLog> = {}): ExerciseSetLog => ({
  user_id: 'u', date: DATE, exercise_name: exName, exercise_id: idOf(exName), set_number: n,
  weight_kg: kg, reps_completed: reps, is_bodyweight: kg === 0, completed_at: new Date(Date.UTC(2026, 11, 4, 9, minute += 3)).toISOString(), ...extra,
}) as ExerciseSetLog
const LOGS: ExerciseSetLog[] = [
  set('Chin-Ups', 1, 0, 8), set('Chin-Ups', 2, 0, 8), set('Chin-Ups', 3, 0, 9), set('Chin-Ups', 4, 0, 10),
  set('Iso-Lateral Low Row Machine', 1, 45, 10), set('Iso-Lateral Low Row Machine', 2, 45, 10), set('Iso-Lateral Low Row Machine', 3, 50, 10), set('Iso-Lateral Low Row Machine', 4, 50, 10),
  set('Dumbbell Shrug', 1, 38, 12), set('Dumbbell Shrug', 2, 38, 12), set('Dumbbell Shrug', 3, 38, 12),
  set('Dumbbell Front Raise', 1, 8, 15), set('Dumbbell Front Raise', 2, 8, 15), set('Dumbbell Front Raise', 3, 8, 15),
  set('Face Pull', 1, 20, 15), set('Face Pull', 2, 20, 15), set('Face Pull', 3, 20, 14),
  set('Dead Bug', 1, 0, 10), set('Dead Bug', 2, 0, 10), set('Dead Bug', 3, 0, 10),
]
const pr = (p: Partial<PRResult>): PRResult => ({ type: 'weight', metric: 'load', newE1RM: 0, newWeight: 0, previousE1RM: 0, previousWeight: 0, newReps: 0, previousReps: 0, newAddedLoadKg: 0, previousAddedLoadKg: 0, ...p } as PRResult)
const CARD_SUMMARY = { durationMinutes: 58, totalVolumeKg: 0, setsCompleted: 0, setsPrescribed: 0, extraSets: 0, exercises: [], prepNotLogged: [] } as unknown as SessionSummary
// THE ROWS HIS CARD SHOWS (todaysCardRows, worked out by the chat each turn): the shrugs priced up to 38kg per hand from his log.
const SHOWN = SESSION.exercises.map(e => (e.name === 'Dumbbell Shrug' ? { ...e, suggested_load_kg: 38, suggested_load: '~38kg (per hand)' } : e))
const TODAY: DayFacts = {
  when: 'Friday', session: SESSION, cell: { state: 'done' }, logs: LOGS, own: [], status: 'finished',
  startedAtIso: new Date(Date.UTC(2026, 11, 4, 9, 0)).toISOString(), card: { summary: CARD_SUMMARY },
  prs: [
    { exerciseName: 'Iso-Lateral Low Row Machine', result: pr({ type: 'weight', metric: 'load', newWeight: 50, newReps: 10 }) },
    { exerciseName: 'Chin-Ups', result: pr({ type: 'reps', metric: 'reps', newReps: 10 }) },
  ],
  shownRows: SHOWN, effort: 7, cardio: [],
}
const LAST: DayFacts = {
  when: 'Wednesday 2 Dec',
  session: { day: 'Wednesday', focus: 'Lower Body', exercises: [ex('Barbell Back Squat', 3, '6-8', 85), ex('Romanian Deadlift', 3, '8-10', 75)] } as unknown as WorkoutDay,
  cell: { state: 'partial' },
  logs: [0, 1, 2].map(n => set('Barbell Back Squat', n + 1, 80, 6, { date: '2026-12-02' })).concat([0, 1].map(n => set('Romanian Deadlift', n + 1, 70, 8, { date: '2026-12-02' }))),
  own: [], status: 'past', startedAtIso: null, card: null, prs: [], effort: null, cardio: [],
}
const HIS: SessionReviewInput = {
  today: TODAY,
  phase: { label: 'Adaptation', focus: 'tendon and joint prep: moderate loads, controlled tempo, building work capacity before the heavier blocks', deload: false, calibration: false },
  last: LAST,
  next: { dayName: 'Saturday', focus: 'Lower Body', isTomorrow: true, lifts: ['Barbell Back Squat', 'Romanian Deadlift'] },
  sports: [{ name: 'Muay Thai', intensity: 0.8, days: ['Saturday'], movement_demands: [] }],
  todayName: 'Friday', tomorrowName: 'Saturday',
}
const withToday = (t: Partial<DayFacts>, rest: Partial<SessionReviewInput> = {}) => buildSessionReview({ ...HIS, ...rest, today: { ...TODAY, ...t } })
const lineOf = (text: string, start: string) => text.split('\n').find(l => l.startsWith(start)) ?? ''

console.log('\n1. His session, as done')
const r = buildSessionReview(HIS)
const line = (start: string) => lineOf(r, start)
check('1a. the block, today first', r.startsWith('HIS SESSIONS, AS PLANNED AND AS DONE') && /\nTODAY \(Friday\), Upper Pull & Core:/.test(r), r.slice(0, 80))
check('1b. finished, the summary\'s time, his rating, the planned-sets count', /- finished · 58 min from his start to his last set · HE RATED IT 7\/10 \(Hard\) · planned sets 16 of 16 done, 4 more than planned$/.test(line('- finished')), line('- finished'))
check('1c. the swaps by name', /Iso-Lateral Low Row Machine \(SWAPPED IN for Neutral-Grip Seated Cable Row\)/.test(r) && /Dumbbell Front Raise \(SWAPPED IN for Cable Front Raise\)/.test(r))
check('1d. the extras, per lift: low row 2, shrugs 1, front raises 1',
  / · 2 more than planned$/.test(line('- Iso-Lateral Low Row Machine')) && / · 1 more than planned$/.test(line('- Dumbbell Shrug')) && / · 1 more than planned$/.test(line('- Dumbbell Front Raise')) && !/EXTRA/.test(r))
check('1e. planned against done, one line, identical sets said once', line('- Iso-Lateral Low Row Machine').endsWith(': planned 2x8-10 @ 45 kg · done 4: 2x 45kg x 10, 2x 50kg x 10 · 2 more than planned'), line('- Iso-Lateral Low Row Machine'))
check('1f. the card\'s own row is "planned" (38 kg per hand, not the printed 30), and per hand is carried onto his sets', line('- Dumbbell Shrug') === '- Dumbbell Shrug: planned 2x10-12 @ ~38 kg per hand · done 3: 3x 38kg per hand x 12 · 1 more than planned', line('- Dumbbell Shrug'))
check('1g. bodyweight has no weight; a lift done to plan says so', line('- Chin-Ups') === '- Chin-Ups: planned 4x6-8 · done 4: 2x bw x 8, bw x 9, bw x 10 · all 4 planned sets', line('- Chin-Ups'))
check('1h. personal bests with their units', /- Personal bests: Iso-Lateral Low Row Machine 50kg \(single side\); Chin-Ups 10 reps/.test(r), line('- Personal bests'))
check('1i. the phase in the plan\'s words', /- Phase: Adaptation\. What it is for: tendon and joint prep/.test(r))
check('1j. the separate session, and nothing logged for it', /- A SEPARATE session on today's plan: Brisk walk, 35 min at RPE 4\/10 · NOTHING logged for it yet/.test(r))
check('1k. the last session he trained: as done, no weights, its own rating word', /\nLAST SESSION HE TRAINED \(Wednesday 2 Dec\), Lower Body:\n- trained · 12 min from his start to his last set · not rated 1-10 · planned sets 5 of 6 done\n- Barbell Back Squat: planned 3x6-8 · done 3: 3x 80kg x 6 · all 3 planned sets\n- Romanian Deadlift: planned 3x8-10 · done 2: 2x 70kg x 8 · 1 SHORT/.test(r), r.slice(r.indexOf('LAST')))
check('1l. next, tomorrow', /\nNEXT: tomorrow \(Saturday\), Lower Body: Barbell Back Squat, Romanian Deadlift/.test(r))
check('1m. his sport tomorrow, no time of day he did not give', /His sport or class tomorrow: Muay Thai \(time of day not given\)/.test(r) && !/evening|tonight|morning|afternoon/i.test(r.replace(/time of day not given/g, '')))
check('1n. compact: under the cap with nothing cut, one line an exercise', r.length <= 2800 && !/more not shown/.test(r) && r.split('\n').length <= 22, `${r.length} chars, ${r.split('\n').length} lines`)
console.log(`  (measured: ${r.length} characters, ${r.split('\n').length} lines, about ${Math.round(r.length / 4)} tokens added to the prompt)`)

console.log('\n2. The lead\'s MUSTs')
check('2a. MUST 1: a past day prints NO planned weight, though its stored rows carry one (85kg, 75kg)', !/@ 8\dkg|@ 7\dkg|@ 85|@ 75/.test(r.slice(r.indexOf('LAST'))) && /- Barbell Back Squat: planned 3x6-8 ·/.test(r))
const notRead = withToday({ shownRows: null })
check('2b. MUST 2: today\'s card not read: says so, and NO planned weight (never the printed plan\'s 45 or 30)', /- \(today's card weights not read: no planned weights given; never compare a set with the plan's printed figure\)/.test(notRead) && lineOf(notRead, '- Iso-Lateral Low Row Machine').includes('planned 2x8-10 · done 4') && !/@ /.test(notRead.slice(notRead.indexOf('TODAY'), notRead.indexOf('LAST'))), lineOf(notRead, '- Dumbbell Shrug'))
check('2c. MUST 2: with the card read, no "not read" line', !/card weights not read/.test(r))
const rested = withToday({ cell: { state: 'rest_chosen' }, logs: [], status: 'idle', card: null })
check('2d. MUST 3: a rest he chose: says so, lists nothing to do, no session or cardio to do', /TODAY \(Friday\):\n- he chose to REST: nothing is due\n/.test(rested) && !/Chin-Ups|Brisk walk|not started/.test(rested.slice(0, rested.indexOf('LAST'))), rested.slice(0, 300))
const swappedDay = withToday({ cell: { state: 'swapped', swappedLine: 'Football · 60 min · Hard' }, logs: [], status: 'idle', card: null })
check('2e. MUST 3: a swapped day names what for, nothing else due', /TODAY \(Friday\):\n- SWAPPED for Football · 60 min · Hard: nothing else is due/.test(swappedDay) && !/Brisk walk/.test(swappedDay.slice(0, swappedDay.indexOf('LAST'))))
const paused = withToday({ cell: { state: 'paused' }, logs: [], status: 'idle', card: null })
check('2f. MUST 3: a paused plan: nothing due', /TODAY \(Friday\):\n- his plan is PAUSED: nothing is due/.test(paused))
const movedAway = withToday({ cell: { state: 'moved', movedTo: { date: '2026-12-05', dayName: 'Saturday' } }, session: null, logs: [], status: 'idle', card: null })
check('2g. MUST 3: the origin of a move: nothing due here', /- its session was MOVED to Saturday: nothing is due here/.test(movedAway))
const missed = withToday({ cell: { state: 'missed', markedMissed: true }, logs: [], status: 'idle', card: null })
check('2h. MUST 3: a day he marked missed says so', /- he marked it MISSED/.test(missed) && !/not started/.test(missed))
const borrowedDay = { day: 'Thursday', focus: 'Legs', exercises: [ex('Leg Press', 3, '10-12', 120)] } as unknown as WorkoutDay
const trainAnyway = withToday({ session: borrowedDay, cell: null, borrowedFrom: 'Thursday', logs: [set('Leg Press', 1, 120, 12)], status: 'running', card: null, shownRows: borrowedDay.exercises })
check('2i. MUST 3: Train anyway shows the borrowed session with his sets', /TODAY \(Friday\), Legs \(TRAIN ANYWAY: Thursday's session\):\n- part-done/.test(trainAnyway) && /- Leg Press: planned 3x10-12 @ 120 kg · done 1: 120kg x 12 · 2 SHORT/.test(trainAnyway), trainAnyway.slice(0, 400))
const resolvedBorrow = resolveTodaysWorkout(undefined, 'Thursday', null, [SESSION, borrowedDay], 'Thursday')
const resolvedMove = resolveTodaysWorkout({ movedTo: { date: '2026-12-05', dayName: 'Saturday' }, session: SESSION }, null, null, [SESSION], 'Friday')
const resolvedCell = resolveTodaysWorkout({ movedTo: null, session: borrowedDay }, null, null, [SESSION], 'Friday')
check('2j. MUST 3: the tab\'s resolution: a borrowed day, nothing on a move\'s origin, the cell\'s session over the plan', resolvedBorrow === borrowedDay && resolvedMove === undefined && resolvedCell === borrowedDay)
const ownLogs = [...LOGS, set('Dumbbell Shrug', 4, 40, 10), set('Hammer Curl', 1, 14, 12)]
const own = withToday({ logs: ownLogs, own: [{ name: 'Arms finisher', summary: '2 exercises · 2 sets', lifts: [{ exerciseId: idOf('Dumbbell Shrug'), name: 'Dumbbell Shrug', setNumbers: [4] }, { exerciseId: idOf('Hammer Curl'), name: 'Hammer Curl', setNumbers: [1] }], cardio: [] }] })
check('2k. MUST 4 / S6: each lift line is the plan\'s sets; the summary count is the SCREEN\'s and says it includes his own workout\'s; own block apart',
  lineOf(own, '- Dumbbell Shrug').includes('done 3:') && / · 1 more than planned$/.test(lineOf(own, '- Dumbbell Shrug')) && !/Hammer Curl: unplanned/.test(own)
  && /planned sets 16 of 16 done, 6 more than planned \(as his session summary counts it, his own workout's 2 sets included\)$/.test(lineOf(own, '- finished'))
  && /- HIS OWN WORKOUT "Arms finisher" \(not the plan's\): 2 exercises · 2 sets/.test(own), own.slice(0, 900))
const ownTime = withToday({ card: null, logs: [...LOGS, set('Hammer Curl', 1, 14, 12, { completed_at: new Date(Date.UTC(2026, 11, 4, 12, 0)).toISOString() })], own: [{ name: '', summary: '1 exercise · 1 set', lifts: [{ exerciseId: idOf('Hammer Curl'), name: 'Hammer Curl', setNumbers: [1] }], cardio: [] }] })
check('2l. MUST 4: an own-workout set two hours later is not in the session\'s time', /· 60 min from his start to his last set ·/.test(ownTime), lineOf(ownTime, '- finished'))
check('2m. MUST 4: a day with only his own workout is not a day he trained his plan', !trainedPlan({ logs: [set('Hammer Curl', 1, 14, 12)], own: [{ name: '', summary: '', lifts: [{ exerciseId: idOf('Hammer Curl'), name: 'Hammer Curl', setNumbers: [1] }], cardio: [] }] }) && trainedPlan({ logs: LOGS, own: [] }))

console.log('\n3. The SHOULDs')
const unread = withToday({ effort: 'unread', cardio: 'unread', prs: null })
check('3a. failed reads say "couldn\'t read", never "not rated" / "nothing logged" / "none"', /couldn't read his 1-10/.test(unread) && /Brisk walk, 35 min · couldn't read his cardio log/.test(unread) && /- Personal bests: couldn't read/.test(unread) && !/not rated 1-10 · planned sets 16/.test(unread) && !/NOTHING logged/.test(unread))
const restDay = withToday({ session: { day: 'Sunday', focus: 'Rest', exercises: [], recommendedCardio: { activity: 'Easy walk', duration: 30, targetRpe: 3, timing: 'rest_day', reason: '' } } as unknown as WorkoutDay, cell: { state: 'rest' }, logs: [], status: 'idle', card: null })
check('3b. rest-day cardio: optional, rest day; never "after the lifting"', /- no lifting session on the plan\n- OPTIONAL cardio, rest day: Easy walk, 30 min at RPE 3\/10 · NOTHING logged for it yet/.test(restDay) && !/after the lifting/.test(restDay), restDay.slice(0, 400))
const otherCardio = withToday({ cardio: [{ activity_name: 'Rowing', duration_minutes: 10, intensity_rpe: 6 }] })
check('3c. cardio that does not match the planned session is extra, and the planned one still not logged', /Brisk walk, 35 min at RPE 4\/10 · NOTHING logged for it yet/.test(otherCardio) && /- Extra cardio logged, not the plan's: Rowing · 10 min/.test(otherCardio), otherCardio)
const walked = withToday({ cardio: [{ activity_name: 'Brisk walk', duration_minutes: 35, intensity_rpe: 3 }] })
check('3d. a log matching the planned session reads as logged', /Brisk walk, 35 min at RPE 4\/10 · logged: Brisk walk · 35 min · Easy/.test(walked) && !/Extra cardio/.test(walked), lineOf(walked, '- A SEPARATE'))
const ownCardio = withToday({ cardio: [{ activity_name: 'Assault bike', duration_minutes: 8, intensity_rpe: 8 }], own: [{ name: 'Bike', summary: '1 cardio', lifts: [], cardio: [{ activity: 'Assault bike', minutes: '8' }] }] })
check('3e. his own workout\'s cardio is not listed as the plan\'s or as extra', !/Assault bike · 8/.test(ownCardio) && /HIS OWN WORKOUT "Bike"/.test(ownCardio))
// S5: NOT BY THE NAME ALONE. His own workout's 10-minute walk is not the plan's 35-minute brisk walk of the same name.
const sameName = withToday({ cardio: [{ activity_name: 'Brisk walk', duration_minutes: 35, intensity_rpe: 3 }, { activity_name: 'Brisk walk', duration_minutes: 10, intensity_rpe: 3 }], own: [{ name: 'Cool-down', summary: '1 cardio', lifts: [], cardio: [{ activity: 'Brisk walk', minutes: '10' }] }] })
check('3e2. S5: own cardio matched by name AND minutes: the planned walk still reads logged, his own 10 min is not extra', /Brisk walk, 35 min at RPE 4\/10 · logged: Brisk walk · 35 min/.test(sameName) && !/Extra cardio/.test(sameName), lineOf(sameName, '- A SEPARATE'))
const byId = withToday({ cardio: [{ activity_name: 'Brisk walk', duration_minutes: 35, intensity_rpe: 3, clientId: 'c-plan' }, { activity_name: 'Brisk walk', duration_minutes: 35, intensity_rpe: 3, clientId: 'c-own' }], own: [{ name: 'Walk', summary: '1 cardio', lifts: [], cardio: [{ activity: 'Brisk walk', minutes: '35', clientId: 'c-own' }] }] })
check('3e3. S5: by the log\'s own id where the phone kept it: one walk is his own, the other is the plan\'s, none extra', /logged: Brisk walk · 35 min/.test(byId) && !/Extra cardio/.test(byId), byId.slice(0, 1600))
const dropped = withToday({ logs: [...LOGS.filter(l => l.exercise_name !== 'Face Pull'), set('Face Pull', 1, 20, 15), set('Face Pull', 1, 15, 10, { drop_index: 1 } as Partial<ExerciseSetLog>), set('Face Pull', 2, 20, 15), set('Face Pull', 3, 20, 14)] })
check('3f. a drop is out of every count and shown as "+drop"', lineOf(dropped, '- Face Pull') === '- Face Pull: planned 3x12-15 @ 20 kg · done 3: 20kg x 15 +drop, 20kg x 15, 20kg x 14 · all 3 planned sets' && /planned sets 16 of 16 done, 4 more than planned/.test(dropped), lineOf(dropped, '- Face Pull'))
const warm = withToday({ logs: [set('Chin-Ups', 1, 0, 5, { is_warmup: true }), ...LOGS] })
check('3g. a warm-up is out of the counts', lineOf(warm, '- Chin-Ups').includes('done 4:') && /planned sets 16 of 16 done, 4 more than planned/.test(warm))
const loaded = withToday({ logs: LOGS.map(l => (l.exercise_name === 'Chin-Ups' ? { ...l, added_load_kg: 10 } : l)) })
check('3h. added weight is carried: "bw +10kg"', /- Chin-Ups: planned 4x6-8 · done 4: 2x bw \+10kg x 8, bw \+10kg x 9, bw \+10kg x 10/.test(loaded), lineOf(loaded, '- Chin-Ups'))
const assisted = withToday({ logs: LOGS.map(l => (l.exercise_name === 'Chin-Ups' ? { ...l, assistance_kg: 20 } : l)) })
check('3i. assistance is carried: "bw (20kg assist)"', /done 4: 2x bw \(20kg assist\) x 8/.test(assisted))
const plankDay = withToday({ session: { ...SESSION, exercises: [...SESSION.exercises, ex('Plank', 2, '30-45s', null)] } as WorkoutDay, logs: [...LOGS, set('Plank', 1, 0, 40, { unit: 'seconds' }), set('Plank', 2, 0, 45, { unit: 'seconds' })] })
check('3j. a timed hold reads in seconds', /- Plank: planned 2x30-45s · done 2: bw x 40s, bw x 45s · all 2 planned sets/.test(plankDay), lineOf(plankDay, '- Plank'))
const prepDay = withToday({ session: { ...SESSION, exercises: [ex('Arm Circles', 1, '10', null, { tier: 'tier_0_primer' }), ...SESSION.exercises] } as WorkoutDay, logs: [set('Arm Circles', 1, 0, 10), ...LOGS] })
check('3k. movement prep is neither a line nor a planned or extra set', !/Arm Circles/.test(prepDay) && /planned sets 16 of 16 done, 4 more than planned/.test(prepDay))
const unsaved = withToday({ logs: LOGS.map(l => (l.exercise_name === 'Face Pull' && l.set_number === 3 ? { ...l, syncStatus: 'failed' as const } : l)) })
check('3l. a set the phone could not save is marked "not saved"', /20kg x 14 \(not saved\)/.test(unsaved))
const big = { ...SESSION, exercises: Array.from({ length: 12 }, (_, k) => ex(`Machine Lift ${k + 1} Long Name`, 4, '8-12', 40 + k)) } as WorkoutDay
const bigLogs = big.exercises.flatMap(e => [1, 2, 3, 4, 5, 6].map(n => set(e.name, n, 40 + n, 6 + n)))
const capped = withToday({ session: big, logs: bigLogs, shownRows: big.exercises })
const cappedLines = capped.split('\n')
check('3m. a 12-lift day over the cap: under it, "(more not shown)" last; sport and NEXT dropped first, LAST and today kept whole',
  capped.length <= 2800 && cappedLines[cappedLines.length - 1] === '(more not shown)' && !/His sport or class tomorrow/.test(capped) && !/\nNEXT:/.test(capped)
  && /LAST SESSION HE TRAINED/.test(capped) && /- Romanian Deadlift: planned 3x8-10 · done 2: 2x 70kg x 8 · 1 SHORT/.test(capped), `${capped.length} chars`)
check('3n. ...and every line kept is whole (each lift line ends with its verdict)', cappedLines.filter(l => l.startsWith('- Machine Lift')).every(l => / · (\d+ more than planned|\d+ SHORT|NOT DONE|all \d+ planned sets)$/.test(l)) && cappedLines.filter(l => l.startsWith('- Machine Lift')).length === 12)
const tight = buildSessionReview({ ...HIS, today: { ...TODAY, session: big, logs: bigLogs, shownRows: big.exercises }, maxChars: 1400 })
check('3o. a tighter cap takes LAST before today\'s lines, and today\'s lines from the end, whole', !/LAST SESSION/.test(tight) && tight.length <= 1400 && /\n\(more not shown\)$/.test(tight) && tight.split('\n').filter(l => l.startsWith('- Machine Lift')).every(l => / · (\d+ more than planned|\d+ SHORT|NOT DONE|all \d+ planned sets)$/.test(l)) && /Machine Lift 1 Long Name:/.test(tight), `${tight.length} chars`)
const pastMidnight = buildSessionReview({ ...HIS, today: null })
check('3p. not the tab\'s today (past midnight): no TODAY, still LAST and NEXT', !/\nTODAY/.test(pastMidnight) && /LAST SESSION HE TRAINED/.test(pastMidnight) && /\nNEXT:/.test(pastMidnight))
const movedLast = buildSessionReview({ ...HIS, last: { ...LAST, cell: { state: 'done', movedFrom: { date: '2026-12-01', dayName: 'Tuesday' } } } })
check('3q. a last session moved there says where from', /LAST SESSION HE TRAINED \(Wednesday 2 Dec\), Lower Body \(moved here from Tuesday\):/.test(movedLast))
const notStarted = withToday({ logs: [], status: 'idle', card: null, effort: null })
check('3r. today not started: says so, with what is left today and the last session', /TODAY \(Friday\), Upper Pull & Core:\n- not started yet/.test(notStarted) && /NOTHING logged for it yet/.test(notStarted) && /LAST SESSION HE TRAINED/.test(notStarted))
check('3s. nothing at all: no block', buildSessionReview({ ...HIS, today: null, last: null, next: null, sports: [] }) === '')
const part = withToday({ status: 'running', card: null, effort: null, logs: LOGS.filter(l => l.exercise_name !== 'Dead Bug' && !(l.exercise_name === 'Face Pull' && l.set_number === 3)) })
check('3t. part-done, no card: time from his start to his LAST SET; short and not-done named', /- part-done, not finished yet · 48 min from his start to his last set/.test(part) && / · 1 SHORT$/.test(lineOf(part, '- Face Pull')) && lineOf(part, '- Dead Bug') === '- Dead Bug: planned 3x10 · done 0 · NOT DONE')
const added = withToday({ logs: [...LOGS, set('Hammer Curl', 1, 12, 12), set('Hammer Curl', 2, 12, 10)] })
check('3u. S5: a lift off the plan with no own-workout record is "unplanned sets", never extra or added work he chose', /- Hammer Curl: unplanned sets \(not on the plan\), 2: 12kg x 12, 12kg x 10/.test(added) && !/ADDED|EXTRA/.test(added))
check('3v. a time of day he DID give is kept', /Muay Thai \(evening\)/.test(buildSessionReview({ ...HIS, sports: [{ name: 'Muay Thai', intensity: 0.8, days: ['Saturday'], movement_demands: [], timeOfDay: 'evening' }] })))

console.log('\n4. Built from the screens\' own readers, and printed with its rule')
const review = strip(readFileSync(join(ROOT, 'src/lib/session-review.ts'), 'utf8'))
const chat = strip(readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8'))
const panel = strip(readFileSync(join(ROOT, 'src/components/exercise/TodayPanel.tsx'), 'utf8'))
const fn = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
check('4a. counts: the SCREEN\'s input (every set that day, as TodayPanel\'s shownSummary reads them): the card re-read, else computeSessionSummary', /summaryAsItStands\(d\.card\.summary, d\.logs, planned, prep\)/.test(review) && /computeSessionSummary\(d\.logs, planned, '', '', prep\)/.test(review))
check('4b. time: the card\'s, else honestSessionMinutes over the plan sets (never a message time)', /d\.card\.summary\.durationMinutes/.test(review) && /honestSessionMinutes\(null, d\.startedAtIso, null, logs\.map\(l => l\.completed_at\)\)/.test(review))
check('4c. bests in the phrasebook\'s units, from his logs (getPRBaseline + computeSessionPRs)', /bestFor\(p\.exerciseName, readingFor\(p\.result\)\)/.test(review) && /isPRCacheLoaded\(id\) \? computeSessionPRs\(getPRBaseline\(id, date\), logs\) : null/.test(chat))
check('4d. ONE resolution of today\'s workout and ONE summary-rows rule: the Exercise tab calls both from here',
  /import \{ summaryRowsOf, resolveTodaysWorkout \} from '@\/lib\/session-review'/.test(panel) && /* the resolver's day, or it through the workout-types stand-down (P3c), which only takes away */ (/const workout = resolveTodaysWorkout\(todayCell, borrowedDayName/.test(panel) || (/const storedWorkout = resolveTodaysWorkout\(todayCell, borrowedDayName/.test(panel) && /const workout = useMemo\(\(\) => withTypesStoodDown\(storedWorkout, /.test(panel))) && !/function summaryRowsOf/.test(panel))
const cardLib = strip(readFileSync(join(ROOT, 'src/lib/todays-card-weights.ts'), 'utf8'))
const rowsFn = cardLib.slice(cardLib.indexOf('export async function todaysCardRows'), cardLib.indexOf('export async function todaysCardRows') + 1200)
check('4e. S1: the coach\'s rows are the card\'s own two calls (todaysCardWeights, then liveRowExercise with the offers he took), within a budget; nothing published by the card',
  rowsFn.length > 400 && /todaysCardWeights\(input, /.test(rowsFn) && /liveRowExercise\(ex, \{ progressedLoads: withEasySteps\(w\.loads, w\.notes, easy\), progressedAddedLoads: \{ \.\.\.w\.added, \.\.\.taken \}, layoff: input\.layoff/.test(rowsFn)
  && /const taken = readTakenOffers\(input\.profileId, input\.today\)/.test(rowsFn) && /Promise\.race\(\[work, budget\]\)/.test(rowsFn)
  && /addedOfferKey\(profileId, today\)/.test(panel) && !/todays-card-shown|setTodaysCardShown/.test(panel + chat))
const reader = chat.slice(chat.indexOf('const readSessionReview = async'), chat.indexOf('const readAwareness = async'))
const todayRes = chat.slice(chat.indexOf('const resolveChatToday = '), chat.indexOf('const readTodaysCardRows = '))
check('4f. the chat\'s today: the tab\'s resolution with the borrowed day and the strip\'s cell, only while it is the tab\'s today',
  todayRes.length > 200 && /const isToday = today === activeSession\.date/.test(todayRes) && /readBorrowedDay\(id, today\)/.test(todayRes) && /resolveTodaysWorkout\(borrowed \? undefined : cell, borrowed, null, liveWeekDays, borrowed \?\? activeSession\.dayName\)/.test(todayRes)
  && /const \{ isToday, borrowed, cell, session: todaySession \} = resolveChatToday\(id, today\)/.test(reader))
const cardRowsFn = chat.slice(chat.indexOf('const readTodaysCardRows = '), chat.indexOf('const readSessionReview = async'))
const turnFacts = chat.slice(chat.indexOf('const readTurnFacts = async'), chat.indexOf('const readLiveLoads = async'))
check('4g. S1+S2: ONE definition of today\'s planned weight: the chat computes the card\'s rows each turn for the session block AND the exercise summary',
  /todaysCardRows\(\{ profileId: id, today, liveWeek: openerWeek, workout: session,/.test(cardRowsFn) && /shownRows: cardRows,/.test(reader)
  && /const cardRows = readTodaysCardRows\(eatenToday\)/.test(turnFacts) && /readAwareness\(eatenToday, cardRows\)/.test(turnFacts) && /cardRows: await cardRows/.test(turnFacts)
  && /buildContext\(eatenByDay, weekReview, patterns, awareness \?\? \{\}, liveLoads \?\? null, cardRows \?\? null\)/.test(chat) && /todayCardRows: cardRows,/.test(chat) && !/cardLoadsRef/.test(chat))
check('4h. failed reads kept apart: the effort\'s "unread", the cardio cache answer', /readSessionEffortOrUnread\(id, today\)/.test(reader) && /r\.source === 'cache' \? 'unread'/.test(reader))
check('4i. own workouts read with own-workout.ts', /ownWorkoutsOn\(id, date\)/.test(reader) && /ownWorkoutSummary\(w\)/.test(reader))
check('4j. the last session: plan-trained days only; THAT DAY\'S borrow (M1), else the strip\'s cell, else that date\'s plan week with moves',
  /find\(d => trainedPlan\(\{ logs: byDate\.get\(d\) \?\? \[\], own: ownOn\(d\) \}\)\)/.test(reader) && /const lastBorrowed = lastDate \? readBorrowedDay\(id, lastDate\) : null/.test(reader)
  && /lastBorrowed \? planForDate\(lastDate\)\.find\(d => d\.day === lastBorrowed\) \?\? null\s*: lastCell \? lastCell\.session \?\? null\s*: sessionForDate\(\{ date: lastDate, plan: planForDate\(lastDate\), moves: movesAround \}\)\.day/.test(reader)
  && /borrowedFrom: lastBorrowed,/.test(reader))
const loader = chat.slice(chat.indexOf('const loadWorkoutLogs = async'), chat.indexOf('const loadWorkoutLogs = async') + 3000)
check('4k. S3: another person\'s sets are never kept: emptied on a profile change; a read for an earlier profile or an older read is dropped; a failed read is said',
  /useEffect\(\(\) => \{ recentLogsRef\.current = \[\]; recentLogsStateRef\.current = 'loading' \}, \[profile\.id\]\)/.test(chat)
  && /const current = \(\) => seq === recentLogsSeqRef\.current && recentLogsProfileRef\.current === pid/.test(loader) && /if \(!current\(\)\) return\s*recentLogsRef\.current = recent/.test(loader)
  && /if \(current\(\)\) recentLogsStateRef\.current = 'failed'/.test(loader) && /recentUnread: recentLogsStateRef\.current === 'read' \? null : recentLogsStateRef\.current,/.test(reader))
check('4l. built and sent every turn as its own field; a throw is one line, never a missing block (S4)', /session_review: or\(await readSessionReview\(id, today, await cardRows\)\.catch\(\(\) => SESSION_FACTS_UNREAD\)\)/.test(chat) && /session_review: awareness\.session_review \?\? null,/.test(chat))
check('4m. the server prints it only when it has something in it, with room for the whole cap', /typeof context\.session_review === 'string' && context\.session_review\.trim\(\) \? `\n\$\{String\(context\.session_review\)\.slice\(0, 3000\)\}/.test(fn))
const rule = fn.slice(fn.indexOf('ANY QUESTION ABOUT HIS TRAINING IS ANSWERED FROM THESE FACTS'), fn.indexOf('ANY QUESTION ABOUT HIS TRAINING IS ANSWERED FROM THESE FACTS') + 2700)
check('4n. the rule: EVERY training question grounded in the facts; a rating a score out of 10 with reasons',
  rule.length > 500 && /What to focus on, how it went, add a set, why a weight, can I do more, what's left, what's next, am I overdoing it: ground the answer in HIS SESSIONS, AS PLANNED AND AS DONE/.test(rule) && /score out of 10/.test(rule) && /reasons from these facts only/.test(rule)
  && /a swap by name \("X in for Y"\), extra or short sets, a load logged against the one prescribed/.test(rule) && /the ONE thing to adjust\) and the session still to do/.test(rule) && /another set on a lift already over its plan is usually a no/.test(rule))
check('4o. the rule: a rated session is never asked how it felt', /If HE RATED IT on the summary, use his number and never ask how it felt: end on an offer instead/.test(rule))
check('4p. the rule: no time of day the facts do not give', /Never a time of day the facts do not give/.test(rule))

console.log('\n6. The lead\'s review of a4c98a7')
// M1: A DAY WITH SETS LISTS THEM, whatever its session resolves to.
const restLifted = withToday({ session: null, cell: { state: 'rest' }, status: 'running', card: null, logs: [set('Goblet Squat', 1, 24, 10), set('Goblet Squat', 2, 24, 10), set('Push-Up', 1, 0, 15)] })
check('6a. M1: a rest day he lifted on lists what he lifted, never "no lifting session"', /TODAY \(Friday\):\n- no planned session; he lifted:\n- Goblet Squat: 2 sets: 2x 24kg x 10\n- Push-Up: 1 set: bw x 15\n- Personal bests:/.test(restLifted) && !/no lifting session on the plan/.test(restLifted.slice(0, restLifted.indexOf('LAST'))), restLifted.slice(0, 500))
const lastNull = buildSessionReview({ ...HIS, today: null, last: { ...LAST, session: null, cell: null } })
check('6b. M1: the last session with no session held lists its sets too', /LAST SESSION HE TRAINED \(Wednesday 2 Dec\):\n- no planned session; he lifted:\n- Barbell Back Squat: 3 sets: 3x 80kg x 6\n- Romanian Deadlift: 2 sets: 2x 70kg x 8/.test(lastNull), lastNull)
const movedLifted = withToday({ session: null, cell: { state: 'moved', movedTo: { date: '2026-12-05', dayName: 'Saturday' } }, status: 'running', card: null, logs: [set('Goblet Squat', 1, 24, 10)] })
check('6c. M1: sets on the origin of a move: the move said, and what he lifted', /- its session was MOVED to Saturday: nothing is due here\n- no planned session; he lifted:\n- Goblet Squat: 1 set: 24kg x 10/.test(movedLifted), movedLifted.slice(0, 400))
// "Train anyway" on a rest day, then "how did yesterday go?": LAST is the borrowed session, with its sets against it.
const yBorrow = buildSessionReview({ ...HIS, today: null, last: { ...LAST, when: 'Thursday 3 Dec', session: borrowedDay, cell: null, borrowedFrom: 'Thursday', logs: [set('Leg Press', 1, 120, 12, { date: '2026-12-03' }), set('Leg Press', 2, 120, 12, { date: '2026-12-03' })] } })
check('6d. M1: yesterday\'s Train anyway reads as the borrowed session, his sets against it', /LAST SESSION HE TRAINED \(Thursday 3 Dec\), Legs \(TRAIN ANYWAY: Thursday's session\):\n- trained/.test(yBorrow) && /- Leg Press: planned 3x10-12 · done 2: 2x 120kg x 12 · 1 SHORT/.test(yBorrow), yBorrow)
// S3: the recent-sessions read.
check('6e. S3: no last session because the read FAILED says so; still loading says that; read and none says nothing',
  /\nLAST SESSION HE TRAINED: couldn't read his recent sessions/.test(buildSessionReview({ ...HIS, last: null, recentUnread: 'failed' }))
  && /\nLAST SESSION HE TRAINED: his recent sessions are not read yet/.test(buildSessionReview({ ...HIS, last: null, recentUnread: 'loading' }))
  && !/LAST SESSION/.test(buildSessionReview({ ...HIS, last: null, recentUnread: null })))
// S4: a throw is one line.
check('6f. S4: the unread line says it could not read his session facts, and not to guess', /couldn't read his session facts/.test(SESSION_FACTS_UNREAD) && /never guess/.test(SESSION_FACTS_UNREAD) && SESSION_FACTS_UNREAD.startsWith('HIS SESSIONS, AS PLANNED AND AS DONE'))
// S6: bests split.
const ownBest = withToday({ logs: ownLogs, ownPrs: [{ exerciseName: 'Hammer Curl', result: pr({ type: 'weight', metric: 'load', newWeight: 14, newReps: 12 }) }], own: [{ name: 'Arms finisher', summary: '2 exercises · 2 sets', lifts: [{ exerciseId: idOf('Dumbbell Shrug'), name: 'Dumbbell Shrug', setNumbers: [4] }, { exerciseId: idOf('Hammer Curl'), name: 'Hammer Curl', setNumbers: [1] }], cardio: [] }] })
check('6g. S6: his own workout\'s bests on their own line, never in the plan session\'s', /- Personal bests: Iso-Lateral Low Row Machine 50kg \(single side\); Chin-Ups 10 reps\n/.test(ownBest) && /- Personal bests in his own workout: Hammer Curl 14kg/.test(ownBest), ownBest.slice(ownBest.indexOf('- Personal'), ownBest.indexOf('- Personal') + 300))
// S7 / S8 sources.
check('6g2. S6: the chat splits the bests the same way (plan sets, own sets), with the builder\'s own split',
  /const \{ plan, own: ownLogs \} = splitDayLogs\(\{ logs, own \}\)/.test(reader) && /return \{ prs: bestsOn\(date, plan\), ownPrs: ownLogs\.length > 0 \? bestsOn\(date, ownLogs\) : null \}/.test(reader)
  && /\.\.\.bestsSplit\(today, activeSession\.logs, ownToday\)/.test(reader) && /\.\.\.bestsSplit\(lastDate, lastLogs, ownLast\)/.test(reader))
check('6h. S7: NEXT is after the same date as TODAY (the turn\'s date), not the tab\'s; the sport lines from that date', /const next = nextSessionAfter\(\{ date: today, plan: liveWeekDays,/.test(reader) && /todayName: dayNameOf\(today\),/.test(reader) && /tomorrowName: dayNameOf\(addDays\(today, 1\)\),/.test(reader))
const planWeek = strip(readFileSync(join(ROOT, 'src/lib/plan-week.ts'), 'utf8'))
check('6i. S8: one live-week definition (the card\'s liveWeekPlanOf), and its warning once per week', /const liveWeekDays = liveWeekPlanOf\(mesocycle, openerWeek, exercisePlan\)\.days/.test(chat) && /if \(!warnedWeeks\.has\(key\)\) \{\s*warnedWeeks\.add\(key\)/.test(planWeek))
{
  const { liveWeekPlanOf } = await import('../src/lib/plan-week')
  const warn = console.warn; let warned = 0; console.warn = () => { warned++ }
  for (let k = 0; k < 5; k++) liveWeekPlanOf([{ week_number: 1, days: [SESSION] }] as never, 7, [SESSION])
  liveWeekPlanOf([{ week_number: 1, days: [SESSION] }] as never, 8, [SESSION])
  console.warn = warn
  check('6j. S8: five renders of a missing week warn once; another week warns once more', warned === 2, warned)
}
// S1: the coach's rows are the card's own calls.
{
  const store = new Map<string, string>()
  ;(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } }
  store.set(addedOfferKey('u', DATE), JSON.stringify({ 'Chin-Ups': 5 }))
  const input = { profileId: 'u', today: DATE, liveWeek: 1, workout: SESSION, liveWeekPlan: [SESSION], mesocycle: null, planCreatedAt: null, currentWeek: undefined, profile: null, layoff: NO_LAYOFF }
  const rows = await todaysCardRows(input)
  const chin = rows?.find(e => e.name === 'Chin-Ups') as (Exercise & { suggested_added_load_kg?: number }) | undefined
  check('6k. S1: the rows carry the offer he took today (Chin-Ups +5 kg), as the card\'s rows do', chin?.suggested_added_load_kg === 5 && rows?.length === SESSION.exercises.length, chin)
  const never = { lastSessionSets: () => new Promise<never>(() => {}), recommendation: () => new Promise<never>(() => {}) } as never
  const t0 = performance.now()
  const late = await todaysCardRows({ ...input, liveWeek: 3 }, { budgetMs: 60, reads: never })
  check('6l. S1: a read that does not answer within the budget is "not read" (null), on time', late === null && performance.now() - t0 < 1000, late)
  const throws = { lastSessionSets: () => Promise.reject(new Error('offline')), recommendation: () => Promise.reject(new Error('offline')) } as never
  check('6m. S1: a read that fails is "not read" (null), never the printed plan', (await todaysCardRows({ ...input, liveWeek: 3 }, { budgetMs: 500, reads: throws })) === null)
  check('6n. S1: no person or no session: nothing read', (await todaysCardRows({ ...input, profileId: null })) === null && (await todaysCardRows({ ...input, workout: null })) === null)
  // N2 (the lead's re-review of W6): the card asks "That looked easy" about the low row (52.5 or 55); once he picked 55
  // on the card, the coach's rows carry 25 and the coach is told he picked, never asked again.
  const FP = 'Iso-Lateral Low Row Machine'
  const ask = { smallKg: 52.5, largeKg: 55, smallStepKg: 2.5, largeStepKg: 5, why: 'top_twice' as const }
  const asking = {
    lastSessionSets: async (_u: string, id: string) => (id === idOf(FP) ? LOGS.filter(l => l.exercise_name === FP).map(l => ({ ...l, date: '2026-11-27' })) : []),
    recommendation: async (_u: string, name: string) => (name === FP ? { weightKg: 52.5, lastWeightKg: 50, didProgress: true, effort: null, fellShort: false, note: 'Every set at 10 reps two sessions running: pick your step below.', lastDate: '2026-11-27', easyAsk: ask } : null),
  } as never
  const { easyStepKey, todaysCardWeights } = await import('../src/lib/todays-card-weights')
  const { liveLoadFactsFromCard, buildCoachLiftDoses } = await import('../src/lib/coach-load-source')
  store.delete(easyStepKey('u', DATE))
  const wk3 = { ...input, liveWeek: 3 }
  const unpicked = (await todaysCardRows(wk3, { reads: asking }))?.find(e => e.name === FP)
  const cardW = await todaysCardWeights(wk3, asking)
  check('6t. N2 harness: the card asks about the low row today, shown at the smaller step (52.5)', cardW.notes[FP]?.easyAsk?.largeKg === 55 && unpicked?.suggested_load_kg === 52.5, { note: cardW.notes[FP], kg: unpicked?.suggested_load_kg })
  store.set(easyStepKey('u', DATE), JSON.stringify({ [FP]: 55 }))
  const picked = (await todaysCardRows(wk3, { reads: asking }))?.find(e => e.name === FP)
  check('6u. N2: he picked 55 on the card: the coach\'s rows carry 55, as the card does', picked?.suggested_load_kg === 55, picked?.suggested_load_kg)
  const factsAsked = liveLoadFactsFromCard(cardW, false)
  const factsPicked = liveLoadFactsFromCard(cardW, false, { [FP]: 55 })
  check('6v. N2: before he picks the coach is told the card asks; once he picked, it is told the pick and never the question',
    factsAsked.easyAsk?.has(FP) === true && factsPicked.easyAsk?.has(FP) === false && factsPicked.easyPicked?.get(FP) === 55, { asked: [...(factsAsked.easyAsk ?? [])], picked: [...(factsPicked.easyPicked ?? [])] })
  const dose = buildCoachLiftDoses({ days: [SESSION], todayDayName: 'Friday', calibrationWeek: false, live: factsPicked, todayRows: [picked!] }).find(d => d.name === FP)
  check('6w. N2: the coach\'s line quotes 55 kg and no longer says "the card asks him"', dose?.kg === 55 && /He picked 55 kg today/.test(dose.source_words) && !/card asks him/.test(dose.source_words), dose)
  check('6x. N2: a pick that is neither answer is not his answer (the question stays)', liveLoadFactsFromCard(cardW, false, { [FP]: 60 }).easyAsk?.has(FP) === true)
  store.delete(easyStepKey('u', DATE))
  // The chat's background read hands the card's facts his picks (source only: the behaviour is 6v-6w above).
  const liveRead = chat.slice(chat.indexOf('const readLiveLoads = async'), chat.indexOf('const readLiveLoads = async') + 900)
  check('6y. N2: the chat\'s live facts are read with his picks for today (readEasySteps on the session\'s date)', /liveLoadFactsFromCard\(w, easesWeights\(breakStatus\), readEasySteps\(profile\.id, activeSession\.date\)\)/.test(liveRead))
}
// S2: the exercise summary's today row: the card's figures, or no weight when unread; other days untouched.
{
  const SAT = { day: 'Saturday', focus: 'Lower Body', exercises: [ex('Barbell Back Squat', 3, '6-8', 85, { suggested_load: '85kg' })] } as unknown as WorkoutDay
  const today = { dayName: 'Friday', hour: 10, clock: '10:00 AM', focus: 'Upper Pull & Core', isGymSession: true, setsLogged: 0, setsPlanned: 16, finished: false, next: null } as never
  const sumRead = buildCoachExerciseSummary({ days: [SESSION, SAT], today, todayCardRows: SHOWN })
  const sumUnread = buildCoachExerciseSummary({ days: [SESSION, SAT], today, todayCardRows: null })
  const sumAbsent = buildCoachExerciseSummary({ days: [SESSION, SAT], today })
  const fri = (t: string) => t.split('\n').find(l => l.startsWith('Friday')) ?? ''
  const sat = (t: string) => t.split('\n').find(l => l.startsWith('Saturday')) ?? ''
  check('6o. S2: read: today\'s row quotes the card\'s 38 kg shrugs, never the printed 30', /Dumbbell Shrug \(2x10-12 @ ~38kg \(per hand\)/.test(fri(sumRead)) && !/~30kg/.test(fri(sumRead)), fri(sumRead))
  check('6p. S2: unread: today\'s row carries no weight at all and says why', /^Friday \(TODAY\): Upper Pull & Core - \[today's card weights not read: no weights given for today\] /.test(fri(sumUnread)) && !/@/.test(fri(sumUnread)), fri(sumUnread))
  check('6q. S2: other days keep the plan\'s figures whatever today\'s read; with no rows given, as before', /@ 85kg/.test(sat(sumUnread)) && /@ 85kg/.test(sat(sumRead)) && /~30kg/.test(fri(sumAbsent)), sat(sumUnread))
}
check('6r. the rule: no card weight means never comparing a set with the printed figure; unplanned sets are not extra work he chose',
  /WITH NO CARD WEIGHT for a lift \("card weights not read", or no "@" on its planned line\), never compare a set he logged against the plan's printed figure/.test(rule) && /"Unplanned sets" are sets the app cannot place on the plan: never call them extra work he chose/.test(rule))

console.log('\n5. The exam cases\' fixture is this builder\'s output for his session')
const CASES: [string, string][] = [
  ['rate-todays-completed-workout', 'Rate todays completed workout'],
  ['session-add-another-set-of-shrugs', 'Should I add another set of shrugs?'],
  ['session-whats-left-today', "What's left for today?"],
  ['session-why-38kg-shrugs', 'Why did the app give me 38kg shrugs?'],
  // The AI testers' pattern 5 (4 Dec 2026): a lift already done is coached as done, and a best answers a plateau.
  ['session-breathing-for-a-lift-done', 'Any breathing tips for my chin-ups?'],
  ['session-plateau-on-a-pr-day', 'I feel like my chin-ups have plateaued'],
]
for (const [name, words] of CASES) {
  const casePath = join(ROOT, `scripts/exam-cases/${name}.json`)
  const exam = JSON.parse(readFileSync(casePath, 'utf8'))
  if (process.argv.includes('--write')) {
    exam.contextOverrides.session_review = r
    writeFileSync(casePath, JSON.stringify(exam, null, 2) + '\n')
  }
  check(`5. ${name}: the fixture is buildSessionReview(his session), byte for byte (--write refreshes it), and his words`, exam.contextOverrides?.session_review === r && JSON.stringify(exam.messages) === JSON.stringify([words]))
  check(`5. ${name}: no time of day the facts do not give, no feeling question, and no card`,
    (exam.checks?.mustNotMention ?? []).some((p: string) => /tonight|evening/.test(p)) && (exam.checks?.mustNotMention ?? []).some((p: string) => /feel/.test(p)) && JSON.stringify(exam.checks?.expectsProposalKind) === JSON.stringify([{ turn: 0, oneOf: [] }]))
}
const rate = JSON.parse(readFileSync(join(ROOT, 'scripts/exam-cases/rate-todays-completed-workout.json'), 'utf8'))
check('5. the rating case checks a score, a swap, the extras and the walk still to do', (rate.checks?.mustMentionEach ?? []).length >= 3 && (rate.checks?.mustMention ?? []).length >= 1)

console.log(`\nsession-review: ${ran} checks ran`)
if (failures > 0) { console.error(`session-review: ${failures} check(s) FAILED`); process.exit(1) }
console.log('session-review: all checks passed')
