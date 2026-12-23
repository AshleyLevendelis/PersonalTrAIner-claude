// ---------------------------------------------------------------------------
// HIS LIVE REPORT OF 4 DEC 2026, about the coach's 5:49 hello ("Hey Ashley — today's Upper Pull & Core: Chin-Ups,
// Neutral-Grip Seated Cable Row, Shrugs and more. Feeling good for it?") and the 6:34 reply after it.
//   1. His ruling "Four, balanced": the answers are Feeling good · A bit tired · Something hurts · Can't today, and
//      "Feeling good" opens today's session.
//   2. No video button he did not ask for: only under a reply to HIS how-to or video message, never an unprompted one.
//   3. One check-in a day: once asked how he feels today, the coach is told, and a repeat is taken out of its reply.
// One exit, at the bottom: a gate that can print FAIL and exit 0 is worse than none.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { SESSION_READY_CHIPS, READY_YES, opensTodaysSession } from '../src/lib/coach-voice'
import * as serverMoments from '../supabase/functions/_shared/coach-moments.ts'
import { feelingAskedToday, isFeelingQuestion, READY_ANSWERS } from '../src/lib/feeling-asked'
import { textLikeACoach, ticContextOf } from '../supabase/functions/chat-gemini/text-like-a-coach.ts'
import { feelingAskedLine } from '../supabase/functions/chat-gemini/feeling-asked-line.ts'
import { videosForMessage } from '../src/lib/exercise-video'
import { pickUnprompted } from '../src/lib/coach-nudge'
import { whyInPlanReply, whyInPlanLines, asksWhyInPlan } from '../supabase/functions/chat-gemini/why-in-plan-answer.ts'
import { whyInYourPlanFor } from '../src/lib/why-in-plan'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { parseTimerRequest, timerStartedLine, timerLineInReply, timerRunningLine, countdownOffered } from '../src/lib/timer-request'
import { parseTimerSuggestion } from '../src/lib/timer-engine'
import { appAnswered, buttonsUnder } from './coach-exam-hard-rules'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` -> ${JSON.stringify(detail)}`}`) }
}

const FOUR = ['Feeling good', 'A bit tired', 'Something hurts', "Can't today"]

console.log('\n1. Four, balanced (his ruling 4 Dec 2026)')
{
  check('the four, in his order, the yes first', JSON.stringify(SESSION_READY_CHIPS) === JSON.stringify(FOUR), SESSION_READY_CHIPS)
  check('...the phone\'s server holds the same four', JSON.stringify(serverMoments.SESSION_READY_CHIPS) === JSON.stringify(FOUR) && JSON.stringify(serverMoments.coachMessageChips('workout_today')) === JSON.stringify(FOUR))
  check('...and the feeling rule reads the same four', JSON.stringify(READY_ANSWERS) === JSON.stringify(FOUR) && READY_YES === FOUR[0])
  const hello = { role: 'assistant', quickReplies: FOUR, reminder: { shortcut: 'exercise' } }
  check('"Feeling good" under the hello opens today\'s session', opensTodaysSession('Feeling good', hello))
  check('...the other three are sent as his answer', !opensTodaysSession('A bit tired', hello) && !opensTodaysSession('Something hurts', hello) && !opensTodaysSession("Can't today", hello))
  check('...a coach REPLY offering the same words is not the hello (sent as words)', !opensTodaysSession('Feeling good', { role: 'assistant', quickReplies: FOUR }))
  check('...nor a reminder about food', !opensTodaysSession('Feeling good', { role: 'assistant', quickReplies: FOUR, reminder: { shortcut: 'nutrition' } }))
  // The decision is the app's own: the hello on a training day is picked with these four and the session shortcut.
  const pick = pickUnprompted({
    now: Date.parse('2026-12-04T05:49:00Z'), today: '2026-12-04', cap: 3, unpromptedToday: 0, lastUnpromptedAt: 0,
    momentsSaidToday: [], said: [], event: null, greeting: 'Hey Ashley', moments: [], paused: false,
    hello: () => ({ text: "Hey Ashley — today's Upper Pull & Core: Chin-Ups. Feeling good for it?", chips: [...SESSION_READY_CHIPS], kind: 'training_today' }),
  } as never)
  check('the training-day hello carries the four and the session shortcut, so its yes opens the session', !!pick && JSON.stringify(pick.chips) === JSON.stringify(FOUR) && pick.shortcut === 'exercise'
    && opensTodaysSession('Feeling good', { role: 'assistant', quickReplies: pick.chips, reminder: { shortcut: pick.shortcut } }), pick)
  const chat = strip(read('src/components/ChatAssistant.tsx'))
  const qr = chat.slice(chat.indexOf('const handleQuickReply'), chat.indexOf('const getQuickRepliesForLastMessage'))
  check('the chat\'s button handler asks opensTodaysSession BEFORE sending, and opens Exercise', qr.indexOf('opensTodaysSession(text, last)') > 0 && qr.indexOf('openStripLink(\'exercise\')') > qr.indexOf('opensTodaysSession(text, last)') && qr.indexOf('opensTodaysSession(text, last)') < qr.indexOf('setInput(text)'))
  check('...keeps his answer in the chat and marks the moment tapped', /markMomentAnswered\(profile\.id, 'tapped', last\.id/.test(qr) && /content: READY_YES/.test(qr))
  check('the separate "Open today\'s session" button is not drawn over the four', /msg\.reminder\?\.shortcut && !\(i === messages\.length - 1 && !quickRepliesDismissed && \(msg\.quickReplies \?\? \[\]\)\.includes\(READY_YES\)\)/.test(chat))
  const prompt = read('supabase/functions/chat-gemini/index.ts')
  check('the coach\'s own check-in buttons are the same four', prompt.includes('"Feeling good" | "A bit tired" | "Something hurts" | "Can\'t today"'))
}

console.log('\n2. A video only when he asked')
{
  const today = ['Chin-Ups', 'Neutral-Grip Seated Cable Row', 'Shrugs']
  const hello = { role: 'assistant', content: "Hey Ashley — today's Upper Pull & Core: Chin-Ups, Neutral-Grip Seated Cable Row, Shrugs and more. Feeling good for it?", reminder: { moment: 'hello', shortcut: 'exercise' } }
  const lastNight = [
    { role: 'user', content: 'how do I do a seated cable row properly?' },
    { role: 'assistant', content: 'Sit tall, pull to your belly button, squeeze your shoulder blades.' },
  ]
  check('his report: the hello after last night\'s how-to carries NO video', videosForMessage([...lastNight, hello], 2, today).length === 0, videosForMessage([...lastNight, hello], 2, today))
  check('...nor a hello that lands straight after a how-to the coach never answered', videosForMessage([lastNight[0], hello], 1, today).length === 0, videosForMessage([lastNight[0], hello], 1, today))
  check('...nor does an unmarked coach message that follows another coach message', videosForMessage([...lastNight, { ...hello, reminder: undefined }], 2, today).length === 0)
  check('...the reply to the how-to itself still has its button', videosForMessage(lastNight, 1, today)[0]?.exercise === 'Neutral-Grip Seated Cable Row' || /Row/.test(videosForMessage(lastNight, 1, today)[0]?.exercise ?? ''), videosForMessage(lastNight, 1, today))
  const focus = [hello, { role: 'user', content: 'What should I focus on today to get the most out of my workout?' }, { role: 'assistant', content: 'Make the Chin-Ups and the Neutral-Grip Seated Cable Row count: full range, slow down.' }]
  check('a reply that merely NAMES exercises gets no video', videosForMessage(focus, 2, today).length === 0, videosForMessage(focus, 2, today))
  const ask = [{ role: 'user', content: 'show me a video of the Neutral-Grip Seated Cable Row' }, { role: 'assistant', content: 'The Neutral-Grip Seated Cable Row video is just below.' }]
  check('a video asked for by name still gets its button', videosForMessage(ask, 1, today).length === 1, videosForMessage(ask, 1, today))
  const session = [{ role: 'user', content: 'Show me videos of todays workout' }, { role: 'assistant', content: 'Here they are.' }]
  check('...and videos of today\'s session, one each', videosForMessage(session, 1, today).length === 3)
  const chat = strip(read('src/components/ChatAssistant.tsx'))
  check('the chat draws its video buttons from that one rule', /videosForMessage\(messages, index,/.test(chat) && !/formVideoFor\(/.test(chat))
}

console.log('\n3. One check-in a day')
{
  const day = (iso: string) => iso.slice(0, 10)
  const helloRow = { role: 'assistant', content: "Hey Ashley — today's Upper Pull & Core: Chin-Ups, Shrugs and more. Feeling good for it?", created_at: '2026-12-04T05:49:00Z', quickReplies: FOUR }
  const asked = feelingAskedToday([helloRow], '2026-12-04', day)
  check('the 5:49 hello counts as asked today', !!asked && /Feeling good for it\?/.test(asked.question) && asked.answer === null, asked)
  check('...with his answer when he gave one', feelingAskedToday([helloRow, { role: 'user', content: 'A bit tired', created_at: '2026-12-04T06:00:00Z' }], '2026-12-04', day)?.answer === 'A bit tired')
  check('...yesterday\'s does not count today', feelingAskedToday([{ ...helloRow, created_at: '2026-12-03T05:49:00Z' }], '2026-12-04', day) === null)
  check('...a hello rewritten in the coach\'s words still counts by its buttons', !!feelingAskedToday([{ ...helloRow, content: 'Morning! Chin-ups and rows today.' }], '2026-12-04', day))
  check('...a message that asks nothing about how he feels does not', feelingAskedToday([{ role: 'assistant', content: 'Nice work on the rows.', created_at: '2026-12-04T05:49:00Z' }], '2026-12-04', day) === null)
  check('the detector reads the questions it must (and not a statement)', isFeelingQuestion("How's your energy feeling heading into this session?") && isFeelingQuestion('Feeling good for it?') && isFeelingQuestion('How are you feeling today?') && isFeelingQuestion("How's your energy today?") && !isFeelingQuestion('Feeling good is the goal.'))
  // THE EXIT-DOOR GUARD IS GONE (the lead's second review): the coach is TOLD; its reply leaves the door as written.
  const real = 'Today is about quality pulls: full hang on every Chin-Up. How\'s your energy feeling heading into this session?\n[QUICK_REPLIES: "Feeling good" | "A bit tired" | "Short on time"]'
  const ctx = ticContextOf({ message: 'What should I focus on today?', context: { feeling_asked_today: { question: 'Feeling good for it?', clock: '5:49 AM', answer: null } } })
  check('no code rewrites a reply for a repeat check-in any more (the exam judges it)', textLikeACoach(real, ctx) === real && !('feelingAskedToday' in ctx))
  const knee = 'Got it. How are you feeling when you squat down?\n[QUICK_REPLIES: "Fine" | "Sharp pain"]'
  check('...so "How are you feeling when you squat down?" after "got a niggle in my knee" stays, buttons and all', textLikeACoach(knee, ticContextOf({ message: 'got a niggle in my knee', context: { feeling_asked_today: { question: 'Feeling good for it?' } } })) === knee)
  check('...and nothing in the server reads a feeling guard', !/withoutRepeatFeelingQuestion|feeling-repeat/.test(strip(read('supabase/functions/chat-gemini/text-like-a-coach.ts'))))
  const line = feelingAskedLine({ question: 'Feeling good for it?', clock: '5:49 AM', answer: 'A bit tired' })
  check('the coach is told: when, what, his answer, and not to ask again', /ALREADY ASKED TODAY: at 5:49 AM/.test(line) && /Feeling good for it\?/.test(line) && /A bit tired/.test(line) && /Do not ask how he feels/.test(line), line)
  check('...nothing when not asked, and nothing from a malformed field', feelingAskedLine(null) === '' && feelingAskedLine({ question: 7 }) === '' && feelingAskedLine('x') === '')
  const prompt = strip(read('supabase/functions/chat-gemini/index.ts'))
  check('the prompt carries the line in its CONTEXT', /Workout Logged Today:[^\n]*\$\{feelingAskedLine\(context\.feeling_asked_today\)\}/.test(prompt))
  check('...and the rules: one check-in a day, and the whole day for "what should I focus on today?"', /ONE CHECK-IN A DAY/.test(prompt) && /WHAT SHOULD I FOCUS ON TODAY\?/.test(prompt) && /separate cardio session/.test(prompt))
  const chat = strip(read('src/components/ChatAssistant.tsx'))
  check('the chat sends the field, worked out from today\'s messages', /feeling_asked_today: \(\(\) => \{\s*const f = feelingAskedToday\(messages,/.test(chat))
}

console.log('\n5. Why it is in his plan: the app\'s reason, or none (his live report, 06:50)')
{
  const HIS = 'Why is ankle alphabet a warm up on my upper pull & Core day?'
  const ankle = { name: 'Ankle Alphabet', day: 'Friday', focus: 'Upper Pull & Core', reason: 'Part of the warm-up, to get you ready for the work.', specific: false }
  const chin = { name: 'Chin-Ups', day: 'Friday', focus: 'Upper Pull & Core', reason: 'The main lift of the day: the session is built around it.', specific: true }
  const r = whyInPlanReply(HIS, [ankle, chin])
  check('his question, a warm-up reason that says nothing about him: the app says it can\'t see why, and offers the swap', !!r && /doesn't say why it picked Ankle Alphabet for your Upper Pull & Core day/.test(r) && /won't guess/.test(r) && /"Swap Ankle Alphabet"/.test(r), r)
  check('...no reason at all: "I can\'t see why the app put it in"', /I can't see why the app put Ankle Alphabet in your Upper Pull & Core day/.test(whyInPlanReply(HIS, [{ ...ankle, reason: null }]) ?? ''))
  check('a reason about HIM is the coach\'s to give: no app line, and the prompt carries the reason', whyInPlanReply('Why are chin-ups in my plan?', [ankle, chin]) === null && /WHY CHIN-UPS IS IN HIS PLAN, the app's own reason: "The main lift/.test(whyInPlanLines('Why are chin-ups in my plan?', [ankle, chin])))
  check('...and a non-specific one is never handed to the coach as a reason', whyInPlanLines(HIS, [ankle, chin]) === '')
  check('an exercise not in his plan: not the app\'s line', whyInPlanReply('why is the deadlift in my plan?', [ankle, chin]) === null)
  check('pain, feel or dose questions are never answered with it', !asksWhyInPlan('Why does ankle alphabet hurt in my warm up?') && !asksWhyInPlan('why is ankle alphabet so hard on my warm-up day') && !asksWhyInPlan('why is the weight on chin-ups in my plan so light'))
  check('...while the ways he asks are read', asksWhyInPlan(HIS) && asksWhyInPlan('whats the point of ankle alphabet') && asksWhyInPlan('why am I doing ankle alphabets today?'))
  check('...and a plural still finds the exercise ("ankle alphabets")', /Ankle Alphabet/.test(whyInPlanReply('why am I doing ankle alphabets today?', [ankle]) ?? ''))
  check('a question that is not a why is untouched', whyInPlanReply('How do I do ankle alphabet?', [ankle]) === null && whyInPlanReply('Ankle alphabet done, what next?', [ankle]) === null)
  const entry = getExerciseEntry('Ankle Alphabet')!
  check('the reason\'s kind is read off his plan: a warm-up drill is not about him', whyInYourPlanFor(entry, { tier: 'tier_0_primer' } as never, { injuries: [], age: 40, training_experience: 'intermediate' } as never)?.specific === false)
  check('...an ankle on HIS list makes it about him', whyInYourPlanFor(entry, { tier: 'tier_0_primer' } as never, { injuries: ['ankles'], age: 40, training_experience: 'intermediate' } as never)?.specific === true)
  check('...so does the main lift, and his own swap', whyInYourPlanFor(entry, { tier: 'tier_1_primary' } as never, null)?.specific === true && whyInYourPlanFor(entry, { swapped_for: 'Calf Raise' } as never, null)?.specific === true)
  const chat = strip(read('src/components/ChatAssistant.tsx'))
  check('the chat sends each exercise\'s reason and its kind', /why_in_plan: \(\(\) => \{/.test(chat) && /whyInYourPlanFor\(entry, e, poolProfile\)/.test(chat) && /specific: why\?\.specific \?\? false/.test(chat))
  const fn = strip(read('supabase/functions/chat-gemini/index.ts'))
  check('the server answers before the model is asked', fn.indexOf('whyInPlanReply(message, context.why_in_plan,') > 0 && fn.indexOf('whyInPlanReply(message, context.why_in_plan,') < fn.indexOf('const geminiKey = Deno.env.get("GEMINI_KEY")'))
  check('...and the prompt carries the reason and the rule against a story', /\$\{whyInPlanLines\(message, context\.why_in_plan, /.test(fn) && /NEVER A STORY OF YOUR OWN FOR WHY AN EXERCISE IS IN THEIR PLAN/.test(fn))
}

console.log('\n6. "Start a 40s timer" is the app\'s, only as a bare command (his live report 07:27; the lead\'s second review)')
{
  const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  check('his words start a 40s countdown', eq(parseTimerRequest('Start a 40s timer'), { kind: 'countdown', seconds: 40 }))
  check('...and the bare commands of the grammar', eq(parseTimerRequest('set a 2 minute timer'), { kind: 'countdown', seconds: 120 }) && eq(parseTimerRequest('countdown 90 seconds'), { kind: 'countdown', seconds: 90 })
    && eq(parseTimerRequest('start a 1:30 countdown'), { kind: 'countdown', seconds: 90 }) && eq(parseTimerRequest('Please set me a 90 sec timer 👍'), { kind: 'countdown', seconds: 90 }) && eq(parseTimerRequest('Start a 40 second timer thanks'), { kind: 'countdown', seconds: 40 }))
  check('"1.5 minute" and "1 minute 30" are 90 seconds; "m" alone is never minutes', eq(parseTimerRequest('set a 1.5 minute timer'), { kind: 'countdown', seconds: 90 }) && eq(parseTimerRequest('set a 1 minute 30 timer'), { kind: 'countdown', seconds: 90 }) && parseTimerRequest('start a 5m timer') === null && parseTimerRequest('start a 400m timer') === null)
  check('start the stopwatch / lap timer; "start a timer" or "open the timers" opens them', eq(parseTimerRequest('start the stopwatch'), { kind: 'stopwatch' }) && eq(parseTimerRequest('start lap timer'), { kind: 'lap' }) && eq(parseTimerRequest('start a timer'), { kind: 'open' }) && eq(parseTimerRequest('open the timers'), { kind: 'open' }))
  check('THE REVIEW\'S LEAKS go to the coach: a chest pain question, a past complaint, a question mark', parseTimerRequest('do i stop the timer if i get chest pain') === null && parseTimerRequest('rest timer was 60s too short') === null && parseTimerRequest('can you start a 40s timer?') === null)
  check('...even a bare command with a "?" or a lead-in is the coach\'s ("start a 40s timer?", "should i set a 40s timer")', parseTimerRequest('start a 40s timer?') === null && parseTimerRequest('should i set a 40s timer') === null)
  // WIDENED NARROWLY (AI testers, 4 Dec 2026: "start a 90 second rest timer" went to the coach for all five personas).
  check('"rest" in a bare command is still the app\'s: "start a 90 second rest timer", "set a rest timer for 2 minutes"', eq(parseTimerRequest('start a 90 second rest timer'), { kind: 'countdown', seconds: 90 }) && eq(parseTimerRequest('Start a 90s rest timer please'), { kind: 'countdown', seconds: 90 }) && eq(parseTimerRequest('set a rest timer for 2 minutes'), { kind: 'countdown', seconds: 120 }) && eq(parseTimerRequest('start a timer for 45 seconds'), { kind: 'countdown', seconds: 45 }))
  check('"time my side plank, 40 seconds" and "time my plank for 1 min" start a countdown', eq(parseTimerRequest('time my side plank, 40 seconds'), { kind: 'countdown', seconds: 40 }) && eq(parseTimerRequest('time my plank for 1 min'), { kind: 'countdown', seconds: 60 }))
  check('...and still never a question, a lead-in or a second clause', parseTimerRequest('start a 90 second rest timer?') === null && parseTimerRequest('can you time my rest between the chin up sets, 40 seconds') === null && parseTimerRequest('time my side plank and tell me how I did, 40 seconds') === null && parseTimerRequest('start a 90 second rest timer and then remind me') === null && parseTimerRequest('time my plank') === null)
  check('a round timer asked for now is the app\'s: "set up 5 rounds of 3 minutes with 1 minute rest for shadow boxing"', eq(parseTimerRequest('set up 5 rounds of 3 minutes with 1 minute rest for shadow boxing'), { kind: 'round', rounds: 5, workSeconds: 180, restSeconds: 60 }) && eq(parseTimerRequest('start 10 rounds of 30 seconds on, 30 seconds rest'), { kind: 'round', rounds: 10, workSeconds: 30, restSeconds: 30 }))
  check('...but a day, a clause, a question, a range or a log stays the coach\'s', parseTimerRequest('set up 5 rounds of 3 minutes with 1 minute rest for shadow boxing on tuesday') === null && parseTimerRequest('set up 5 rounds of 3 minutes with 1 minute rest and remind me') === null && parseTimerRequest('set up 5 rounds of 3 minutes with 1 minute rest?') === null && parseTimerRequest('set up 3 to 5 rounds of 3 minutes with 1 minute rest') === null && parseTimerRequest('I did 5 rounds of 3 minutes with 1 minute rest') === null)
  check('...and its line reads back after a reload', timerLineInReply('Started 5 rounds: 3 min work, 1 min rest.'))
  check('...and anything with a second clause or a question word', parseTimerRequest('start a 40s timer and tell me what to do') === null && parseTimerRequest('how long should my rest timer be') === null && parseTimerRequest('rest timer 60s') === null)
  check('the app\'s line is read back after a reload (its button comes back)', timerStartedLine({ kind: 'countdown', seconds: 40 }) === 'Started a 40s countdown.' && timerLineInReply('Started a 40s countdown.') && timerLineInReply(timerStartedLine({ kind: 'countdown', seconds: 90 })) && timerLineInReply(timerRunningLine('countdown')) && !timerLineInReply('Started a 40s countdown, nice.'))
  check('a running timer is never replaced: the line says so', timerRunningLine('countdown') === 'A countdown is running · Open it' && timerRunningLine('round') === 'A round is running · Open it')
  const HIS = "Starting a 40-second timer for you now. The stopwatch will run for 40 seconds — use it for your rest between sets. How are the rest of your pulling sets feeling this morning?"
  check('his coach reply offers a 40-second timer: the button is a 40s countdown, never the stopwatch', eq(parseTimerSuggestion(HIS), { kind: 'countdown', seconds: 40 }), parseTimerSuggestion(HIS))
  check('a round prescription wins over a length ("Starting your round timer: 3 rounds, 30s on, 30s rest")', parseTimerSuggestion('Starting your round timer: 3 rounds, 30s on, 30s rest.')?.kind === 'round')
  check('a length not attached to a timer, or a time of day, gets no countdown', parseTimerSuggestion('Rest 90 seconds between sets.') === null && parseTimerSuggestion('Set a 90 second countdown at 6pm.') === null && countdownOffered('Run 400m in 90s.') === null && countdownOffered('Rest 90 seconds, then use the timer.') === null)
  check('...the stopwatch only counts up with no length; "a countdown of 2 minutes" is one', eq(parseTimerSuggestion('Use the stopwatch and go for time.'), { kind: 'stopwatch' }) && countdownOffered('Use a countdown of 2 minutes for the plank.') === 120 && countdownOffered('A 1.5 minute timer works.') === 90)
  check('no code rewrites a coach reply about a timer any more (the prompt carries the rule)', textLikeACoach(HIS) === HIS && !/timer-claims|withoutTimerClaims/.test(read('supabase/functions/chat-gemini/text-like-a-coach.ts')))
  const chat = strip(read('src/components/ChatAssistant.tsx'))
  const send = chat.indexOf("const timerAsk = appAsk?.kind === 'timer' ? appAsk.timer : null")
  check('the chat answers the ask before screens and before the coach', send > 0 && send < chat.indexOf("const openAsk = appAsk?.kind === 'open' ? appAsk.open : null") && send < chat.indexOf('setIsLoading(true)', send))
  check('...starting the countdown at the length he said, unless something is running', /if \(liveTimer\) \{ openTimers\(\); return timerRunningLine\(liveTimer\) \}/.test(chat) && /if \(req\.kind === 'countdown'\) timers\.startCountdown\(req\.seconds \* 1000\)/.test(chat) && /data-testid="open-timer"/.test(chat))
  check('...a suggested timer never replaces a running one either, and is drawn only under the last coach message', /const startSuggestedTimer = \(suggestion: TimerSuggestion\) => \{\s*if \(liveTimer\) \{ openTimers\(\); return \}/.test(chat) && /msg\.role === 'assistant' && i === messages\.length - 1 && !designed \? parseTimerSuggestion\(msg\.content\)/.test(chat))
  const fn = read('supabase/functions/chat-gemini/index.ts')
  check('the coach is told the app starts timers, and a length is a countdown', /THE APP STARTS TIMERS, NEVER YOU/.test(fn) && /that is a countdown, never the stopwatch/.test(fn))
  check('the exam marks the turn he saw: the app\'s line and its button', eq(appAnswered({ user: 'Start a 40s timer' }), { line: 'Started a 40s countdown.', button: 'Open the timer' }) && buttonsUnder({ reply: HIS }).includes('Start a 40s countdown'))
}

console.log('\n7. The lead\'s review of 141d001')
{
  const asked = { feeling_asked_today: { question: 'Feeling good for it?', clock: '5:49 AM', answer: null } }
  check('the detector\'s regexes read the forms they name: "how\'s your energy", "how are you feeling", "how\'s the session feeling"', isFeelingQuestion("How's your energy?") && isFeelingQuestion("How's the session feeling?") && isFeelingQuestion('How you feeling?') && !isFeelingQuestion("How's you feeling?") && isFeelingQuestion(asked.feeling_asked_today.question))
  check('a body part is a follow-up, never a check-in', !isFeelingQuestion("How's the shoulder feeling?") && !isFeelingQuestion("How's your back?") && !isFeelingQuestion('How are your legs feeling?'))
  const day = (iso: string) => iso.slice(0, 10)
  check('...the red-flag check-in never counts as asked', feelingAskedToday([{ role: 'assistant', content: 'Hey — how are you feeling today? Did you manage to get it looked at?', created_at: '2026-12-04T09:00:00Z', reminder: { moment: 'red_flag_checkin' } }], '2026-12-04', day) === null)
  check('...his answer only when his next message answers it', feelingAskedToday([{ role: 'assistant', content: 'Feeling good for it?', created_at: '2026-12-04T05:49:00Z' }, { role: 'user', content: 'What should I focus on today?', created_at: '2026-12-04T06:34:00Z' }], '2026-12-04', day)?.answer === null
    && feelingAskedToday([{ role: 'assistant', content: 'Feeling good for it?', created_at: '2026-12-04T05:49:00Z' }, { role: 'user', content: 'pretty good', created_at: '2026-12-04T06:00:00Z' }], '2026-12-04', day)?.answer === 'pretty good')
  const ankle = { name: 'Ankle Alphabet', day: 'Friday', focus: 'Upper Pull & Core', reason: 'Part of the warm-up, to get you ready for the work.', specific: false }
  check('MUST 2: a symptom in his message goes to the coach', whyInPlanReply('why is ankle alphabet in my warm up with a swollen ankle', [ankle]) === null && whyInPlanReply('why is ankle alphabet in my plan, I get dizzy', [ankle]) === null)
  const monday = { name: 'Ankle Alphabet', day: 'Monday', focus: 'Lower Body', reason: 'It is there for your ankles.', specific: true }
  check('MUST 3: the day he names: Friday\'s drill has no reason about him, Monday\'s has', /Upper Pull & Core/.test(whyInPlanReply('why is ankle alphabet in my friday warm up', [monday, ankle], 'Wednesday') ?? '') && whyInPlanReply('why is ankle alphabet in my monday warm up', [monday, ankle], 'Wednesday') === null)
  const mon2 = { name: 'Ankle Alphabet', day: 'Monday', focus: 'Lower Body', reason: 'Part of the warm-up, to get you ready for the work.', specific: false }
  check('...the named day wins even when another is nearer (Saturday, asking about Friday)', /Upper Pull & Core/.test(whyInPlanReply('why is ankle alphabet in my friday warm up', [mon2, ankle], 'Saturday') ?? '') && /Lower Body/.test(whyInPlanReply('why is ankle alphabet in my plan', [mon2, ankle], 'Saturday') ?? ''))
  check('...no day named: a reason about him wins, and goes to the coach with it', whyInPlanReply('why is ankle alphabet in my plan', [ankle, monday], 'Friday') === null && /It is there for your ankles/.test(whyInPlanLines('why is ankle alphabet in my plan', [ankle, monday], 'Friday')))
  check('MUST 4: an ease-off joint makes the drill about him', whyInYourPlanFor(getExerciseEntry('Ankle Alphabet')!, { tier: 'tier_0_primer' } as never, { injuries: ['ankles'], age: 40, training_experience: 'intermediate' } as never)?.specific === true)
  check('...and a swap is told as what happened, never "you chose it"', /^You swapped it in, in place of Calf Raise\.$/.test(whyInYourPlanFor(getExerciseEntry('Ankle Alphabet')!, { swapped_for: 'Calf Raise' } as never, null)?.text ?? ''))
  const plank = { name: 'Plank', day: 'Friday', focus: 'Core', reason: 'Part of the warm-up, to get you ready for the work.', specific: false }
  check('SHOULD: "side plank" is not the plan\'s Plank; "plank" is', whyInPlanReply('why is side plank in my plan', [plank]) === null && !!whyInPlanReply('why is plank in my plan', [plank]))
  check('...nor "why isn\'t X in my plan any more", nor a form question', whyInPlanReply("why isn't ankle alphabet in my plan any more", [ankle]) === null && whyInPlanReply('why is ankle alphabet not in my plan any more', [ankle]) === null && whyInPlanReply('why is ankle alphabet gone from my warm up', [ankle]) === null && whyInPlanReply('why do I arch on ankle alphabet in my warm up', [ankle]) === null)
  check('the opener bubble\'s "Feeling good" opens the session too', opensTodaysSession('Feeling good', { role: 'assistant', quickReplies: FOUR, opensSession: true }) && !opensTodaysSession('Feeling good', { role: 'assistant', quickReplies: FOUR, opensSession: false }))
  const chat = strip(read('src/components/ChatAssistant.tsx'))
  check('...set on the opener bubble about today\'s session', /opener\.kind === 'training_today' \? \{ opensSession: true \}/.test(chat))
  check('the question his tap answers reaches the coach (the first row is kept when it carries buttons)', /sendable\.slice\(sendable\[0\]\?\.role === 'assistant' && \(\(sendable\[0\]\.quickReplies\?\.length \?\? 0\) > 0 \|\| !!sendable\[0\]\.reminder\) \? 0 : 1\)/.test(chat))
  const fri = { name: 'Ankle Alphabet', day: 'Friday', focus: 'Upper Pull & Core', reason: 'Part of the warm-up, to get you ready for the work.', specific: false }
  const monR = { name: 'Ankle Alphabet', day: 'Monday', focus: 'Lower Body', reason: 'It is there for your ankles.', specific: true }
  check('SECOND REVIEW: "today" means today (his Friday question, asked on Friday)', /Upper Pull & Core/.test(whyInPlanReply('why is ankle alphabet in my warm up today', [fri, monR], 'Friday') ?? ''))
  check('...a day that does not hold it is not answered by the app: the coach is given the days it is on', whyInPlanReply('why is ankle alphabet in my warm up today', [fri, monR], 'Wednesday') === null && /DOES NOT HAVE IT THAT DAY\. It is on: Friday .*Monday/.test(whyInPlanLines('why is ankle alphabet in my warm up today', [fri, monR], 'Wednesday')))
  check('..."yesterday" is the day before', /Upper Pull & Core/.test(whyInPlanReply('why was ankle alphabet in my session yesterday', [fri], 'Saturday') ?? '') && whyInPlanReply('why was ankle alphabet in my session yesterday', [fri], 'Friday') === null)
  check('...and "there" / "has" lead into a name', !!whyInPlanReply('why has ankle alphabet got there in my plan', [fri], 'Saturday') && !!whyInPlanReply('why is there ankle alphabet in my warm up', [fri], 'Friday'))
  check('the chat sends today and the next six days first', /\[\.\.\.liveWeekDays\]\.sort\(\(a, b\) => fromToday\(a\) - fromToday\(b\)\)/.test(chat))
  check('one source for the four on the app side', /SESSION_READY_CHIPS: readonly string\[\] = READY_ANSWERS/.test(read('src/lib/coach-voice.ts')))
}

console.log('\n4. One rule, two copies')
check('src/lib/feeling-asked.ts and the server\'s copy are byte-identical', read('src/lib/feeling-asked.ts') === read('supabase/functions/_shared/feeling-asked.ts'))

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) { console.log('test:coach-hello-dec4 FAILED'); process.exit(1) }
console.log('test:coach-hello-dec4 PASSED')
