/**
 * test:unprompted-claims — AN UNPROMPTED COACH MESSAGE SAYS ONLY WHAT THE APP KNOWS (Ashley's live reports, 30 Nov -
 * 3 Dec 2026; his 6 Nov "Coach writes, app checks" ruling; reshaped on the lead's review of 3 Dec).
 *
 * Every unprompted case here goes through checkCoachLine, the check written messages and openers pass through.
 *   1. Training named, against TODAY'S CARD: his squat case (with a squat best logged that week), Backpack Row, chest on
 *      a pull day, quads on a hinge day; "grab the dumbbells", "RDLs first", "rows then pulldowns", "a clean session"
 *      pass; the week review may name its best and the pattern message its lift, and nothing else.
 *   2. A physiology cause: refused in every unprompted line, negated or not; in chat only an assertion that a lift the
 *      plan held has plateaued goes, never teaching, never when he raised being stuck with a lift, never to empty.
 *   3. Praise: only when the moment is a win, naming it.
 *   4. The stuck-lift pattern reads the plan, through the real prescriptionLookup.
 *   5. Wiring.
 */
import { readFileSync } from 'node:fs'
import { checkCoachLine, writeOpener } from '../supabase/functions/_shared/reminder-writer'
// What a written line is about, as the checks are told it.
interface MomentFacts {
  name: string; localHour: number; loggedToday: boolean; weekSessionsDone?: number; weekSessionsPlanned?: number
  todaySession?: { name: string; lift: string | null; weight: string | null; exercises?: ReturnType<typeof cardExercisesOf> } | null
  clash?: { activity: string; when: 'today' | 'yesterday'; lift: string | null } | null
  pattern?: { kind: 'stuck_lift'; lift: string; weight: string; sessions: number } | { kind: 'too_hard'; times: number } | null
  weekBests?: { lift: string; best: string }[]
  [key: string]: unknown
}
import { strayTrainingWord, unfoundedPraise, readTrainingFacts } from '../supabase/functions/_shared/plan-names-claim'
import { namesInventedCause, withoutInventedCause, heRaisedStall } from '../supabase/functions/_shared/dose-claim'
import { stuckLifts, heldByPlanLifts, prescriptionLookup } from '../src/lib/coach-patterns'
import { cardExercisesOf } from '../src/lib/days-ahead'
import { withoutCantPlayVideos } from '../src/lib/exercise-video'

let ran = 0, failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

const base: MomentFacts = {
  localHour: 11, awaitingFeel: false, plannedToday: true, loggedToday: false, missedYesterday: false,
  daysSinceAnyLog: 1, weekday: 3, weekSessionsDone: 1, weekSessionsPlanned: 4, blockJustEnded: false, beatTargetPending: false, name: 'Ashley',
}
// What a line about this may name, and what it may praise: handed to the check as its rules.
const ABOUT_TODAY = ['workout_today', 'session_not_logged', 'load_clash', 'session_feel']
const why = (t: string, key: string, f: MomentFacts) => {
  const p = f.pattern, lift = p && p.kind === 'stuck_lift' ? p.lift : null
  const bests = (f.weekBests ?? []).map(b => b.lift)
  const onPlan = (f.weekSessionsPlanned ?? 0) > 0 && (f.weekSessionsDone ?? 0) >= Math.ceil((f.weekSessionsPlanned ?? 0) * 0.75)
  const training = ABOUT_TODAY.includes(key) ? { session: f.todaySession?.name ?? null, exercises: f.todaySession?.exercises ?? [], extra: [f.clash?.activity] }
    : key === 'pattern_spotted' ? { extra: [lift] } : key === 'week_review' ? { extra: [...bests, lift] } : {}
  const win = key === 'week_review' && (bests.length > 0 || onPlan) ? [...bests, ...(bests.length ? ['best'] : []), ...(onPlan ? ['week', 'session'] : [])] : null
  // The app's own sentence the written one is held against: the facts, in plain words.
  const fixed = [`Hey ${f.name},`, ...(ABOUT_TODAY.includes(key) ? [f.todaySession?.name, f.todaySession?.lift] : []), p && p.kind === 'stuck_lift' ? `${p.weight} ${p.sessions} sessions` : '', f.todaySession?.weight, f.clash?.activity, lift, ...(f.weekBests ?? []).map(b => `${b.lift} ${b.best}`), f.weekSessionsPlanned ? `${f.weekSessionsDone} of ${f.weekSessionsPlanned} sessions this week` : ''].filter(Boolean).join(' ')
  const r = checkCoachLine(t, { fixed, partOfDay: f.localHour < 12 ? 'morning' : f.localHour < 17 ? 'afternoon' : 'evening', trainedToday: f.loggedToday, training, win })
  return r.ok ? null : r.why
}

// TODAY'S CARD, as Home sends it: built by the app's own function from real catalogue names.
const card = (names: string[]) => cardExercisesOf({ day: 'Wednesday', focus: '', exercises: names.map(name => ({ name, sets: 3, reps: '8-10' })) } as never)
const PULL = card(['Dumbbell Rows', 'Lat Pulldown', 'Face Pulls', 'Dumbbell Bicep Curl'])
const HINGE = card(['Romanian Deadlift', 'Hip Thrust', 'Lying Leg Curl'])

async function main() {
  console.log('\n1. Training named, against today\'s card')
  check('the card carries each exercise\'s muscles (the catalogue was read)', PULL.some(e => e.muscles.includes('lats')) && HINGE.some(e => e.muscles.includes('hamstrings')), { PULL, HINGE })
  const pullDay: MomentFacts = { ...base, todaySession: { name: 'Upper Pull', lift: 'Dumbbell Rows', weight: '24kg per hand', exercises: PULL }, weekBests: [{ lift: 'Barbell Back Squat', best: '100kg x 5' }] }
  const hingeDay: MomentFacts = { ...base, todaySession: { name: 'Lower Hinge', lift: 'Romanian Deadlift', weight: '80kg', exercises: HINGE } }
  const noBrief: MomentFacts = { ...base, todaySession: null }
  const squats = 'Morning Ashley, we have heavy squats on tap today to build that lower body drive. Ready?'
  check('HIS CASE, WITH A SQUAT BEST LOGGED THIS WEEK: "heavy squats" on a pull day is refused', /names training/.test(why(squats, 'workout_today', pullDay) ?? ''), why(squats, 'workout_today', pullDay))
  check('...and on a day the app sent no card for (the coach guessed)', /names training/.test(why(squats, 'workout_today', noBrief) ?? ''), why(squats, 'workout_today', noBrief))
  check('HIS CASE: "Backpack Row" when the card holds Dumbbell Rows', /backpack/.test(why('Morning Ashley, Backpack Row leads today. Ready?', 'workout_today', pullDay) ?? ''))
  check('"hitting chest today" on a pull day is refused (a body part as the focus)', /chest/.test(why('Morning Ashley, rows, then hitting chest hard. Ready?', 'workout_today', pullDay) ?? ''), why('Morning Ashley, rows, then hitting chest hard. Ready?', 'workout_today', pullDay))
  check('a quads day on a hinge day is refused', /quad/.test(why('Morning Ashley, big quads day. Ready?', 'workout_today', hingeDay) ?? ''))
  check('a hamstrings day on a hinge day passes', why('Morning Ashley, hamstrings day today. Ready?', 'workout_today', hingeDay) === null, why('Morning Ashley, hamstrings day today. Ready?', 'workout_today', hingeDay))
  const PUSH = card(['Barbell Bench Press', 'Overhead Press', 'Tricep Pushdown'])
  const pushDay: MomentFacts = { ...base, todaySession: { name: 'Upper Push', lift: 'Barbell Bench Press', weight: '80kg', exercises: PUSH } }
  const legDay: MomentFacts = { ...base, todaySession: { name: 'Lower Squat', lift: 'Barbell Back Squat', weight: '100kg', exercises: card(['Barbell Back Squat', 'Walking Lunges']) } }
  check('form cues pass on their own days: "chest up" (push), "leg drive" (squat), "squeeze your lats" (pull), "brace your core" (squat)',
    why('Morning Ashley, bench today, keep your chest up. Ready?', 'workout_today', pushDay) === null && why('Morning Ashley, squats today, all leg drive. Ready?', 'workout_today', legDay) === null
      && why('Morning Ashley, rows today, squeeze your lats. Ready?', 'workout_today', pullDay) === null && why('Morning Ashley, squats today, brace your core. Ready?', 'workout_today', legDay) === null,
    [why('Morning Ashley, bench today, keep your chest up. Ready?', 'workout_today', pushDay), why('Morning Ashley, squats today, all leg drive. Ready?', 'workout_today', legDay), why('Morning Ashley, rows today, squeeze your lats. Ready?', 'workout_today', pullDay), why('Morning Ashley, squats today, brace your core. Ready?', 'workout_today', legDay)])
  check('a body part as the object of a training verb is a claim: "rows first, then we build that chest" (pull)', /chest/.test(why('Morning Ashley, rows first, then we build that chest. Ready?', 'workout_today', pullDay) ?? ''))
  check('..."time to grow those quads" (RDL card)', /quad/.test(why('Morning Ashley, time to grow those quads. Ready?', 'workout_today', hingeDay) ?? ''))
  check('...a pair is a claim: "big chest and shoulders session" (pull)', /chest|shoulder/.test(why('Morning Ashley, big chest and shoulders session. Ready?', 'workout_today', pullDay) ?? ''))
  check('...a pair with nothing else marking it: "chest and shoulders get the pump" (pull)', /chest|shoulder/.test(why('Morning Ashley, rows, then chest and shoulders get the pump. Ready?', 'workout_today', pullDay) ?? ''))
  check('a verb further back, past an ordinary word, does not reach the cue: "hit it, chest up" (pull)', why('Morning Ashley, rows today: hit it, chest up. Ready?', 'workout_today', pullDay) === null, why('Morning Ashley, rows today: hit it, chest up. Ready?', 'workout_today', pullDay))
  check('"use your legs today" on a push card is a cue, not a claim', why('Morning Ashley, bench today, use your legs today. Ready?', 'workout_today', pushDay) === null, why('Morning Ashley, bench today, use your legs today. Ready?', 'workout_today', pushDay))
  check('a face pull\'s rear deltoid does not make a shoulders session', /shoulder/.test(why('Morning Ashley, shoulders day today. Ready?', 'workout_today', pullDay) ?? ''))
  check('everyday phrases name nothing: "time to step up", "sit up tall", "push up that weight"', strayTrainingWord('time to step up, sit up tall and push up that weight', { exercises: PULL }) === null)
  check('...a counted one does: "3 x 10 pull up" on a push card', strayTrainingWord('3 x 10 pull up', { exercises: PUSH }) === 'pullup', strayTrainingWord('3 x 10 pull up', { exercises: PUSH }))
  check('a bare "bridge" names nothing ("bridge the gap")', strayTrainingWord('bridge the gap today', { exercises: PULL }) === null)
  check('"upper body drive" is a focus, and refused on a leg day', /upper body/.test(why('Morning Ashley, upper body drive today. Ready?', 'workout_today', legDay) ?? ''))
  check('"pull ups", "chin-ups" and "push ups" read as one word each', strayTrainingWord('pull ups and push ups', { exercises: card(['Pull-Ups', 'Push-Ups']) }) === null && strayTrainingWord('chin ups', { exercises: PULL }) === 'chinup')
  const primed: MomentFacts = { ...base, todaySession: { name: 'Upper Pull', lift: 'Dumbbell Rows', weight: '24kg', exercises: cardExercisesOf({ day: 'Wednesday', focus: '', exercises: [{ name: 'Glute Bridge', tier: 'tier_0_primer', sets: 2, reps: '10' }, { name: 'Dumbbell Rows', tier: 'tier_1_primary', sets: 3, reps: '10' }] } as never) } }
  check('a warm-up drill licenses nothing: a glute bridge primer does not make "glute bridges" or a glutes day', /bridge|glute/.test(why('Morning Ashley, glute bridges then rows today. Ready?', 'workout_today', primed) ?? ''), why('Morning Ashley, glute bridges then rows today. Ready?', 'workout_today', primed))
  check('"grab the dumbbells" passes on a dumbbell card (kit, plural either way)', why('Morning Ashley, grab the dumbbells, rows are up first. Ready?', 'workout_today', pullDay) === null, why('Morning Ashley, grab the dumbbells, rows are up first. Ready?', 'workout_today', pullDay))
  check('"RDLs first" passes with Romanian Deadlift on the card (its short name)', why('Morning Ashley, RDLs first today. Ready?', 'workout_today', hingeDay) === null, why('Morning Ashley, RDLs first today. Ready?', 'workout_today', hingeDay))
  check('"rows then pulldowns" passes with Lat Pulldown on the card', why('Morning Ashley, rows then pulldowns today. Ready?', 'workout_today', pullDay) === null, why('Morning Ashley, rows then pulldowns today. Ready?', 'workout_today', pullDay))
  check('"a clean session" names no exercise', why('Morning Ashley, a clean session today and you are set. Ready?', 'workout_today', pullDay) === null)
  check('"leg press" is read as one name, and refused on a pull day', strayTrainingWord('leg press first', { exercises: PULL }) === 'leg press')
  check('a two-word name needs BOTH its words on the card ("leg press" on a bench card)', strayTrainingWord('leg press first', { exercises: card(['Barbell Bench Press']) }) === 'leg press')
  check('a bare "press" or "dip" names nothing', strayTrainingWord('press on, and dip into it', { exercises: PULL }) === null)
  check('"pull day" passes of a pull card, "leg day" does not', strayTrainingWord('pull day', { exercises: PULL }) === null && strayTrainingWord('leg day', { exercises: PULL }) === 'leg day')
  const stuckP: MomentFacts = { ...pullDay, localHour: 12, pattern: { kind: 'stuck_lift', lift: 'Bench Press', weight: '95kg', sessions: 3 } }
  check('the pattern message may name its own lift', why('Afternoon Ashley, Bench Press has sat at 95kg for 3 sessions. Want me to look at it?', 'pattern_spotted', stuckP) === null, why('Afternoon Ashley, Bench Press has sat at 95kg for 3 sessions. Want me to look at it?', 'pattern_spotted', stuckP))
  check('...and nothing on today\'s card', /row/.test(why('Afternoon Ashley, Bench Press has sat at 95kg for 3 sessions, rows are fine. Want me to look at it?', 'pattern_spotted', stuckP) ?? ''))
  check('the opener\'s card is read from what the phone sent, malformed parts dropped', JSON.stringify(readTrainingFacts({ session: 'Upper Pull', exercises: [{ name: 'Lat Pulldown', muscles: ['lats', 5] }, { nope: 1 }] })) === JSON.stringify({ session: 'Upper Pull', exercises: [{ name: 'Lat Pulldown', pattern: null, muscles: ['lats'], kit: [] }] }))
  const op = await writeOpener({ fixed: "Morning Ashley, today's Upper Pull: Dumbbell Rows, Lat Pulldown. Feeling good for it?", partOfDay: 'morning', trainedToday: false, question: 'Feeling good for it?', training: { session: 'Upper Pull', exercises: PULL } }, async () => 'Morning Ashley, squats and rows today. Feeling good for it?')
  check('the opener refuses a lift not on the card it was sent', op.by === 'fixed' && /squat/.test(op.why ?? ''), op)

  console.log('\n2. A physiology cause')
  const plateau = 'Afternoon Ashley, holding at 95kg for 3 sessions is totally normal, your nervous system just needs a fresh stimulus to break the plateau. Want me to look at it?'
  check('HIS CASE: refused in a reminder', why(plateau, 'pattern_spotted', stuckP) === 'gives a physiology reason the app never gave', why(plateau, 'pattern_spotted', stuckP))
  check('"Don\'t worry, your nervous system just needs..." is refused too (no negation pass in a reminder)', why("Afternoon Ashley, don't worry, your nervous system just needs a rest. Want me to look at it?", 'pattern_spotted', stuckP) === 'gives a physiology reason the app never gave')
  check('"stalled" is refused in a reminder', namesInventedCause('Bench has stalled.') && !namesInventedCause('Bench Press has sat at 95kg.'))
  const held = ['Bench Press']
  const reply = 'Bench is right where the app set it. Your bench has plateaued, so we need a new stimulus. Hit the reps and it moves.'
  check('CHAT: a plateau cause for a lift the plan held goes, the rest stays', withoutInventedCause(reply, { userTurns: ['what is today?'], heldLifts: held }) === 'Bench is right where the app set it. Hit the reps and it moves.', withoutInventedCause(reply, { userTurns: ['what is today?'], heldLifts: held }))
  const aboutBench = 'Your nervous system just needs a fresh stimulus. Keep hitting the reps.'
  check('...and one naming no lift, when his message is about the held lift', withoutInventedCause(aboutBench, { userTurns: ['why has bench stayed at 95?'], heldLifts: held }) === 'Keep hitting the reps.', withoutInventedCause(aboutBench, { userTurns: ['why has bench stayed at 95?'], heldLifts: held }))
  const squatStall = 'Your squat has plateaued, so drop to sets of 5 for two weeks. Bench is fine.'
  check('the squat stall while bench is held is real advice, and kept', withoutInventedCause(squatStall, { userTurns: ['what should I change?'], heldLifts: held }) === squatStall)
  check('"stuck" or "stalled" alone is never stripped', withoutInventedCause('Your bench has stalled? No: the app held it. You are not stuck.', { userTurns: ['why is bench the same?'], heldLifts: held }) === 'Your bench has stalled? No: the app held it. You are not stuck.')
  check('"stuck at home this week" is not raising a lift, and its reply is untouched', !heRaisedStall(['stuck at home this week, what can I do?'], held) && withoutInventedCause("Being stuck at home is fine: bodyweight work keeps it ticking.", { userTurns: ['stuck at home this week, what can I do?'], heldLifts: held }) === "Being stuck at home is fine: bodyweight work keeps it ticking.")
  check('...kept when the plan held nothing', withoutInventedCause(reply, { userTurns: ['what is today?'], heldLifts: [] }) === reply)
  check('...kept when he raised being stuck on a lift two turns back ("I\'m stuck on bench", then "what would you change?")', withoutInventedCause(reply, { userTurns: ["I'm stuck on bench", 'what would you change?'], heldLifts: held }) === reply)
  check('"stuck at work" is not raising a lift', !heRaisedStall(["I'm stuck at work, gym later"], held))
  const teach = 'A deload lets your nervous system recover and your joints catch up. Then you push again.'
  check('teaching is never touched ("what\'s a deload for?")', withoutInventedCause(teach, { userTurns: ["what's a deload for?"], heldLifts: held }) === teach)
  check('"this isn\'t a plateau, the app held it" is kept, his message about the held bench', withoutInventedCause("This isn't a plateau, the app held it. You're not stuck.", { userTurns: ['why is bench at 95 again?'], heldLifts: held }) === "This isn't a plateau, the app held it. You're not stuck.")
  check('a general sentence about plateaus, his message not about a held lift, is kept', withoutInventedCause('Everyone hits a plateau at some point. Train well.', { userTurns: ['hi'], heldLifts: held }) === 'Everyone hits a plateau at some point. Train well.')
  check('a negation right after the plateau word keeps the sentence ("a plateau it is not")', withoutInventedCause('Bench at 95 again? A plateau it is not: the app held it. Hit your reps.', { userTurns: ['why is bench at 95 again?'], heldLifts: held }) === 'Bench at 95 again? A plateau it is not: the app held it. Hit your reps.')
  check('a strip that would empty the reply keeps it', withoutInventedCause('Your bench has plateaued.', { userTurns: ['hi'], heldLifts: held }) === 'Your bench has plateaued.')

  console.log('\n3. Praise')
  const fixedOpener = "Morning Ashley, today's Upper Pull: Dumbbell Rows. Feeling good for it?"
  const w = await writeOpener({ fixed: fixedOpener, partOfDay: 'morning', trainedToday: false, question: 'Feeling good for it?', training: { exercises: PULL } }, async () => "Loving how solid you've been looking this week! Today's Upper Pull: Dumbbell Rows. Feeling good for it?")
  check('HIS CASE: 1 of 4 sessions, "Loving how solid..." is refused and the fixed opener goes', w.by === 'fixed' && /praise/.test(w.why ?? ''), w)
  check('the meal nudge with "Crushing it" is refused', /praise/.test(why("Evening Ashley, crushing it today, now add your dinner so the day adds up.", 'meal_not_logged', { ...base, localHour: 19 }) ?? ''), why("Evening Ashley, crushing it today, now add your dinner so the day adds up.", 'meal_not_logged', { ...base, localHour: 19 }))
  const review: MomentFacts = { ...base, localHour: 13, weekday: 6, weekSessionsDone: 3, weekBests: [{ lift: 'Barbell Back Squat', best: '100kg x 5' }] }
  check('a week review may praise the best it names', unfoundedPraise('Loving that new squat best!', ['Barbell Back Squat', 'best']) === null)
  check('...and not praise something else', unfoundedPraise('Loving how solid you look!', ['Barbell Back Squat', 'best']) === 'Loving')
  check('HIS CASE ON THE REVIEW: 1 of 4 done, "loving how solid you\'ve been looking" is refused', /praise/.test(why("Afternoon Ashley, loving how solid you've been looking. Want to adjust next week?", 'week_review', { ...review, weekSessionsDone: 1, weekBests: [] }) ?? ''))
  check('...and 1 of 4 praised by name ("loving this week") is refused too: 1 of 4 is not on plan', /praise/.test(why('Afternoon Ashley, 1 of 4 so far, loving this week. Want to adjust next week?', 'week_review', { ...review, weekSessionsDone: 1, weekBests: [] }) ?? ''))
  check('the week review is a win; the session reminder is not', why('Afternoon Ashley, 3 of 4 sessions done and a squat best, loving that week. Want to adjust next week?', 'week_review', review) === null && /praise/.test(why('Morning Ashley, loving the week, rows today. Ready?', 'workout_today', pullDay) ?? ''), why('Afternoon Ashley, 3 of 4 sessions done and a squat best, loving that week. Want to adjust next week?', 'week_review', review))

  const quiet: MomentFacts = { ...review, weekSessionsDone: 0, weekBests: [] }
  check('a week review with no session done and no best is no win: its praise is refused', /praise/.test(why('Afternoon Ashley, loving this week. Want to adjust next week?', 'week_review', quiet) ?? ''), why('Afternoon Ashley, loving this week. Want to adjust next week?', 'week_review', quiet))

  console.log('\n4. The stuck-lift pattern reads the plan')
  const at = (reps: number[][]) => ['2026-11-24', '2026-11-27', '2026-12-01'].flatMap((date, i) => reps[i].map(r => ({ exercise_name: 'Bench Press', date, weight_kg: 95, reps_completed: r })))
  const planOf = (reps: string) => prescriptionLookup(() => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(day => ({ day, exercises: [{ name: 'Bench Press', reps, suggested_load_kg: 95 }] })))
  const asWritten = at([[8, 8, 8], [8, 8, 8], [8, 8, 8]])
  check('no plan given: three sessions at 95 x 8 are stuck (as before)', stuckLifts(asWritten).length === 1)
  check('HIS CASE: 95 x 8 every set, three times, on 3 x 8: the app held it, never a stall', stuckLifts(asWritten, 3, planOf('8')).length === 0 && JSON.stringify(heldByPlanLifts(asWritten, planOf('8'))) === '["Bench Press"]')
  check('95 x 8/6/5 three times on 3 x 8 is a stall (not every set reached it)', stuckLifts(at([[8, 6, 5], [8, 6, 5], [8, 6, 5]]), 3, planOf('8')).length === 1 && heldByPlanLifts(at([[8, 6, 5], [8, 6, 5], [8, 6, 5]]), planOf('8')).length === 0)
  check('95 x 8 three times on 8-10 is a stall (the range asks him to climb)', stuckLifts(asWritten, 3, planOf('8-10')).length === 1)
  check('95 x 10 every set on 8-10: the top reached, the step is the app\'s', stuckLifts(at([[10, 10, 10], [10, 10, 10], [10, 10, 10]]), 3, planOf('8-10')).length === 0)
  check('a plan asking more weight than he lifted is a stall', stuckLifts(asWritten, 3, prescriptionLookup(() => [{ day: 'Monday', exercises: [{ name: 'Bench Press', reps: '8', suggested_load_kg: 100 }] }, { day: 'Thursday', exercises: [{ name: 'Bench Press', reps: '8', suggested_load_kg: 100 }] }, { day: 'Tuesday', exercises: [{ name: 'Bench Press', reps: '8', suggested_load_kg: 100 }] }])).length === 1)
  check('a drop set is not a working set: 95 x 8 then a drop of 70 x 12 is still done as written', stuckLifts([...asWritten, ...['2026-11-24', '2026-11-27', '2026-12-01'].map(date => ({ exercise_name: 'Bench Press', date, weight_kg: 70, reps_completed: 12, drop_index: 1 }))], 3, planOf('8')).length === 0)
  check('a day the lookup cannot find keeps it a stall', stuckLifts(asWritten, 3, prescriptionLookup(() => [{ day: 'Monday', exercises: [{ name: 'Bench Press', reps: '8', suggested_load_kg: 95 }] }])).length === 1)

  console.log('\n4b. A "can\'t play videos" sentence under the video button')
  check('HIS SENTENCE goes, route or not: "I can\'t play videos in chat, but tap the How to tab on the exercise to see one."', withoutCantPlayVideos("I can't play videos in chat, but tap the How to tab on the exercise to see one. Keep your chest up.") === 'Keep your chest up.')
  check('one with no route goes, and the newlines stay', withoutCantPlayVideos("I can't play videos in chat.\nKeep your chest up.\n\nDrive the legs.") === 'Keep your chest up.\n\nDrive the legs.', withoutCantPlayVideos("I can't play videos in chat.\nKeep your chest up.\n\nDrive the legs."))
  check('"I can\'t play videos here." goes', withoutCantPlayVideos("I can't play videos here. Go.") === 'Go.')

  console.log('\n5. Wiring')
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const rw = strip(readFileSync('supabase/functions/_shared/reminder-writer.ts', 'utf8'))
  check('writeOpener hands the card and win it was sent', /training: a\.training \?\? \{\}, win: a\.win \?\? null/.test(rw))
  const idx = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  check('a video asked for as "it" still gets the exercise named, in the first sentence (exam run of 3 Dec 2026)', /NAME IT EVEN WHEN THEY SAID "it" OR "that"[^\n]*first sentence/.test(idx) && !/NAME IT EVEN WHEN[^\n]*assault bike/i.test(idx))
  check('the opener mode reads the phone\'s card', /training: readTrainingFacts\(o\.training\)/.test(idx) && /win: openerWin\(fixed\)/.test(idx))
  const ca = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('the chat sends the held lifts with a message', /held_lifts: heldByPlanLifts\(/.test(ca))
  const da = strip(readFileSync('src/lib/days-ahead.ts', 'utf8'))
  check('Home sends every exercise on the card ahead', /exercises: cardExercisesOf\(day\)/.test(da))
  const sp = strip(readFileSync('supabase/functions/chat-gemini/stock-phrases.ts', 'utf8'))
  check('the chat reply door runs the cause check with his turns and the held lifts', /withoutInventedCause\(out, \{ userTurns: \[\.\.\.\(ctx\.recentUser \?\? \[\]\), ctx\.userMessage\], heldLifts: ctx\.heldLifts \?\? \[\] \}\)/.test(sp))
  const dd = strip(readFileSync('src/lib/dashboard-data.ts', 'utf8')) + ca
  check('both finders of a stuck lift pass the plan', (dd.match(/stuckLifts\([^)]*,\s*3,\s*prescriptionLookup\(/g) ?? []).length >= 2)

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.error(`unprompted-claims: ${failures} failed`); process.exit(1) }
  console.log('unprompted-claims: all checks passed')
}
main().catch(e => { console.error(e); process.exit(1) })
