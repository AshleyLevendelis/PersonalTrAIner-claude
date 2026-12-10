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
import { readProgression, progressionFactLine, stallMessage, stallChips, stallDrag, stallBrief, bestOption, type LiftSession } from '../src/lib/progression-options'
import { stuckLiftReads, weekKindOf } from '../src/lib/progression-reads'
import { patternAheadOf } from '../src/lib/days-ahead'
import { coachMessage, coachMessageChips } from '../src/lib/coach-voice'
import { planPromiseReason, detectFuturePlanPromise, detectInventedScheme, detectPlanPromise } from '../supabase/functions/_shared/plan-promise'
import { withoutBroScience, broScienceIn, unaskedMainLiftSwap } from '../supabase/functions/chat-gemini/bro-science'
import { checkCoachLine } from '../supabase/functions/_shared/reminder-writer'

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
  const prescribed = () => ({ weightKg: 97.5, repsMin: 8, repsMax: 10 })
  const reads = stuckLiftReads({ sets: logs, prescribed, today: '2026-12-01', weekKind: 'deload', mainLift: () => true })
  check('from his logs on a deload week: read as the deload', reads.length === 1 && reads[0].finding === 'deload_week', reads.map(r => r.finding))
  check('the plan week\'s flags say which kind it is', weekKindOf({ is_deload: true }) === 'deload' && weekKindOf({ isCalibrationWeek: true }) === 'testing' && weekKindOf({}) === 'loading' && weekKindOf(null) === null)

  console.log('\n2. The reach-out says the finding and the one option')
  check('no stuck-lift message at all in a deload week', patternAheadOf({ stuck: [{ name: 'Trap Bar Deadlift', weightKg: 95, reps: 8, sessions: 3 }], reads, tooHard: null, protein: null }) === null)
  const loadingReads = stuckLiftReads({ sets: logs, prescribed, today: '2026-12-01', weekKind: 'loading', mainLift: () => true })
  const pat = patternAheadOf({ stuck: [{ name: 'Trap Bar Deadlift', weightKg: 95, reps: 8, sessions: 3 }], reads: loadingReads, tooHard: null, protein: null })
  check('a loading week: the stuck lift, carrying its option', pat?.kind === 'stuck_lift' && pat.option === 'tell_effort' && pat.lighter === '92.5kg' && pat.repsTop === 10, pat)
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
  check('the server\'s copy says the same, word for word', read('supabase/functions/_shared/progression-options.ts').includes(read('src/lib/progression-options.ts')))
  const brief = stallBrief({ lift: 'Trap Bar Deadlift', weight: '95kg', sessions: 3, option: 'tell_effort' })
  check('the coach writing the reach-out is told the fix and that nothing else exists', /in the SAME message/.test(brief) && /no rep cycle/.test(brief) && /Never hold the fix back/.test(brief))
  const rules = { fixed: msg, partOfDay: 'afternoon' as const, trainedToday: false, mustOpenHey: true, training: { extra: ['Trap Bar Deadlift'] } }
  check('a coach-written teaser is refused', !checkCoachLine("Hey Ashley, Trap Bar Deadlift has sat at 95kg for 3 sessions. Normal, and there's a fix. Want it?", rules).ok)
  check('...and so is a promise for next week', !checkCoachLine("Hey Ashley, Trap Bar Deadlift has sat at 95kg for 3 sessions, so next week we'll lock in 95kg for 5s.", rules).ok)
  check('...while the finding with its option passes', checkCoachLine("Hey Ashley, Trap Bar Deadlift has held at 95kg for 3 sessions. If it's felt easy, tell me and the next one starts 10% heavier. How has it felt?", rules).ok)
}

console.log('\n3. A plan for next week, or a scheme, with nothing behind it')
{
  const ash1 = "We run a quick 3-week rep cycle. Keep it at 95kg, but drop to 5s this week to let fatigue clear, build to 6s next week, and push for 7s or 8s on week three before we add weight."
  const ash2 = "Got it, we'll keep the Trap Bar Deadlift right where it is. Next week, when the new block starts, we'll lock in 95kg for 5s to kick off the progression."
  check('his "3-week rep cycle" is a scheme', planPromiseReason(ash1, "What's the fix?")?.kind === 'scheme')
  check('...and so is the same cycle laid out by week with no name', detectInventedScheme("Drop to 5s this week, build to 6s next week, then 7s on week three.") !== null)
  check('his "next week we\'ll lock in 95kg for 5s" is a later-week promise', detectFuturePlanPromise(ash2) !== null && planPromiseReason(ash2)?.kind === 'later', planPromiseReason(ash2))
  check('the other shapes: "I\'ll set you up on", "starting next block we\'ll"', !!detectFuturePlanPromise("I'll set you up on a 5x5 for the next 3 weeks.") && !!detectFuturePlanPromise("Starting next block, we'll run heavier triples."))
  check('the change-now promise still caught as before', planPromiseReason("I'm going to drop the set volume across your workouts for now.")?.kind === 'change')
  check('an offer is never a promise', planPromiseReason("Want me to drop it to 92.5kg next week?") === null && planPromiseReason("If you like, I can lock it in for next week.") === null)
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

console.log(`\n${ran} checks ran`)
if (failed > 0) { console.log(`${failed} check(s) FAILED`); process.exit(1) }
console.log('all checks passed')
