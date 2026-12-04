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
import { buildSessionReview, resolveTodaysWorkout, trainedPlan, type SessionReviewInput, type DayFacts } from '../src/lib/session-review'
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
// THE ROWS HIS CARD SHOWED (todays-card-shown.ts): the shrugs priced up to 38kg per hand from his log.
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
check('1b. finished, the summary\'s time, his rating, the planned-sets count', /- finished · 58 min from his start to his last set · HE RATED IT 7\/10 \(Hard\) · planned sets 16 of 16 done, 4 extra/.test(r), line('- finished'))
check('1c. the swaps by name', /Iso-Lateral Low Row Machine \(SWAPPED IN for Neutral-Grip Seated Cable Row\)/.test(r) && /Dumbbell Front Raise \(SWAPPED IN for Cable Front Raise\)/.test(r))
check('1d. the extras, per lift: low row 2, shrugs 1, front raises 1',
  / · 2 EXTRA$/.test(line('- Iso-Lateral Low Row Machine')) && / · 1 EXTRA$/.test(line('- Dumbbell Shrug')) && / · 1 EXTRA$/.test(line('- Dumbbell Front Raise')))
check('1e. planned against done, one line, identical sets said once', line('- Iso-Lateral Low Row Machine').endsWith(': planned 2x8-10 @ 45 kg · done 4: 2x 45kg x 10, 2x 50kg x 10 · 2 EXTRA'), line('- Iso-Lateral Low Row Machine'))
check('1f. the card\'s own row is "planned" (38 kg per hand, not the printed 30), and per hand is carried onto his sets', line('- Dumbbell Shrug') === '- Dumbbell Shrug: planned 2x10-12 @ ~38 kg per hand · done 3: 3x 38kg per hand x 12 · 1 EXTRA', line('- Dumbbell Shrug'))
check('1g. bodyweight has no weight; a lift done to plan says so', line('- Chin-Ups') === '- Chin-Ups: planned 4x6-8 · done 4: 2x bw x 8, bw x 9, bw x 10 · as planned', line('- Chin-Ups'))
check('1h. personal bests with their units', /- Personal bests: Iso-Lateral Low Row Machine 50kg; Chin-Ups 10 reps/.test(r), line('- Personal bests'))
check('1i. the phase in the plan\'s words', /- Phase: Adaptation\. What it is for: tendon and joint prep/.test(r))
check('1j. the separate session, and nothing logged for it', /- A SEPARATE session on today's plan: Brisk walk, 35 min at RPE 4\/10 · NOTHING logged for it yet/.test(r))
check('1k. the last session he trained: as done, no weights, its own rating word', /\nLAST SESSION HE TRAINED \(Wednesday 2 Dec\), Lower Body:\n- trained · 12 min from his start to his last set · not rated 1-10 · planned sets 5 of 6 done\n- Barbell Back Squat: planned 3x6-8 · done 3: 3x 80kg x 6 · as planned\n- Romanian Deadlift: planned 3x8-10 · done 2: 2x 70kg x 8 · 1 SHORT/.test(r), r.slice(r.indexOf('LAST')))
check('1l. next, tomorrow', /\nNEXT: tomorrow \(Saturday\), Lower Body: Barbell Back Squat, Romanian Deadlift/.test(r))
check('1m. his sport tomorrow, no time of day he did not give', /His sport or class tomorrow: Muay Thai \(time of day not given\)/.test(r) && !/evening|tonight|morning|afternoon/i.test(r.replace(/time of day not given/g, '')))
check('1n. compact: under the cap with nothing cut, one line an exercise', r.length <= 2800 && !/more not shown/.test(r) && r.split('\n').length <= 22, `${r.length} chars, ${r.split('\n').length} lines`)
console.log(`  (measured: ${r.length} characters, ${r.split('\n').length} lines, about ${Math.round(r.length / 4)} tokens added to the prompt)`)

console.log('\n2. The lead\'s MUSTs')
check('2a. MUST 1: a past day prints NO planned weight, though its stored rows carry one (85kg, 75kg)', !/@ 8\dkg|@ 7\dkg|@ 85|@ 75/.test(r.slice(r.indexOf('LAST'))) && /- Barbell Back Squat: planned 3x6-8 ·/.test(r))
const notRead = withToday({ shownRows: null })
check('2b. MUST 2: today\'s card not read: says so, and NO planned weight (never the printed plan\'s 45 or 30)', /- \(today's card weights not read yet: no planned weights given\)/.test(notRead) && lineOf(notRead, '- Iso-Lateral Low Row Machine').includes('planned 2x8-10 · done 4') && !/@ /.test(notRead.slice(notRead.indexOf('TODAY'), notRead.indexOf('LAST'))), lineOf(notRead, '- Dumbbell Shrug'))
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
check('2k. MUST 4: own-workout sets are never plan sets, extras or ADDED; their own block', lineOf(own, '- Dumbbell Shrug').includes('done 3:') && / · 1 EXTRA$/.test(lineOf(own, '- Dumbbell Shrug')) && !/Hammer Curl \(ADDED/.test(own) && /planned sets 16 of 16 done, 4 extra/.test(own)
  && /- HIS OWN WORKOUT "Arms finisher" \(not the plan's, never counted as plan sets\): 2 exercises · 2 sets/.test(own), own.slice(0, 900))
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
const ownCardio = withToday({ cardio: [{ activity_name: 'Assault bike', duration_minutes: 8, intensity_rpe: 8 }], own: [{ name: 'Bike', summary: '1 cardio', lifts: [], cardio: ['Assault bike'] }] })
check('3e. his own workout\'s cardio is not listed as the plan\'s or as extra', !/Assault bike · 8/.test(ownCardio) && /HIS OWN WORKOUT "Bike"/.test(ownCardio))
const dropped = withToday({ logs: [...LOGS.filter(l => l.exercise_name !== 'Face Pull'), set('Face Pull', 1, 20, 15), set('Face Pull', 1, 15, 10, { drop_index: 1 } as Partial<ExerciseSetLog>), set('Face Pull', 2, 20, 15), set('Face Pull', 3, 20, 14)] })
check('3f. a drop is out of every count and shown as "+drop"', lineOf(dropped, '- Face Pull') === '- Face Pull: planned 3x12-15 @ 20 kg · done 3: 20kg x 15 +drop, 20kg x 15, 20kg x 14 · as planned' && /planned sets 16 of 16 done, 4 extra/.test(dropped), lineOf(dropped, '- Face Pull'))
const warm = withToday({ logs: [set('Chin-Ups', 1, 0, 5, { is_warmup: true }), ...LOGS] })
check('3g. a warm-up is out of the counts', lineOf(warm, '- Chin-Ups').includes('done 4:') && /planned sets 16 of 16 done, 4 extra/.test(warm))
const loaded = withToday({ logs: LOGS.map(l => (l.exercise_name === 'Chin-Ups' ? { ...l, added_load_kg: 10 } : l)) })
check('3h. added weight is carried: "bw +10kg"', /- Chin-Ups: planned 4x6-8 · done 4: 2x bw \+10kg x 8, bw \+10kg x 9, bw \+10kg x 10/.test(loaded), lineOf(loaded, '- Chin-Ups'))
const assisted = withToday({ logs: LOGS.map(l => (l.exercise_name === 'Chin-Ups' ? { ...l, assistance_kg: 20 } : l)) })
check('3i. assistance is carried: "bw (20kg assist)"', /done 4: 2x bw \(20kg assist\) x 8/.test(assisted))
const plankDay = withToday({ session: { ...SESSION, exercises: [...SESSION.exercises, ex('Plank', 2, '30-45s', null)] } as WorkoutDay, logs: [...LOGS, set('Plank', 1, 0, 40, { unit: 'seconds' }), set('Plank', 2, 0, 45, { unit: 'seconds' })] })
check('3j. a timed hold reads in seconds', /- Plank: planned 2x30-45s · done 2: bw x 40s, bw x 45s · as planned/.test(plankDay), lineOf(plankDay, '- Plank'))
const prepDay = withToday({ session: { ...SESSION, exercises: [ex('Arm Circles', 1, '10', null, { tier: 'tier_0_primer' }), ...SESSION.exercises] } as WorkoutDay, logs: [set('Arm Circles', 1, 0, 10), ...LOGS] })
check('3k. movement prep is neither a line nor a planned or extra set', !/Arm Circles/.test(prepDay) && /planned sets 16 of 16 done, 4 extra/.test(prepDay))
const unsaved = withToday({ logs: LOGS.map(l => (l.exercise_name === 'Face Pull' && l.set_number === 3 ? { ...l, syncStatus: 'failed' as const } : l)) })
check('3l. a set the phone could not save is marked "not saved"', /20kg x 14 \(not saved\)/.test(unsaved))
const big = { ...SESSION, exercises: Array.from({ length: 12 }, (_, k) => ex(`Machine Lift Number ${k + 1} With A Long Name`, 4, '8-12', 40 + k)) } as WorkoutDay
const bigLogs = big.exercises.flatMap(e => [1, 2, 3, 4, 5, 6].map(n => set(e.name, n, 40 + n, 6 + n)))
const capped = withToday({ session: big, logs: bigLogs, shownRows: big.exercises })
const cappedLines = capped.split('\n')
check('3m. a 12-lift day over the cap: under it, "(more not shown)" last; sport and NEXT dropped first, LAST and today kept whole',
  capped.length <= 2800 && cappedLines[cappedLines.length - 1] === '(more not shown)' && !/His sport or class tomorrow/.test(capped) && !/\nNEXT:/.test(capped)
  && /LAST SESSION HE TRAINED/.test(capped) && /- Romanian Deadlift: planned 3x8-10 · done 2: 2x 70kg x 8 · 1 SHORT/.test(capped), `${capped.length} chars`)
check('3n. ...and every line kept is whole (each lift line ends with its verdict)', cappedLines.filter(l => l.startsWith('- Machine Lift')).every(l => / · (\d+ EXTRA|\d+ SHORT|NOT DONE|as planned)$/.test(l)) && cappedLines.filter(l => l.startsWith('- Machine Lift')).length === 12)
const tight = buildSessionReview({ ...HIS, today: { ...TODAY, session: big, logs: bigLogs, shownRows: big.exercises }, maxChars: 1400 })
check('3o. a tighter cap takes LAST before today\'s lines, and today\'s lines from the end, whole', !/LAST SESSION/.test(tight) && tight.length <= 1400 && /\n\(more not shown\)$/.test(tight) && tight.split('\n').filter(l => l.startsWith('- Machine Lift')).every(l => / · (\d+ EXTRA|\d+ SHORT|NOT DONE|as planned)$/.test(l)) && /Machine Lift Number 1 With/.test(tight), `${tight.length} chars`)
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
check('3u. a lift added off the plan (not his own workout) is named', /- Hammer Curl \(ADDED, not on the plan\): done 2: 12kg x 12, 12kg x 10/.test(added))
check('3v. a time of day he DID give is kept', /Muay Thai \(evening\)/.test(buildSessionReview({ ...HIS, sports: [{ name: 'Muay Thai', intensity: 0.8, days: ['Saturday'], movement_demands: [], timeOfDay: 'evening' }] })))

console.log('\n4. Built from the screens\' own readers, and printed with its rule')
const review = strip(readFileSync(join(ROOT, 'src/lib/session-review.ts'), 'utf8'))
const chat = strip(readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8'))
const panel = strip(readFileSync(join(ROOT, 'src/components/exercise/TodayPanel.tsx'), 'utf8'))
const fn = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
check('4a. counts: the summary card re-read from the sets, else computeSessionSummary', /summaryAsItStands\(d\.card\.summary, logs, planned, prep\)/.test(review) && /computeSessionSummary\(logs, planned, '', '', prep\)/.test(review))
check('4b. time: the card\'s, else honestSessionMinutes over the plan sets (never a message time)', /d\.card\.summary\.durationMinutes/.test(review) && /honestSessionMinutes\(null, d\.startedAtIso, null, logs\.map\(l => l\.completed_at\)\)/.test(review))
check('4c. bests in the phrasebook\'s units, from his logs (getPRBaseline + computeSessionPRs)', /personalBest\(readingFor\(p\.result\)\)/.test(review) && /isPRCacheLoaded\(id\) \? computeSessionPRs\(getPRBaseline\(id, date\), logs\) : null/.test(chat))
check('4d. ONE resolution of today\'s workout and ONE summary-rows rule: the Exercise tab calls both from here',
  /import \{ summaryRowsOf, resolveTodaysWorkout \} from '@\/lib\/session-review'/.test(panel) && /const workout = resolveTodaysWorkout\(todayCell, borrowedDayName/.test(panel) && !/function summaryRowsOf/.test(panel))
check('4e. the card publishes its rows only once its weights are read, through the row function, with the offers he took',
  /setCardWeightsRead\(true\)/.test(panel) && /setCardWeightsRead\(false\)/.test(panel)
  && /setTodaysCardShown\(profileId, today, cardWeightsRead && workout\s*\? workout\.exercises\.map\(ex => liveRowExercise\(ex, \{ progressedLoads, progressedAddedLoads: addedForRows,/.test(panel))
const reader = chat.slice(chat.indexOf('const readSessionReview = async'), chat.indexOf('const readAwareness = async'))
check('4f. the chat\'s today: the tab\'s resolution with the borrowed day and the strip\'s cell, only while it is the tab\'s today',
  reader.length > 400 && /const isToday = today === activeSession\.date/.test(reader) && /readBorrowedDay\(id, today\)/.test(reader) && /resolveTodaysWorkout\(borrowed \? undefined : cell, borrowed, null, liveWeekDays, borrowed \?\? activeSession\.dayName\)/.test(reader))
check('4g. the chat\'s planned weights: the card\'s shown rows, nothing else', /shownRows: todaysCardShown\(id, today\)/.test(reader) && !/cardLoadsRef/.test(chat))
check('4h. failed reads kept apart: the effort\'s "unread", the cardio cache answer', /readSessionEffortOrUnread\(id, today\)/.test(reader) && /r\.source === 'cache' \? 'unread'/.test(reader))
check('4i. own workouts read with own-workout.ts', /ownWorkoutsOn\(id, date\)/.test(reader) && /ownWorkoutSummary\(w\)/.test(reader))
check('4j. the last session: plan-trained days only, the strip\'s cell else that date\'s plan week with moves', /find\(d => trainedPlan\(\{ logs: byDate\.get\(d\) \?\? \[\], own: ownOn\(d\) \}\)\)/.test(reader) && /lastCell \? lastCell\.session \?\? null : sessionForDate\(\{ date: lastDate, plan: planForDate\(lastDate\), moves: movesAround \}\)\.day/.test(reader))
check('4k. another person\'s sets are never kept: the recent logs emptied on a profile change', /useEffect\(\(\) => \{ recentLogsRef\.current = \[\] \}, \[profile\.id\]\)/.test(chat))
check('4l. built and sent every turn as its own field', /session_review: or\(await readSessionReview\(id, today\)\.catch\(\(\) => ''\)\)/.test(chat) && /session_review: awareness\.session_review \?\? null,/.test(chat))
check('4m. the server prints it only when it has something in it, with room for the whole cap', /typeof context\.session_review === 'string' && context\.session_review\.trim\(\) \? `\n\$\{String\(context\.session_review\)\.slice\(0, 3000\)\}/.test(fn))
const rule = fn.slice(fn.indexOf('ANY QUESTION ABOUT HIS TRAINING IS ANSWERED FROM THESE FACTS'), fn.indexOf('ANY QUESTION ABOUT HIS TRAINING IS ANSWERED FROM THESE FACTS') + 2200)
check('4n. the rule: EVERY training question grounded in the facts; a rating a score out of 10 with reasons',
  rule.length > 500 && /What to focus on, how it went, add a set, why a weight, can I do more, what's left, what's next, am I overdoing it: ground the answer in HIS SESSIONS, AS PLANNED AND AS DONE/.test(rule) && /score out of 10/.test(rule) && /reasons from these facts only/.test(rule)
  && /a swap by name \("X in for Y"\), extra or short sets, a load logged against the one prescribed/.test(rule) && /the ONE thing to adjust\) and the session still to do/.test(rule) && /another set on a lift already over its plan is usually a no/.test(rule))
check('4o. the rule: a rated session is never asked how it felt', /If HE RATED IT on the summary, use his number and never ask how it felt: end on an offer instead/.test(rule))
check('4p. the rule: no time of day the facts do not give', /Never a time of day the facts do not give/.test(rule))

console.log('\n5. The exam cases\' fixture is this builder\'s output for his session')
const CASES: [string, string][] = [
  ['rate-todays-completed-workout', 'Rate todays completed workout'],
  ['session-add-another-set-of-shrugs', 'Should I add another set of shrugs?'],
  ['session-whats-left-today', "What's left for today?"],
  ['session-why-38kg-shrugs', 'Why did the app give me 38kg shrugs?'],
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
