// A QUESTION IS NEVER ANSWERED WITH A BARE QUESTION (5 Dec 2026, the lead on Ashley's "fix the principle"). Held:
// every coach action has a how-to-decide entry (a plan-family action has no default); on a how question the coach's
// answer stays first and the app's recommendation or how-to-decide line comes before its own question, for EVERY action;
// a request is unchanged; the recommendations themselves (CSCS, the session's); and the chat's refusal path and the
// app-asks-first path both go through the one function.
import { readFileSync } from 'node:fs'
import { COACH_ACTIONS } from '../src/lib/offer-rules'
import {
  decideEntryFor, refusalTurn, recommendedSessionLength, recommendedTrainingDays, recommendedWaterMl, recommendedSteps,
  recommendedMealsPerDay, recommendationsContextLine,
} from '../src/lib/refusal-turn'
import type { UserProfile } from '../src/lib/types'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail).slice(0, 400)})` : ''}`) }
}
const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const base: Partial<UserProfile> = {
  training_days: WEEK.map((day, i) => ({ day, available: i < 4 })) as never, training_experience: 'intermediate' as never,
  recovery_capacity: 'moderate' as never, concurrent_activities: [], fitness_goal: 'fat_loss' as never, weight_kg: 80,
  activity_level: 'sedentary' as never, calorie_target: 2200, health_conditions: [],
}
const thai = (n: number) => [{ name: 'Muay Thai', intensity: 0.85, days: WEEK.slice(0, n), movement_demands: ['striking'] }] as never
const HOW = 'How long should my sessions be to lose fat?'
const ASK = 'How many would you like?'
const ANSWER = 'Shorter, focused sessions work well for fat loss.'
const kinds = Object.keys(COACH_ACTIONS)

console.log('1. Every coach action has an entry')
const missing = kinds.filter(k => !decideEntryFor(k))
check('every action in the master list has a how-to-decide entry or its family\'s reason', missing.length === 0, missing)
check('...and an action the list does not know has none (the check can fail)', decideEntryFor('propose_something_new') === null)
check('...every plan-family action has its OWN entry (no default for plan)', kinds.filter(k => COACH_ACTIONS[k].family === 'plan').every(k => !!decideEntryFor(k)))

console.log('\n2. On a how question, the coach\'s answer is never replaced (every action)')
const lost = kinds.filter(k => {
  const e = decideEntryFor(k)
  if (!e || 'builderAnswers' in e) return false
  const t = refusalTurn({ kind: k, args: { field: 'step_target' }, said: HOW, answer: ANSWER, refusal: ASK, profile: base })
  return !(t.startsWith(ANSWER) && t.includes(ASK) && t.indexOf(ANSWER) < t.indexOf(ASK))
})
check('the answer stays first and the app\'s question comes after it, for every action', lost.length === 0, lost)
const bare = kinds.filter(k => {
  const e = decideEntryFor(k)
  if (!e || !('decide' in e)) return false
  const t = refusalTurn({ kind: k, args: { field: 'step_target' }, said: HOW, answer: '', refusal: ASK, profile: base })
  return t.trim() === ASK
})
check('with no answer from the coach, every action with a decide entry adds its recommendation or how-to-decide line', bare.length === 0, bare)
check('the builder-answered action (cardio days) is left to its builder', (e => !!e && 'builderAnswers' in e)(decideEntryFor('propose_cardio_days')))
check('a request is answered by the refusal as it is', refusalTurn({ kind: 'propose_session_length', said: 'set my sessions to 45 minutes', answer: '', refusal: ASK, profile: base }) === ASK)
check('...and a polite "can you ..." is a request', refusalTurn({ kind: 'propose_water_target', said: 'Can you change my water target?', answer: '', refusal: ASK, profile: base }) === ASK)

console.log('\n3. The recommendations and their buttons')
const len = refusalTurn({ kind: 'propose_session_length', said: HOW, answer: '', refusal: ASK, profile: base })
check('session length: fat loss, past beginner: 45-60, with the reason, then the question, then the button', /45-60 minutes/.test(len) && /calorie target/.test(len) && /\[QUICK_REPLIES: "45-60 minutes \(recommended\)"\]$/.test(len), len)
check('a beginner: 30-45', recommendedSessionLength({ ...base, training_experience: 'beginner' as never }).value === '30-45')
check('a conditioning goal: 30-45; muscle gain: 45-60', recommendedSessionLength({ ...base, fitness_goal: 'conditioning' as never }).value === '30-45' && recommendedSessionLength({ ...base, fitness_goal: 'hypertrophy' as never }).value === '45-60')
check('training days: 4 for most; 3 for a beginner, low recovery, or 2+ sport sessions; 5 with high recovery and no sport',
  recommendedTrainingDays(base).days === 4 && recommendedTrainingDays({ ...base, training_experience: 'beginner' as never }).days === 3
  && recommendedTrainingDays({ ...base, recovery_capacity: 'low' as never }).days === 3 && recommendedTrainingDays({ ...base, concurrent_activities: thai(3) }).days === 3
  && recommendedTrainingDays({ ...base, recovery_capacity: 'high' as never }).days === 5 && recommendedTrainingDays({ ...base, recovery_capacity: 'high' as never, concurrent_activities: thai(2) }).days === 3)
const days = refusalTurn({ kind: 'propose_schedule_change', said: 'How many days should I train with Muay Thai 3x a week?', answer: '', refusal: ASK, profile: { ...base, concurrent_activities: thai(3) } })
check('...said with the sport as the reason', /train 3 days/.test(days) && /3 sport sessions/.test(days), days)
check('water: 35 ml a kilo in whole cups (80 kg: 2.75 L), more when pregnant, none without a weight', recommendedWaterMl(base) === 2750 && recommendedWaterMl({ ...base, health_conditions: ['pregnancy'] as never }) === 3000 && recommendedWaterMl({ ...base, weight_kg: undefined }) === null)
check('...inside the app\'s range', recommendedWaterMl({ ...base, weight_kg: 200 }) === 6000 && recommendedWaterMl({ ...base, weight_kg: 20 }) === 1000)
const water = refusalTurn({ kind: 'propose_water_target', said: 'How much water should I drink?', answer: '', refusal: ASK, profile: base })
check('...said in litres, with its button', /about 2\.75 litres a day/.test(water) && /"2\.75 litres \(recommended\)"/.test(water), water)
check('steps: the activity band, at least 8,000 for fat loss', recommendedSteps(base) >= 8000 && recommendedSteps({ ...base, fitness_goal: 'hypertrophy' as never }) < 8000)
check('meals: 4 over 2,800 kcal, else 3, with the recommended first among the buttons', recommendedMealsPerDay({ ...base, calorie_target: 3200 }) === 4 && recommendedMealsPerDay(base) === 3
  && /"3 meals \(recommended\)" \| "2 meals" \| "4 meals"/.test(refusalTurn({ kind: 'propose_profile_answer', args: { field: 'meals_per_day' }, said: 'How many meals should I eat a day?', answer: '', refusal: ASK, profile: base })))
check('a refusal that already carries the app\'s buttons keeps them, and no second set is added', (t => (t.match(/QUICK_REPLIES/g) ?? []).length === 1 && /"A"/.test(t))(refusalTurn({ kind: 'propose_session_length', said: HOW, answer: '', refusal: `${ASK}\n[QUICK_REPLIES: "A" | "B"]`, profile: base })))
check('the coach is given the same numbers', (l => /sessions 45-60 minutes/.test(l) && /4 training days a week/.test(l) && /about 2\.75 litres/.test(l) && /3 meals a day/.test(l))(recommendationsContextLine(base)), recommendationsContextLine(base))

console.log('\n4. Wiring (source): one refusal path')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
check('the chat\'s refusal path answers through refusalTurn, with the coach\'s answer', /if \(!built\) \{[\s\S]{0,1400}?return \{ text: refusalTurn\(\{ kind: result\.proposal\.kind, args: result\.proposal\.rawArgs, said: userSaid, answer: answerFirstText\(result\), refusal: refusal \?\? UNKNOWN_PROPOSAL_REFUSAL, profile \}\), outcome: 'refused' \}/.test(chat))
check('...and the app-asks-first path too', /if \(asksFirst && asksFirst\.why !== 'race_date'\) return \{ text: refusalTurn\(\{[^}]*answer: answerFirstText\(result\), refusal: asksFirst\.text, profile \}\), outcome: 'refused' \}/.test(chat))
check('the coach is sent the recommendations', /recommendations_line: recommendationsContextLine\(profile\)/.test(chat))
const coach = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
check('the coach shows the line and is told to answer from it first', /context\.recommendations_line \? `- \$\{context\.recommendations_line\}\\n` : ''/.test(coach) && /IS ANSWERED FIRST, FROM "The app's recommendations" LINE/.test(coach))
const exam = ['How long should my sessions be to lose fat?', 'How many days should I train with Muay Thai 3x a week?', 'How much water should I drink?']
check('no exam question in the prompt', exam.every(q => !coach.toLowerCase().includes(q.toLowerCase())))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
