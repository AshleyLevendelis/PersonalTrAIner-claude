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
import { feelingAskedToday, withoutRepeatFeelingQuestion, isFeelingQuestion, raisesFeeling, READY_ANSWERS } from '../src/lib/feeling-asked'
import { textLikeACoach, ticContextOf } from '../supabase/functions/chat-gemini/text-like-a-coach.ts'
import { feelingAskedLine } from '../supabase/functions/chat-gemini/feeling-asked-line.ts'
import { videosForMessage } from '../src/lib/exercise-video'
import { pickUnprompted } from '../src/lib/coach-nudge'
import { whyInPlanReply, whyInPlanLines, asksWhyInPlan } from '../supabase/functions/chat-gemini/why-in-plan-answer.ts'
import { whyInYourPlanFor } from '../src/lib/why-in-plan'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { parseTimerRequest, timerStartedLine, timerLineInReply, ROUND_RUNNING_LINE, secondsNamed } from '../src/lib/timer-request'
import { parseTimerSuggestion } from '../src/lib/timer-engine'
import { withoutTimerClaims, timerClaimIn, TIMER_CLAIM_FLOOR } from '../supabase/functions/chat-gemini/timer-claims.ts'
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
  // The real 6:34 reply, his report.
  const real = 'Today is about quality pulls: make every Chin-Up a full hang to chin over, and pause the cable row at your stomach. How\'s your energy feeling heading into this session?\n[QUICK_REPLIES: "Feeling good" | "A bit tired" | "Short on time"]'
  const fixed = withoutRepeatFeelingQuestion(real, true, 'What should I focus on today to get the most out of my workout?')
  check('his 6:34 reply loses the second question and its buttons', !/energy/i.test(fixed) && !/QUICK_REPLIES/.test(fixed) && /full hang/.test(fixed) && /pause the cable row/.test(fixed), fixed)
  check('...but not when it was not asked today', withoutRepeatFeelingQuestion(real, false, 'What should I focus on today?') === real)
  check('...and not when HE raised it', withoutRepeatFeelingQuestion(real, true, "I'm knackered, what should I focus on?") === real && raisesFeeling('slept badly'))
  check('...other buttons stay', /QUICK_REPLIES: "Go deeper"/.test(withoutRepeatFeelingQuestion('Keep it crisp. How are you feeling today?\n[QUICK_REPLIES: "Go deeper"]', true, 'what matters today?')))
  check('...a reply that is only the question is left as written', withoutRepeatFeelingQuestion('How are you feeling today?', true, 'hi') === 'How are you feeling today?')
  check('...a question about something else is untouched', withoutRepeatFeelingQuestion('Rows first. Want the full session?', true, 'what first?') === 'Rows first. Want the full session?')
  check('the detector reads the questions it must (and not a statement)', isFeelingQuestion("How's your energy feeling heading into this session?") && isFeelingQuestion('Feeling good for it?') && isFeelingQuestion('How are you feeling today?') && isFeelingQuestion("How's your energy today?") && !isFeelingQuestion('Feeling good is the goal.'))
  // The door: the reply leaves through textLikeACoach with the request's own field.
  const ctx = ticContextOf({ message: 'What should I focus on today?', context: { feeling_asked_today: { question: 'Feeling good for it?', clock: '5:49 AM', answer: null } } })
  check('the request\'s field reaches the exit door', ctx.feelingAskedToday === true && ticContextOf({ context: {} }).feelingAskedToday === false)
  check('...and the door takes the repeat out', !/energy/i.test(textLikeACoach(real, ctx)) && /full hang/.test(textLikeACoach(real, ctx)), textLikeACoach(real, ctx))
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

console.log('\n6. "Start a 40s timer" is the app\'s (his live report, 07:27)')
{
  const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  check('his words start a 40s countdown', eq(parseTimerRequest('Start a 40s timer'), { kind: 'countdown', seconds: 40 }))
  check('...and the ways a length is asked', eq(parseTimerRequest('set a 2 minute timer'), { kind: 'countdown', seconds: 120 }) && eq(parseTimerRequest('countdown 90 seconds'), { kind: 'countdown', seconds: 90 })
    && eq(parseTimerRequest('rest timer 60s'), { kind: 'countdown', seconds: 60 }) && eq(parseTimerRequest('can you start a 1:30 timer'), { kind: 'countdown', seconds: 90 }) && eq(parseTimerRequest('40 second timer please'), { kind: 'countdown', seconds: 40 }) && eq(parseTimerRequest('can you start a 40s timer?'), { kind: 'countdown', seconds: 40 }))
  check('a bare "start a timer" opens the timers; "start the stopwatch" starts it', eq(parseTimerRequest('start a timer'), { kind: 'open' }) && eq(parseTimerRequest('start the stopwatch'), { kind: 'stopwatch' }))
  check('...never a question or a message that is not a timer ask', parseTimerRequest('How long should my rest timer be?') === null && parseTimerRequest('should I set a 60s timer for my rest?') === null && parseTimerRequest('start my workout') === null && parseTimerRequest('set 3 of bench done') === null && parseTimerRequest('can you time my rest between the chin up sets, 40 seconds') === null)
  check('the app\'s line is read back after a reload (its button comes back)', timerLineInReply(timerStartedLine({ kind: 'countdown', seconds: 40 })) && timerStartedLine({ kind: 'countdown', seconds: 40 }) === 'Started a 40s countdown.' && timerLineInReply(timerStartedLine({ kind: 'countdown', seconds: 90 })) && timerLineInReply(ROUND_RUNNING_LINE) && !timerLineInReply('Started a 40s countdown, nice.'))
  const HIS = "Starting a 40-second timer for you now. The stopwatch will run for 40 seconds — use it for your rest between sets or to time your side planks. How are the rest of your pulling sets feeling this morning?"
  check('his coach reply names a length: the button is a 40s countdown, never the stopwatch', eq(parseTimerSuggestion(HIS), { kind: 'countdown', seconds: 40 }), parseTimerSuggestion(HIS))
  check('...the stopwatch only counts up with no length; a round keeps its numbers', eq(parseTimerSuggestion('Use the stopwatch and go for time.'), { kind: 'stopwatch' }) && parseTimerSuggestion('30 seconds on, 30 seconds rest, 10 rounds')?.kind === 'round' && parseTimerSuggestion('Rest 90 seconds between sets.') === null)
  check('the lengths are read as said', secondsNamed('40-second') === 40 && secondsNamed('2 minutes') === 120 && secondsNamed('1:30') === 90 && secondsNamed('a minute') === 60 && secondsNamed('3 sets') === null)
  const fixed = withoutTimerClaims(HIS)
  check('the coach\'s claim to start it becomes the app\'s one-tap line; the second claim goes', fixed.startsWith('A 40s countdown is one tap below.') && !/Starting|will run/.test(fixed), fixed)
  check('...and the chat reads that line as a 40s countdown', eq(parseTimerSuggestion(fixed), { kind: 'countdown', seconds: 40 }))
  check('an instruction to HIM is not a claim, nor a question', withoutTimerClaims('Start a 40s timer between sets and keep the rows strict.') === 'Start a 40s timer between sets and keep the rows strict.' && !timerClaimIn('Want a 40s timer?') && timerClaimIn("I'll start your timer now.") && timerClaimIn('Your timer is running.'))
  check('a reply that is only a claim with no length leaves the app\'s honest line', withoutTimerClaims("I've started the stopwatch for you.") === TIMER_CLAIM_FLOOR)
  const ctx = ticContextOf({ message: 'Start a 40s timer', context: { feeling_asked_today: { question: 'Feeling good for it?', clock: '5:49 AM', answer: 'Feeling good' } } })
  check('through the exit door, after the hello asked: the line alone, no claim and no feeling question', textLikeACoach(HIS, ctx) === 'A 40s countdown is one tap below.', textLikeACoach(HIS, ctx))
  check('...his mid-session feeling question is read as one; a body part is not', isFeelingQuestion('How are the rest of your pulling sets feeling this morning?') && isFeelingQuestion('How are your sets feeling?') && !isFeelingQuestion("How's the shoulder feeling?"))
  const chat = strip(read('src/components/ChatAssistant.tsx'))
  const send = chat.indexOf('const timerAsk = parseTimerRequest(userText)')
  check('the chat answers the ask before screens and before the coach', send > 0 && send < chat.indexOf('const openAsk = parseOpenRequest(userText)') && send < chat.indexOf('setIsLoading(true)', send))
  check('...starting the countdown at the length he said, on Tools', /if \(req\.kind === 'countdown'\) timers\.startCountdown\(req\.seconds \* 1000\)/.test(chat) && /data-testid="open-timer"/.test(chat) && /timerLineInReply\(msg\.content\)/.test(chat))
  check('...and a suggested countdown starts a countdown, labelled with its length', /suggestion\.kind === 'countdown'\) \{\s*timers\.startCountdown\(suggestion\.seconds \* 1000\)/.test(chat) && /Start a \$\{lengthLabel\(suggestion\.seconds\)\} countdown/.test(chat))
  const fn = read('supabase/functions/chat-gemini/index.ts')
  check('the coach is told the app starts timers, and a length is a countdown', /THE APP STARTS TIMERS, NEVER YOU/.test(fn) && /that is a countdown, never the stopwatch/.test(fn))
  check('the exam marks the turn he saw: the app\'s line and its button', eq(appAnswered({ user: 'Start a 40s timer' }), { line: 'Started a 40s countdown.', button: 'Open the timer' }) && buttonsUnder({ reply: fixed }).includes('Start a 40s countdown'))
}

console.log('\n7. The lead\'s review of 141d001')
{
  const asked = { feeling_asked_today: { question: 'Feeling good for it?', clock: '5:49 AM', answer: null } }
  const TRIAGE = 'Is it a sharp pain or more of a dull ache?\n[QUICK_REPLIES: "Sharp" | "Dull ache"]'
  check('MUST 1: "tweaked my back" gets its triage question and buttons untouched', textLikeACoach(TRIAGE, ticContextOf({ message: 'tweaked my back on the rows', context: asked })) === TRIAGE)
  const READY = 'Keep the rows strict. How are you feeling today?\n[QUICK_REPLIES: "Feeling good" | "A bit tired"]'
  check('...a check-in after "Something hurts" in his last turns is left alone', /How are you feeling today\?/.test(textLikeACoach(READY, ticContextOf({ message: 'ok', history: [{ role: 'user', content: 'Something hurts' }], context: asked }))))
  check('...and after a coach turn that referred him to a GP', /How are you feeling today\?/.test(textLikeACoach(READY, ticContextOf({ message: 'ok', history: [{ role: 'assistant', content: 'Please see your GP about that.' }], context: asked }))))
  check('...an ordinary repeat still goes, with its own buttons', textLikeACoach(READY, ticContextOf({ message: 'what next?', context: asked })) === 'Keep the rows strict.')
  check('...a question carrying any other button is never touched', withoutRepeatFeelingQuestion('Rows next. How are you feeling today?\n[QUICK_REPLIES: "Feeling good" | "Swap the rows"]', true, 'x') === 'Rows next. How are you feeling today?\n[QUICK_REPLIES: "Feeling good" | "Swap the rows"]')
  check('...a body part is a follow-up, never a check-in', !isFeelingQuestion("How's the shoulder feeling?") && !isFeelingQuestion("How's your back?") && !isFeelingQuestion('How are your legs feeling?'))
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
  check('one source for the four on the app side', /SESSION_READY_CHIPS: readonly string\[\] = READY_ANSWERS/.test(read('src/lib/coach-voice.ts')))
}

console.log('\n4. One rule, two copies')
check('src/lib/feeling-asked.ts and the server\'s copy are byte-identical', read('src/lib/feeling-asked.ts') === read('supabase/functions/_shared/feeling-asked.ts'))

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) { console.log('test:coach-hello-dec4 FAILED'); process.exit(1) }
console.log('test:coach-hello-dec4 PASSED')
