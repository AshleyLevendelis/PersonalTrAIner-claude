// TAKING BACK SOMETHING HE LOGGED REACHES ITS TOOL (AI testers, 5 Dec 2026, Builder E13): the coach's server routes a
// logged set, meal or water entry he asks to take off to the card that takes it off (undo-route.ts). Run with:
// npm run test:undo-route
import { readFileSync } from 'fs'
import { undoRoute, routeTakeBack } from '../supabase/functions/chat-gemini/undo-route'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) } }
const tool = (m: string) => undoRoute(m)?.tool ?? null

// T1's three, verbatim.
const shrugs = undoRoute('I logged an extra set of shrugs by accident, delete it')
check('T1 "an extra set of shrugs by accident, delete it" -> propose_set_delete, never a plan dose', shrugs?.tool === 'propose_set_delete', shrugs)
check('...with the exercise in his words', shrugs?.tool === 'propose_set_delete' && shrugs.args.exercise === 'shrugs', shrugs)
const lunch = undoRoute('I logged my lunch twice by accident, take one off')
check('T1 "logged my lunch twice by accident, take one off" -> propose_log_remove meal, lunch', lunch?.tool === 'propose_log_remove' && lunch.args.what === 'meal' && lunch.args.item === 'lunch', lunch)
const waters = undoRoute('undo the last 3 waters')
check('T1 "undo the last 3 waters" -> propose_log_remove water', waters?.tool === 'propose_log_remove' && waters.args.what === 'water', waters)
check('"delete my third set of bench" -> set delete', tool('delete my third set of bench, logged it wrong') === 'propose_set_delete')
check('"remove the protein shake I logged" -> meal', tool('remove the protein shake I logged') === 'propose_log_remove')

// Left alone: other tools, questions, and a change to the plan.
check('"remove the walk I logged" stays with the cardio tool', tool('remove the walk I logged') === null)
check('"delete today\'s logged session" stays with the session tool', tool("delete today's logged session") === null)
check('"how do I delete a set I logged by accident?" is a question for the coach', tool('how do I delete a set I logged by accident?') === null)
check('"drop the curls to 2 sets" is a plan change (nothing logged)', tool('drop the curls to 2 sets') === null)
check('"remove shrugs from my plan" is a plan change', tool('remove shrugs from my plan') === null)
check('"remove a set of curls from next week" is a plan change: nothing says it was logged', tool('remove a set of curls from next week') === null)
check('"log a glass of water" is a log, not a take-back', tool('log a glass of water') === null)
check('"I logged bench under squats" is a move, not a delete', tool('I logged my bench sets under the wrong exercise, remove them') === null)

// The parts: a wrong tool is replaced, a refusal gets the card, a right or unrelated tool is left alone.
const dose = routeTakeBack([{ functionCall: { name: 'propose_exercise_dose', args: { exercise: 'Dumbbell Shrug', sets: 2 } } }], 'I logged an extra set of shrugs by accident, delete it')
check('the plan-dose card T1 saw becomes the set delete', dose.parts[0].functionCall?.name === 'propose_set_delete' && dose.rerouted === 'propose_exercise_dose->propose_set_delete', dose)
const neg = routeTakeBack([{ functionCall: { name: 'log_water', args: { amount_ml: -750 } } }], 'undo the last 3 waters')
check('the -750 ml water log becomes the water take-back', neg.parts[0].functionCall?.name === 'propose_log_remove' && neg.parts[0].functionCall?.args?.what === 'water', neg)
const refusal = routeTakeBack([{ text: "I can't edit your log from here, but you can fix it in a second on the Nutrition tab" }], 'I logged my lunch twice by accident, take one off')
check('the "I can\'t edit your log ... hit Log again" turn becomes the card', refusal.parts.length === 1 && refusal.parts[0].functionCall?.name === 'propose_log_remove' && !refusal.parts.some(p => p.text), refusal)
const right = routeTakeBack([{ functionCall: { name: 'propose_set_delete', args: { exercise: 'shrug' } } }], 'I logged an extra set of shrugs by accident, delete it')
check('the right tool is left exactly as the model sent it', right.rerouted === null && right.parts[0].functionCall?.args?.exercise === 'shrug', right)
const other = routeTakeBack([{ functionCall: { name: 'propose_cardio_remove', args: {} } }], 'I logged an extra set of shrugs by accident, delete it')
check('a tool outside the wrong-for-a-take-back list is left alone', other.rerouted === null && other.parts[0].functionCall?.name === 'propose_cardio_remove')
const plain = routeTakeBack([{ text: 'Squats twice a week is plenty.' }], 'how often should I squat?')
check('a turn whose words take nothing back is untouched', plain.rerouted === null && plain.parts[0].text === 'Squats twice a week is plenty.')

// Wired: the server routes the model's parts before it looks for a tool call, and refuses a non-positive water log.
const src = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8').replace(/\/\/[^\n]*/g, '')
const routedAt = src.indexOf('routeTakeBack(')
const firstFind = src.indexOf('const functionCallPart = parts.find(')
// The routed parts REPLACE the model's between the routing and the read (round 23's merge reassigns a `let parts`, which
// E11's retry needs; the property is the order and the replacement, not the keyword).
check('the server routes the parts before it reads the tool call', routedAt > 0 && firstFind > routedAt && /\bparts = takeBack\.parts;/.test(src.slice(routedAt, firstFind)))
check('log_water never writes a zero or negative amount', /name === "log_water"\) \{\s*if \(typeof args\?\.amount_ml === "number" && !\(args\.amount_ml > 0\)\)[\s\S]{0,300}propose_log_remove/.test(src))

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) process.exit(1)
