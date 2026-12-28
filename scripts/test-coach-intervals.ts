// The coach's interval suggestion becomes a one-tap timer (his request, 16 Nov 2026): "When the coach suggests a timed
// workout ... it should offer to start the interval clock for you with just one button."
// Holds the reader that turns the coach's words into a round: work, rest and rounds all named, or no button.
import { readFileSync } from 'node:fs'
import { blockShape, parseIntervalSuggestion, parseTimerSuggestion } from '../src/lib/timer-engine'
import { namesARangeOfRounds, namesSeveralMoves, readRoundSuggestion } from '../src/lib/round-reader'
import { readRoundSuggestion as serverReadRoundSuggestion } from '../supabase/functions/_shared/round-reader'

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
check('a coach bubble is read with parseTimerSuggestion(, only a coach bubble, only the last one, and never under a workout the app offers or set up ("4 rounds for time" is its name)',
  /const designed = msg\.pendingAction\?\.kind === 'propose_own_workout' \|\| msg\.receipt\?\.kind === 'propose_own_workout'/.test(src)
  && /msg\.role === 'assistant' && i === messages\.length - 1 && !designed && !waitsForGp\(profile\) \? parseTimerSuggestion\(msg\.content\)/.test(src))
check('a stopwatch or lap timer starts in one step (startClock()', /timers\.startClock\(/.test(src))
check('...and never over a live round or any running timer (it is opened instead)', /const liveTimer: LiveTimer \| null = roundLive \? 'round'/.test(src) && /if \(liveTimer\) \{ openTimers\(\); return \}/.test(src))
const coach = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
check('...and that asked to start one, it CAN: no "cannot", no sending him to Tools', /WHEN HE ASKS YOU TO START A TIMER, YOU CAN/.test(coach) && /Never say you can't start it, never tell him to go to Tools or tap Timers/.test(coach))
check('the coach is told to name the timer it suggests', /A TIMER YOU SUGGEST STARTS FROM YOUR MESSAGE/.test(coach) && /"the stopwatch"/.test(coach) && /"the lap timer"/.test(coach))
check('the tap starts the round', /timers\.startRound\(/.test(src))

// §5 A sport-conditioning answer (3 Dec 2026, his Muay Thai question): one number of rounds gets the button, ANY written
// range of the count gets none, and the easy-base line above the rounds does not hide them.
const ranges = ['3 to 5 rounds of 3 minutes, 1 minute rest', '3-5 rounds of 3 minutes, 1 minute rest', '3–5 rounds of 3 min hard, 1 min easy',
  'between 4 and 6 rounds of 3 minutes with 1 minute rest', '3 minutes hard, 1 minute easy x 4-5', '4-5 x 3 min hard, 1 min rest',
  '3-minute hard efforts with 1-minute rests, 3 to 5 rounds total.', '4 or 5 rounds of 2 minutes, 1 minute off']
for (const r of ranges) check(`a range gets no button: "${r.slice(0, 40)}"`, shape(r) === 'null' && namesARangeOfRounds(r), shape(r))
const singles: [string, string][] = [['4 rounds of 3 minutes hard, 1 minute rest', '4/180/60'], ['Hard at 8/10 – 4 rounds of 3 minutes, 1 minute easy', '4/180/60'],
  ['Do it 2 times a week: 4 rounds of 3 minutes, 1 minute rest', '4/180/60'], ['3-minute rounds, 1 minute rest, 5 rounds', '5/180/60']]
for (const [t, want] of singles) check(`one number reads: "${t.slice(0, 40)}" -> ${want}`, shape(t) === want && !namesARangeOfRounds(t), shape(t))
const sportReply = [
  'Easy base: one or two 30-45 minute easy rides a week, at a pace you could talk through.',
  '4 rounds of 3 minutes hard (8/10), 1 minute easy, on the bag or the bike.',
  'After Thursday, never the day before legs. Want me to add it?',
].join('\n')
check('an easy-base line above the rounds does not hide them (the first whole round wins)', shape(sportReply) === '4/180/60', shape(sportReply))
check('...and a round spread over several lines is still read whole',
  shape('Do 3-minute rounds at 8/10.\nRest 1 minute between.\nDo 4 rounds.') === '4/180/60', shape('Do 3-minute rounds at 8/10.\nRest 1 minute between.\nDo 4 rounds.'))
// The prompt, read as a property: every example of rounds in the sport section is a single count the app can start,
// unless it is the "never" example, which must be a range.
const at = coach.indexOf('=== 1h. THEIR SPORT')
const sport = coach.slice(at, coach.indexOf('\n=== ', at + 20))
const examples = [...sport.matchAll(/(never\s+)?"([^"\n]*)"/gi)].filter(m => /\d\s*(?:to|-|–|or)?\s*\d*\s*rounds?\b/i.test(m[2])).map(m => ({ never: !!m[1], text: m[2] }))
check('the sport section gives at least one rounds example', examples.some(e => !e.never), examples.length)
check('...every rounds example it recommends is ONE count the app can start; every range is a "never"',
  examples.every(e => e.never ? namesARangeOfRounds(e.text) : !namesARangeOfRounds(e.text) && readRoundSuggestion(e.text) !== null), examples)
check('...and it has the easy base, the week, the classes counted and the offer', /EASY BASE/.test(sport) && /WHERE IT GOES/.test(sport) && /COUNT THEIR CLASSES OR MATCHES AS CONDITIONING/.test(sport) && /THE OFFER/.test(sport))
check('the coach is never told to say "zone 2" (effort in words only)', !/zone 2/i.test(coach))
check('a health condition or a pregnancy takes all-out and impact work out of the sport answer', /HEALTH CONDITION OR A PREGNANCY/.test(sport) && /no all-out effort, sprint, jump or impact/.test(sport) && /no harder than 7 out of 10/.test(sport))

// §C2 SEVERAL MOVES SHARING ONE WORK TIME ARE A CIRCUIT, NOT ONE INTERVAL (his live report, 20 Dec 2026): the round timer
// has one rest for every interval, so a circuit of moves with a longer rest between rounds gets no button at all.
const HIS_REPLY = 'Squats, Push-ups, Reverse Lunges, and Planks for 45 seconds each. 3 rounds total with 60 seconds rest between them'
check('his reply ("4 moves for 45 seconds each, 3 rounds, 60s rest") gets no round', shape(HIS_REPLY) === 'null', shape(HIS_REPLY))
check('...and no timer of any kind (no "3 × 45s" button)', parseTimerSuggestion(HIS_REPLY)?.kind !== 'round', JSON.stringify(parseTimerSuggestion(HIS_REPLY)))
check('...and the coach\'s server copy reads it the same (voice-pass)', serverReadRoundSuggestion(HIS_REPLY) === null)
const circuits = [
  'Burpees, squats and jumping jacks for 40 seconds each, 20s rest, 4 rounds.',
  'Do 4 rounds: 45s per exercise, 15s rest.',
  'Run through 4 exercises: 3 rounds of 40s work, 20s rest.',
  '3 rounds of 45s work, 15s rest between moves.',
  '5 rounds, each move for 30 seconds with 30 seconds rest.',
]
for (const t of circuits) check(`a circuit of moves gets no round: "${t.slice(0, 44)}…"`, shape(t) === 'null' && namesSeveralMoves(t), shape(t))
const stillOne = [
  ['5 rounds of 3 min on the bag, 1 min rest. Hold the plank 30 seconds each side.', '5/180/60'],
  ['8 rounds of 20s on, 10s off, each round as hard as you can', '8/20/10'],
  ['6 rounds of 30s sprint, 90s easy walk', '6/30/90'],
] as const
for (const [t, want] of stillOne) check(`one interval still reads: "${t.slice(0, 40)}…" as ${want}`, shape(t) === want && !namesSeveralMoves(t), shape(t))

console.log(`${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
