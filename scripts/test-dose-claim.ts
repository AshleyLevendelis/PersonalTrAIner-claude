// A WEIGHT EXPLAINED BY THE APP'S OWN REASON (30 Nov 2026, Ashley's real chat: "The bench press weights seem too light
// for me"; the coach blamed "higher reps and shorter rest" on a 3 x 6-8 bench at 120 s).
//   1. the coach is given each loaded lift's dose and the app's source for its weight (coach-load-source.ts), in the
//      card's order, today's live source on today's row only;
//   2. a reply giving a rep or rest reason the lift's real numbers contradict is caught (dose-claim.ts), and one they
//      support, a negated one, or one about a lift that is not his is left alone;
//   3. the wiring: the client sends lift_doses, the server reads them, puts them in the prompt and checks every reply.
import { readFileSync } from 'node:fs'
import { buildCoachLiftDoses, coachLoadSourceKey, coachLoadSourceWords, liveLoadFactsFromCard } from '../src/lib/coach-load-source'
import { detectDoseClaim, doseNoNumberLine, doseFactLine, withoutFalseDoseReason, liftDosesBlock, readLiftDoses, type DoseFact } from '../supabase/functions/_shared/dose-claim'
import { doseNoNumberRoute, PAIN_TRIAGE_QUESTION } from '../src/lib/dose-ask'
import { HURT_KINDS } from '../src/lib/edit-reason'
import { textLikeACoach, ticContextOf } from '../supabase/functions/chat-gemini/text-like-a-coach'
import type { WorkoutDay } from '../src/lib/types'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail)})` : ''}`) }
}
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

console.log('1. Each lift reaches the coach with its dose and its real source')
const ex = (name: string, reps: string, rest: string, kg: number | null, extra: Record<string, unknown> = {}) =>
  ({ name, sets: 3, reps, rest, suggested_load_kg: kg, ...extra })
const week = [
  { day: 'Tuesday', focus: 'Upper', exercises: [
    ex('Arm Circles', '10', '0s', null),
    ex('Barbell Bench Press', '6-8', '120s', 52.5, { load_source: 'estimate' }),
    ex('Bent-Over Row', '8-10', '90s', 45, { load_source: 'estimate' }),
    ex('Lat Pulldown', '8-10', '90s', 50, { load_source: 'known_weight' }),
  ] },
  { day: 'Thursday', focus: 'Lower', exercises: [
    ex('Barbell Bench Press', '6-8', '120s', 55, { load_source: 'estimate' }),
    ex('Barbell Back Squat', '6-8', '2 min', 60, { load_from_log: true, load_source: 'estimate' }),
    ex('Leg Press', '10-12', '90s', 100, { load_source: 'assumed_body' }),
    ex('Incline Dumbbell Press', '8-10', '90s', 20, { load_source: 'related_lift', load_source_from: 'Dumbbell Bench Press' }),
  ] },
] as unknown as WorkoutDay[]
const doses = buildCoachLiftDoses({ days: week, todayDayName: 'Tuesday', calibrationWeek: false, live: { fromLog: new Set(['Bent-Over Row']) } })
const by = (n: string) => doses.find(d => d.name === n)
check('a lift with no weight is left out (nothing to explain)', !by('Arm Circles'), doses.map(d => d.name))
check('each lift once, today\'s row first', doses.filter(d => d.name === 'Barbell Bench Press').length === 1 && by('Barbell Bench Press')?.day === 'Tuesday' && by('Barbell Bench Press')?.kg === 52.5)
const thuFirst = buildCoachLiftDoses({ days: week, todayDayName: 'Thursday', calibrationWeek: false })
check('when today is Thursday, Thursday\'s bench (55 kg) is the one sent', thuFirst.find(d => d.name === 'Barbell Bench Press')?.day === 'Thursday' && thuFirst.find(d => d.name === 'Barbell Bench Press')?.kg === 55, thuFirst.find(d => d.name === 'Barbell Bench Press'))
check('the dose travels: 6-8 reps at 120 s', by('Barbell Bench Press')?.reps === '6-8' && by('Barbell Bench Press')?.rest_s === 120)
check('"2 min" rest reads as 120 s', by('Barbell Back Squat')?.rest_s === 120, by('Barbell Back Squat'))
check('a never-logged lift is an estimate, and says there are no logged sets', by('Barbell Bench Press')?.source === 'estimate' && /no logged sets/.test(by('Barbell Bench Press')?.source_words ?? ''))
check('today\'s card pricing from his log reads as his history', by('Bent-Over Row')?.source === 'history')
check('a weight the plan wrote from his lifted sets is history too', by('Barbell Back Squat')?.source === 'history')
check('setup\'s weight is "told"', by('Lat Pulldown')?.source === 'told')
check('missing body details is "starting light"', by('Leg Press')?.source === 'starting_light')
check('a related-lift price names the lift it came from', by('Incline Dumbbell Press')?.source === 'related_lift' && /Dumbbell Bench Press/.test(by('Incline Dumbbell Press')?.source_words ?? ''))
const relDoses = buildCoachLiftDoses({ days: week, todayDayName: 'Tuesday', calibrationWeek: false, live: { related: new Map([['Barbell Bench Press', 'Neutral-Grip Dumbbell Press']]) } })
check('today\'s card pricing from a related lift names that lift', relDoses.find(d => d.name === 'Barbell Bench Press')?.source === 'related_lift' && /Neutral-Grip Dumbbell Press/.test(relDoses.find(d => d.name === 'Barbell Bench Press')?.source_words ?? ''), relDoses.find(d => d.name === 'Barbell Bench Press'))
check('...today only: Tuesday\'s row on a Thursday keeps the plan\'s source', buildCoachLiftDoses({ days: week, todayDayName: 'Thursday', calibrationWeek: false, live: { related: new Map([['Bent-Over Row', 'X']]) } }).find(d => d.name === 'Bent-Over Row')?.source === 'estimate')
const easedDoses = buildCoachLiftDoses({ days: week, todayDayName: 'Tuesday', calibrationWeek: false, live: { breakEases: true } })
check('a break eases today\'s rows only (the card is today-only)', easedDoses.find(d => d.name === 'Barbell Bench Press')?.source === 'eased_break' && easedDoses.find(d => d.name === 'Barbell Back Squat')?.source === 'history')
// THE CARD AS IT REALLY IS (the lead's review of round 7, M6): its loads hold the related-priced bench as well as the
// row he logged, and only the logged one is his history.
const card = { loads: { 'Barbell Bench Press': 55, 'Bent-Over Row': 47.5 }, notes: { 'Barbell Bench Press': { related: 'Neutral-Grip Dumbbell Press' }, 'Bent-Over Row': {} } }
const cardFacts = liveLoadFactsFromCard(card, false)
check('a related-priced lift on the card is NOT his own history', !cardFacts.fromLog?.has('Barbell Bench Press') && cardFacts.fromLog?.has('Bent-Over Row') === true, [...(cardFacts.fromLog ?? [])])
const cardDoses = buildCoachLiftDoses({ days: week, todayDayName: 'Tuesday', calibrationWeek: false, live: cardFacts })
check('...so the coach is told the bench came from his dumbbell press, never "your own logged sets"', cardDoses.find(d => d.name === 'Barbell Bench Press')?.source === 'related_lift' && !/your own logged sets/.test(cardDoses.find(d => d.name === 'Barbell Bench Press')?.source_words ?? ''), cardDoses.find(d => d.name === 'Barbell Bench Press'))
check('the ladder itself puts a related price ahead of the log (both facts present)', coachLoadSourceKey({ name: 'X' } as never, false, { fromLog: new Set(['X']), related: new Map([['X', 'Y']]) }) === 'related_lift')
check('the card\'s one-lift easing reaches the facts', liveLoadFactsFromCard({ loads: {}, notes: { X: { staleEased: true } } }, false).staleEased?.has('X') === true)
check('the card\'s order: a break outranks his log', coachLoadSourceKey({ name: 'X', load_from_log: true } as never, false, { breakEases: true }) === 'eased_break')
check('one lift eased after time off outranks his log', coachLoadSourceKey({ name: 'X', load_from_log: true } as never, false, { staleEased: new Set(['X']) }) === 'eased_lift')
check('a weight he set outranks his log', coachLoadSourceKey({ name: 'X', weight_set_by_user: true, load_from_log: true } as never, false) === 'set_by_you')
check('in a testing week an estimate is a starting weight to work up from', coachLoadSourceKey({ name: 'X', load_source: 'estimate' } as never, true) === 'testing_week')
check('a legacy row with no source is an estimate', coachLoadSourceKey({ name: 'X' } as never, false) === 'estimate')
const allWords = (['eased_break', 'eased_lift', 'set_by_you', 'history', 'related_lift', 'told', 'starting_light', 'testing_week', 'estimate'] as const).map(k => coachLoadSourceWords(k, { name: 'X' } as never))
check('no source is worded as a block or phase reason', allWords.every(w => !/\b(block|phase|higher reps|short rest|base|connective)\b/i.test(w)), allWords)

console.log('\n2. A rep or rest reason the lift\'s numbers contradict is caught')
const facts: DoseFact[] = readLiftDoses(doses)
check('the server keeps every well-formed row the client sends', facts.length === doses.length, facts.length)
check('the server drops a malformed row and an older client\'s nothing', readLiftDoses([{ name: 'X' }, { name: 'Y', reps: 8, rest_s: 60 }, { name: 'Z', reps: '8', rest_s: '60' }, null, 3]).length === 0 && readLiftDoses(undefined).length === 0)
const his = 'The bench press weights seem too light for me'
const real = 'That\'s because this block uses higher reps and shorter rest to build your base and prime your connective tissue before heavier loads kick in.'
const caught = detectDoseClaim(real, facts, his)
check('his real reply is caught', caught != null && caught.lifts[0]?.name === 'Barbell Bench Press', caught)
check('...as the rep claim first, about the bench he named', caught?.kind === 'high_reps')
check('"my bench" alone names the Barbell Bench Press', detectDoseClaim('It is kept light because this block is higher reps.', facts, 'my bench feels way too light')?.lifts[0]?.name === 'Barbell Bench Press')
check('a short-rest claim alone is caught', detectDoseClaim('The bench is kept light because the rest is short in this block.', facts, his)?.kind === 'short_rest')
check('a lift named in the reply is what the claim is about', detectDoseClaim('Your bench press sits there because we are using high reps right now.', facts, 'why is that weight so low')?.lifts[0]?.name === 'Barbell Bench Press')
check('a lift whose reps DO reach 12 is not refused ("higher reps" is true of a 10-12)', detectDoseClaim('Your leg press is lighter because it is higher reps.', facts, 'leg press feels light') == null)
check('a lift whose rest IS short is not refused', detectDoseClaim('Pushdowns are lighter because it is short rest.', readLiftDoses([{ name: 'Cable Tricep Pushdown', reps: '12-15', rest_s: 45 }]), 'pushdowns feel light') == null)
check('the coach correcting the story is not refused', detectDoseClaim('It is not about higher reps: 6-8 is a strength range. It is an estimate because you have no bench history.', facts, his) == null)
check('the real reason passes', detectDoseClaim('There is no barbell bench in your history yet, so the app started it from an estimate. What did you last lift for 6-8?', facts, his) == null)
check('a claim about a block with no lift named is refused when no lift bears it out', detectDoseClaim('This block uses higher reps.', facts.filter(f => f.name !== 'Leg Press' && f.name !== 'Incline Dumbbell Press'), 'why is everything light') != null)
check('...and left alone when one lift does (10-12 leg press)', detectDoseClaim('This block uses higher reps.', facts, 'why is everything light') == null)
check('with several lifts named, refused only when every one contradicts it', detectDoseClaim('Your bench and leg press are lighter because of higher reps.', facts, '') == null)
check('no doses (an older client) checks nothing', detectDoseClaim(real, [], his) == null && detectDoseClaim(real, null, his) == null)
// NOT A REASON, NOT REFUSED (the lead's review of round 7, M7): advice that mentions reps or rest, a negated scheme,
// and a scheme that is the plan's own rule are never touched for a 6-8 bench.
const adviceLines = [
  'Aim for more reps first, then add weight.',
  "Don't drop to higher reps just because it feels light.",
  'Shorter rest would cost you reps on the bench.',
  'Add a high-rep back-off set at the end if you want more volume.',
  "It doesn't need higher reps; it needs the right weight.",
  "You won't need shorter rest here.",
]
const fired = adviceLines.filter(l => detectDoseClaim(l, facts, his) != null)
check('advice that mentions reps or rest is not a reason, and is never refused', fired.length === 0, fired)
check('a scheme given AS the reason is still caught ("since this block uses shorter rest")', detectDoseClaim('The bench is light since this block uses shorter rest.', facts, his)?.kind === 'short_rest')

console.log('\n2b. The reply door takes out only the false sentence, never safety wording')
const door = (reply: string, message: string) => textLikeACoach(reply, ticContextOf({ message, context: { lift_doses: facts } }))
const before = 'Fair shout. ' + real + ' What did you last lift for 6-8?'
const after = door(before, his)
check('the false sentence goes', !/higher reps|connective tissue/.test(after), after)
check('...and every other sentence stays word for word', after.startsWith('Fair shout.') && after.includes('What did you last lift for 6-8?'), after)
check('a reply that is nothing but the false sentence gets the facts about the lift he named', /Barbell Bench Press is 3 x 6-8 reps with 2 minutes rest\. Its weight is an estimate/.test(door(real, his)), door(real, his))
const contradicting = facts.filter(f => f.name !== 'Leg Press' && f.name !== 'Incline Dumbbell Press')
const noLift = textLikeACoach('This block uses higher reps.', ticContextOf({ message: 'why is everything light', context: { lift_doses: contradicting } }))
check('...and with no lift named, a line naming no lift (never a floor about another lift)', noLift !== 'This block uses higher reps.' && !/Barbell|Row|Squat|Pulldown|Press/.test(noLift), noLift)
check('doseFactLine names no lift when he named none', doseFactLine(facts, 'why is everything so light') === null)
const hurt = 'my shoulder hurts on bench, should I go lighter with higher reps?'
const safety = 'Stop if it is sharp and see a physio. That is because this block uses higher reps, but pain comes first.'
check('his message about pain keeps every sentence of the answer', door(safety, hurt) === safety, door(safety, hurt))
check('a draft sending him to a professional keeps every sentence', door('See your GP about it. That is because this block uses higher reps.', his) === 'See your GP about it. That is because this block uses higher reps.')
check('a reply with no false reason comes back exactly as written', door('There is no bench in your history yet, so it started from an estimate.', his) === 'There is no bench in your history yet, so it started from an estimate.')
check('an older client (no lift_doses) changes nothing', textLikeACoach(real, ticContextOf({ message: his, context: {} })) === real)
const block = liftDosesBlock(facts)
check('the prompt block lists each lift with its source', /Barbell Bench Press is 3 x 6-8 reps with 2 minutes rest\. Weight: an estimate/.test(block), block.slice(0, 300))
check('...forbids a block reason the numbers do not show, and offers the dose card or asks', /NEVER explain a weight with a block or phase reason/.test(block) && /propose_exercise_dose/.test(block) && /ask what they lifted/.test(block))
check('...and is empty with no lifts', liftDosesBlock([]) === '')

console.log('\n3. Wiring')
const chat = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
const client = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
check('the client builds the doses and sends them', /buildCoachLiftDoses\(/.test(client) && /lift_doses: liftDoses/.test(client))
check('the client reads today\'s live sources with the card\'s own function', /readLiveLoads = async[\s\S]{0,1200}await todaysCardWeights\(/.test(client) && /buildContext\([^)]*liveLoads/.test(client))
check('the client reads the card through the one tested function', /return \{ \.\.\.liveLoadFactsFromCard\(w, easesWeights\(breakStatus\), readEasySteps\(profile\.id, activeSession\.date\)\)/.test(client))
const turnFacts = client.slice(client.indexOf('const readTurnFacts = async'), client.indexOf('const readLiveLoads = async'))
check('a message never waits on the card read: the turn takes what the background read left', turnFacts.length > 200 && /liveLoads: liveLoadsRef\.current/.test(turnFacts) && !/readLiveLoads\(/.test(turnFacts), turnFacts.length)
check('the background read runs when the chat opens or today changes, and again on every message', /useEffect\(\(\) => \{\s*liveLoadsRef\.current = null\s*refreshLiveLoads\(\)/.test(client) && /await \(facts \?\? readTurnFacts\(\)\)\n[^\n]*\n\s*refreshLiveLoads\(\)/.test(client))
check('the server reads them', /const liftDoses = readLiftDoses\(context\.lift_doses\)/.test(chat))
check('the prompt carries them beside the plan', /\$\{context\.exercise_summary(?: \?\? '')?\}\n\$\{liftDosesBlock\(liftDoses\)\}/.test(chat))
const tics = strip(readFileSync('supabase/functions/chat-gemini/stock-phrases.ts', 'utf8'))
check('the reply door runs it only on a reply that is not safety wording, read off HIS message too', /if \(!mustNotRewrite\(out, ctx\.userMessage \?\? ''\)\) out = withoutFalseDoseReason\(out, ctx\.liftDoses/.test(tics))
check('no retry and no tool floor replaces a whole reply any more', !/detectDoseClaim|doseClaimFloor/.test(chat))

console.log('4. A dose change with no number is not offered (exam run of 3 Dec 2026, the lead\'s review)')
const R = doseNoNumberRoute
check('"too light" with no number anywhere: ask', R({ exercise: 'Barbell Bench Press' }, 'The bench press weights seem too light for me') === 'ask')
check('...nor with empty or zero values', R({ exercise: 'bench', sets: 0, reps: '', weight_kg: null }, 'bench feels light') === 'ask')
check('his 70 kg for 8 in the call: card', R({ exercise: 'bench', reps: '8', weight_kg: 70 }, 'put it at that') === 'card')
check('sets alone in the call: card', R({ exercise: 'bench', sets: 5 }, 'more sets') === 'card')
check('reps alone in the call, none in his words: card', R({ exercise: 'bench', reps: '8-10' }, 'change the reps on bench') === 'card')
for (const said of ['put my deadlift at 120', 'eight reps on squats', 'add 5kg to bench', 'add a set to the rows', 'two more sets on bench']) {
  check(`a number in HIS words, none in the call: card ("${said}")`, R({ exercise: 'x' }, said) === 'card')
}
for (const said of ['this one feels light', 'can you make it a bit heavier', 'one of the lifts is too easy']) {
  check(`no figure and no number word beside reps, sets or kg: ask ("${said}")`, R({ exercise: 'x' }, said) === 'ask')
}
check('pain wins over numbers in his words: "squats at 100 give me knee pain"', R({ exercise: 'squat' }, 'squats at 100 give me knee pain') === 'triage')
check('...and over numbers in the call', R({ exercise: 'squat', weight_kg: 100 }, 'squats at 100 give me knee pain') === 'triage')
for (const said of ['bench feels heavy, my shoulder hurts', 'squats give me knee pain, can you lighten them', 'deadlifts are uncomfortable on my back', 'a bit of a niggle in my elbow on curls']) {
  check(`pain with no number goes to triage, never the source-and-ask: "${said}"`, R({ exercise: 'x' }, said) === 'triage')
}
check('the triage question names the three answers the screen gives', HURT_KINDS.every(k => PAIN_TRIAGE_QUESTION.toLowerCase().includes(k.label.toLowerCase().replace(/^just a niggle today$/, 'just a niggle today').replace("it's been there a while", 'been there a while'))), PAIN_TRIAGE_QUESTION)
const benchEst: DoseFact = { name: 'Barbell Bench Press', day: 'Tuesday', sets: 3, reps: '6-8', rest_s: 120, kg: 52.5, source: 'estimate', source_words: 'an estimate from your body weight, age and experience: there are no logged sets of this lift to go on yet' } as DoseFact
const line = doseNoNumberLine([benchEst], 'The bench press weights seem too light for me')
check('the app\'s floor says where the bench weight comes from and asks', /estimate/.test(line) && /tell me what you lifted/.test(line), line)
check('...and with no lift named, a line that names none', doseNoNumberLine([benchEst], 'these feel light') === "If a weight feels too light or too heavy, tell me what you lifted and I'll set that weight.")
const routeAt = chat.indexOf('doseNoNumberRoute(args as Record<string, unknown> | undefined, message)')
const courier = chat.indexOf('if (name === "propose_exercise_dose") {')
const doseBlock = chat.slice(routeAt, courier)
check('the server routes it before the dose card is built, and answers in words', routeAt > 0 && courier > routeAt && /offerRefused: \{ tool: name, rule: "number" \}/.test(doseBlock))
check('...pain gets the triage question as its floor, the rest the lift\'s source', /doseRoute === "triage" \? PAIN_TRIAGE_QUESTION : doseNoNumberLine\(liftDoses, message\)/.test(doseBlock))
const app = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
check('the app\'s backstop routes the same way, pain before the no-number check', /const route = doseNoNumberRoute\(rawArgs, userSaid\)\s*if \(route === 'triage'\) return \{ ok: false, reason: PAIN_TRIAGE_QUESTION \}\s*if \(sets == null && !reps && kg == null\) \{/.test(app) && /coachLoadSourceWords\(coachLoadSourceKey\(ex,/.test(app))
console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} failed`); process.exit(1) }
console.log('A weight is explained by the app\'s own reason.')
