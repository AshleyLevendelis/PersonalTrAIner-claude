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
  check('the separate "Open today\'s session" button is not drawn over the four', /msg\.reminder\?\.shortcut && !\(msg\.quickReplies \?\? \[\]\)\.includes\(READY_YES\)/.test(chat))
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

console.log('\n4. One rule, two copies')
check('src/lib/feeling-asked.ts and the server\'s copy are byte-identical', read('src/lib/feeling-asked.ts') === read('supabase/functions/_shared/feeling-asked.ts'))

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) { console.log('test:coach-hello-dec4 FAILED'); process.exit(1) }
console.log('test:coach-hello-dec4 PASSED')
