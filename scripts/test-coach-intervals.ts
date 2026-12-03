// The coach's interval suggestion becomes a one-tap timer (his request, 16 Nov 2026): "When the coach suggests a timed
// workout ... it should offer to start the interval clock for you with just one button."
// Holds the reader that turns the coach's words into a round: work, rest and rounds all named, or no button.
import { readFileSync } from 'node:fs'
import { blockShape, parseIntervalSuggestion, parseTimerSuggestion } from '../src/lib/timer-engine'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail ? ` (${detail})` : ''}`) }
}
const shape = (t: string) => { const c = parseIntervalSuggestion(t); return c ? `${c.rounds}/${c.workSeconds}/${c.restSeconds}` : 'null' }

// §1 What the coach writes becomes the round it describes
const cases: [string, string][] = [
  ['Skipping rope is a great pick for 10 minutes! Try 30 seconds of jumping followed by 30 seconds of rest for 10 rounds.', '10/30/30'],
  ['Do 10 rounds of 40s on / 20s off.', '10/40/20'],
  ['8 × 20s hard, 10s rest', '8/20/10'],
  ['1 minute on, 1 minute off for 6 rounds', '6/60/60'],
  ['45 seconds of burpees with 15 seconds rest, 12 rounds', '12/45/15'],
]
for (const [text, want] of cases) check(`reads "${text.slice(0, 48)}…" as ${want}`, shape(text) === want, shape(text))

// §2 Anything that is not an interval session gets no button
const none = [
  'Rest 90 seconds between sets.',
  'Walk for 30 minutes at an easy pace.',
  '3 sets of 10 reps with 60s rest.',
  'Great session today!',
  '',
]
for (const text of none) check(`no round from "${text.slice(0, 40)}"`, shape(text) === 'null', shape(text))
check('null input is safe', parseIntervalSuggestion(null) === null)

// §3 The label says the round it will start
const c = parseIntervalSuggestion(cases[0][0])
check('the button label reads the round', !!c && blockShape(c) === '10 × 30s, 30s rest', c ? blockShape(c) : 'null')

// §3b ANY TIMER (his request, 16 Nov 2026: "a round timer, a normal lap timer, or just a stopwatch")
const kind = (t: string) => parseTimerSuggestion(t)?.kind ?? 'none'
const kinds: [string, string][] = [
  ['Try 30 seconds of jumping followed by 30 seconds of rest for 10 rounds.', 'round'],
  ['Run 4 laps of the track and use the lap timer so you can see your pacing.', 'lap'],
  ['Swim 10 lengths and time each length.', 'lap'],
  ['Hold a plank and use the stopwatch to see how long you last.', 'stopwatch'],
  ['Do 50 burpees for time.', 'stopwatch'],
  ['Time how long the 2k row takes you.', 'stopwatch'],
  ['Take a lap of the park to cool down.', 'none'],
  ['Rest 90 seconds between sets.', 'none'],
  ['Great work today, time to rest up.', 'none'],
  ['Stop when your form breaks.', 'none'],
]
for (const [text, want] of kinds) check(`"${text.slice(0, 44)}" asks for ${want}`, kind(text) === want, kind(text))
check('a full round beats a timer word in the same reply (the numbers are the more specific ask)',
  kind('Use the stopwatch if you like, but do 8 rounds of 20s on, 10s rest.') === 'round')

// §4 The chat draws the button from the coach's own words and starts that round (source; the driver taps it)
const src = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/\/\/.*$/gm, '')
check('a coach bubble is read with parseTimerSuggestion(, and only a coach bubble', /msg\.role === 'assistant' \? parseTimerSuggestion\(msg\.content\)/.test(src))
check('a stopwatch or lap timer starts in one step (startClock()', /timers\.startClock\(/.test(src))
check('...and never over a live round (the round is opened instead)', /else if \(roundLive\)/.test(src))
const coach = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
check('...and that asked to start one, it CAN: no "cannot", no sending him to Tools', /WHEN HE ASKS YOU TO START A TIMER, YOU CAN/.test(coach) && /Never say you can't start it, never tell him to go to Tools or tap Timers/.test(coach))
check('the coach is told to name the timer it suggests', /A TIMER YOU SUGGEST STARTS FROM YOUR MESSAGE/.test(coach) && /"the stopwatch"/.test(coach) && /"the lap timer"/.test(coach))
check('the tap starts the round', /timers\.startRound\(/.test(src))

// §5 A sport-conditioning answer (3 Dec 2026, his Muay Thai question): one number of rounds gets the button, a range
// gets none, and the easy-base line above the rounds does not hide them.
check('a range of rounds ("3 to 5 rounds") gets no button',
  shape("3-minute hard efforts with 1-minute rests, 3 to 5 rounds total.") === 'null', shape("3-minute hard efforts with 1-minute rests, 3 to 5 rounds total."))
check('...nor "3-5 rounds"', shape('3-5 rounds of 3 minutes, 1 minute rest') === 'null', shape('3-5 rounds of 3 minutes, 1 minute rest'))
check('...while one number does', shape('4 rounds of 3 minutes hard, 1 minute rest') === '4/180/60')
const sportReply = [
  'Two layers.',
  'Easy base: one or two 30-45 minute easy rides a week, at a pace you could talk through.',
  'Rounds: 4 rounds of 3 minutes hard (8/10), 1 minute easy, on the bag or the bike.',
  'Power: 8 rounds of 15 seconds all-out, 45 seconds easy.',
  'After Tuesday\'s upper session, never the day before legs.',
].join('\n')
check('an easy-base line above the rounds does not hide them (the first whole round wins)', shape(sportReply) === '4/180/60', shape(sportReply))
check('...and a reply over several lines whose round spans them is still read whole',
  shape('Do 3-minute rounds at 8/10.\nRest 1 minute between.\nDo 4 rounds.') === '4/180/60', shape('Do 3-minute rounds at 8/10.\nRest 1 minute between.\nDo 4 rounds.'))
const sport = coach.slice(coach.indexOf('=== 1h. THEIR SPORT'), coach.indexOf('=== 1h. THEIR SPORT') + 12000)
check('the sport section asks for ONE number of rounds, never a range', /ONE number of rounds, never a range/.test(sport) && !/3 to 5 rounds,/.test(sport))
check('...and the easy base, the week and the offer are in its order', /THE EASY BASE/.test(sport) && /WHERE IT GOES IN THEIR WEEK/.test(sport) && /COUNT THEIR CLASSES OR MATCHES AS CONDITIONING/.test(sport) && /THE OFFER/.test(sport))
check('the coach is never told to say "zone 2" (effort in words only)', !/zone 2/i.test(coach))

console.log(`${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
