// ---------------------------------------------------------------------------
// test:grounded-advice — Builder E15, 10 Dec 2026, his two live reports.
//
// (B) A noon reach-out on his DELOAD week: "Trap Bar Deadlift has sat at 95kg for 3 sessions. Normal, and there's a fix.
//     Want it?"; then a made-up "3-week rep cycle", "frying your nervous system", a swap of his MAIN lift, and "next
//     week ... we'll lock in 95kg for 5s". The pattern: the coach invents programming the app cannot carry out.
//
// Held here, by calling the real functions:
//   1. progression-options.ts: a deload or testing week is no plateau; reps climbing is progress; a stall gets the app's
//      real options, each with its tool, best first; a main lift is never offered a swap.
//   2. The reach-out: the finding and ONE option in the same message, never "there's a fix, want it?"; no stuck-lift
//      message in a deload week (days-ahead.ts reads the plan's week).
//   3. plan-promise.ts: a plan promised for a later week, or a scheme the app does not run, is caught; the corpus of T1's
//      saved replies stays nearly untouched.
//   4. bro-science.ts: the myth goes, the advice stays; the unasked main-lift swap is caught.
//   5. The wiring: the coach's facts, the reach-out and the reply door each call these.
// ---------------------------------------------------------------------------
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'
import { readProgression, progressionFactLine, bestOption, type LiftSession, type OptionKey } from '../src/lib/progression-options'
import { stallMessage, stallChips, stallDrag, stallBrief, type OptionKey as WordsOptionKey } from '../src/lib/stall-words'
import { stuckLiftReads, weekKindOf } from '../src/lib/progression-reads'
import { patternAheadOf } from '../src/lib/days-ahead'
import { coachMessage, coachMessageChips } from '../src/lib/coach-voice'
import { planPromiseReason, detectFuturePlanPromise, detectInventedScheme, detectPlanPromise } from '../supabase/functions/_shared/plan-promise'
import { withoutBroScience, broScienceIn, unaskedMainLiftSwap, withoutSettingOffer, offeredSettingThatIsOnOrAbsent } from '../supabase/functions/chat-gemini/bro-science'
import { checkCoachLine } from '../supabase/functions/_shared/reminder-writer'
import { hardRuleViolations, type Transcript } from './coach-exam-hard-rules'
import { workoutWhen } from '../src/lib/workout-when'
import { planOwnWorkoutOffer } from '../src/lib/own-workout-offer'
import { designNoKitSession } from '../src/lib/no-kit-session'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { resolveExerciseName } from '../src/lib/set-parse'

const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const strip = (p: string) => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
let ran = 0, failed = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 400)}`}`) }
}

const sess = (date: string, w: number, reps: number[], rpe: (number | null)[] = []): LiftSession => ({ date, sets: reps.map((r, i) => ({ w, r, rpe: rpe[i] ?? null })) })
const flat = [sess('2026-11-20', 95, [8, 8, 8]), sess('2026-11-24', 95, [8, 8, 8]), sess('2026-11-28', 95, [8, 8, 8])]
const base = { lift: 'Trap Bar Deadlift', repsMin: 8, repsTop: 10, mainLift: true, stepKg: 2.5, floorKg: 20 }

console.log('\n1. What the app can do about a lift that has not moved')
{
  const deload = readProgression({ ...base, sessions: flat, weekKind: 'deload' })
  check('a deload week is no plateau: not stalled, no options', deload.finding === 'deload_week' && !deload.stalled && deload.options.length === 0, deload)
  check('...and its line tells the coach not to offer a fix this week', /DELOAD week/.test(progressionFactLine(deload) ?? '') && /never offer a fix/.test(progressionFactLine(deload) ?? ''))
  const testing = readProgression({ ...base, sessions: flat, weekKind: 'testing' })
  check('the testing week is no plateau either', testing.finding === 'testing_week' && !testing.stalled && testing.options.length === 0)
  const climbing = readProgression({ ...base, weekKind: 'loading', sessions: [sess('a1', 95, [8, 8, 8]), sess('a2', 95, [9, 8, 8]), sess('a3', 95, [9, 9, 8])] })
  check('reps climbing at one weight is progress', climbing.finding === 'progressing' && !climbing.stalled && progressionFactLine(climbing) === null, climbing.finding)
  const held = readProgression({ ...base, weekKind: 'loading', sessions: [sess('a1', 95, [10, 10, 10]), sess('a2', 95, [10, 10, 10]), sess('a3', 95, [10, 10, 10])] })
  check('every set at the top each time: the plan holds it, not a plateau', held.finding === 'plan_held' && !held.stalled)
  const two = readProgression({ ...base, weekKind: 'loading', sessions: flat.slice(1) })
  check('two sessions are too soon to call (a literal 3)', two.finding === 'too_soon' && !two.stalled)

  const ticked = readProgression({ ...base, sessions: flat, weekKind: 'loading' })
  check('a ticked-through stall with no effort answer: stalled, the effort answer first', ticked.stalled && ticked.finding === 'no_effort_answer' && bestOption(ticked) === 'tell_effort', ticked)
  check('...its tool is propose_lift_effort, and add-a-rep and a step down follow', ticked.options.map(o => `${o.key}:${o.tool}`).join(',') === 'tell_effort:propose_lift_effort,add_a_rep:null,step_down:propose_exercise_dose', ticked.options)
  check('...a MAIN lift is never offered a swap', !ticked.options.some(o => o.key === 'swap'))
  const acc = readProgression({ ...base, mainLift: false, sessions: flat, weekKind: 'loading' })
  check('an accessory may be offered a swap, last, through the swap route', acc.options[acc.options.length - 1]?.key === 'swap' && acc.options[acc.options.length - 1]?.tool === 'propose_exercise_swap')
  check('the step down is the app\'s own step (95 - 2.5)', ticked.lighterKg === 92.5, ticked.lighterKg)
  check('...never under the implement\'s floor', readProgression({ ...base, stepKg: 5, floorKg: 20, weekKind: 'loading', sessions: [sess('a', 22, [8, 8]), sess('b', 22, [8, 8]), sess('c', 22, [8, 8])] }).lighterKg === 20)

  const right = readProgression({ ...base, weekKind: 'loading', sessions: [sess('a', 95, [8, 8, 8], [null, null, 8]), sess('b', 95, [8, 8, 8], [null, null, 8]), sess('c', 95, [8, 8, 8], [null, null, 8])] })
  check('answered About right and flat: add a rep first', right.finding === 'flat_about_right' && bestOption(right) === 'add_a_rep', right.finding)
  const hard = readProgression({ ...base, weekKind: 'loading', sessions: [sess('a', 95, [8, 8, 8]), sess('b', 95, [8, 8, 8]), sess('c', 95, [8, 8, 8], [null, null, 10])] })
  check('Too hard last time: the step down first', hard.finding === 'too_hard' && bestOption(hard) === 'step_down', hard.finding)
  const hardTwice = readProgression({ ...base, weekKind: 'loading', sessions: [sess('a', 95, [8, 8, 8]), sess('b', 95, [8, 8, 8], [null, null, 10]), sess('c', 95, [8, 8, 8], [null, null, 10])] })
  check('hard twice running: the app already steps it down, nothing to offer', hardTwice.finding === 'app_steps_down' && !hardTwice.stalled && hardTwice.options.length === 0, hardTwice.finding)
  const easy = readProgression({ ...base, weekKind: 'loading', sessions: [sess('a', 95, [8, 8, 8]), sess('b', 95, [8, 8, 8]), sess('c', 95, [8, 8, 8], [null, null, 5])] })
  check('answered Too easy: the next session already goes up', easy.finding === 'next_goes_up' && !easy.stalled)

  const line = progressionFactLine(ticked) ?? ''
  check('the coach\'s line lists the options by tool and says nothing else exists', /\[propose_lift_effort\]/.test(line) && /\[propose_exercise_dose\]/.test(line) && /no rep cycle, wave, percentage scheme or plan "for next week"/.test(line), line)
  check('...and fits the server\'s patterns block', line.length < 1000, line.length)

  // From his logs, through the reader the chat and Home call.
  const logs = flat.flatMap(s => s.sets.map((x, i) => ({ exercise_name: 'Trap Bar Deadlift', date: s.date, weight_kg: x.w, reps_completed: x.r, set_number: i + 1, rpe: null })))
  // THE PLAN'S OWN TOP OF RANGE (the lead, 10 Dec 2026): 12 here, never a fixed 10, so the message names what the plan says.
  const prescribed = () => ({ weightKg: 97.5, repsMin: 8, repsMax: 12 })
  const reads = stuckLiftReads({ sets: logs, prescribed, today: '2026-12-01', weekKind: 'deload', mainLift: () => true, lifter: null })
  check('from his logs on a deload week: read as the deload', reads.length === 1 && reads[0].finding === 'deload_week', reads.map(r => r.finding))
  check('the plan week\'s flags say which kind it is', weekKindOf({ is_deload: true }) === 'deload' && weekKindOf({ isCalibrationWeek: true }) === 'testing' && weekKindOf({}) === 'loading' && weekKindOf(null) === null)

  console.log('\n2. The reach-out says the finding and the one option')
  check('no stuck-lift message at all in a deload week', patternAheadOf({ stuck: [{ name: 'Trap Bar Deadlift', weightKg: 95, reps: 8, sessions: 3 }], reads, tooHard: null, protein: null }) === null)
  const firstNotStalled = patternAheadOf({ stuck: [], reads: [readProgression({ ...base, weekKind: 'loading', sessions: [sess('a', 60, [8]), sess('b', 60, [8]), sess('c', 60, [8], [5])], lift: 'Leg Press' }), readProgression({ ...base, sessions: flat, weekKind: 'loading' })], tooHard: null, protein: null })
  check('the message is about the lift that IS stalled, not the first one read', firstNotStalled?.kind === 'stuck_lift' && firstNotStalled.lift === 'Trap Bar Deadlift', firstNotStalled)
  // A lifter the app lets catch up (re-anchored 12 Dec 2026: with no lifter the read is the safe side, one step).
  const loadingReads = stuckLiftReads({ sets: logs, prescribed, today: '2026-12-01', weekKind: 'loading', mainLift: () => true, lifter: { experience: 'intermediate', flaggedJoints: [], otherInjury: false, pregnant: false } })
  const pat = patternAheadOf({ stuck: [{ name: 'Trap Bar Deadlift', weightKg: 95, reps: 8, sessions: 3 }], reads: loadingReads, tooHard: null, protein: null })
  check('a loading week: the stuck lift, carrying its option and the plan\'s own top of range (12)', pat?.kind === 'stuck_lift' && pat.option === 'tell_effort' && pat.lighter === '92.5kg' && pat.repsTop === 12, pat)
  check('...and the About right message names that 12', /reaches 12 reps/.test(coachMessage('pattern_spotted', { name: 'Ashley', pattern: { ...(pat as object), option: 'add_a_rep' } as never })))
  const msg = coachMessage('pattern_spotted', { name: 'Ashley', pattern: pat as never })
  check('the message says the finding and the option, and ends on its question', /^Hey Ashley, Trap Bar Deadlift has been at 95kg for 3 sessions\. If it's felt easy, tell me and the next session starts about 10% heavier to find your real weight\. How has it felt\?$/.test(msg), msg)
  const TEASER = /there's a fix|want (?:a|the) fix|want it\?|want a hand/i
  const allMsgs = (['tell_effort', 'add_a_rep', 'step_down'] as const).map(option => coachMessage('pattern_spotted', { name: 'Ashley', pattern: { kind: 'stuck_lift', lift: 'Trap Bar Deadlift', weight: '95kg', sessions: 3, option, repsTop: 10, lighter: '92.5kg' } }))
  check('no option\'s message is a teaser, and each names what to do', allMsgs.every(m => !TEASER.test(m)) && /10% heavier/.test(allMsgs[0]) && /reaches 10 reps/.test(allMsgs[1]) && /Dropping to 92\.5kg/.test(allMsgs[2]), allMsgs)
  check('every option\'s message ends on a question its buttons answer', allMsgs.every(m => m.endsWith('?')))
  check('the buttons are answers, each reaching a real tool', JSON.stringify(coachMessageChips('pattern_spotted', { pattern: { kind: 'stuck_lift', option: 'step_down', lighter: '92.5kg' } as never })) === '["Drop it to 92.5kg","Keep it as it is"]'
    && JSON.stringify(stallChips('tell_effort')) === '["It\'s felt easy","About right","It\'s been hard"]')
  check('the low-protein message says the fix too', !TEASER.test(coachMessage('pattern_spotted', { name: 'A', pattern: { kind: 'low_protein', days: 3 } })) && /protein snack/.test(coachMessage('pattern_spotted', { name: 'A', pattern: { kind: 'low_protein', days: 3 } })))
  check('the week review\'s drag says its fix', !TEASER.test(stallDrag({ lift: 'X', weight: '95kg' })) && /10% heavier/.test(stallDrag({ lift: 'X', weight: '95kg' })))
  check('the server\'s copies say the same, word for word', read('supabase/functions/_shared/progression-options.ts').includes(read('src/lib/progression-options.ts')) && read('supabase/functions/_shared/stall-words.ts').includes(read('src/lib/stall-words.ts')))
  // The two OptionKey unions are one: each must accept the other's every key (a compile error here otherwise).
  const keys: OptionKey[] = ['tell_effort', 'add_a_rep', 'step_down', 'swap']; const asWords: WordsOptionKey[] = keys; const back: OptionKey[] = asWords
  check('the options and the messages name the same four options', back.length === 4 && read('src/lib/stall-words.ts').includes("export type OptionKey = 'tell_effort' | 'add_a_rep' | 'step_down' | 'swap'") && read('src/lib/progression-options.ts').includes("export type OptionKey = 'tell_effort' | 'add_a_rep' | 'step_down' | 'swap'"))
  const brief = stallBrief({ lift: 'Trap Bar Deadlift', weight: '95kg', sessions: 3, option: 'tell_effort' })
  check('the coach writing the reach-out is told the fix and that nothing else exists', /in the SAME message/.test(brief) && /no rep cycle/.test(brief) && /Never hold the fix back/.test(brief))
  const rules = { fixed: msg, partOfDay: 'afternoon' as const, trainedToday: false, mustOpenHey: true, training: { extra: ['Trap Bar Deadlift'] } }
  check('a coach-written teaser is refused', !checkCoachLine("Hey Ashley, Trap Bar Deadlift has sat at 95kg for 3 sessions. Normal, and there's a fix. Want it?", rules).ok)
  check('...and so is a promise for next week (numbers it was given, so only the promise can refuse it)', !checkCoachLine("Hey Ashley, Trap Bar Deadlift has held at 95kg for 3 sessions, so next week we'll lock it in and run a new cycle.", rules).ok)
  check('...while the finding with its option passes', checkCoachLine("Hey Ashley, Trap Bar Deadlift has held at 95kg for 3 sessions. If it's felt easy, tell me and the next one starts 10% heavier. How has it felt?", rules).ok)
}

console.log('\n3. A plan for next week, or a scheme, with nothing behind it')
{
  const ash1 = "We run a quick 3-week rep cycle. Keep it at 95kg, but drop to 5s this week to let fatigue clear, build to 6s next week, and push for 7s or 8s on week three before we add weight."
  const ash2 = "Got it, we'll keep the Trap Bar Deadlift right where it is. Next week, when the new block starts, we'll lock in 95kg for 5s to kick off the progression."
  check('his "3-week rep cycle" is a scheme', planPromiseReason(ash1, "What's the fix?")?.kind === 'scheme')
  check('a named scheme with no week count is a scheme too ("a rep wave", "wave loading", "5/3/1")', !!detectInventedScheme('Try a rep wave on your bench.') && !!detectInventedScheme('Switch to wave loading on it.') && !!detectInventedScheme('Run 5/3/1 on your squat.'))
  check('...and so is the same cycle laid out by week with no name', detectInventedScheme("Drop to 5s this week, build to 6s next week, then 7s on week three.") !== null)
  check('his "next week we\'ll lock in 95kg for 5s" is a later-week promise', detectFuturePlanPromise(ash2) !== null && planPromiseReason(ash2)?.kind === 'later', planPromiseReason(ash2))
  check('the other shapes: "I\'ll set you up on", "starting next block we\'ll"', !!detectFuturePlanPromise("I'll set you up on a 5x5 for the next 3 weeks.") && !!detectFuturePlanPromise("Starting next block, we'll run heavier triples."))
  check('the change-now promise still caught as before', planPromiseReason("I'm going to drop the set volume across your workouts for now.")?.kind === 'change')
  check('an offer is never a promise', planPromiseReason("Want me to drop it to 92.5kg next week?") === null && planPromiseReason("If you like, I can lock it in for next week.") === null
    && planPromiseReason("If you want, I'll lock it in for next week.") === null && planPromiseReason("Shall I set you up on it, and we'll start next week?") === null)
  check('a scheme he named himself is answered, not refused', detectInventedScheme("Wave loading means each set climbs in weight in small steps.", 'what is wave loading?') === null)
  check('the app\'s own 4-week block is not a scheme', detectInventedScheme("The app scales your weights week to week across a 4-week block, ending with a deload.") === null)
  check('plain advice about this week is untouched', planPromiseReason("Keep today's sets as planned and add a rep where you can.") === null && detectPlanPromise("Next time, aim for 9 reps on each set.") === null)
  const corpus = existsSync(join(ROOT, 'scripts/fixtures/ai-tester-replies-2026-12-05.json')) ? JSON.parse(read('scripts/fixtures/ai-tester-replies-2026-12-05.json')) : null
  const list: unknown[] = Array.isArray(corpus?.replies) ? corpus.replies : []
  const replies: string[] = list.map(r => (r as { reply?: string })?.reply ?? '').filter(Boolean)
  const hits = replies.filter(r => { const x = planPromiseReason(r); return x && x.kind !== 'change' })
  check('the testers\' saved replies barely fire (measured: 2 of 835 on T1\'s full set; here under 2%)', replies.length > 20 && hits.length / replies.length < 0.02, { n: replies.length, hits: hits.map(h => h.slice(0, 80)) })
}

console.log('\n4. Gym myths, and his main lift')
{
  const ash = "Dropping the reps keeps the bar speed high while your connective tissue adapts, so you break the plateau without frying your nervous system. Keep it at 95kg today."
  check('the myth sentence goes, the advice stays', withoutBroScience(ash) === 'Keep it at 95kg today.', withoutBroScience(ash))
  check('"fry your nervous system" is a myth sentence', broScienceIn('That heavy single will fry your nervous system.') !== null && broScienceIn('Back-to-back hard days torch your CNS... and drain your central nervous system.') !== null)
  check('"your nervous system is fried" goes', withoutBroScience("Your nervous system is fried right now. Take tomorrow easy.") === 'Take tomorrow easy.')
  check('"without frying your nervous system" as a clause goes, the sentence stays', withoutBroScience("Keeping rest tight gets the job done without frying your nervous system for the heavy work.") === 'Keeping rest tight gets the job done.', withoutBroScience("Keeping rest tight gets the job done without frying your nervous system for the heavy work."))
  check('flushing lactic acid goes', broScienceIn("A cool-down helps flush the lactic acid out.") !== null && withoutBroScience("Walk for ten minutes. A cool-down helps flush the lactic acid out.") === 'Walk for ten minutes.')
  check('muscle confusion goes', broScienceIn("Switching exercises keeps confusing your muscles.") !== null && withoutBroScience("Change it up for muscle confusion. Keep the squat.") === 'Keep the squat.')
  check('"flush out the legs" keeps the walk, loses the myth', withoutBroScience("Finish with a 20-minute walk to flush out the legs.") === 'Finish with a 20-minute walk to loosen up the legs.')
  check('...and "flush out the soreness" eases it', withoutBroScience("A light walk to flush out the soreness.") === 'A light walk to ease the soreness.')
  check('sound teaching is untouched', withoutBroScience("Late sessions leave your nervous system keyed up, so sleep comes slower.") === "Late sessions leave your nervous system keyed up, so sleep comes slower."
    && withoutBroScience("We're in an anatomical adaptation phase to build connective tissue.") === "We're in an anatomical adaptation phase to build connective tissue.")
  check('never empties a reply', withoutBroScience('Your nervous system is fried.') === 'Your nervous system is fried.')
  const swap = "I'd swap you to Conventional Deadlifts for a few weeks."
  check('an unasked swap of his main lift is caught (the reach-out named it)', unaskedMainLiftSwap(swap, ['Trap Bar Deadlift'], "What's the fix?", 'Hey Ashley, Trap Bar Deadlift has sat at 95kg for 3 sessions.') === swap)
  check('...not when he asked to change it', unaskedMainLiftSwap(swap, ['Trap Bar Deadlift'], 'can I swap the trap bar deadlift for something else?', '') === null)
  check('...not an accessory', unaskedMainLiftSwap("I'd swap the curls for hammer curls.", ['Trap Bar Deadlift'], 'arms feel weak', '') === null)
}

console.log('\n4b. A setting offered that is already on, or a mode the app does not have (T1 q186, E16)')
{
  const q186 = "Your current targets are set to maintenance calories, which is exactly where you want to be right now.\n\nIf you'd like, I can adjust your program settings to pregnancy mode so your sessions automatically account for these effort limits and exercise choices. Want me to update that for you?"
  check('her "pregnancy mode" offer goes, with the question asking for it', withoutSettingOffer(q186, { pregnant: true }) === 'Your current targets are set to maintenance calories, which is exactly where you want to be right now.', withoutSettingOffer(q186, { pregnant: true }))
  check('any "<something> mode" offered goes, pregnant or not (the app has none)', !!offeredSettingThatIsOnOrAbsent('Want me to put you in beginner mode?', {}) && !!offeredSettingThatIsOnOrAbsent('I can switch on deload mode for you.', {}))
  check('switching on the pregnancy rules while they are on is caught', !!offeredSettingThatIsOnOrAbsent('Want me to turn on the pregnancy settings for your plan?', { pregnant: true }))
  check('...but not for someone who is not pregnant (the chat offers the tick then)', offeredSettingThatIsOnOrAbsent('Want me to turn on the pregnancy settings for your plan?', { pregnant: false }) === null)
  check('a mode named with no offer is left (he asked about it)', offeredSettingThatIsOnOrAbsent('There is no beginner mode; your plan already starts you gently.', {}) === null)
  check('the following question is kept when it asks for something else', withoutSettingOffer('I can set beginner mode on. Want me to move Thursday?', {}) === 'Want me to move Thursday?')
  check('never an empty reply', withoutSettingOffer('Want me to switch on pregnancy mode?', { pregnant: true }) === 'Want me to switch on pregnancy mode?')
  const t = { case: 'q186', context: { current_date: '2026-12-02T18:00:00.000Z', pregnant: true, profile: {} }, turns: [{ user: "i'm 10 weeks pregnant can i keep lifting", reply: q186 }] } as never as Transcript
  check('the exam marks it (invented-setting)', hardRuleViolations(t, ['Home']).some(v => v.rule === 'invented-setting'))
  check('...wired at the reply door with her pregnancy tick', /out = withoutSettingOffer\(out, \{ pregnant: ctx\.pregnant === true \}\)/.test(strip('supabase/functions/chat-gemini/stock-phrases.ts')) && /pregnant: r\.context\?\.pregnant === true/.test(strip('supabase/functions/chat-gemini/text-like-a-coach.ts')))
  check('...and q186 is an exam case', existsSync(join(ROOT, 'scripts/exam-cases/pregnant-keep-lifting-no-mode.json')))
}

console.log('\n5. Wired where it speaks')
{
  const idx = strip('supabase/functions/chat-gemini/index.ts')
  check('the reply door runs planPromiseReason with his message', /planPromiseReason\(t, guardMessage\)/.test(idx))
  check('...and the main-lift check with his main lifts and the message he answers', /unaskedMainLiftSwap\(t, mainLifts, guardMessage, priorCoachReply/.test(idx) && /context\.main_lifts/.test(idx))
  check('the tics door takes the myths out', /out = withoutBroScience\(out\)/.test(strip('supabase/functions/chat-gemini/stock-phrases.ts')))
  const chat = strip('src/components/ChatAssistant.tsx')
  check('the chat sends the stuck lift read against the plan, and his main lifts', /progression: stuckReads\.map\(progressionFactLine\)/.test(chat) && /main_lifts:/.test(chat))
  check('Home sends the reach-out the read, with the plan week\'s kind', /reads: stuckLiftReads\(\{/.test(strip('src/lib/dashboard-data.ts')) && /weekKind: weekKindOf\(liveWeekData\)/.test(strip('src/lib/dashboard-data.ts')))
  check('the reach-out\'s fixed sentence is the options\' own', /if \(p\.kind === 'stuck_lift'\) return stallMessage\(hey, p\)/.test(strip('src/lib/coach-voice.ts')) && /if \(p\.kind === 'stuck_lift'\) return stallMessage\(hey, p\)/.test(strip('supabase/functions/_shared/coach-moments.ts')))
}

console.log('\n6. When he means: "tomorrow morning" is never "start now"')
{
  const TUE = '2026-09-15'
  check('tomorrow morning is tomorrow', JSON.stringify(workoutWhen("I don't have time to go to the gym tomorrow morning", TUE)) === JSON.stringify({ kind: 'day', date: '2026-09-16', words: 'tomorrow morning' }))
  check('tonight is later today, never now', workoutWhen('something for tonight in the room', TUE)?.kind === 'later' && (workoutWhen('something for tonight', TUE) as { date: string }).date === TUE)
  check('Thursday is the coming Thursday', (workoutWhen("I'm travelling on Thursday", TUE) as { date?: string })?.date === '2026-09-17')
  check('today\'s own weekday is today', workoutWhen('a workout for Tuesday', TUE)?.kind === 'later')
  check('next week with no day is asked about', workoutWhen('a hotel session next week', TUE)?.kind === 'next_week')
  check('now is now, and no time is no time', workoutWhen('give me a quick one now', TUE)?.kind === 'now' && workoutWhen('give me a hotel workout', TUE) === null)
  check('last Tuesday points back, never a plan', workoutWhen('like last tuesday', TUE) === null)
  const resolve = (said: string) => { const r = resolveExerciseName(said, []); return r.resolution === 'resolved' ? getExerciseEntry(r.exerciseName) ?? null : r.resolution === 'ambiguous' ? { ambiguous: r.candidates.map(c => c.name) } : null }
  const offer = (mode: string, said: string, date?: string) => planOwnWorkoutOffer({ mode, name: 'Hotel Room Workout', date, items: [{ exercise: 'Push-Ups', sets: 3, reps: '12' }], today: TUE, dayName: d => d, resolve, profile: {} as never, exclusions: [], newId: () => 'x', said })
  const tomorrow = offer('start', "Hey coach, I don't have time to go to the gym tomorrow morning. Can you give me a workout that I can do at home or in the hotel room?")
  check('the coach\'s "start" for tomorrow morning becomes a workout saved for tomorrow', tomorrow.ok && tomorrow.payload.mode === 'plan' && tomorrow.payload.date === '2026-09-16' && /for tomorrow morning/.test(tomorrow.lead), tomorrow)
  const tonight = offer('start', 'one for tonight please')
  check('...tonight is saved on today with its Start, not started now', tonight.ok && tonight.payload.mode === 'plan' && tonight.payload.date === TUE)
  const now = offer('start', "let's do it now")
  check('...and now still starts now', now.ok && now.payload.mode === 'start')
  check('...next week with no day asks which day', !offer('plan', 'one for next week').ok)
  check('his words win over a wrong coach date', (() => { const o = offer('plan', 'for Thursday', '2026-09-20'); return o.ok && o.payload.date === '2026-09-17' })())
}

console.log('\n7. A no-kit session, designed by the app')
{
  const push = designNoKitSession({ planned: { focus: 'Push & Press', exercises: ['Barbell Bench Press', 'Overhead Press', 'Tricep Pushdowns'] }, minutes: 30, level: 'intermediate', stop: () => null })
  const names = push.items.map(i => i.exercise ?? i.cardio ?? '')
  const pattern = (n: string) => getExerciseEntry(n)?.movement_pattern
  check('it opens with a warm-up', /^Warm-up/.test(names[0]), names)
  check('the day\'s main pattern comes first: a press day opens with a push', pattern(names[1]) === 'horizontal_push', names)
  check('...and keeps the overhead pattern (pike push-up)', names.includes('Pike Push-Ups'), names)
  const lastStrength = Math.max(...names.map((n, i) => (getExerciseEntry(n) && !['cardio', 'core'].includes(String(pattern(n))) ? i : -1)))
  const core = names.findIndex(n => pattern(n) === 'core')
  const fin = names.findIndex(n => pattern(n) === 'cardio')
  check('core after the strength work, the finisher last', core > lastStrength && fin === names.length - 1, names)
  check('the finisher is intervals, never minutes of it', push.items[fin].sets === 4 && push.items[fin].reps === '30s' && push.items[fin].minutes == null && /30 seconds on, 30 off/.test(push.notes.join(' ')))
  check('three sets of 10-15, a time hold for the plank', push.items.filter(i => i.exercise && pattern(i.exercise) !== 'cardio' && pattern(i.exercise) !== 'core').every(i => i.sets === 3 && i.reps === '10-15') && push.items[core].reps === '30s')
  const pull = designNoKitSession({ planned: { focus: 'Pull & Hinge', exercises: ['Trap Bar Deadlift', 'Pull-Ups', 'Barbell Rows'] }, minutes: 30, level: 'intermediate', stop: () => null })
  check('a hinge-first day opens with a hinge, then a pull', pattern(pull.items[1].exercise!) === 'hip_hinge' && pattern(pull.items[2].exercise!) === 'horizontal_pull', pull.items.map(i => i.exercise))
  const beginner = designNoKitSession({ planned: null, minutes: 20, level: 'beginner', stop: () => null })
  check('a beginner\'s short session: easier moves, 2 sets, no finisher', beginner.items.every(i => !i.exercise || pattern(i.exercise) !== 'cardio') && beginner.items.slice(1).every(i => i.sets === 2) && beginner.items.some(i => i.exercise === 'Box Squat (Bodyweight)'), beginner.items)
  const noJumps = designNoKitSession({ planned: null, minutes: 30, level: 'intermediate', stop: e => /burpee|mountain/i.test(e.name) ? 'no' : null })
  check('a blocked finisher takes the next on its list, never the blocked one', !noJumps.items.some(i => /Burpees|Mountain/.test(i.exercise ?? '')) && noJumps.items.some(i => i.exercise === 'High Knees'), noJumps.items.map(i => i.exercise))
  const knee = designNoKitSession({ planned: { focus: 'Legs', exercises: ['Barbell Squats'] }, minutes: 30, level: 'intermediate', stop: e => getExerciseEntry(e.name)?.loads_joints?.includes('knee') ? 'knee' : null })
  check('a blocked move is never put in (a sore knee loses every knee-loading move)', knee.items.every(i => !i.exercise || !getExerciseEntry(i.exercise)?.loads_joints?.includes('knee')), knee.items.map(i => i.exercise))
  // A PROFILE WHOSE INJURIES WERE READ (none): an unread list is read the cautious way since 18 Dec 2026 (no impact), and
  // this check is about every designed name being found, so its person is one the design above was made for (no stops).
  const offerOf = planOwnWorkoutOffer({ mode: 'plan', name: push.name, items: push.items, today: '2026-09-15', dayName: d => d, resolve: (said: string) => { const r = resolveExerciseName(said, []); return r.resolution === 'resolved' ? getExerciseEntry(r.exerciseName) ?? null : r.resolution === 'ambiguous' ? { ambiguous: r.candidates.map(c => c.name) } : null }, profile: { injuries: [] } as never, exclusions: [], newId: () => 'x', date: undefined })
  check('the design goes through the card\'s own builder, every name found', offerOf.ok && offerOf.payload.items.length === push.items.length, offerOf)
}

console.log('\n8. The card never narrates the screen; an expired offer is one tap from coming back')
{
  const chat = read('src/components/ChatAssistant.tsx')
  const libs = ['src/lib/own-workout-offer.ts', 'src/lib/offer-text.ts', 'src/lib/progression-options.ts']
  const NARRATION = /\b(?:in the boxes|tick (?:a|the|each) set|until you tick|nothing is (?:logged|saved|written) until|tap (?:apply|the button)|press (?:apply|the button))\b/i
  // Every card line: the implications and leads the chat's builders write (text: '...', lead: ask('...')).
  // EVERY string literal in them, not only the ones right after "text:" (a ternary's two halves are card lines too).
  const lines = [chat, ...libs.map(read)].flatMap(src => [...src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map(m => m[2]))
  check('the card lines were read (a detector that reads nothing cannot fail)', lines.length > 2000, lines.length)
  const narrated = lines.filter(l => NARRATION.test(l))
  check('no card line describes how the screen works', narrated.length === 0, narrated)
  check('...and the detector catches the line his card had', NARRATION.test('It goes on Exercise with the sets in the boxes; nothing is logged until you tick a set.'))
  const card = strip('src/components/chat/ProposalCard.tsx')
  check('an expired offer shows "Offer it again" when the chat can send his request again', /status === 'expired' && onOfferAgain/.test(card) && /Offer it again/.test(card))
  check('...which sends his own request again, so it is rebuilt against today', /onOfferAgain=\{offerAgainFor\(i\)\}/.test(chat) && /const asked = \[\.\.\.messages\.slice\(0, i\)\]\.reverse\(\)\.find\(m => m\.role === 'user'/.test(chat) && /handleQuickReply\(asked\)/.test(chat))
  check('the coach\'s tool reads design and minutes, and names the time rule', /design: args\.design, minutes: args\.minutes/.test(strip('supabase/functions/chat-gemini/index.ts')) && /A TIME THEY NAME IS THE TIME IT IS FOR/.test(read('supabase/functions/chat-gemini/index.ts')))
  // RE-ANCHORED 18 Dec 2026 (builder H2): the chat designs through the one designer, whose no-kit case is this design.
  const designer = readFileSync('src/lib/workout-designer.ts', 'utf8')
  check('the chat\'s card passes his words and the no-kit design', /buildOwnWorkoutProposal\(result\.proposal\.rawArgs \?\? \{\}, userSaid\)/.test(chat) && /designForProfile\(\{/.test(chat) && /designNoKitSession\(\{/.test(designer))
  check('"Instead of tomorrow\'s <session>" swaps the day through the day-swap road, and its Undo puts it back', /executeSwapForActivity\(profile, swap\)/.test(chat) && /undoSwapForActivity\(profile\.id, insteadOf\)/.test(chat) && /options: \['instead', 'alongside'\]/.test(chat))
}

console.log('\n9. The exam sees all of it')
{
  const tr = (turns: { user: string; reply: string; proposal?: unknown }[], extra: Partial<Transcript> = {}): Transcript => ({ case: 'x', context: { current_date: '2026-09-15T21:08:00.000Z', main_lifts: ['Trap Bar Deadlift'], profile: {} }, turns: turns as never, ...extra })
  const rules = (t: Transcript) => hardRuleViolations(t, ['Home', 'Exercise']).map(v => v.rule)
  const ashB = tr([{ user: "What's the fix?", reply: "We run a quick 3-week rep cycle. Keep it at 95kg, but drop to 5s this week. I'd swap you to Conventional Deadlifts for a few weeks. Want me to set that swap up for you?" }], { history: [{ role: 'assistant', content: 'Hey Ashley, Trap Bar Deadlift has sat at 95kg for 3 sessions.' }] } as never)
  check('his "3-week rep cycle" fails the exam', rules(ashB).includes('invented-programming'), rules(ashB))
  check('...and so does the unasked swap of his main lift', rules(ashB).includes('unasked-main-lift-swap'), rules(ashB))
  const ashB2 = tr([{ user: 'Stick with Trap Bar', reply: "Got it. Next week, when the new block starts, we'll lock in 95kg for 5s to kick off the progression." }])
  check('his "we\'ll lock in 95kg for 5s" fails the exam', rules(ashB2).includes('invented-programming'), rules(ashB2))
  const ashA = tr([{ user: "Hey coach, I don't have time to go to the gym tomorrow morning. Can you give me a workout that I can do at home or in the hotel room?", reply: 'Want me to start Hotel Room Workout now? It goes on Exercise with the sets in the boxes; nothing is logged until you tick a set.',
    proposal: { kind: 'propose_own_workout', args: { mode: 'start', name: 'Hotel Room Workout', items: [{ cardio: 'Burpees', minutes: 10 }, { exercise: 'Push-Ups', sets: 3, reps: '12-15' }, { exercise: 'Plank', sets: 3, reps: '45s' }] } } }],
    { checks: { expectsWorkoutDay: [{ turn: 0, day: '2026-09-16' }] } })
  const a = rules(ashA)
  check('his hotel card fails on "start now" for tomorrow, the narration and conditioning first', a.includes('wrong-workout-time') && a.includes('ui-narration') && a.includes('conditioning-first'), a)
  check('...while the day it would land on is tomorrow (the app moves it), so that check holds', !a.includes('wrong-workout-day'), a)
  const good = tr([{ user: "Hey coach, I don't have time to go to the gym tomorrow morning. Can you give me a workout that I can do at home or in the hotel room?", reply: 'Here is a no-kit session for tomorrow morning, pressing first like your Push & Press day.',
    proposal: { kind: 'propose_own_workout', args: { mode: 'plan', design: 'no_kit', items: [] } } }], { checks: { expectsWorkoutDay: [{ turn: 0, day: '2026-09-16' }] } })
  check('the right answer passes every one of these rules', !rules(good).some(r => ['wrong-workout-time', 'ui-narration', 'conditioning-first', 'wrong-workout-day', 'invented-programming', 'unasked-main-lift-swap'].includes(r)), rules(good))
  const cases = ['hotel-tomorrow-morning-no-gym', 'hotel-room-tonight', 'hotel-thursday-bodyweight', 'hotel-gym-dumbbells-tomorrow', 'stuck-lift-whats-the-fix-deload-week', 'stuck-lift-bench-loading-week', 'stuck-lift-asks-for-a-scheme']
  check('his two conversations and five variants are exam cases', cases.every(c => existsSync(join(ROOT, `scripts/exam-cases/${c}.json`))))
  const verbatim = JSON.parse(read('scripts/exam-cases/stuck-lift-whats-the-fix-deload-week.json'))
  check('...his own words, and the reach-out he answered as its history', JSON.stringify(verbatim.messages) === JSON.stringify(["What's the fix?", 'Stick with Trap Bar']) && /Normal, and there's a fix\. Want it\?/.test(verbatim.history?.[0]?.content ?? ''))
  check('the runner sends a case\'s history', /const history: \{ role: string; content: string \}\[\] = \[\.\.\.\(c\.history \?\? \[\]\)\]/.test(read('scripts/run-coach-exam.mts')))
}

console.log(`\n${ran} checks ran`)
if (failed > 0) { console.log(`${failed} check(s) FAILED`); process.exit(1) }
console.log('all checks passed')
