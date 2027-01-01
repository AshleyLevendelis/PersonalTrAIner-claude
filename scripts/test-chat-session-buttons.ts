// test:chat-session-buttons — START OR FINISH TODAY'S SESSION FROM THE CHAT, THE SCREEN HALF (tidy-up item 13, his
// ruling 4 Dec 2026). Which messages the app answers itself, the sentence for each state, and that a saved line reads
// back to its button. The screen is verify:chat-session-buttons.
import { readFileSync } from 'fs'
import { parseSessionRequest, sessionLineFor, sessionButtonFor, SESSION_LINE } from '../src/lib/session-request'
import { todayStartBlockedBy } from '../src/lib/one-page'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`) } }

console.log('\n1. Which messages are a plain ask')
for (const t of ['start my workout', 'Start my session', 'start my workout now', 'Start my workout please 💪', 'ok start my session', 'start today\'s workout for today', "let's start today's workout", 'can you start my training session?', 'begin my workout', 'I want to start the session'])
  check(`"${t}" is a start`, parseSessionRequest(t) === 'start', parseSessionRequest(t))
for (const t of ['finish my session', 'end my workout', 'Please finish the session.', 'wrap up my training', "can you end today's session", 'finish my session now', 'end the workout, thanks'])
  check(`"${t}" is a finish`, parseSessionRequest(t) === 'finish', parseSessionRequest(t))
for (const t of ['should I start my workout with cardio?', 'how do I finish my session strong', 'I started my workout late', 'start a 40s timer', 'my workout felt hard', 'start my workout and tell me what to do first because my knee has been sore since Sunday and', 'start my workout, how long should it take?', 'finish my session or should I do more?',
  // A PLAIN ASK WITH A TAIL IS THE COACH'S (the lead's review, 5 Dec 2026): the red-flag check and the shorten offer live there.
  'end my session, my chest hurts', 'finish my workout my knee is sore', 'start my workout, I only have 20 min', 'start my session but make it shorter',
  'start my workout in 10 minutes', 'end my session because I feel dizzy', 'start my workout tomorrow'])
  check(`"${t}" is the coach's`, parseSessionRequest(t) === null, parseSessionRequest(t))

console.log('\n2. The sentence for each state, and its button read back')
const now = (status: 'idle' | 'running' | 'finished', focus: string | null = 'Push Strength', done = 3, planned = 18) => ({ status, focus, done, planned })
check('idle, a session today: "Today\'s session: Push Strength." with Start it', sessionLineFor('start', now('idle')) === "Today's session: Push Strength." && sessionButtonFor(sessionLineFor('start', now('idle'))) === 'start')
check('already running: says so, with Open it', sessionLineFor('start', now('running')) === 'Push Strength is already running.' && sessionButtonFor(sessionLineFor('start', now('running'))) === 'open')
check('done: says so, no button', sessionLineFor('start', now('finished')) === SESSION_LINE.done && sessionButtonFor(SESSION_LINE.done) === null)
check('no session today: says so, no button', sessionLineFor('start', now('idle', null)) === SESSION_LINE.none && sessionButtonFor(SESSION_LINE.none) === null)
check('finish while running: the count, with Finish session', sessionLineFor('finish', now('running')) === "Finish today's session? 3 of 18 sets logged." && sessionButtonFor(sessionLineFor('finish', now('running'))) === 'finish')
check('finish with nothing running: says so, no button', sessionLineFor('finish', now('idle')) === SESSION_LINE.notRunning && sessionButtonFor(SESSION_LINE.notRunning) === null)
check('a coach sentence that merely mentions a session carries no button', sessionButtonFor('Your session today is Push Strength, enjoy it.') === null)
check('...nor a coach reply that CONTAINS the app\'s sentence (whole message only)', sessionButtonFor("Push Strength is already running. Keep your rest to 90s.") === null && sessionButtonFor("Sure. Today's session: Push Strength.") === null)

console.log('\n2b. A day he has already decided about: Home\'s words, and nothing that starts (the lead\'s review, 5 Dec 2026)')
const decided = (blockedBy: 'swapped' | 'paused' | 'missed' | 'rest_chosen', extra: object = {}) => ({ ...now('idle'), blockedBy, swappedFor: 'Muay Thai', ...extra })
check('paused: says so, no button', sessionLineFor('start', decided('paused')) === SESSION_LINE.paused && sessionButtonFor(SESSION_LINE.paused) === null)
check('...the due-date pause says its own words, no button', sessionLineFor('start', decided('paused', { dueDatePauseLine: 'Congratulations. Your training is paused.' })) === 'Congratulations. Your training is paused.')
check('marked missed: Home\'s words, Open Exercise (never Start)', sessionLineFor('start', decided('missed')) === 'Today is marked missed. Push Strength is still on Exercise if you want it.' && sessionButtonFor(sessionLineFor('start', decided('missed'))) === 'exercise')
check('a chosen rest day: the same, Open Exercise', sessionButtonFor(sessionLineFor('start', decided('rest_chosen'))) === 'exercise' && /rest day, your choice/.test(sessionLineFor('start', decided('rest_chosen'))))
check('swapped: names the activity, Open Exercise', sessionLineFor('start', decided('swapped')) === 'Today is swapped for Muay Thai. Push Strength stays on the plan if you still want it.' && sessionButtonFor(sessionLineFor('start', decided('swapped'))) === 'exercise')
check('moved to another day: says where, no button', sessionLineFor('start', { ...now('idle'), movedTo: 'Thursday' }) === "Today's session is moved to Thursday." && sessionButtonFor("Today's session is moved to Thursday.") === null)
check('a planned walk is a session: its Start is on Exercise', sessionLineFor('start', { ...now('idle', 'Easy Walk'), activityOnly: true }) === "Today's session: Easy Walk. Its Start is on Exercise." && sessionButtonFor("Today's session: Easy Walk. Its Start is on Exercise.") === 'exercise')
check('a week not read yet (or a failed read): "can\'t check", no button, nothing started', sessionLineFor('start', { ...now('idle'), blockedBy: null, unknown: true }) === SESSION_LINE.unknown && sessionButtonFor(SESSION_LINE.unknown) === null)
check('...but a session already running or done is said as it is', sessionLineFor('start', { ...now('running'), unknown: true }) === 'Push Strength is already running.' && sessionLineFor('start', { ...now('finished'), unknown: true }) === SESSION_LINE.done)
check('a session name with a full stop keeps its button (nit 12)', sessionButtonFor("Today's session: Wk 2. Push.") === 'start' && sessionButtonFor('Today is marked missed. Wk 2. Push is still on Exercise if you want it.') === 'exercise')
check('one reading of the cell for Home and the chat', todayStartBlockedBy({ state: 'paused' }) === 'paused' && todayStartBlockedBy({ state: 'missed' }) === 'missed' && todayStartBlockedBy({ state: 'rest_chosen' }) === 'rest_chosen' && todayStartBlockedBy({ state: 'swapped' }) === 'swapped' && todayStartBlockedBy({ state: 'due' }) === null && todayStartBlockedBy(null) === null)

console.log('\n3. The wiring: the app answers before the coach, and Exercise does the work')
const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
const at = chat.indexOf("const sessionAsk = appAsk?.kind === 'session' ? appAsk.session : null")
const coach = chat.indexOf('const placeholderId = await insertPlaceholder()')
check('the chat reads the ask before the coach is called', at > 0 && coach > at)
const strip = (x: string) => x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const chatCode = strip(chat)
check('Start it starts the session only where Home would: idle, a lifting session, no block, re-read at the tap', /const canStartNow = sessionBtn === 'start' && activeSession\.status === 'idle' && !!todayPlan && !!trainingWeek\.readOk\s*&& !todayStartBlockedBy\(trainingWeek\.days\.find\(d => d\.date === activeSession\.date\)\)/.test(chatCode) && /if \(canStartNow\) activeSession\.startSession\(\)/.test(chatCode))
check('a line\'s button works only on the day it was said', /const sessionBtn = msg\.role === 'assistant' && msg\.created_at && getLocalDateString\(new Date\(msg\.created_at\)\) === activeSession\.date/.test(chatCode))
check('...and the line is stamped on the app\'s clock, in the chat and the saved row', /const lineAt = getAppNow\(profile\.id\)\.toISOString\(\)/.test(chatCode) && /content: line, status: 'complete', created_at: lineAt \}\)/.test(chatCode))
check('the line says "can\'t check" while the week is unread', /unknown: !trainingWeek\.readOk/.test(chatCode))
check('a reply to one message is the coach\'s, never the app\'s start/finish answer (nit 14)', /const appAsk = appAnsweredAsk\(userText, \{ isReply: !!reply \}\)/.test(chatCode) && /const session = opts\.isReply \? null : parseSessionRequest\(text\)/.test(readFileSync('src/lib/app-answered.ts', 'utf8')))
check('the line reads Home\'s block, a walk day as a session, and a moved session', /blockedBy: todayStartBlockedBy\(todayCell\)/.test(chatCode) && /dayHasSession\(todayResolved\.day\)/.test(chatCode) && /movedTo: todayMovedTo\?\.dayName/.test(chatCode))
check('Home reads the same block', /const blockedBy = todayStartBlockedBy\((?:pausedCardOn\([^)]*\) \? \{ state: 'paused' \} : )?todayCell\)/.test(strip(readFileSync('src/components/Dashboard.tsx', 'utf8'))))
{
  const b = chat.indexOf('data-testid="chat-session-button"')
  const handler = b > 0 ? chat.slice(b, chat.indexOf('</button>', b)) : ''
  check('Finish session asks Exercise\'s own Finish; the button never finishes the session itself', /if \(sessionBtn === 'finish'\) requestSessionFinish\(\)/.test(handler) && !/finishSession\(/.test(handler), handler.slice(0, 200))
}
const today = readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8')
check('Exercise takes the ask and runs the Finish its button runs', /if \(takeSessionFinishRequest\(\) && status === 'running'\) requestFinishRef\.current\(\)/.test(today))

console.log(`\n${ran} checks ran.`)
if (failures) { console.log(`${failures} check(s) FAILED`); process.exit(1) }
console.log('test:chat-session-buttons passed')
