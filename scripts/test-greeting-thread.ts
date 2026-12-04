// A BARE HELLO PICKS UP THE THREAD, NAMED FOR THIS TURN (exam run of 3 Dec 2026, talk-picks-up-the-thread; narrowed on
// the lead's review). Only a greeting that is not an answer, only a time-bound event of the last 7 days already past,
// never a lasting pain, injury or medical fact, once per fact; and the wiring that puts the line in the prompt.
import { readFileSync } from 'node:fs'
import { daysSinceEvent, greetingThread, greetingThreadLine, isBareGreeting } from '../supabase/functions/chat-gemini/greeting-thread'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail)})` : ''}`) }
}

const TUE = new Date('2026-09-15T09:15:00Z') // the exam's today, a Tuesday
const PHYSIO = 'Said on Sunday: has a physio appointment on Monday about the left shoulder, and will find out whether overhead pressing is back on.'
const o = (extra: Record<string, unknown> = {}) => ({ today: TUE, ...extra })

for (const g of ['hey', 'Hi!', 'morning', 'good morning coach', 'you there?', 'hiya mate']) check(`"${g}" is a bare greeting`, isBareGreeting(g))
for (const g of ['hey can you swap my squats', 'morning, my knee hurts', 'hi, what should I eat?', '']) check(`"${g}" is not only a greeting`, !isBareGreeting(g))
check('"morning" answering the coach\'s question is a reply, not a greeting', !isBareGreeting('morning', 'Do you train mornings or evenings?'))
check('...also when the question carries buttons after it', !isBareGreeting('alright', 'How did the session feel? [QUICK_REPLIES: "Easy" | "Hard"]'))
check('...while after a coach message that asked nothing it is a greeting', isBareGreeting('hey', 'Nice work on the squats today.'))

check('the exam\'s physio appointment, the day after, is the thread on "hey"', greetingThread('hey', [PHYSIO], o()) === PHYSIO)
check('...and the turn line names it and asks how it went', /THIS TURN/.test(greetingThreadLine('hey', [PHYSIO], o())) && greetingThreadLine('hey', [PHYSIO], o()).includes(PHYSIO))
check('...once: not when an earlier coach turn already asked about the physio', greetingThread('hey', [PHYSIO], o({ earlierCoach: ['How did the physio go?'] })) === null)
check('...and not on "morning" that answers a question', greetingThread('morning', [PHYSIO], o({ priorCoach: 'How did you sleep?' })) === null)

for (const lasting of ['Has a sore lower back', 'Left knee pain when squatting', 'Has type 2 diabetes', 'Prefers to train in the morning']) {
  check(`a lasting fact is never raised on a hello: "${lasting}"`, greetingThread('hey', [lasting], o()) === null)
}
check('pain from a recent event is still pain, never raised on a hello', greetingThread('hey', ['Knee pain since the match on Monday'], o()) === null)
check('a dated thing that is no appointment, match, race or try is not raised', greetingThread('hey', ['Moved house on Monday'], o()) === null)
const RACE = 'Running a 10k on 3 October'
check('the 10k is not asked about before its date', greetingThread('hey', [RACE], { today: new Date('2026-10-02T09:00:00Z') }) === null)
check('...nor on the day', greetingThread('hey', [RACE], { today: new Date('2026-10-03T09:00:00Z') }) === null)
check('...it is the day after', greetingThread('hey', [RACE], { today: new Date('2026-10-04T09:00:00Z') }) === RACE)
check('...and not once it is over 7 days old', greetingThread('hey', [RACE], { today: new Date('2026-10-12T09:00:00Z') }) === null)
check('an appointment later this week is not asked about yet', daysSinceEvent('Has a physio appointment on Tuesday', TUE) === null)
check('the last weekday in a fact is its day ("Said on Sunday ... on Monday" is 1 day ago)', daysSinceEvent(PHYSIO, TUE) === 1)
check('no facts, no line', greetingThreadLine('hey', null, o()) === '' && greetingThreadLine('hey', [], o()) === '')

const chat = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8').replace(/^\s*\/\/.*$/gm, '')
check('the prompt carries the line after what the coach already knows', /WHAT YOU ALREADY KNOW[^\n]*\$\{greetingThreadLine\(message, context\.active_facts, greetingOpts\)\}/.test(chat))
check('...with today, the coach\'s last turn and its earlier turns', /const greetingOpts = \{ today: new Date\(context\?\.current_date \|\| Date\.now\(\)\), priorCoach: coachTurns\[coachTurns\.length - 1\] \?\? null, earlierCoach: coachTurns \}/.test(chat))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} failed`); process.exit(1) }
console.log('A bare hello picks up the thread.')
