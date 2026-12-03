/**
 * test:unprompted-claims — AN UNPROMPTED COACH MESSAGE SAYS ONLY WHAT THE APP KNOWS (Ashley's live reports, 30 Nov -
 * 3 Dec 2026; his 6 Nov "Coach writes, app checks" ruling).
 *
 *   1. Training named: "heavy squats ... lower body drive" on a day with no squat, and "Backpack Row" when the session
 *      held Dumbbell Rows, are refused and the fixed sentence goes; today's own lift, its family ("leg day" of a squat
 *      session) and a line naming nothing pass.
 *   2. A physiology cause: "your nervous system just needs a fresh stimulus to break the plateau" is refused in a
 *      reminder, and taken out of a chat reply he did not ask about it in; kept when he raised being stuck.
 *   3. Praise: "Loving how solid you've been looking this week" with no fact is refused; praise of a best the app's own
 *      sentence names passes.
 *   4. The stuck-lift pattern: three sessions done exactly as the plan prescribed are the APP holding the weight, never
 *      a stall; three short of the plan still are.
 *   5. Wiring: the reminder's check is given today's session facts; the chat door runs the cause check.
 */
import { readFileSync } from 'node:fs'
import { checkReminder, writeOpener, trainingFacts } from '../supabase/functions/_shared/reminder-writer'
import { coachMessage, type CoachMoment, type MomentFacts } from '../supabase/functions/_shared/coach-moments'
import { strayTrainingWord, unfoundedPraise, trainingWordsIn } from '../supabase/functions/_shared/plan-names-claim'
import { detectInventedCause, withoutInventedCause } from '../supabase/functions/_shared/dose-claim'
import { stuckLifts } from '../src/lib/coach-patterns'

let ran = 0, failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

const base: MomentFacts = {
  localHour: 11, awaitingFeel: false, plannedToday: true, loggedToday: false, missedYesterday: false,
  daysSinceAnyLog: 1, weekday: 3, weekSessionsDone: 2, weekSessionsPlanned: 4, blockJustEnded: false, beatTargetPending: false, name: 'Ashley',
}
const momentOf = (key: string, f: MomentFacts): CoachMoment => ({
  key: key as CoachMoment['key'],
  text: coachMessage(key, { name: f.name, weekDone: f.weekSessionsDone, weekPlanned: f.weekSessionsPlanned, mealsLogged: 0, session: f.todaySession ?? null, clash: f.clash ?? null, pattern: f.pattern ?? null, weekBests: f.weekBests ?? [] }),
  shortcut: null,
  chips: [],
} as CoachMoment)
const why = (t: string, m: CoachMoment, f: MomentFacts) => { const r = checkReminder(t, m, f); return r.ok ? null : r.why }

async function main() {
  console.log('\n1. Training named in a reminder')
  const upperPull: MomentFacts = { ...base, todaySession: { name: 'Upper Pull', lift: 'Dumbbell Rows', weight: '24kg per hand' } }
  const lower: MomentFacts = { ...base, todaySession: { name: 'Lower Body Strength', lift: 'Barbell Back Squat', weight: '100kg' } }
  const noBrief: MomentFacts = { ...base, todaySession: null }
  const squats = 'Morning Ashley, we have heavy squats on tap today to build that lower body drive. Ready?'
  check('HIS CASE: "heavy squats" on an Upper Pull day is refused', /names training today.s plan does not hold \((?:lower body|squat)\)/.test(why(squats, momentOf('workout_today', upperPull), upperPull) ?? ''), why(squats, momentOf('workout_today', upperPull), upperPull))
  check('...and on a day the app sent no session for (the coach guessed)', /names training/.test(why(squats, momentOf('workout_today', noBrief), noBrief) ?? ''), why(squats, momentOf('workout_today', noBrief), noBrief))
  const backpack = 'Morning Ashley, Backpack Row leads today, so get that back working. Ready?'
  check('HIS CASE: "Backpack Row" when the session holds Dumbbell Rows is refused', /backpack/.test(why(backpack, momentOf('workout_today', upperPull), upperPull) ?? ''), why(backpack, momentOf('workout_today', upperPull), upperPull))
  const good = "Morning Ashley, Dumbbell Rows lead today's Upper Pull. Ready for it?"
  check("today's own lift and session pass", why(good, momentOf('workout_today', upperPull), upperPull) === null, why(good, momentOf('workout_today', upperPull), upperPull))
  const legDay = 'Hey Ashley, leg day: squats first while you are fresh. Ready?'
  check('a family word passes: "leg day" and "squats" of a back-squat session', why(legDay, momentOf('workout_today', lower), lower) === null, why(legDay, momentOf('workout_today', lower), lower))
  const plain = 'Morning Ashley, your session is waiting and you will feel great after it. Ready?'
  check('a line naming no training passes on a day with no brief', why(plain, momentOf('workout_today', noBrief), noBrief) === null, why(plain, momentOf('workout_today', noBrief), noBrief))
  check('"leg press" is one word, not a leg and a press', JSON.stringify(trainingWordsIn('Leg press first')) === JSON.stringify(['leg press']), trainingWordsIn('Leg press first'))
  check('a plural reads as its word ("rows", "lunges")', strayTrainingWord('lunges and rows', ['Lunge', 'Row']) === null)
  check('chest is not a leg-day word', strayTrainingWord('chest day', ['Lower Body Strength', 'Barbell Back Squat']) === 'chest')
  check('the facts handed in carry the session, its lift and a stuck lift', JSON.stringify(trainingFacts({ ...upperPull, pattern: { kind: 'stuck_lift', lift: 'Bench Press', weight: '95kg', sessions: 3 } })) === JSON.stringify(['Upper Pull', 'Dumbbell Rows', 'Bench Press']))

  console.log('\n2. A physiology cause')
  const stuck: MomentFacts = { ...base, localHour: 12, pattern: { kind: 'stuck_lift', lift: 'Bench Press', weight: '95kg', sessions: 3 }, todaySession: null }
  const plateau = 'Afternoon Ashley, holding at 95kg for 3 sessions is totally normal, your nervous system just needs a fresh stimulus to break the plateau. Want me to look at it?'
  check('HIS CASE: a plateau and nervous-system story in a reminder is refused', why(plateau, momentOf('pattern_spotted', stuck), stuck) === 'gives a physiology reason the app never gave', why(plateau, momentOf('pattern_spotted', stuck), stuck))
  const plainStuck = 'Afternoon Ashley, Bench Press has sat at 95kg for 3 sessions. Want me to look at it?'
  check('the same facts without a story pass', why(plainStuck, momentOf('pattern_spotted', stuck), stuck) === null, why(plainStuck, momentOf('pattern_spotted', stuck), stuck))
  check('a negated mention is not a claim ("not a plateau")', detectInventedCause("That's not a plateau, the app held it on purpose.") === null)
  const reply = "Your bench held because the app kept it there this block. Your nervous system just needs a fresh stimulus. Hit the reps and it moves."
  check('the chat door takes the story out of a reply he did not ask about', withoutInventedCause(reply, 'why is bench the same weight?') === reply && withoutInventedCause(reply, 'what is today?') === "Your bench held because the app kept it there this block. Hit the reps and it moves.", withoutInventedCause(reply, 'what is today?'))
  check('...and keeps it when he raised being stuck himself', withoutInventedCause(reply, "I'm stuck on bench, why?") === reply)

  console.log('\n3. Praise')
  const fixedOpener = "Morning Ashley, today's Upper Pull: Dumbbell Rows. Feeling good for it?"
  const praise = "Loving how solid you've been looking this week! Today's Upper Pull: Dumbbell Rows. Feeling good for it?"
  const w = await writeOpener({ fixed: fixedOpener, partOfDay: 'morning', trainedToday: false, question: 'Feeling good for it?' }, async () => praise)
  check('HIS CASE: praise with no fact behind it is refused and the fixed opener goes', w.by === 'fixed' && /praise/.test(w.why ?? ''), w)
  check('praise of a best the app names passes', unfoundedPraise('Loving that new best on squat!', 'Hey Ashley, 3 of 4 sessions done, and a new best on Back Squat: 100kg x 5.') === null)
  check('...and is caught when the sentence names no fact', unfoundedPraise('Crushing it this week!', 'Hey Ashley, ready for your session today?') === 'Crushing')

  console.log('\n4. The stuck-lift pattern reads the plan')
  const sets = ['2026-11-24', '2026-11-27', '2026-12-01'].flatMap(date => [1, 2, 3].map(() => ({ exercise_name: 'Bench Press', date, weight_kg: 95, reps_completed: 8 })))
  const asPlanned = (_n: string, _d: string) => ({ weightKg: 95, repsMin: 8 })
  check('no plan given: three sessions at 95 x 8 are stuck (as before)', stuckLifts(sets).length === 1)
  check('HIS CASE: done exactly as the plan prescribed is the app holding it, never a stall', stuckLifts(sets, 3, asPlanned).length === 0, stuckLifts(sets, 3, asPlanned))
  check('short of the plan\'s reps is still a stall', stuckLifts(sets, 3, () => ({ weightKg: 95, repsMin: 10 })).length === 1)
  check('a plan asking more weight than he lifted is still a stall', stuckLifts(sets, 3, () => ({ weightKg: 100, repsMin: 8 })).length === 1)
  check('one session with no prescription found keeps it a stall', stuckLifts(sets, 3, (_n, d) => d === '2026-11-27' ? null : { weightKg: 95, repsMin: 8 }).length === 1)

  console.log('\n5. Wiring')
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const rw = strip(readFileSync('supabase/functions/_shared/reminder-writer.ts', 'utf8'))
  check('checkReminder hands today\'s training to the check', /training: trainingFacts\(f\)/.test(rw))
  check('checkCoachLine calls the stray-word, cause and praise checks', /strayTrainingWord\(/.test(rw) && /detectInventedCause\(text\)/.test(rw) && /unfoundedPraise\(/.test(rw))
  const sp = strip(readFileSync('supabase/functions/chat-gemini/stock-phrases.ts', 'utf8'))
  check('the chat reply door runs the cause check', /withoutInventedCause\(out,/.test(sp))
  const dd = strip(readFileSync('src/lib/dashboard-data.ts', 'utf8')) + strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('both finders of a stuck lift pass the plan', (dd.match(/stuckLifts\([^)]*,\s*3,\s*\w+/g) ?? []).length >= 2, dd.match(/stuckLifts\([^)]*\)/g))

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.error(`unprompted-claims: ${failures} failed`); process.exit(1) }
  console.log('unprompted-claims: all checks passed')
}
main().catch(e => { console.error(e); process.exit(1) })
