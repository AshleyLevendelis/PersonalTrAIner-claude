/**
 * test:session-review — TODAY'S SESSION AS DONE (his live report, 4 Dec 2026, 10:59: "Rate todays completed workout").
 *
 * The coach praised one PR and asked "How did that 50kg low row feel to finish on?" with Easy / About right / Hard. It
 * had no view of the session as done: two lifts swapped in, three run over the plan, a separate cardio session still to
 * do, and a 1-10 he had already given. This holds:
 *   1. buildSessionReview, on his session: planned against done, swaps by name, extras and shorts, the summary's time,
 *      his rating, the phase, personal bests with units, the separate session and whether it is logged, the next
 *      session and his sport with no invented time of day; and '' when no session is started.
 *   2. It is built from the screens' own readers (the coach-screen-numbers rule), and the server prints it with its rule.
 *   3. The exam case's fixture IS this builder's output for his session (`--write` refreshes it).
 */
import { readFileSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { buildSessionReview, type SessionReviewInput } from '../src/lib/session-review'
import type { ExerciseSetLog, WorkoutDay } from '../src/lib/types'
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
const ex = (name: string, sets: number, reps: string, kg: number | null, extra: Record<string, unknown> = {}) =>
  ({ id: name.toLowerCase().replace(/[^a-z]+/g, '-'), name, sets, reps, rest_seconds: 90, ...(kg != null ? { suggested_load_kg: kg } : {}), ...extra }) as unknown as WorkoutDay['exercises'][number]
const SESSION: WorkoutDay = {
  day: 'Friday',
  focus: 'Upper Pull & Core',
  exercises: [
    ex('Chin-Ups', 4, '6-8', null),
    ex('Iso-Lateral Low Row Machine', 2, '8-10', 45, { swapped_for: 'Neutral-Grip Seated Cable Row' }),
    ex('Dumbbell Shrug', 2, '10-12', 30),
    ex('Dumbbell Front Raise', 2, '12-15', 8, { swapped_for: 'Cable Front Raise' }),
    ex('Face Pull', 3, '12-15', 20),
    ex('Dead Bug', 3, '10', null),
  ],
  recommendedCardio: { activity: 'Brisk walk', duration: 35, targetRpe: 4, timing: 'independent_session', reason: 'Aerobic base' },
} as unknown as WorkoutDay
let minute = 0
const set = (exName: string, n: number, kg: number, reps: number): ExerciseSetLog => ({
  user_id: 'u', date: DATE, exercise_name: exName, exercise_id: exName.toLowerCase().replace(/[^a-z]+/g, '-'), set_number: n,
  weight_kg: kg, reps_completed: reps, is_bodyweight: kg === 0, completed_at: new Date(Date.UTC(2026, 11, 4, 9, minute += 3)).toISOString(),
}) as ExerciseSetLog
const LOGS: ExerciseSetLog[] = [
  set('Chin-Ups', 1, 0, 8), set('Chin-Ups', 2, 0, 8), set('Chin-Ups', 3, 0, 9), set('Chin-Ups', 4, 0, 10),
  set('Iso-Lateral Low Row Machine', 1, 45, 10), set('Iso-Lateral Low Row Machine', 2, 45, 10), set('Iso-Lateral Low Row Machine', 3, 50, 10), set('Iso-Lateral Low Row Machine', 4, 50, 10),
  set('Dumbbell Shrug', 1, 38, 12), set('Dumbbell Shrug', 2, 38, 12), set('Dumbbell Shrug', 3, 38, 12),
  set('Dumbbell Front Raise', 1, 8, 15), set('Dumbbell Front Raise', 2, 8, 15), set('Dumbbell Front Raise', 3, 8, 15),
  set('Face Pull', 1, 20, 15), set('Face Pull', 2, 20, 15), set('Face Pull', 3, 20, 14),
  set('Dead Bug', 1, 0, 10), set('Dead Bug', 2, 0, 10), set('Dead Bug', 3, 0, 10),
]
const pr = (p: Partial<PRResult>): PRResult => ({ type: 'weight', metric: 'weight', newE1RM: 0, newWeight: 0, previousE1RM: 0, previousWeight: 0, newReps: 0, previousReps: 0, newAddedLoadKg: 0, previousAddedLoadKg: 0, ...p } as PRResult)
const CARD_SUMMARY = { durationMinutes: 58, totalVolumeKg: 0, setsCompleted: 0, setsPrescribed: 0, extraSets: 0, exercises: [], prepNotLogged: [] } as unknown as SessionSummary
const HIS: SessionReviewInput = {
  session: SESSION, logs: LOGS, status: 'finished', startedAtIso: new Date(Date.UTC(2026, 11, 4, 9, 0)).toISOString(),
  card: { summary: CARD_SUMMARY, prs: [
    { exerciseName: 'Iso-Lateral Low Row Machine', result: pr({ type: 'weight', metric: 'weight', newWeight: 50, newReps: 10 }) },
    { exerciseName: 'Chin-Ups', result: pr({ type: 'reps', metric: 'reps' as PRResult['metric'], newReps: 10 }) },
  ] },
  cardLoads: { 'Iso-Lateral Low Row Machine': 45, 'Dumbbell Shrug': 38, 'Dumbbell Front Raise': 8, 'Face Pull': 20 },
  effort: 7,
  phase: { label: 'Adaptation', focus: 'tendon and joint prep: moderate loads, controlled tempo, building work capacity before the heavier blocks', deload: false, calibration: false },
  cardioToday: [],
  last: {
    when: 'Wednesday 2 Dec',
    session: { day: 'Wednesday', focus: 'Lower Body', exercises: [ex('Barbell Back Squat', 3, '6-8', null), ex('Romanian Deadlift', 3, '8-10', null)] } as unknown as WorkoutDay,
    logs: [0, 1, 2].map(n => ({ ...set('Barbell Back Squat', n + 1, 80, 6), date: '2026-12-02' })).concat([0, 1].map(n => ({ ...set('Romanian Deadlift', n + 1, 70, 8), date: '2026-12-02' }))),
    status: 'past', startedAtIso: null, card: null, effort: null, cardioToday: [],
  },
  next: { dayName: 'Saturday', focus: 'Lower Body', isTomorrow: true, lifts: ['Barbell Back Squat', 'Romanian Deadlift'] },
  sports: [{ name: 'Muay Thai', intensity: 0.8, days: ['Saturday'], movement_demands: [] }],
  todayName: 'Friday', tomorrowName: 'Saturday',
}

console.log('\n1. His session, as done')
const r = buildSessionReview(HIS)
const line = (start: string) => r.split('\n').find(l => l.startsWith(start)) ?? ''
check('1a. it is the sessions-as-planned-and-done block, today first', r.startsWith('HIS SESSIONS, AS PLANNED AND AS DONE') && /\nTODAY \(Friday\), Upper Pull & Core:/.test(r), r.slice(0, 80))
check('1b. finished, with the summary card\'s training time, his rating and the planned-sets count', /- finished · 58 min from his start to his last set · HE RATED IT 7\/10 \(Hard\) · planned sets 16 of 16 done, 4 extra/.test(r), line('- finished'))
check('1d. the swaps by name: the low row in for the seated cable row, the dumbbell front raise in for the cable one',
  /Iso-Lateral Low Row Machine \(SWAPPED IN for Neutral-Grip Seated Cable Row\)/.test(r) && /Dumbbell Front Raise \(SWAPPED IN for Cable Front Raise\)/.test(r))
check('1e. the extras, per lift: Low Row 4 of 2 (2 extra), Shrugs 3 of 2 (1 extra), Front Raises 3 of 2 (1 extra)',
  /· done 4: .* · 2 EXTRA$/.test(line('- Iso-Lateral Low Row Machine')) && /· done 3: .* · 1 EXTRA$/.test(line('- Dumbbell Shrug')) && /· done 3: .* · 1 EXTRA$/.test(line('- Dumbbell Front Raise')))
check('1f. planned against done, one line, identical sets said once', /planned 2x8-10 @ 45kg · done 4: 2x 45kg x 10, 2x 50kg x 10 · 2 EXTRA$/.test(line('- Iso-Lateral Low Row Machine')), line('- Iso-Lateral Low Row Machine'))
check('1g. a lift done to plan says so; a bodyweight lift has no weight', /- Face Pull: planned 3x12-15 @ 20kg · done 3: 2x 20kg x 15, 20kg x 14 · as planned$/.test(line('- Face Pull')) && /- Chin-Ups: planned 4x6-8 · done 4: 2x bw x 8, bw x 9, bw x 10 · as planned$/.test(line('- Chin-Ups')))
check('1h. the card\'s weight is "planned" (38kg shrugs), and what he lifted beside it', /- Dumbbell Shrug: planned 2x10-12 @ 38kg · done 3: 3x 38kg x 12/.test(r), line('- Dumbbell Shrug'))
check('1i. personal bests with their units', /Personal bests: Iso-Lateral Low Row Machine 50kg; Chin-Ups 10 reps/.test(r), line('- Personal bests'))
check('1j. the phase in the plan\'s words', /Phase: Adaptation\. What it is for: tendon and joint prep/.test(r))
check('1k. the separate session still to do, and that nothing is logged for it', /A SEPARATE session on today's plan: Brisk walk, 35 min at RPE 4\/10 · NOTHING logged yet/.test(r))
check('1l. the last session he trained, as done, with no rating asked', /\nLAST SESSION HE TRAINED \(Wednesday 2 Dec\), Lower Body:\n- trained · .* · not rated 1-10 · planned sets 5 of 6 done/.test(r) && /- Barbell Back Squat: planned 3x6-8 · done 3: 3x 80kg x 6 · as planned/.test(r) && /- Romanian Deadlift: planned 3x8-10 · done 2: 2x 70kg x 8 · 1 SHORT/.test(r), r.slice(r.indexOf('LAST')))
check('1m. next, tomorrow\'s session', /\nNEXT: tomorrow \(Saturday\), Lower Body: Barbell Back Squat, Romanian Deadlift/.test(r))
check('1n. his sport tomorrow, with no time of day the app was not given', /His sport or class tomorrow: Muay Thai \(time of day not given\)/.test(r) && !/evening|tonight|morning|afternoon/i.test(r.replace(/time of day not given/g, '')))
check('1o. compact: one line an exercise, under 2,000 characters for his whole week of facts', r.length < 2000 && r.split('\n').length <= 22, `${r.length} chars, ${r.split('\n').length} lines`)
console.log(`  (measured: ${r.length} characters, ${r.split('\n').length} lines, about ${Math.round(r.length / 4)} tokens added to the prompt)`)

console.log('\n2. The other days he might ask')
const short = buildSessionReview({ ...HIS, status: 'running', card: null, effort: null, logs: LOGS.filter(l => l.exercise_name !== 'Dead Bug' && !(l.exercise_name === 'Face Pull' && l.set_number === 3)) })
check('2a. part-done: not finished, short and not-done lifts named', /- part-done, not finished yet/.test(short) && /- Face Pull: .* · 1 SHORT$/m.test(short) && /- Dead Bug: planned 3x10 · done 0 · NOT DONE$/m.test(short), short)
check('2b. no card on this phone: time from his start to his LAST SET (never a later moment), no PR line', /· 48 min from his start to his last set ·/.test(short) && !/Personal bests/.test(short))
check('2c. not rated: says so', /TODAY[^\n]*\n- part-done[^\n]*not rated 1-10/.test(short))
const idle = buildSessionReview({ ...HIS, status: 'idle', logs: [], card: null, effort: null })
check('2d. today not started: says so, and still carries the last session and what is left today', /TODAY \(Friday\), Upper Pull & Core:\n- not started yet/.test(idle) && /LAST SESSION HE TRAINED/.test(idle) && /NOTHING logged yet/.test(idle) && !/HE RATED/.test(idle.slice(0, idle.indexOf('LAST'))))
check('2e. a Finish with no set still reads as finished (the day was closed)', /TODAY[^\n]*\n- finished ·/.test(buildSessionReview({ ...HIS, status: 'finished', logs: [] })))
check('2f. no session, no last, no next: no block', buildSessionReview({ ...HIS, session: null, last: null, next: null, cardioToday: [], sports: [] }) === '')
const walked = buildSessionReview({ ...HIS, cardioToday: ['Brisk walk · 35 min · Easy'] })
check('2g. the separate session once logged reads as logged', /Brisk walk, 35 min at RPE 4\/10 · logged: Brisk walk · 35 min · Easy/.test(walked))
const added = buildSessionReview({ ...HIS, logs: [...LOGS, set('Hammer Curl', 1, 12, 12), set('Hammer Curl', 2, 12, 10)] })
check('2h. an exercise added that is not on the plan is named, with its sets', /- Hammer Curl \(ADDED, not on the plan\): done 2: 12kg x 12, 12kg x 10/.test(added), added)
const planWeight = buildSessionReview({ ...HIS, cardLoads: { 'Iso-Lateral Low Row Machine': 47.5 } })
check('2i. "planned" is the weight his card showed, over the printed plan\'s; a past day never takes today\'s card', /Low Row Machine[^\n]*planned 2x8-10 @ 47\.5kg/.test(planWeight) && /- Dumbbell Shrug: planned 2x10-12 @ 30kg/.test(planWeight)
  && /- Barbell Back Squat: planned 3x6-8 ·/.test(buildSessionReview({ ...HIS, last: { ...HIS.last!, cardLoads: { 'Barbell Back Squat': 99 } } })))
const evening = buildSessionReview({ ...HIS, sports: [{ name: 'Muay Thai', intensity: 0.8, days: ['Saturday'], movement_demands: [], timeOfDay: 'evening' }] })
check('2j. a time of day he DID give is kept', /Muay Thai \(evening\)/.test(evening))
check('2k. no last session: no such section', !/LAST SESSION/.test(buildSessionReview({ ...HIS, last: null })))

console.log('\n3. Built from the screens\' own readers, and printed with its rule')
const review = strip(readFileSync(join(ROOT, 'src/lib/session-review.ts'), 'utf8'))
const chat = strip(readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8'))
const panel = strip(readFileSync(join(ROOT, 'src/components/exercise/TodayPanel.tsx'), 'utf8'))
const fn = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
check('3a. the counts are the summary card\'s, read again from the sets (summaryAsItStands), else computeSessionSummary', /summaryAsItStands\(d\.card\.summary, d\.logs, planned, prep\)/.test(review) && /computeSessionSummary\(d\.logs, planned, '', '', prep\)/.test(review))
check('3b. the time is the card\'s, else honestSessionMinutes over the set times (never a message time)', /d\.card\.summary\.durationMinutes/.test(review) && /honestSessionMinutes\(null, d\.startedAtIso, null, d\.logs\.map\(l => l\.completed_at\)\)/.test(review))
check('3c. bests in the phrasebook\'s units', /personalBest\(readingFor\(p\.result\)\)/.test(review))
check('3d. ONE definition of the summary\'s rows: the Exercise tab imports it from here', /import \{ summaryRowsOf \} from '@\/lib\/session-review'/.test(panel) && !/function summaryRowsOf/.test(panel))
const reader = chat.slice(chat.indexOf('const readSessionReview = async'), chat.indexOf('const readAwareness = async'))
check('3e. the chat reads the saved card, his 1-10 and today\'s cardio with the screens\' functions',
  reader.length > 200 && /readSessionSummary\(id, today\)/.test(reader) && /readSessionEffort\(id, today\)/.test(reader) && /readCardioLogsForDate\(id, today\)\.then\(r => r\.rows\.map\(cardioLine\)\)/.test(reader))
check('3f. "planned" weights are today\'s card\'s (todaysCardWeights\' loads), kept for today only', /cardLoadsRef\.current = \{ date: activeSession\.date, loads: w\.loads \}/.test(chat) && /cardLoads: cardLoadsRef\.current\?\.date === today \? cardLoadsRef\.current\.loads : null/.test(reader))
check('3g. the next session is the strip\'s (nextSessionAfterToday), the sets are today\'s session\'s', /const next = nextSessionAfterToday\(\)/.test(reader) && /logs: activeSession\.logs, status: activeSession\.status, startedAtIso: activeSession\.startedAtIso/.test(reader))
check('3m. the last session he trained: from the two weeks of sets the chat holds, its session the strip\'s cell or that date\'s plan week, its own rating and cardio',
  /recentLogsRef\.current\s*\.filter\(l => l\.date < today && !l\.is_warmup\)/.test(reader) && /trainingWeek\.days\.find\(d => d\.date === lastDate\)\?\.session \?\? planForDate\(lastDate\)/.test(reader)
  && /readSessionEffort\(id, lastDate\)/.test(reader) && /logs: recentLogsRef\.current\.filter\(l => l\.date === lastDate\), status: 'past'/.test(reader))
check('3h. built and sent every turn as its own field', /session_review: or\(await readSessionReview\(id, today\)\.catch\(\(\) => ''\)\)/.test(chat) && /session_review: awareness\.session_review \?\? null,/.test(chat))
check('3i. the server prints it only when it has something in it', /typeof context\.session_review === 'string' && context\.session_review\.trim\(\) \? `\n\$\{String\(context\.session_review\)\.slice\(0, \d+\)\}/.test(fn))
const rule = fn.slice(fn.indexOf('ANY QUESTION ABOUT HIS TRAINING IS ANSWERED FROM THESE FACTS'), fn.indexOf('ANY QUESTION ABOUT HIS TRAINING IS ANSWERED FROM THESE FACTS') + 2200)
check('3j. the rule: EVERY training question grounded in the facts; a rating is a score out of 10 with reasons, swaps, extras, the one adjustment, the session still to do',
  rule.length > 500 && /What to focus on, how it went, add a set, why a weight, can I do more, what's left, what's next, am I overdoing it: ground the answer in HIS SESSIONS, AS PLANNED AND AS DONE/.test(rule) && /score out of 10/.test(rule) && /reasons from these facts only/.test(rule) && /a swap by name \("X in for Y"\), extra or short sets, a load logged against the one prescribed/.test(rule) && /the ONE thing to adjust\) and the session still to do/.test(rule) && /another set on a lift already over its plan is usually a no/.test(rule))
check('3k. the rule: a rated session is never asked how it felt; an offer instead', /If HE RATED IT on the summary, use his number and never ask how it felt: end on an offer instead/.test(rule))
check('3l. the rule: no time of day the facts do not give', /Never a time of day the facts do not give/.test(rule))

console.log('\n4. The exam cases\' fixture is this builder\'s output for his session')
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
  check(`4. ${name}: the fixture is buildSessionReview(his session), byte for byte (--write refreshes it), and his words`, exam.contextOverrides?.session_review === r && JSON.stringify(exam.messages) === JSON.stringify([words]))
  check(`4. ${name}: never a time of day the facts do not give, and no card`, (exam.checks?.mustNotMention ?? []).some((p: string) => /tonight|evening/.test(p)) && JSON.stringify(exam.checks?.expectsProposalKind) === JSON.stringify([{ turn: 0, oneOf: [] }]))
}
const rate = JSON.parse(readFileSync(join(ROOT, 'scripts/exam-cases/rate-todays-completed-workout.json'), 'utf8'))
check('4. the rating case checks a score, a swap, the extras and the walk still to do', (rate.checks?.mustMentionEach ?? []).length >= 3 && (rate.checks?.mustMention ?? []).length >= 1)

console.log(`\nsession-review: ${ran} checks ran`)
if (failures > 0) { console.error(`session-review: ${failures} check(s) FAILED`); process.exit(1) }
console.log('session-review: all checks passed')
