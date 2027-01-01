// EVERY "WHY IS X IN MY PLAN?" GETS THE FOUR-PART ANSWER (the lead's ruling, 5 Dec 2026; Builder E13): the app's real
// reason, what it does, his goal or sport when real, one anchor; never an outside number or a story; the same symptom
// gate as the cardio answer. Run with: npm run test:why-answer
import { readFileSync } from 'fs'
import { whyElementOf, asksWhyAboutPlan, whyAnswerRule } from '../supabase/functions/chat-gemini/why-answer'
import { whyInPlanLines } from '../supabase/functions/chat-gemini/why-in-plan-answer'
import { pickAppDecisions } from '../supabase/functions/_shared/app-decisions'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) } }

console.log('1. which part of the plan')
const cases: [string, string | null][] = [
  ['why am I doing a deload this week?', 'deload'],
  ['why only 8 reps on squats?', 'reps'],
  ['why is my protein so high?', 'protein'],
  ['why is my calorie target 3040?', 'calories'],
  ['why do I rest 2 minutes on bench?', 'rest'],
  ['why is squat first on Monday?', 'order'],
  ['why am I doing a calibration week?', 'testing'],
  ['why 4 sets of rows?', 'sets'],
  ['why 3 sets of 8 reps on squats?', 'reps'],
  ['why is ankle alphabet in my warm up?', 'exercise'],
  ['how much protein should I eat?', null],
  ['can I swap squats?', null],
]
for (const [m, want] of cases) check(`"${m}" -> ${want}`, whyElementOf(m) === want, whyElementOf(m))

console.log('2. the symptom gate')
check('a why with pain in it is the coach\'s safety reading', !asksWhyAboutPlan('why am I doing squats when my knee hurts?') && whyAnswerRule('why am I doing squats when my knee hurts?') === '')
check('...and a symptom in the message before', whyAnswerRule('why am I doing a deload this week?', { previousUserMessage: 'I feel dizzy when I stand up' }) === '')
check('a plain why gets the block', whyAnswerRule('why am I doing a deload this week?').includes('WHY-IN-PLAN ANSWER'))

console.log('3. the four parts')
const protein = whyAnswerRule('why is my protein so high?', { goal: 'hypertrophy', sports: ['Muay Thai'] })
check('part 1: the app\'s reason, from where it is, or "can\'t see" — never invented', /1\. The app's REAL reason, from HOW THE APP DECIDES \(the protein entry\)/.test(protein) && /can't see the app's reason[\s\S]*never invent/.test(protein), protein)
check('part 2: what protein does, accurately', /2\. One accurate line on what it does for him: protein gives the building blocks to repair and build muscle/.test(protein))
check('part 3: his goal and his sport, only where real', /3\. Tie it to his goal \(hypertrophy\) and his Muay Thai, only where the link is real/.test(protein), protein)
check('part 4: a practical anchor', /4\. One practical anchor: a palm-sized portion of protein/.test(protein))
check('never an outside number, never a story', /NEVER a number he did not get from the app/.test(protein) && /NEVER a story/.test(protein))
const bare = whyAnswerRule('why only 8 reps on squats?')
check('no goal or sport on record: none brought in', /he has no goal or sport on record: do not bring one in/i.test(bare))
check('reps: the phase brief is the source, "2 left in the tank" the anchor', /from his phase brief/.test(bare) && /about 2 reps left in the tank/.test(bare))
const deload = whyAnswerRule('why am I doing a deload this week?')
check('deload: what it does is real (fatigue drops, the adaptations show), never "flushing"', /fatigue of the heavy weeks drop so the strength and muscle they built can show/.test(deload) && !/flush(?!ing, blood)/.test(deload.replace(/nothing about flushing/, '')))

console.log('4. an exercise\'s own reason gets the four parts')
const WHY = [{ name: 'Barbell Squats', day: 'Monday', focus: 'Lower Body', reason: 'Your main lift today: the heaviest work, done first while you are fresh.', specific: true }]
const ex = whyInPlanLines('why are barbell squats in my plan on monday?', WHY, 'Monday', { goal: 'hypertrophy', sports: [] })
check('the app\'s reason, verbatim, and nothing else', /the app's own reason: "Your main lift today/.test(ex) && /1\. This reason in your words and nothing else/.test(ex), ex)
check('what it trains, the goal link, one cue', /2\. One accurate line on what Barbell Squats trains/.test(ex) && /3\. Tie it to his goal \(hypertrophy\)/.test(ex) && /4\. One form cue/.test(ex), ex)

console.log('5. the app\'s reason reaches the coach for the three questions')
check('the deload question picks the deload entry', pickAppDecisions('why am I doing a deload this week?').some(d => /deload week cuts the weight to 70%/i.test(d.rule)))
check('the protein question picks the protein-per-kilo entry', pickAppDecisions('why is my protein so high?').some(d => /2\.0 g per kg on Balanced/.test(d.rule)))
check('the calorie question picks the goal entry', pickAppDecisions('why is my calorie target 3040?').some(d => /0\.5% of body weight a week/.test(d.rule)))

console.log('wired')
const idx = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
check('the prompt carries the four-part block for this message, with his goal and sports', /\$\{(?:slim \? "" : )?whyAnswerRule\(message, \{ goal: typeof context\.profile\?\.fitness_goal === 'string'[^\n]*sports: Array\.isArray\(context\.concurrent_activities\)[^\n]*previousUserMessage \}\)\}/.test(idx))
check('the exercise lines get his goal', /whyInPlanLines\([^\n]*goal: typeof context\.profile\?\.fitness_goal === 'string'/.test(idx))

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) process.exit(1)
