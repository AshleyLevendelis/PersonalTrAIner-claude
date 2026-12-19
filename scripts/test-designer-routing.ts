// THE DESIGNER'S ROUTING, AS A CORPUS. H5 (the lead's decision, 19 Dec 2026): NO SILENT REROUTE OF SHORTEN, REBUILD OR
// TRAIN-TODAY, EVER. Three review rounds showed his words cannot be read precisely enough to throw away a gym session (the
// third hand-traced 41 fresh gym-day messages not in this corpus, and 20 rerouted). So:
//   1. shorten, rebuild and train-today never reroute and are never refused for "no gym" words, on ANY message here
//      (gym days, the review's 41, the must-design list, the 22 design asks), each with a no-punctuation twin;
//   2. the different-session card goes straight to the designer only on a clear ASK for a designed workout, never on a
//      gym-day message;
//   3. the card's extra button ("Not at the gym? Get a workout for where you are") shows on every place and kit-only
//      message; its false-hint rate on gym days is printed (a false hint is a button he ignores);
//   4. "today" and "tomorrow" win; a weekday counts only tied to the workout, never to his class (3c);
//   5. a negation governs its own object; 6. a bench is kit only as a thing he has;
//   7. his own list: the place's kit from the place words only (N6), Apply's named-by-him test the card's (N7);
//   8. one hard stop for a workout of his own (N8); 9. a weekly "instead" by the workout's id (3a, 3d), never forgotten on
//      'not-ours', said on Exercise when the plan moved under it (3b); 10. the low list; 11. a weekly design is full-body.
// Run with: npm run test:designer-routing
import { readFileSync } from 'node:fs'
import { getExerciseEntry, type ExerciseEntry } from '../src/lib/exercise-db'
import { planOwnWorkoutOffer } from '../src/lib/own-workout-offer'
import { ownWorkoutHardStop, designForProfile, kitAllowance, designWorkout, designerStop } from '../src/lib/workout-designer'
import { planStopsOn, newPlanLift } from '../src/lib/own-workout-plans'
import { staleDesignerSwaps, recheckDesignerSwaps, recordDesignerSwaps, readDesignerSwaps, releasePlanFor, forgetDesignerSwaps, swapReleasedLine, readSwapNotice } from '../src/lib/designer-swaps'
import { repeatStillAllowed } from '../src/lib/own-workout-repeat'
import { minutesSaid } from '../src/lib/offer-rules'
import { workoutWhen } from '../src/lib/workout-when'
import { LEVEL_NOT_READ } from '../src/lib/training-level'
import { INJURIES_NOT_READ } from '../src/lib/injuries-known'
import type { UserProfile } from '../src/lib/types'
import { noGymWorkout, offerWordsProblem, GYM_SESSION_TOOLS, designerWanted, weekdaysSaid, saysRecurring, kitSaid, saysKitOnly, formatSaid, saysNoGym, itemsNamedByHim, designAsked, designerHintWanted, designExplicitlyAsked, placeWordsOnly, designedWorkoutArgs } from '../src/lib/offer-rules'
import { ownWorkoutStopAtApply } from '../src/lib/own-workout-offer'
import { DESIGNER_WORDS } from '../src/lib/designer-words'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail).slice(0, 400)})` : ''}`) }
}
const TODAY = '2026-12-19'
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) }, removeItem: k => { store.delete(k) },
  clear: () => store.clear(), key: () => null, length: 0,
} as Storage
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const base = (over: Partial<UserProfile> = {}): UserProfile => ({ id: 'p', training_experience: 'intermediate', injuries: [], health_conditions: [], age: 35, equipment_access: 'full_gym', ...over } as unknown as UserProfile)
const resolve = (n: string) => getExerciseEntry(n) ?? null
const offer = (items: unknown[], over: Partial<Parameters<typeof planOwnWorkoutOffer>[0]> = {}) => planOwnWorkoutOffer({ mode: 'plan', name: 'Mine', date: TODAY, items, today: TODAY, dayName: d => d, resolve, profile: base(), exclusions: [], newId: () => 'x', ...over })

/** Gym-day messages: every gym tool stays where it is. */
const KEEP: string[] = [
  // The review's own.
  "I can't stay at the gym long today, shorten it to 30",
  "I won't be at the gym till 7, can I still train today",
  "I'm not going to the gym for long",
  'I left my belt at home, rebuild today without heavy deadlifts',
  "can't believe how packed the gym is, the rack's taken, shorten it",
  "I've got a HIIT class tonight, shorten today's session",
  'skip the intervals at the end',
  'I did circuit training yesterday, rebuild today',
  'I only have time for bench and rows, shorten it',
  // Time pressure.
  'short on time today, give me a short session',
  'only 40 minutes today can you cut it down',
  "I'm at the gym now but only have 35 mins",
  'the gym closes at 8 so I only have 45 minutes',
  'running late, 25 mins at the gym tops',
  "I'll be at the gym after work, only got an hour",
  "I haven't got long at the gym",
  'I only have 30 minutes today',
  "I've only got 20 mins, shorten it",
  'just 30 minutes today please',
  'I only have time for squats today',
  "I'm tired, can we make it 30 mins",
  'my wife needs the car so I only have 40 mins',
  "can't wait to get to the gym, shorten it to 50 though",
  "I won't make it to the gym until 8, keep it short",
  // Busy kit: he is at a gym.
  'the squat rack is busy, rebuild today with dumbbells',
  "barbells are all taken, I'll use dumbbells, rebuild it",
  'the bench is taken, rebuild today',
  'all the dumbbells are in use, shorten it',
  "gym's rammed, rack's taken, can you rebuild",
  "I'm at the gym, only have dumbbells free",
  'the gym only has dumbbells up to 30kg, rebuild today',
  // A thing at home, not where he is.
  'I forgot my headphones at home, keep it short',
  'left my lifting shoes at home, rebuild without squats',
  "I'm working from home today so I'll train at lunch, shorten it to 40",
  'my home gym is being fixed so I am at the commercial gym today, rebuild it',
  // A trip over or to come, or a gym where he is.
  'did a hotel workout yesterday, back at the gym today, rebuild it',
  'I was travelling all week, back in the gym now, shorten it',
  'the hotel gym is decent, can I do my normal session',
  'staying at a hotel with a gym, shorten to 40',
  "I'm travelling tomorrow so shorten today's session",
  // A shape mentioned, never asked for.
  "I've got spin class later so make today shorter",
  'my mate wants to do circuits with me next week, shorten today',
  'after my interval run yesterday my legs are dead, rebuild today without squats',
  "I've got a circuits class at 6, rebuild today without legs",
  'skip the HIIT finisher and shorten it',
  'drop the intervals today please',
  'I usually do HIIT on Fridays, what should I do today',
  'I did intervals on the bike before coming, shorten today',
  'the train station was shut so I am late, shorten it to 40',
  'intervals were brutal last time, shorten today',
  // A weekly class in passing; the day itself.
  'on Tuesdays I go to boxing so shorten today',
  'can I train today',
  'train today even though it is a rest day',
  'can we do upper body today instead of legs',
  'I want to do conditioning today instead',
  // Busy kit beside words that would otherwise read as a design, and a past or skipped shape.
  "the rack's taken so I've only got dumbbells and a bench to use",
  'the barbells are all taken so no equipment left for me, rebuild it',
  'I want to skip the HIIT finisher today',
  'a HIIT session yesterday wrecked me, shorten today',
  "I only have 20 mins, I'll use the dumbbells",
  "I'm heading to the gym now, only 30 mins",
  "I don't have time to go to the gym for long, shorten it",
]

/** Messages that say this session is not at a gym, or kit only: the card shows the designer button (never a reroute). */
const PLACE_KIT: string[] = [
  "I'm at home today, only 30 mins",
  'in a hotel, just a skipping rope',
  'no gym today, 10kg dumbbells at home',
  "can't make the gym today, using my bands",
  'I only have a kettlebell',
  "I've got Muay Thai on Tuesdays and Thursdays, can I have a 20-min home workout today?",
  'in a hotel room tonight, 25 minutes',
  'training at home today',
  "can't get to the gym today",
  "I can't make it to the gym this morning, 40 mins",
  "no gym this week, I'm travelling",
  "I'm travelling this week",
  "all I've got is a pair of 12kg dumbbells",
  'I only have resistance bands',
  'just a skipping rope and 15 minutes',
  'design me a hotel room workout',
  'home workout, no equipment, 30 mins',
  'no equipment today, 20 minutes',
  "I'm stuck at home with the kids, 25 mins",
  'working out at home today with my kettlebell',
  'staying at a hotel tonight with no gym',
  'skipping the gym today, give me something at home',
  "Hey coach, I don't have time to go to the gym tomorrow morning. Can you give me a workout that I can do at home or in the hotel room?",
  'shorten today, I am training in my living room',
  "rebuild today's session for my garage, I've got a kettlebell",
  "I'm away for work this week, shorten today",
  "can I train today, I'm at my parents' house",
  'the gym is shut for christmas, shorten it to 30',
]

/** THE LEAD'S THIRD REVIEW: 41 gym-day messages not in the corpus before (20 of them had rerouted). None may reroute. */
const REVIEW_GYM: string[] = [
  "I can't make it to the gym today until after work, shorten it to 40",
  "I'm at home now, heading to the gym in 20, shorten it to 45",
  "I'll be in a hotel next week, can you shorten today's session",
  'Can you shorten today, 30 mins with no HIIT finisher',
  'I want to finish with intervals on the rower today, shorten the lifting to 30',
  'Some HIIT this morning has wrecked me, shorten today',
  'The gym is closed from 8 tonight so can we shorten to 45?',
  "I've got no kit with me, came straight from work",
  'My gym only has dumbbells up to 30kg, rebuild today',
  "I'm leaving home now, can I train today even though it's a rest day",
  'just got home from work, heading to the gym, rebuild today without squats',
  'my hotel stay ended yesterday, back at the gym, shorten it',
  "I'll be travelling on Friday so can I train today instead",
  'I did a home workout yesterday so shorten today',
  "can you give me today's session without the intervals",
  'make me a shorter version of today, 35 minutes',
  'give me a lighter workout today, I slept badly',
  'can I have an easier workout today',
  'only got dumbbells free at the gym, rebuild today',
  "I just have 30 minutes before I pick the kids up from home, shorten it",
  'I want a circuit-style finish but shorten the lifting to 40',
  'the gym is busy, I only have the cable machine, rebuild',
  'no kit bag today but I am at the gym, can I still do it',
  'my home is 5 mins from the gym so I can do 50 mins',
  'can we swap legs for upper today, I am at the gym',
  'I go to a HIIT class on Thursdays, rebuild today without legs',
  "I'm in the gym now, train me today even though it's a rest day",
  "skip today's intervals and shorten to 30",
  'do the plan but give me 40 mins max',
  'heading home after the gym so 45 mins only',
  'I have a 20 minute window at the gym, make it fit',
  "I'm working from home this morning then gym at lunch, shorten it",
  'I trained at home on Monday, rebuild today with more pulling',
  'the hotel I stayed in had no gym, so train me today to catch up',
  'can I get today done in 30 minutes at the gym',
  'rebuild today, I only have time for upper body',
  "I've only got 25 minutes, shorten it",
  'after my tabata yesterday I need an easier day, rebuild',
  'I just did intervals on the bike, shorten the rest',
  'gym shuts at 9, can I still train today',
  'shorten to 30, the gym is packed',
]

/** THE LEAD'S THIRD REVIEW: 22 clear asks for a designed workout. The different-session card goes straight through. */
const DESIGN_ASKS: string[] = [
  "I can't make it to the gym today. Can you give me a 30min home workout",
  'give me a 20 minute HIIT session',
  'build me a tabata',
  'can you build me a circuit with 6 stations',
  'make me a 30 minute circuit',
  'give me a 5-station circuit, 30 mins',
  "I'm at home, give me a workout with my dumbbells",
  'can I have a tabata today',
  'design me a hotel room workout',
  'give me a hotel workout, 25 minutes',
  'can you make me a home workout, I have bands',
  'build me a 40 minute circuit with my kettlebell',
  'gimme a quick HIIT workout',
  'could you design a 20 min intervals workout',
  'I need you to give me a home workout, 30 mins',
  "can I get a garden workout, I've got a skipping rope",
  'write me a 15 minute circuit',
  'put together a tabata for my lunch break',
  'can you give me intervals on the bike, 20 mins',
  'plan me a living room workout, no equipment',
  'create a 30 minute HIIT workout for me',
  "Hey coach, I don't have time to go to the gym tomorrow morning. Can you give me a workout that I can do at home or in the hotel room?",
]

const noPunct = (s: string) => s.replace(/[,.;:!?]/g, '').replace(/\s+/g, ' ').trim()
const twins = (xs: string[]) => [...new Set([...xs, ...xs.map(noPunct)])]
const NEVER_REROUTE = ['propose_session_shorten', 'propose_session_rebuild', 'propose_train_today']

/** Any reroute, or any 'nogym'-style refusal, on shorten, rebuild or train-today. */
function neverToolMoved(said: string): string[] {
  const hits: string[] = []
  for (const tool of NEVER_REROUTE) {
    if (noGymWorkout(tool, said, TODAY)) hits.push(`${tool}:route`)
    const p = offerWordsProblem(tool, said, { hedged: false, today: TODAY })
    if (p && p.rule !== 'today') hits.push(`${tool}:${p.rule}`)
  }
  return hits
}

async function main() {
  const gymDays = twins([...KEEP, ...REVIEW_GYM])
  const everything = twins([...KEEP, ...REVIEW_GYM, ...PLACE_KIT, ...DESIGN_ASKS])
  console.log('1. Shorten, rebuild and train-today never reroute, on any message')
  const moved = everything.filter(s => neverToolMoved(s).length > 0)
  for (const s of everything) check(`never reroutes shorten / rebuild / train-today: "${s}"`, neverToolMoved(s).length === 0, neverToolMoved(s))
  check(`the corpus: ${KEEP.length} gym days, the review's ${REVIEW_GYM.length} and ${DESIGN_ASKS.length}, ${PLACE_KIT.length} place or kit; with twins ${everything.length}`, KEEP.length >= 50 && REVIEW_GYM.length === 41 && DESIGN_ASKS.length === 22 && PLACE_KIT.length >= 25)
  check('...and every gym tool is in the list of tools that may carry the button', JSON.stringify([...GYM_SESSION_TOOLS].sort()) === JSON.stringify(['propose_session_kind_today', 'propose_session_rebuild', 'propose_session_shorten', 'propose_train_today']))
  check('rerouted shorten / rebuild / train-today: 0', moved.length === 0, moved)

  console.log('\n2. The different-session card goes to the designer only on a clear ask')
  const kindFalse = gymDays.filter(s => noGymWorkout('propose_session_kind_today', s, TODAY) !== null)
  for (const s of gymDays) check(`a gym day keeps the different-session card: "${s}"`, noGymWorkout('propose_session_kind_today', s, TODAY) === null)
  const asks = twins(DESIGN_ASKS)
  const kindMissed = asks.filter(s => noGymWorkout('propose_session_kind_today', s, TODAY)?.tool !== 'propose_own_workout')
  for (const s of asks) check(`a clear ask goes straight to the designer: "${s}"`, noGymWorkout('propose_session_kind_today', s, TODAY)?.tool === 'propose_own_workout')
  check('a place with no ask keeps the card (it carries the button instead): "I\'m at home today, only 30 mins"', noGymWorkout('propose_session_kind_today', "I'm at home today, only 30 mins", TODAY) === null && designerHintWanted("I'm at home today, only 30 mins"))
  check('an ask that drops something is no design ask: "can you give me something easy without the HIIT, I\'m at the gym"', !designExplicitlyAsked("can you give me something easy without the HIIT, I'm at the gym"))
  check('an ask told about the past is no design ask: "yesterday I asked you to give me a HIIT workout, shorten today"', !designExplicitlyAsked('yesterday I asked you to give me a HIIT workout, shorten today'))
  check('"can I have an easier workout today" is no design ask; "give me a 30 min home workout" is', !designExplicitlyAsked('can I have an easier workout today') && designExplicitlyAsked('give me a 30 min home workout'))
  console.log(`\nDifferent-session card: false reroutes ${kindFalse.length} of ${gymDays.length}; missed asks ${kindMissed.length} of ${asks.length}.`)
  check('false reroutes of the different-session card: 0', kindFalse.length === 0, kindFalse)
  check('missed design asks: 0', kindMissed.length === 0, kindMissed)
  const args = noGymWorkout('propose_session_kind_today', 'give me a 25 minute hotel workout with my bands', TODAY)?.args
  check('the design asked for carries his minutes and his day, and the kit he named makes it designed', !!args && args.minutes === 25 && args.date === TODAY && args.design === 'designed' && Array.isArray(args.items) && (args.items as unknown[]).length === 0, args)
  check('...the button\'s own args are the same reader (no kit: the no-kit design)', JSON.stringify(designedWorkoutArgs("I'm at home, 30 mins", TODAY)) === JSON.stringify({ mode: 'plan', date: TODAY, design: 'no_kit', items: [], minutes: 30, origin_verbatim_quote: "I'm at home, 30 mins" }))

  console.log('\n3. The button shows on every place and kit-only message; gym days are measured')
  const hints = twins(PLACE_KIT)
  const noHint = hints.filter(s => !designerHintWanted(s))
  for (const s of hints) check(`the button shows: "${s}"`, designerHintWanted(s))
  check('missed buttons: 0', noHint.length === 0, noHint)
  const falseHints = gymDays.filter(s => designerHintWanted(s))
  const reviewFalse = twins(REVIEW_GYM).filter(s => designerHintWanted(s))
  console.log(`False hints (a button he ignores): ${falseHints.length} of ${gymDays.length} gym-day messages (${Math.round(100 * falseHints.length / gymDays.length)}%); on the review's 41 with twins: ${reviewFalse.length} of ${twins(REVIEW_GYM).length}.`)
  check('a plain gym day carries no button ("I only have 30 minutes today", "shorten to 30, the gym is packed")', !designerHintWanted('I only have 30 minutes today') && !designerHintWanted('shorten to 30, the gym is packed'))
  check('a place he is only passing through carries no button ("just got home from work, heading to the gym", "heading home after the gym", "I did a home workout yesterday")', !designerHintWanted('just got home from work, heading to the gym, rebuild today') && !designerHintWanted('heading home after the gym so 45 mins only') && !designerHintWanted('I did a home workout yesterday so shorten today'))
  check('false hints stay under half of the gym days (it is a hint, not a router)', falseHints.length < gymDays.length / 2, falseHints.length)
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('the chat adds the button to a gym-session card only, on the hint', /if \(GYM_SESSION_TOOLS\.includes\(kindOverride \?\? result\.proposal\.kind\) && designerHintWanted\(userSaid\)\)/.test(chat) && /label: DESIGNER_WORDS\.hintButton, note: '', prompt: DESIGNER_WORDS\.hintPrompt/.test(chat))
  check('the tap builds the designed card from HIS words on the turn the card answered', /userText === DESIGNER_WORDS\.hintPrompt/.test(chat) && /proposal: \{ kind: 'propose_own_workout', rawArgs: designedWorkoutArgs\(hintFrom, activeSession\.date\) \}/.test(chat) && /processResponse\(result, hintFrom \?\? userText\)/.test(chat))
  check('the words are his sign-off\'s', DESIGNER_WORDS.hintButton === 'Not at the gym? Get a workout for where you are' && DESIGNER_WORDS.hintLead === 'Or instead')
  const server = strip(readFileSync('supabase/functions/chat-gemini/home-route.ts', 'utf8'))
  check('the coach\'s server reroutes through the same one function, and nothing else', /noGymWorkout\(call\.name, message, today\)/.test(server) && !/designerWanted|saysNoGym/.test(server))

  console.log('\n3. "Today" wins, and a weekday counts only tied to the repeat')
  const thai = "I've got Muay Thai on Tuesdays and Thursdays, can I have a 20-min home workout today?"
  check('the Muay Thai message is a design for today, not a weekly one', designerWanted(thai) && weekdaysSaid(thai).length === 0 && !saysRecurring(thai))
  for (const [said, want] of [
    ['every Tuesday and Thursday', [2, 4]], ['each Tue and Thu', [2, 4]], ['weekly on Mondays', [1]], ['Monday, every week', [1]],
    ['every Sat', [6]], ['every week on Friday', [5]],
    ['I have Muay Thai on Tuesdays', []], ['Mondays are my rest days', []], ['every Tuesday, but today give me a home workout', []],
    ['I sat on the bench every week', []], ['the sun is out every week', []], ['on Fridays I play five-a-side', []],
  ] as [string, number[]][]) check(`"${said}": ${JSON.stringify(want)}`, JSON.stringify(weekdaysSaid(said)) === JSON.stringify(want), weekdaysSaid(said))
  const when = workoutWhen(thai, TODAY)
  check('...and its DAY is today, never the Tuesday its plural names', !when || when.kind === 'now' || (when.kind === 'later' && when.date === TODAY), when)
  check('"today" wins over a single weekday too', workoutWhen("I've got Muay Thai on Tuesday, can I have a home workout today?", TODAY)?.kind !== 'day')
  check('a plural weekday in passing is no day', workoutWhen('home workout please, I do Muay Thai on Tuesdays', TODAY)?.kind !== 'day')
  check('a weekday he names for it is still that day ("on Tuesday")', workoutWhen('give me a home workout on Tuesday', TODAY)?.kind === 'day')
  check('"regularly" and "every time" are no repeat', !saysRecurring('I regularly do this') && !saysRecurring('every time I train my knee aches'))
  check('"weekly" with no day is a repeat; "today" overrules it', saysRecurring('make it weekly') && !saysRecurring('make it weekly, starting today'))

  console.log('\n4. A negation governs its own object')
  for (const [said, pieces, kg] of [
    ['No gym today got 10kg dumbbells at home', ['dumbbells'], { dumbbells: 10 }],
    ['no dumbbells or kettlebells, just bands', ['bands'], {}],
    ["I don't have any dumbbells but I have bands", ['bands'], {}],
    ['left my bands at home, got a kettlebell', ['kettlebell'], {}],
    ['without a bench, 12kg dumbbells', ['dumbbells'], { dumbbells: 12 }],
    ["haven't got a kettlebell, I've got a skipping rope", ['rope'], {}],
    ['no barbell here and 20kg dumbbells', ['dumbbells'], { dumbbells: 20 }],
  ] as [string, string[], Record<string, number>][]) {
    const k = kitSaid(said)
    check(`"${said}": ${pieces.join(', ')}`, !!k && JSON.stringify([...k.pieces].sort()) === JSON.stringify([...pieces].sort()) && JSON.stringify(k.kg) === JSON.stringify(kg), k)
  }

  console.log('\n5. A bench is kit only as a thing he has; a kit word in the coach\'s item must be his')
  check('"bench and rows" names no kit', kitSaid('I only have time for bench and rows') === null && !saysKitOnly('I only have time for bench and rows'))
  check('"a bench and dumbbells" names both', JSON.stringify(kitSaid("I've got a bench and dumbbells")?.pieces.sort()) === JSON.stringify(['bench', 'dumbbells']))
  check('a gym list he named is not a design off the word "bench"', !designAsked('set me up bench, squats and rows for Saturday'))
  check('"Barbell Squats" is not his "squats"', !itemsNamedByHim([{ exercise: 'Barbell Squats' }], 'squats and push-ups please'))
  check('"Dumbbell Rows" is his "dumbbell rows"', itemsNamedByHim([{ exercise: 'Dumbbell Rows' }], 'some dumbbell rows'))
  check('only time, never kit: "only have time for squats"', !saysKitOnly('I only have time for squats today'))
  check('a shape is read only from an ask: "skip the intervals" has none, "give me intervals" has one', formatSaid('skip the intervals at the end').format === null && formatSaid('give me intervals, 20 mins').format === 'intervals')
  check('no rounds read from an unrelated number', formatSaid('I won\'t be at the gym till 7').rounds === null && formatSaid('give me a circuit, back at 7').rounds === null)
  check('the no-gym reader: "at the gym" never, "at home today" yes', !saysNoGym("I can't stay at the gym long today") && saysNoGym("I'm at home today"))

  console.log('\n6. His own list: the place\'s kit holds; a move the coach chose meets every stop')
  const hotel = 'in a hotel, just a skipping rope'
  const hotelKit = kitAllowance(kitSaid(hotel)!.pieces)
  const atHotel = offer([{ exercise: 'Air Squat' }, { exercise: 'Push-Ups' }, { exercise: 'Barbell Rows' }], { placeAllows: hotelKit })
  check('his "barbell rows" at a hotel with a rope is asked about, never put in', !atHotel.ok && /Barbell Rows needs a barbell.*Have you got it with you\?/.test(atHotel.reason), atHotel)
  check('...and the same list with no place named goes in', offer([{ exercise: 'Air Squat' }, { exercise: 'Push-Ups' }, { exercise: 'Barbell Rows' }]).ok)
  check('...a move that fits the place goes in', offer([{ exercise: 'Push-Ups' }, { cardio: 'Jump Rope', minutes: 5 }], { placeAllows: hotelKit }).ok)
  const older = base({ age: 62, training_experience: 'beginner' })
  const coachChose = offer([{ exercise: 'Barbell Squats', sets: 3, reps: '8' }], { profile: older, namedByHim: n => itemsNamedByHim([{ exercise: n }], 'give me a leg workout') })
  check('a move the coach chose (his words named none) meets the safer list: refused', !coachChose.ok && /barbell lift.*won't put it in/.test(coachChose.reason), coachChose)
  const heNamed = offer([{ exercise: 'Barbell Squats', sets: 3, reps: '8' }], { profile: older, namedByHim: n => itemsNamedByHim([{ exercise: n }], 'barbell squats on Saturday') })
  check('...the same move HE named is kept with "because you asked for it"', heNamed.ok && heNamed.warnings.some(w => /It's in because you asked for it/.test(w)), heNamed)
  const src = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('the chat passes both to the card: namedByHim from his words, placeAllows from his place', /namedByHim:\s*name\s*=>\s*itemsNamedByHim\(\[\{ exercise: name \}\], said\)/.test(src) && /placeAllows:\s*designed \? null : placeKitAllowance\(said\)/.test(src))

  console.log('\n7. One hard stop for a workout of his own, screen and chat')
  const other = base({ injuries: ['my left calf, from football'] } as Partial<UserProfile>)
  const injNotRead = base(); (injNotRead as unknown as Record<symbol, boolean>)[INJURIES_NOT_READ] = true
  const jump = getExerciseEntry('Jump Rope')!
  for (const [who, p] of [['"Other"', other], ['injuries not read', injNotRead]] as [string, UserProfile][]) {
    const chat = offer([{ exercise: 'Jump Rope', sets: 3, reps: '30s' }], { profile: p, namedByHim: () => true })
    const screen = planStopsOn({ name: 'Mine', items: [newPlanLift('Jump Rope')] }, p, [], TODAY)
    check(`${who}: impact refused in the chat AND on the screen`, !chat.ok && !!screen && /can't be picked/.test(screen), { chat, screen })
  }
  check('the screen\'s picker reads the one function', /screenStopWords\(ownWorkoutHardStop\(/.test(strip(readFileSync('src/components/exercise/OwnWorkoutSheet.tsx', 'utf8'))))
  const pregBeg = base({ training_experience: 'beginner', health_conditions: ['pregnancy'], due_date: '2027-06-10' } as Partial<UserProfile>)
  const lunge = getExerciseEntry('Lateral Lunge (Bodyweight)')!
  check('a pregnant beginner\'s balance list is a HARD stop: refused on his own list too', !!ownWorkoutHardStop(lunge, pregBeg, [], TODAY) && !offer([{ exercise: lunge.name }], { profile: pregBeg, namedByHim: () => true }).ok)
  check('...and not for a pregnant intermediate', !ownWorkoutHardStop(lunge, base({ health_conditions: ['pregnancy'], due_date: '2027-06-10' } as Partial<UserProfile>), [], TODAY))

  console.log('\n8. A weekly "instead": his swap kept, moved marks cleared, a rollback never shown done')
  const marks = [{ date: '2026-12-21', activity: 'Weekly', focus: 'Push' }, { date: '2026-12-24', activity: 'Weekly', focus: 'Legs' }, { date: '2026-12-17', activity: 'Weekly', focus: 'Pull' }]
  const focus: Record<string, string | null> = { '2026-12-21': 'Push', '2026-12-24': 'Pull', '2026-12-17': null }
  const stale = staleDesignerSwaps(marks, TODAY, d => focus[d] ?? null)
  check('a future mark whose session changed is stale; one still on its session is not; a past one is history', JSON.stringify(stale.map(m => m.date)) === '["2026-12-24"]', stale)
  check('...a mark whose day lost its session is stale', staleDesignerSwaps([{ date: '2026-12-22', activity: 'W', focus: 'Push' }], TODAY, () => null).length === 1)
  recordDesignerSwaps('p', marks)
  const cleared: string[] = []
  const done = recheckDesignerSwaps('p', TODAY, d => focus[d] ?? null, async d => { cleared.push(d); return 'cleared' })
  void done.then(out => {
    check('the recheck clears only the stale mark and forgets it', JSON.stringify(out.map(m => m.date)) === '["2026-12-24"]' && JSON.stringify(cleared) === '["2026-12-24"]' && readDesignerSwaps('p').length === 2, { out, cleared, left: readDesignerSwaps('p') })
    check('...and says so on Exercise (3b): "Your plan changed: Thursday\'s session is back alongside your Weekly."', readSwapNotice('p') === "Your plan changed: Thursday's session is back alongside your Weekly.", readSwapNotice('p'))
  })
  await done
  // 'NOT-OURS' IS NEVER FORGOTTEN (the lead's third review): a day now naming something else keeps its mark.
  recordDesignerSwaps('q', [{ date: '2026-12-24', activity: 'Weekly', focus: 'Legs', workoutId: 'a' }])
  const notOurs = await recheckDesignerSwaps('q', TODAY, () => 'Pull', async () => 'not-ours')
  check('a stale mark whose day names something else is kept, and nothing is said', notOurs.length === 0 && readDesignerSwaps('q').length === 1 && readSwapNotice('q') === null, readDesignerSwaps('q'))
  const failedOnce = await recheckDesignerSwaps('q', TODAY, () => 'Pull', async () => 'failed')
  check('...a mark that could not be cleared is kept too', failedOnce.length === 0 && readDesignerSwaps('q').length === 1)
  check('two days in one line: "Monday and Thursday\'s sessions are back alongside your Hotel workout."', swapReleasedLine([{ date: '2026-12-24', activity: 'Hotel workout' }, { date: '2026-12-21', activity: 'Hotel workout' }]) === "Your plan changed: Monday and Thursday's sessions are back alongside your Hotel workout.")
  const tp = strip(readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8'))
  check('Exercise shows the notice and listens for a new one', /readSwapNotice\(profileId\)/.test(tp) && /addEventListener\(SWAP_NOTICE_EVENT/.test(tp) && /data-testid="designer-swap-notice"/.test(tp) && /dismissSwapNotice\(profileId\)/.test(tp))

  console.log('\n8b. By the workout\'s id, never its name (3a, 3d)')
  const own = [{ date: '2026-12-21', activity: 'Hotel workout', focus: 'Push', workoutId: 'A' }, { date: '2026-12-24', activity: 'Hotel workout', focus: 'Legs', workoutId: 'B' }]
  const renamed = releasePlanFor(own, 'A', 'Travel circuit', ['2026-12-21'])
  check('a renamed workout clears its day under the name its mark wrote there (3a)', JSON.stringify(renamed) === '[{"date":"2026-12-21","activity":"Hotel workout"}]', renamed)
  check('...a day another workout of the same name holds is left alone (3d)', releasePlanFor(own, 'A', 'Hotel workout', ['2026-12-24']).length === 0)
  check('...a day with no mark (another phone) falls back to its current name', JSON.stringify(releasePlanFor(own, 'A', 'Travel circuit', ['2026-12-28'])) === '[{"date":"2026-12-28","activity":"Travel circuit"}]')
  recordDesignerSwaps('r', own)
  forgetDesignerSwaps('r', ['2026-12-21', '2026-12-24'], 'A')
  check('forgetting by id drops only that workout\'s marks', JSON.stringify(readDesignerSwaps('r').map(m => m.workoutId)) === '["B"]', readDesignerSwaps('r'))
  const day = strip(readFileSync('src/components/exercise/OwnWorkoutDay.tsx', 'utf8'))
  check('Take off and Delete release by the workout\'s id, forgetting only what was put back', /releasePlanFor\(ds\.readDesignerSwaps\(profileId\), p\.id, p\.name, ahead\)/.test(day) && /results\[k\] === 'cleared'/.test(day) && /forgetDesignerSwaps\(profileId, plan\.filter[\s\S]{0,90}, p\.id\)/.test(day))
  check('Apply records each mark with the workout\'s id, and skips a day a same-named workout holds', /workoutId: payload\.id \}\)\)\)/.test(src) && /holder\?\.workoutId && holder\.workoutId !== payload\.id/.test(src))
  check('Undo forgets only the days it put back, by id', /if \(r === 'cleared'\) putBack\.push\(sw\.date\)/.test(src) && /forgetDesignerSwaps\(profile\.id, putBack, /.test(src))
  check('Apply reads a day\'s swap first and skips one of his (never written over), and says so', /readSwappedFor\(/.test(src) && /if \(on && on !== payload\.name\) \{ keptSwaps\.push\(dayName\); return false \}/.test(src) && /DESIGNER_WORDS\.repeatSwapKept\(keptSwaps\)/.test(src))
  check('a rolled-back Apply shows neither done nor Undo', /title = landedAll \?/.test(src) && /undoToken = landedAll \? row\.id/.test(src))
  check('the chat rechecks the marks when the plan\'s shape changes', /recheckDesignerSwaps\(id, activeSession\.date/.test(src) && /\}, \[planShape, profile\.id\]\)/.test(src))

  console.log('\n8c. "Every Tuesday" tied to his class is no repeat; "tomorrow" is one day (3c)')
  for (const said of ['I have Muay Thai every Tuesday, give me a home workout for Wednesday', "I've got football every Saturday so build me a circuit for Friday", 'I go to boxing every Monday and Thursday, build me a hotel workout', 'my class is every Tuesday, give me a circuit', 'build me a circuit for tomorrow, every Monday', 'every week tomorrow is my rest day, give me a circuit']) {
    check(`no repeat: "${said}"`, weekdaysSaid(said).length === 0 && !saysRecurring(said), weekdaysSaid(said))
  }
  check('a comma list of days survives the clause split: "every Mon, Wed & Fri, build me a circuit"', JSON.stringify(weekdaysSaid('every Mon, Wed & Fri, build me a circuit')) === '[1,3,5]', weekdaysSaid('every Mon, Wed & Fri, build me a circuit'))
  for (const [said, want] of [['give me a hotel workout every Tuesday and Thursday', [2, 4]], ['do this every Monday', [1]], ['a home workout every week on Mondays and Thursdays', [1, 4]]] as [string, number[]][]) {
    check(`a repeat of the workout itself: "${said}"`, JSON.stringify(weekdaysSaid(said)) === JSON.stringify(want), weekdaysSaid(said))
  }

  console.log('\n8d. The place\'s kit from the place words only (N6); Apply\'s named-by-him test is the card\'s (N7)')
  check('"barbell rows" in his list adds no barbell to his hotel room', kitSaid(placeWordsOnly("I'm in my hotel room, barbell rows and goblet squats")) === null && JSON.stringify(kitSaid("I'm in my hotel room, barbell rows and goblet squats")?.pieces) === '["barbell"]')
  check('...a kit word he says as kit stays ("I only have dumbbells, dumbbell press")', JSON.stringify(kitSaid(placeWordsOnly('I only have dumbbells, dumbbell press and rows'))?.pieces) === '["dumbbells"]')
  check('the chat\'s place check reads the place words only', /kitSaid\(placeWordsOnly\(said\)\)/.test(src))
  const older2 = base({ age: 62, training_experience: 'beginner' })
  const chose = offer([{ exercise: 'Push-Ups', sets: 3, reps: '10' }, { exercise: 'Barbell Squats', sets: 3, reps: '8' }], { namedByHim: n => itemsNamedByHim([{ exercise: n }], 'push-ups and barbell squats on Saturday') && n !== 'Barbell Squats' ? true : itemsNamedByHim([{ exercise: n }], 'push-ups please') })
  check('the card records the moves it held to the designer\'s stops (his words did not name them)', chose.ok && JSON.stringify(chose.payload.strictItems) === '["Barbell Squats"]', chose.ok ? chose.payload : chose)
  if (chose.ok) {
    check('...and Apply holds those to the same stops: an older beginner refused there', !!ownWorkoutStopAtApply(chose.payload, older2, [], TODAY))
    check('...while the move he named passes Apply as it passed the card', !ownWorkoutStopAtApply({ ...chose.payload, strictItems: [] }, older2, [], TODAY))
  } else { check('...and Apply holds those to the same stops: an older beginner refused there', false); check('...while the move he named passes Apply as it passed the card', false) }

  console.log('\n9. The low list')
  const notRead = base({ training_experience: 'intermediate', age: 63 }); (notRead as unknown as Record<symbol, boolean>)[LEVEL_NOT_READ] = true
  check('L1: a level not read is the beginner tier for the safer list (a 63-year-old gets no barbell lift)', !!designerStop(notRead, [], TODAY)(getExerciseEntry('Barbell Squats')!) && !designerStop(base({ age: 63 }), [], TODAY)(getExerciseEntry('Barbell Squats')!))
  const ghost = { ...getExerciseEntry('Push-Ups')!, name: 'Ghost Press' } as ExerciseEntry
  const unpriced = planOwnWorkoutOffer({ mode: 'plan', name: 'Mine', date: TODAY, items: [{ exercise: 'Ghost Press', sets: 3, reps: '8', weight_kg: 40 }], today: TODAY, dayName: d => d, resolve: n => (n === 'Ghost Press' ? ghost : resolve(n)), profile: base(), exclusions: [], newId: () => 'g' })
  check('L2: a weight it cannot price is said, never a whole-card refusal', unpriced.ok && unpriced.payload.items[0].kind === 'lift' && (unpriced.payload.items[0] as { weight: string }).weight === '' && unpriced.notes.some(n => /can't check 40 kg/.test(n)), unpriced)
  const re = repeatStillAllowed(['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'], { dueDate: null, planEndsBefore: '2027-01-04', pausedSince: '2026-12-28' })
  check('L3: dates re-read at Apply: a pause and the plan\'s end leave dates off, counted', JSON.stringify(re.dates) === '["2026-12-21"]' && re.leftOff.pause === 3 && re.leftOff.end === 0, re)
  check('L3: Apply asks again, and the plan end is from the snapped start', /repeatStillAllowed\(asCarded\.repeatDates, repeatLimits\(\)\)/.test(src) && /snapPlanStart\(raw, mesocycle\[0\]\?\.days\)/.test(src))
  const four = designForProfile({ profile: base(), exclusions: [], date: TODAY, planned: null, minutes: minutesSaid("I'm at home, 4 mins") ?? 45, kit: null, noGym: true, profileAllows: () => true, format: 'strength' })
  check('L4: "4 mins" is read as 4, designed as 5 and said', minutesSaid('4 mins') === 4 && four.minutes <= 5 && four.notes.some(n => /shortest I design, so this is 5, not 4/.test(n)), four.notes)
  const busy = kitSaid('dumbbells and the rack is taken')
  check('L5: busy is tied to its own piece', !!busy && busy.pieces.includes('dumbbells') && JSON.stringify(busy.busy) === '["rack"]', busy)

  console.log('\n10. A weekly design is full-body')
  const weekly = designWorkout({ planned: null, minutes: 45, level: 'intermediate', allows: kitAllowance(['dumbbells']), pieces: ['dumbbells'], kg: {}, format: 'strength', caution: false, stop: () => null })
  const pats = weekly.items.map(i => getExerciseEntry(i.exercise ?? '')?.movement_pattern ?? '')
  check('with no day\'s focus: a squat or hinge, a push, a pull and trunk work', pats.some(p => /knee_dominant|hip_hinge|single_leg/.test(p)) && pats.some(p => /push/.test(p)) && pats.some(p => /pull/.test(p)) && weekly.items.some(i => ['Plank', 'Dead Bug', 'Side Plank', 'Bird Dog', 'Pallof Press', 'Dumbbell Woodchop'].includes(i.exercise ?? '')), pats)
  check('the chat designs a weekly one with no day\'s focus, and says it is full-body', /wantsDesign && !repeat \? sessionForDate/.test(src) && /designed && repeat && designed\.format === 'strength' \? \[\{ severity: 'info' as const, text: DESIGNER_WORDS\.weeklyFullBody \}\]/.test(src))

  await done
  console.log(`\n${ran} checks ran.`)
  if (failures > 0) console.log(`${failures} FAILED.`)
  process.exit(failures > 0 ? 1 : 0)
}
void main()
