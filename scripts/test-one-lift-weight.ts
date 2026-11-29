/**
 * ONE LIFT'S WEIGHT IS NOT A DAY'S VOLUME (his device test, 29 Nov 2026, B7). "Can I go heavier on deadlifts on
 * Tuesday?" got the whole-day volume card (12 -> 15 sets). The reader that keeps the volume card from being built for a
 * one-lift weight question, and the dispatch that asks it first.
 */
import { readFileSync } from 'fs'
import { oneLiftWeightAsk, oneLiftWeightReply } from '../src/lib/one-lift-weight'

let ran = 0
let failures = 0
const check = (label: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}
const day = ['Conventional Deadlifts', 'Barbell Bench Press', 'Barbell Rows', 'Leg Press']

console.log('\n1. A weight question about one lift on the day')
for (const [said, lift] of [['can I go heavier on deadlifts on Tuesday?', 'Conventional Deadlifts'], ['more weight on bench please', 'Barbell Bench Press'], ['can I add some weight to the leg press', 'Leg Press'], ['put more kg on my deadlift', 'Conventional Deadlifts']] as const) {
  check(`"${said}" is the weight on ${lift}`, oneLiftWeightAsk(said, day) === lift, oneLiftWeightAsk(said, day))
}
console.log('\n2. Not one lift\'s weight: the day\'s volume card is still right')
for (const said of ['make Tuesday heavier', 'go heavier tuesday, I feel great', 'can I add a set to deadlifts', 'lighter on Tuesday please', 'heavier on squats']) {
  check(`"${said}" is not a one-lift weight question on this day`, oneLiftWeightAsk(said, day) === null, oneLiftWeightAsk(said, day))
}
check('a word that says how, not which ("dumbbell"), never picks a lift: the rows are still the rows', oneLiftWeightAsk("more weight on my rows, I'm on a dumbbell", ['Dumbbell Bench Press', 'Barbell Rows']) === 'Barbell Rows', oneLiftWeightAsk("more weight on my rows, I'm on a dumbbell", ['Dumbbell Bench Press', 'Barbell Rows']))
// THE DAY AS THE SUBJECT (the lead's review S3): a lift named as the REASON for a lighter day is not its weight.
for (const said of ['can Tuesday be lighter, deadlifts wrecked me', 'make today lighter, my deadlifts were awful yesterday', 'I need a lighter session, bench killed me']) {
  check(`"${said}" is the day's volume, the lift only its reason`, oneLiftWeightAsk(said, day) === null, oneLiftWeightAsk(said, day))
}
check('..."make it lighter on bench" is the bench\'s weight, "it" never makes it the day (the lead\'s re-review)', oneLiftWeightAsk('make it lighter on bench', day) === 'Barbell Bench Press', oneLiftWeightAsk('make it lighter on bench', day))
check('...while "lighter on deadlifts" is still the weight on that lift', oneLiftWeightAsk('can I go lighter on deadlifts tomorrow', day) === 'Conventional Deadlifts', oneLiftWeightAsk('can I go lighter on deadlifts tomorrow', day))
check('two lifts named with a weight word: not one lift', oneLiftWeightAsk('heavier on bench and deadlifts', day) === null)
check('the reply names the lift and the day, asks for the weight, and leaves more sets open', /Conventional Deadlifts/.test(oneLiftWeightReply('Conventional Deadlifts', 'Tuesday')) && /Tuesday/.test(oneLiftWeightReply('Conventional Deadlifts', 'Tuesday')) && /weight you want/.test(oneLiftWeightReply('Conventional Deadlifts', 'Tuesday')) && /more sets/.test(oneLiftWeightReply('Conventional Deadlifts', 'Tuesday')))

console.log('\n3. Wired: the volume card is not built when it fires, and both tools are told')
const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
const guard = chat.indexOf("&& oneLiftWeightAsk(userSaid,")
const build = chat.indexOf('const volume = buildVolumeChangeProposal(result.proposal.rawArgs)')
check('the one-lift check runs before the volume card is built, and refuses in words', guard > 0 && build > guard && /refusal = oneLiftWeightReply\(/.test(chat.slice(guard, build)))
check('...over the day as every chat edit resolves it (today, tomorrow, a day ahead in its own week)', /oneLiftWeightAsk\(userSaid, liftsOnDay\(/.test(chat) && /const liftsOnDay = [\s\S]{0,300}editDayFor\(dayArg, todaysWeek\)/.test(chat))
const srv = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
check('the volume tool says "heavier" there is the whole day, and one lift is the dose tool', /'Heavier' HERE MEANS MORE WORK ACROSS THE WHOLE DAY[^"]*propose_exercise_dose, never this/.test(srv))
check('...and the dose trigger says heavier on one lift is its own', /'Heavier' or 'more weight' on ONE lift is this tool, never the day's volume change/.test(srv))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`${failures} FAILED`); process.exit(1) }
console.log('All one-lift-weight checks passed.')
