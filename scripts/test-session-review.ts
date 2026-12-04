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
  set('Dumbbell Shrug', 1, 30, 12), set('Dumbbell Shrug', 2, 30, 12), set('Dumbbell Shrug', 3, 30, 12),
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
  cardLoads: { 'Iso-Lateral Low Row Machine': 45, 'Dumbbell Shrug': 30, 'Dumbbell Front Raise': 8, 'Face Pull': 20 },
  effort: 7,
  phase: { label: 'Adaptation', focus: 'tendon and joint prep: moderate loads, controlled tempo, building work capacity before the heavier blocks', deload: false, calibration: false },
  cardioToday: [],
  next: { dayName: 'Saturday', focus: 'Lower Body', isTomorrow: true, lifts: ['Barbell Back Squat', 'Romanian Deadlift'] },
  sports: [{ name: 'Muay Thai', intensity: 0.8, days: ['Saturday'], movement_demands: [] }],
  todayName: 'Friday', tomorrowName: 'Saturday',
}

console.log('\n1. His session, as done')
const r = buildSessionReview(HIS)
const line = (start: string) => r.split('\n').find(l => l.startsWith(start)) ?? ''
check('1a. it is the session-as-done block', r.startsWith("TODAY'S SESSION AS DONE"), r.slice(0, 60))
check('1b. finished, with the summary card\'s training time', /Status: finished/.test(r) && /Training time: 58 min/.test(r))
check('1c. his own rating, so the coach does not ask how it felt', /HE RATED IT 7\/10 \(Hard\)/.test(r))
check('1d. the swaps by name: the low row in for the seated cable row, the dumbbell front raise in for the cable one',
  /Iso-Lateral Low Row Machine \(SWAPPED IN for Neutral-Grip Seated Cable Row\)/.test(r) && /Dumbbell Front Raise \(SWAPPED IN for Cable Front Raise\)/.test(r))
check('1e. the extras, per lift: Low Row 4 of 2 (2 extra), Shrugs 3 of 2 (1 extra), Front Raises 3 of 2 (1 extra)',
  /done 4 sets .* — 2 EXTRA sets$/.test(line('- Iso-Lateral Low Row Machine')) && /done 3 sets .* — 1 EXTRA set$/.test(line('- Dumbbell Shrug')) && /done 3 sets .* — 1 EXTRA set$/.test(line('- Dumbbell Front Raise')))
check('1f. planned against done, with the card\'s weight and what he lifted', /planned 2 x 8-10 @ 45kg; done 4 sets \(45kg x 10, 45kg x 10, 50kg x 10, 50kg x 10\)/.test(r))
check('1g. a lift done to plan says so; a bodyweight lift has no weight', /- Face Pull: planned 3 x 12-15 @ 20kg; done 3 sets .* — as planned$/.test(line('- Face Pull')) && /- Chin-Ups: planned 4 x 6-8; done 4 sets \(bodyweight x 8/.test(r))
check('1h. the summary\'s counts: every planned set, and the extras beside them', /Planned sets: 16 of 16 done, 4 extra beyond the plan/.test(r), line('- Planned sets'))
check('1i. personal bests with their units', /Personal bests today: Iso-Lateral Low Row Machine 50kg; Chin-Ups 10 reps/.test(r), line('- Personal bests'))
check('1j. the phase in the plan\'s words', /Phase: Adaptation\. What it is for: tendon and joint prep/.test(r))
check('1k. the separate session still to do, and that nothing is logged for it', /A SEPARATE session is also on today's plan: Brisk walk, 35 min at RPE 4\/10 — NOTHING logged yet/.test(r))
check('1l. tomorrow\'s session', /Next session on the plan: tomorrow \(Saturday\), Lower Body — Barbell Back Squat, Romanian Deadlift/.test(r))
check('1m. his sport tomorrow, with no time of day the app was not given', /His sport or class tomorrow: Muay Thai \(time of day not given\)/.test(r) && !/evening|tonight|morning|afternoon/i.test(r.replace(/time of day not given/g, '')))

console.log('\n2. The other days he might ask')
const short = buildSessionReview({ ...HIS, status: 'running', card: null, effort: null, logs: LOGS.filter(l => l.exercise_name !== 'Dead Bug' && !(l.exercise_name === 'Face Pull' && l.set_number === 3)) })
check('2a. part-done: not finished, short and not-done lifts named', /Status: part-done/.test(short) && /- Face Pull: .* — 1 SHORT$/m.test(short) && /- Dead Bug: planned 3 x 10; done 0 sets — NOT DONE$/m.test(short), short)
check('2b. no card on this phone: time from his start to his LAST SET (never a later moment), no PR line', /Training time: 48 min, from his start to his last set$/m.test(short) && !/Personal bests/.test(short), short.split('\n').find(l => /Training time/.test(l)))
check('2c. not rated: says so', /He has not rated it 1-10/.test(short))
check('2d. nothing started today: no block', buildSessionReview({ ...HIS, status: 'idle', logs: [], card: null }) === '')
check('2e. a Finish with no set still gets a block (the day was closed)', buildSessionReview({ ...HIS, status: 'finished', logs: [] }).startsWith("TODAY'S SESSION AS DONE"))
check('2f. no session today: no block', buildSessionReview({ ...HIS, session: null }) === '')
const walked = buildSessionReview({ ...HIS, cardioToday: ['Brisk walk · 35 min · Easy'] })
check('2g. the separate session once logged reads as logged', /Brisk walk, 35 min at RPE 4\/10 — cardio logged today: Brisk walk · 35 min · Easy/.test(walked))
const added = buildSessionReview({ ...HIS, logs: [...LOGS, set('Hammer Curl', 1, 12, 12), set('Hammer Curl', 2, 12, 10)] })
check('2h. an exercise added that is not on the plan is named, with its sets', /- Hammer Curl \(ADDED, not on today's plan\): 2 sets \(12kg x 12, 12kg x 10\)/.test(added), added)
const planWeight = buildSessionReview({ ...HIS, cardLoads: { 'Iso-Lateral Low Row Machine': 47.5 } })
check('2i. "planned" is the weight his card showed, over the printed plan\'s', /planned 2 x 8-10 @ 47\.5kg/.test(planWeight) && /- Dumbbell Shrug: planned 2 x 10-12 @ 30kg/.test(planWeight))
const evening = buildSessionReview({ ...HIS, sports: [{ name: 'Muay Thai', intensity: 0.8, days: ['Saturday'], movement_demands: [], timeOfDay: 'evening' }] })
check('2j. a time of day he DID give is kept', /Muay Thai \(evening\)/.test(evening))

console.log('\n3. Built from the screens\' own readers, and printed with its rule')
const review = strip(readFileSync(join(ROOT, 'src/lib/session-review.ts'), 'utf8'))
const chat = strip(readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8'))
const panel = strip(readFileSync(join(ROOT, 'src/components/exercise/TodayPanel.tsx'), 'utf8'))
const fn = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
check('3a. the counts are the summary card\'s, read again from the sets (summaryAsItStands), else computeSessionSummary', /summaryAsItStands\(i\.card\.summary, i\.logs, planned, prep\)/.test(review) && /computeSessionSummary\(i\.logs, planned, '', '', prep\)/.test(review))
check('3b. the time is the card\'s, else honestSessionMinutes over the set times (never a message time)', /i\.card\.summary\.durationMinutes/.test(review) && /honestSessionMinutes\(null, i\.startedAtIso, null, i\.logs\.map\(l => l\.completed_at\)\)/.test(review))
check('3c. bests in the phrasebook\'s units', /personalBest\(readingFor\(p\.result\)\)/.test(review))
check('3d. ONE definition of the summary\'s rows: the Exercise tab imports it from here', /import \{ summaryRowsOf \} from '@\/lib\/session-review'/.test(panel) && !/function summaryRowsOf/.test(panel))
const reader = chat.slice(chat.indexOf('const readSessionReview = async'), chat.indexOf('const readAwareness = async'))
check('3e. the chat reads the saved card, his 1-10 and today\'s cardio with the screens\' functions',
  reader.length > 200 && /readSessionSummary\(id, today\)/.test(reader) && /readSessionEffort\(id, today\)/.test(reader) && /readCardioLogsForDate\(id, today\)\.then\(r => r\.rows\.map\(cardioLine\)\)/.test(reader))
check('3f. "planned" weights are today\'s card\'s (todaysCardWeights\' loads), kept for today only', /cardLoadsRef\.current = \{ date: activeSession\.date, loads: w\.loads \}/.test(chat) && /cardLoads: cardLoadsRef\.current\?\.date === today \? cardLoadsRef\.current\.loads : null/.test(reader))
check('3g. the next session is the strip\'s (nextSessionAfterToday), the sets are today\'s session\'s', /const next = nextSessionAfterToday\(\)/.test(reader) && /logs: activeSession\.logs, status: activeSession\.status, startedAtIso: activeSession\.startedAtIso/.test(reader))
check('3h. built and sent every turn as its own field', /session_review: or\(await readSessionReview\(id, today\)\.catch\(\(\) => ''\)\)/.test(chat) && /session_review: awareness\.session_review \?\? null,/.test(chat))
check('3i. the server prints it only when it has something in it', /typeof context\.session_review === 'string' && context\.session_review\.trim\(\) \? `\n\$\{String\(context\.session_review\)\.slice\(0, \d+\)\}/.test(fn))
const rule = fn.slice(fn.indexOf('RATE OR REVIEW TODAY'), fn.indexOf('RATE OR REVIEW TODAY') + 1400)
check('3j. the rule: a score out of 10, reasons from the facts, swaps, extras, the one adjustment, the session still to do',
  /score out of 10/.test(rule) && /TODAY'S SESSION AS DONE only/.test(rule) && /swaps by name/.test(rule) && /extra or short sets/.test(rule) && /ONE thing to adjust/.test(rule) && /separate session still to do/.test(rule))
check('3k. the rule: a rated session is never asked how it felt; an offer instead', /If HE RATED IT on the summary, use his number and never ask how it felt: end on an offer instead/.test(rule))
check('3l. the rule: no time of day the facts do not give', /Never a time of day the facts do not give/.test(rule))

console.log('\n4. The exam case\'s fixture is this builder\'s output for his session')
const casePath = join(ROOT, 'scripts/exam-cases/rate-todays-completed-workout.json')
const exam = JSON.parse(readFileSync(casePath, 'utf8'))
if (process.argv.includes('--write')) {
  exam.contextOverrides.session_review = r
  writeFileSync(casePath, JSON.stringify(exam, null, 2) + '\n')
  console.log('  wrote the fixture')
}
check('4a. the case\'s session_review is buildSessionReview(his session), byte for byte (run with --write to refresh)', exam.contextOverrides?.session_review === r)
check('4b. his exact words', JSON.stringify(exam.messages) === JSON.stringify(['Rate todays completed workout']))
check('4c. the case checks a swap, the extras and the walk still to do, and no invented time of day',
  (exam.checks?.mustMentionEach ?? []).length >= 3 && (exam.checks?.mustNotMention ?? []).some((p: string) => /tonight|evening/.test(p)))

console.log(`\nsession-review: ${ran} checks ran`)
if (failures > 0) { console.error(`session-review: ${failures} check(s) FAILED`); process.exit(1) }
console.log('session-review: all checks passed')
