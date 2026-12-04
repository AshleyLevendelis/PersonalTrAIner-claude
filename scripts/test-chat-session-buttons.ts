// test:chat-session-buttons — START OR FINISH TODAY'S SESSION FROM THE CHAT, THE SCREEN HALF (tidy-up item 13, his
// ruling 4 Dec 2026). Which messages the app answers itself, the sentence for each state, and that a saved line reads
// back to its button. The screen is verify:chat-session-buttons.
import { readFileSync } from 'fs'
import { parseSessionRequest, sessionLineFor, sessionButtonFor, SESSION_LINE } from '../src/lib/session-request'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`) } }

console.log('\n1. Which messages are a plain ask')
for (const t of ['start my workout', 'Start my session', "let's start today's workout", 'can you start my training session?', 'begin my workout', 'I want to start the session'])
  check(`"${t}" is a start`, parseSessionRequest(t) === 'start', parseSessionRequest(t))
for (const t of ['finish my session', 'end my workout', 'Please finish the session.', 'wrap up my training', "can you end today's session"])
  check(`"${t}" is a finish`, parseSessionRequest(t) === 'finish', parseSessionRequest(t))
for (const t of ['should I start my workout with cardio?', 'how do I finish my session strong', 'I started my workout late', 'start a 40s timer', 'my workout felt hard', 'start my workout and tell me what to do first because my knee has been sore since Sunday and', 'start my workout, how long should it take?', 'finish my session or should I do more?'])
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

console.log('\n3. The wiring: the app answers before the coach, and Exercise does the work')
const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
const at = chat.indexOf('const sessionAsk = parseSessionRequest(userText)')
const coach = chat.indexOf('const placeholderId = await insertPlaceholder()')
check('the chat reads the ask before the coach is called', at > 0 && coach > at)
check('Start it starts the session as Home does, then opens Exercise', /if \(sessionBtn === 'start' && activeSession\.status === 'idle'\) activeSession\.startSession\(\)/.test(chat))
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
