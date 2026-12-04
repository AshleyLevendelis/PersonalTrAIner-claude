// A BARE HELLO PICKS UP THE THREAD, NAMED FOR THIS TURN (exam run of 3 Dec 2026, talk-picks-up-the-thread). The coach
// was told on Sunday about Monday's physio for his shoulder and answered "hey" with today's session, past two standing
// rules. This holds the turn line that names the thread, and the wiring that puts it in the prompt.
import { readFileSync } from 'node:fs'
import { greetingThread, greetingThreadLine, isBareGreeting } from '../supabase/functions/chat-gemini/greeting-thread'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail)})` : ''}`) }
}

const PHYSIO = 'Said on Sunday: has a physio appointment on Monday about the left shoulder, and will find out whether overhead pressing is back on.'
for (const g of ['hey', 'Hi!', 'morning', 'good morning coach', 'you there?', 'hiya mate']) check(`"${g}" is a bare greeting`, isBareGreeting(g))
for (const g of ['hey can you swap my squats', 'morning, my knee hurts', 'hi, what should I eat?', '']) check(`"${g}" is not only a greeting`, !isBareGreeting(g))
check('the exam\'s fact is the thread on "hey"', greetingThread('hey', [PHYSIO]) === PHYSIO)
check('...and the turn line names it and asks about it', /THIS TURN/.test(greetingThreadLine('hey', [PHYSIO])) && greetingThreadLine('hey', [PHYSIO]).includes(PHYSIO))
check('a question with a greeting gets no line', greetingThreadLine('hey, how much protein today?', [PHYSIO]) === '')
check('a fact with nothing live gets no line', greetingThreadLine('hey', ['Prefers to train in the morning.', 'Has two kids.']) === '')
check('the last live fact is the one named', greetingThread('hi', [PHYSIO, 'Prefers mornings.', 'Running a 10k race on 3 October.']) === 'Running a 10k race on 3 October.')
check('no facts, no line', greetingThreadLine('hey', null) === '' && greetingThreadLine('hey', []) === '')

const chat = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8').replace(/^\s*\/\/.*$/gm, '')
check('the prompt carries the line after what the coach already knows', /WHAT YOU ALREADY KNOW[^\n]*\$\{greetingThreadLine\(message, context\.active_facts\)\}/.test(chat))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} failed`); process.exit(1) }
console.log('A bare hello picks up the thread.')
