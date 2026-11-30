// A WEIGHT EXPLAINED BY THE APP'S OWN REASON (30 Nov 2026, Ashley's real chat: "The bench press weights seem too light
// for me"; the coach blamed "higher reps and shorter rest" on a 3 x 6-8 bench at 120 s).
//   1. the coach is given each loaded lift's dose and the app's source for its weight (coach-load-source.ts), in the
//      card's order, today's live source on today's row only;
//   2. a reply giving a rep or rest reason the lift's real numbers contradict is caught (dose-claim.ts), and one they
//      support, a negated one, or one about a lift that is not his is left alone;
//   3. the wiring: the client sends lift_doses, the server reads them, puts them in the prompt and checks every reply.
import { readFileSync } from 'node:fs'
import { buildCoachLiftDoses, coachLoadSourceKey, coachLoadSourceWords } from '../src/lib/coach-load-source'
import { detectDoseClaim, doseClaimFloor, doseClaimNudge, liftDosesBlock, readLiftDoses, type DoseFact } from '../supabase/functions/_shared/dose-claim'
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
const nudge = caught ? doseClaimNudge(caught) : ''
check('the retry states the dose and the real source', /6-8 reps/.test(nudge) && /2 minutes rest/.test(nudge) && /no logged sets/.test(nudge), nudge)
const floor = doseClaimFloor(facts, his)
check('the floor names his lift, its dose, its source and how to put it right', /Barbell Bench Press is 3 x 6-8 reps with 2 minutes rest/.test(floor) && /estimate/.test(floor) && /what you lifted/.test(floor), floor)
check('the floor itself passes the check', detectDoseClaim(floor, facts, his) == null)
const block = liftDosesBlock(facts)
check('the prompt block lists each lift with its source', /Barbell Bench Press is 3 x 6-8 reps with 2 minutes rest\. Weight: an estimate/.test(block), block.slice(0, 300))
check('...forbids a block reason the numbers do not show, and offers the dose card or asks', /NEVER explain a weight with a block or phase reason/.test(block) && /propose_exercise_dose/.test(block) && /ask what they lifted/.test(block))
check('...and is empty with no lifts', liftDosesBlock([]) === '')

console.log('\n3. Wiring')
const chat = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
const client = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
check('the client builds the doses and sends them', /buildCoachLiftDoses\(/.test(client) && /lift_doses: liftDoses/.test(client))
check('the client reads today\'s live sources with the card\'s own function', /readLiveLoads = async[\s\S]{0,600}todaysCardWeights\(/.test(client) && /buildContext\([^)]*liveLoads/.test(client))
check('the client reads the card note\'s related lift', /related: new Map\(Object\.entries\(w\.notes\)/.test(client))
check('the server reads them', /const liftDoses = readLiftDoses\(context\.lift_doses\)/.test(chat))
check('the prompt carries them beside the plan', /\$\{context\.exercise_summary\}\n\$\{liftDosesBlock\(liftDoses\)\}/.test(chat))
// A SOURCE CHECK ONLY SAYS THE BRANCH EXISTS (a test: gate cannot prove it runs): the call's result must be what the
// test returns, so "null && detectDoseClaim(...)" or an unused call fails here.
check('every reply is checked: the check sits in the list every reply path runs, and its result is returned', /const todayChecks: ReplyCheck\[\] = \[[\s\S]{0,2500}const c = detectDoseClaim\(t, liftDoses, [^\n]+\n\s*return c \? JSON\.stringify\(c\) : null;/.test(chat))
check('every reply path runs that list', (chat.match(/checks: (?:\[\.\.\.)?todayChecks/g) ?? []).length >= 6, (chat.match(/checks: (?:\[\.\.\.)?todayChecks/g) ?? []).length)

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} failed`); process.exit(1) }
console.log('A weight is explained by the app\'s own reason.')
