// THE DESIGNER'S ROUTING, AS A CORPUS (the lead's second review, 19 Dec 2026). Main reroutes only the session-kind tool,
// and only on no-gym words; the designer branch rerouted shorten, rebuild and train-today through readers that fired on
// ordinary gym talk ("I can't stay at the gym long", "the rack's taken", "I did circuit training yesterday"). THE
// PRINCIPLE: WHEN IN DOUBT, KEEP THE GYM TOOL. A wrongly kept gym tool is today's behaviour; a wrongly designed bodyweight
// workout throws away his plan and progression. So the routing is held to high precision here:
//   1. at least 50 gym-day messages (each also with no punctuation) reroute NONE of the four gym-session tools, on the
//      app's route (noGymWorkout) or the offer checkpoint's backstop (rule 'nogym'): any false reroute fails the gate.
//      SINCE H6 (19 Dec 2026, his ruling "B"): the app overrides the coach ONLY on awayFromGymToday; a design ask, kit
//      alone, a trip, "no equipment" or "tomorrow" is the COACH's call (its tool wording), so those are kept here too;
//   2. the plain away-from-gym-today statements reroute every gym tool; then the TUNING set (every message the rule was
//      ever adjusted against, all must hold) and a HELD-OUT set written by an agent that never saw this code, scored
//      once: precision and recall printed, ANY false override fails;
//   3. "today" wins: a plural weekday in passing is never a repeat, and a message naming today is for today;
//   4. a negation governs its own object ("no gym today got 10kg dumbbells at home" keeps the dumbbells);
//   5. a bench is kit only as a thing he has, and a coach's item naming kit needs that kit in his words;
//   6. his own list: the place's kit holds (N6), and a move the coach chose meets every designer stop (N7);
//   7. one hard stop for a workout of his own, screen and chat (N8), with a pregnant beginner's balance list hard;
//   8. a weekly "instead": his own swap kept, marks the plan moved under cleared, a rolled-back Apply not shown done (N9);
//   9. the low list: the level as known (L1), an unpriceable weight said (L2), dates re-read at Apply (L3), "4 mins"
//      said (L4), busy tied to its own piece (L5);
//  10. a weekly design is full-body (CSCS, the lead's);
//  11. H6, the lead's third review: swaps keyed by the workout's id (3a, 3d), a cleared swap said on Exercise (3b), a
//      repeat tied to his class and "tomorrow" (3c), an exercise's name is not kit (N6), Apply's "named by him" (N7).
// Run with: npm run test:designer-routing
import { readFileSync } from 'node:fs'
import { getExerciseEntry, type ExerciseEntry } from '../src/lib/exercise-db'
import { planOwnWorkoutOffer, ownWorkoutStopAtApply, type OwnWorkoutPayload } from '../src/lib/own-workout-offer'
import { ownWorkoutHardStop, designForProfile, kitAllowance, designWorkout, designerStop } from '../src/lib/workout-designer'
import { planStopsOn, newPlanLift } from '../src/lib/own-workout-plans'
import { staleDesignerSwaps, recheckDesignerSwaps, recordDesignerSwaps, readDesignerSwaps, swapsToRelease, forgetDesignerSwaps, readDesignerSwapNotice, designerSwapNoticeText } from '../src/lib/designer-swaps'
import { repeatStillAllowed } from '../src/lib/own-workout-repeat'
import { minutesSaid } from '../src/lib/offer-rules'
import { workoutWhen } from '../src/lib/workout-when'
import { LEVEL_NOT_READ } from '../src/lib/training-level'
import { INJURIES_NOT_READ } from '../src/lib/injuries-known'
import type { UserProfile } from '../src/lib/types'
import { noGymWorkout, offerWordsProblem, GYM_SESSION_TOOLS, designerWanted, weekdaysSaid, saysRecurring, kitSaid, saysKitOnly, formatSaid, saysNoGym, itemsNamedByHim, designAsked } from '../src/lib/offer-rules'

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
  // H6: the past beside a plain statement, and "instead of the gym session" with no statement of where he is.
  'there was no gym today, I went for a long walk instead',
  'do I lose much doing a run instead of the gym session',
]

/** The COACH decides these (H6): a shape, kit alone, a trip, no equipment, tomorrow. The app never overrides. */
const COACH_DECIDES: string[] = [
  'in a hotel, just a skipping rope',
  'give me a 5-station circuit, 30 mins',
  'build me a tabata',
  'I only have a kettlebell',
  "I've got Muay Thai on Tuesdays and Thursdays, can I have a 20-min home workout today?",
  "no gym this week, I'm travelling",
  "I'm travelling this week",
  "all I've got is a pair of 12kg dumbbells",
  'I only have resistance bands',
  'just a skipping rope and 15 minutes',
  'give me a 20 minute HIIT session',
  'can you build me a circuit with 6 stations',
  "let's do intervals on the bike today, 20 mins",
  'make me a 30 minute circuit',
  'design me a hotel room workout',
  'home workout, no equipment, 30 mins',
  'no equipment today, 20 minutes',
  "I'm stuck at home with the kids, 25 mins",
  'staying at a hotel tonight with no gym',
  'can I have a tabata today',
  'a short HIIT session please',
  'skipping the gym today, give me something at home',
  "Hey coach, I don't have time to go to the gym tomorrow morning. Can you give me a workout that I can do at home or in the hotel room?",
]

/** The plain statements the app overrides on: away from any gym today, nothing later. */
const MOVE: string[] = [
  "I'm at home today, only 30 mins",
  'no gym today, 10kg dumbbells at home',
  "can't make the gym today, using my bands",
  'in a hotel room tonight, 25 minutes',
  'training at home today',
  "can't get to the gym today",
  "I can't make it to the gym this morning, 40 mins",
  'working out at home today with my kettlebell',
  "Gym's closed for Christmas, give me something at home",
  'Home today, 30 mins',
  'Not going to the gym today',
  "I'm in a hotel room tonight, 20 mins",
  "I can't make it to the gym today. Can you give me a 30min home workout",
]

type Labelled = { said: string; label: 'override' | 'keep' }
const TUNING: Labelled[] = JSON.parse(readFileSync('scripts/fixtures/designer-routing-tuning.json', 'utf8'))
const HELD_OUT: Labelled[] = JSON.parse(readFileSync('scripts/fixtures/designer-routing-heldout.json', 'utf8'))
/** Precision and recall of a reader against a labelled set, with the false overrides and misses named. */
function score(set: readonly Labelled[], reads: (said: string) => boolean) {
  const falseOverrides = set.filter(m => m.label === 'keep' && reads(m.said)).map(m => m.said)
  const missed = set.filter(m => m.label === 'override' && !reads(m.said)).map(m => m.said)
  const tp = set.filter(m => m.label === 'override').length - missed.length
  return { falseOverrides, missed, precision: tp + falseOverrides.length === 0 ? 1 : tp / (tp + falseOverrides.length), recall: tp / Math.max(1, tp + missed.length) }
}

const noPunct = (s: string) => s.replace(/[,.;:!?]/g, '').replace(/\s+/g, ' ').trim()
const NOGYM_TOOLS = GYM_SESSION_TOOLS.filter(t => t !== 'propose_train_today')

/** Does any gym tool give way on these words: the route, or the checkpoint's 'nogym' backstop? */
function rerouted(said: string): string[] {
  const hits: string[] = []
  for (const tool of GYM_SESSION_TOOLS) if (noGymWorkout(tool, said, TODAY)) hits.push(`${tool}:route`)
  for (const tool of NOGYM_TOOLS) if (offerWordsProblem(tool, said, { hedged: false, today: TODAY })?.rule === 'nogym') hits.push(`${tool}:nogym`)
  return hits
}
/** Every gym tool gives way, on the route. */
function reroutesAll(said: string): boolean {
  return GYM_SESSION_TOOLS.every(tool => noGymWorkout(tool, said, TODAY) !== null)
}

async function main() {
  console.log('1. Gym-day messages keep the gym tool')
  const keep = [...new Set([...KEEP, ...KEEP.map(noPunct)])]
  const falseReroutes = keep.filter(s => rerouted(s).length > 0)
  for (const s of keep) check(`keeps the gym tool: "${s}"`, rerouted(s).length === 0, rerouted(s))
  check(`the corpus is at least 50 messages (${KEEP.length}), each with a no-punctuation twin`, KEEP.length >= 50 && keep.length > KEEP.length)

  const coach = [...new Set([...COACH_DECIDES, ...COACH_DECIDES.map(noPunct)])]
  for (const s of coach) check(`the coach decides, the app does not override: "${s}"`, rerouted(s).length === 0, rerouted(s))

  console.log('\n2. The plain away-from-gym-today statements reroute, on every gym tool')
  const move = [...new Set([...MOVE, ...MOVE.map(noPunct)])]
  const missed = move.filter(s => !reroutesAll(s))
  for (const s of move) check(`reroutes every gym tool: "${s}"`, reroutesAll(s))
  console.log(`\nFalse reroutes: ${falseReroutes.length} of ${keep.length}. Missed reroutes: ${missed.length} of ${move.length}.`)
  check('false reroutes: 0', falseReroutes.length === 0, falseReroutes)
  check('missed reroutes: 0', missed.length === 0, missed)
  // The route itself, read off every tool: the set counts a message as overridden when ANY gym tool gives way.
  const overrides = (said: string) => rerouted(said).length > 0
  const tune = score(TUNING, overrides)
  console.log(`Tuning set: ${TUNING.length} messages, precision ${tune.precision.toFixed(3)}, recall ${tune.recall.toFixed(3)}`)
  check('the tuning set: every message the rule was adjusted against holds (no false override, no miss)', TUNING.length >= 150 && tune.falseOverrides.length === 0 && tune.missed.length === 0, tune)
  const held = score(HELD_OUT, overrides)
  console.log(`HELD-OUT set (written by an agent that never saw this code; never tuned on): ${HELD_OUT.length} messages, precision ${held.precision.toFixed(3)}, recall ${held.recall.toFixed(3)}; missed ${held.missed.length}`)
  for (const m of held.missed) console.log(`  missed (the coach decides): "${m}"`)
  check('the held-out set: no false override', held.falseOverrides.length === 0, held.falseOverrides)
  const tuned = new Set(TUNING.map(m => m.said.toLowerCase()))
  check('the held-out set is at least 40 messages, both labels, and shares none with the tuning set', HELD_OUT.length >= 40 && HELD_OUT.some(m => m.label === 'override') && HELD_OUT.some(m => m.label === 'keep') && HELD_OUT.every(m => !tuned.has(m.said.toLowerCase())))
  // The scorer can fail: a reader that overrides everything has false overrides on both sets.
  check('the scorer counts a false override (a reader saying yes to everything)', score(TUNING, () => true).falseOverrides.length > 0 && score(HELD_OUT, () => true).falseOverrides.length > 0)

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
  await done.then(out => {
    check('the recheck clears only the stale mark and forgets it', JSON.stringify(out) === '["2026-12-24"]' && JSON.stringify(cleared) === '["2026-12-24"]' && readDesignerSwaps('p').length === 2, { out, cleared, left: readDesignerSwaps('p') })
  })
  check('Apply reads a day\'s swap first and skips one of his (never written over), and says so', /readSwappedFor\(/.test(src) && /if \(on && on !== payload\.name\) \{ keptSwaps\.push\(dayName\); return false \}/.test(src) && /DESIGNER_WORDS\.repeatSwapKept\(keptSwaps\)/.test(src))
  check('a rolled-back Apply shows neither done nor Undo', /title = landedAll \?/.test(src) && /undoToken = landedAll \? row\.id/.test(src))
  check('the chat rechecks the marks when the plan\'s shape changes', /recheckDesignerSwaps\(id, activeSession\.date/.test(src) && /\}, \[planShape, profile\.id\]\)/.test(src))

  console.log('\n11. H6: swaps by id, the notice, his class, an exercise name, Apply\'s named-by-him test')
  {
    const m3 = [
      { date: '2026-12-22', activity: 'Old name', focus: 'Push', workoutId: 'w1' },
      { date: '2026-12-23', activity: 'Home', focus: 'Legs', workoutId: 'w2' },
      { date: '2026-12-24', activity: 'Home', focus: 'Pull' },
    ]
    check('3a: a renamed workout releases its day under the name written there', JSON.stringify(swapsToRelease(m3, 'w1', 'New name', ['2026-12-22'])) === JSON.stringify([{ date: '2026-12-22', activity: 'Old name' }]))
    check('3d: a same-named workout never releases another\'s day', swapsToRelease(m3, 'w3', 'Home', ['2026-12-23']).length === 0)
    check('...an old mark with no id is released only under its own name; no mark falls back to the name', swapsToRelease(m3, 'w3', 'Home', ['2026-12-24']).length === 1 && swapsToRelease(m3, 'w3', 'Other', ['2026-12-24']).length === 0 && JSON.stringify(swapsToRelease(m3, 'w3', 'Home', ['2026-12-29'])) === JSON.stringify([{ date: '2026-12-29', activity: 'Home' }]))
    store.clear()
    recordDesignerSwaps('q', m3)
    forgetDesignerSwaps('q', ['2026-12-23'], 'w9')
    check('forgetting by id leaves another workout\'s mark on that date', readDesignerSwaps('q').some(m => m.date === '2026-12-23'))
    const rq = await recheckDesignerSwaps('q', TODAY, () => 'Changed', async d => d === '2026-12-22' ? 'cleared' : d === '2026-12-23' ? 'not-ours' : 'failed')
    const left = readDesignerSwaps('q').map(m => m.date).sort()
    check('3a: the recheck forgets only a CLEARED mark ("not-ours" and "failed" are kept)', JSON.stringify(rq) === '["2026-12-22"]' && JSON.stringify(left) === '["2026-12-23","2026-12-24"]', { rq, left })
    const notice = readDesignerSwapNotice('q')
    check('3b: a cleared day leaves Exercise a notice naming the day and the workout', !!notice && JSON.stringify(notice.dates) === '["2026-12-22"]' && /Tuesday has its plan session back\. Old name is still on that day as a workout of your own\./.test(designerSwapNoticeText(notice, () => 'Tuesday')), notice)
    store.clear()
    recordDesignerSwaps('q', m3)
    let quiet = false
    try { await recheckDesignerSwaps('q', TODAY, () => 'Changed', async () => 'failed'); quiet = readDesignerSwapNotice('q') === null } catch { quiet = false }
    check('...and no notice when nothing was cleared (every clear failed)', quiet)
    const ex = strip(readFileSync('src/components/exercise/ExerciseTab.tsx', 'utf8'))
    check('3b: Exercise draws the notice', /<DesignerSwapNotice profileId=\{profileId\}/.test(ex))
    check('3a: Apply keeps the workout\'s id on each mark; Undo forgets only cleared days, by that id', /workoutId: payload\.id \}\)\)\)/.test(src) && /if \(r === 'cleared'\) clearedDates\.push\(sw\.date\)/.test(src) && /forgetDesignerSwaps\(profile\.id, clearedDates, \(row\.payload as unknown as OwnWorkoutPayload\)\.id\)/.test(src))
    const od = strip(readFileSync('src/components/exercise/OwnWorkoutDay.tsx', 'utf8'))
    check('3a/3d: Take off and Delete release by the workout\'s id, and forget only cleared days', /swapsToRelease\(ds\.readDesignerSwaps\(profileId\), p\.id, p\.name, ahead\)/.test(od) && /results\[k\] === 'cleared'/.test(od))
    check('3c: his class every Tuesday is no repeat; "set me up a circuit every Tuesday" is', weekdaysSaid('I have boxing every Tuesday, give me a home workout').length === 0 && !saysRecurring('I play football weekly, can you design a 20 min circuit') && JSON.stringify(weekdaysSaid('set me up a circuit every Tuesday and Thursday')) === '[2,4]' && saysRecurring('a 20 min circuit, weekly') && JSON.stringify(weekdaysSaid('give me a 20 min run workout every Tuesday')) === '[2]')
    check('3c: "tomorrow" is one day, like "today"', weekdaysSaid('give me a home workout tomorrow, every Tuesday').length === 0 && !saysRecurring('tomorrow, weekly'))
    check('N6: an exercise\'s name is not kit ("barbell rows", "kettlebell swings", "dumbbell bench press")', kitSaid("I'm at home today, give me barbell rows, push-ups and squats") === null && kitSaid('dumbbell bench press and kettlebell swings please') === null && JSON.stringify(kitSaid('i have a kettlebell, do kettlebell swings')?.pieces) === '["kettlebell"]')
    const coachPick = offer([{ exercise: 'Barbell Squats', sets: 3, reps: '8' }, { exercise: 'Push-Ups' }], { profile: base(), namedByHim: n => itemsNamedByHim([{ exercise: n }], 'push-ups and something for legs') })
    check('N7: the card names the moves his words did not', coachPick.ok && JSON.stringify((coachPick.payload as OwnWorkoutPayload).notHis) === '["Barbell Squats"]', coachPick)
    if (coachPick.ok) {
      const p = coachPick.payload as OwnWorkoutPayload
      check('N7: at Apply, a move he did not name meets the designer\'s stops (a 62-year-old beginner by then)', !!ownWorkoutStopAtApply(p, older, [], TODAY) && !ownWorkoutStopAtApply({ ...p, notHis: [] }, older, [], TODAY))
    } else check('N7: at Apply, a move he did not name meets the designer\'s stops (a 62-year-old beginner by then)', false)
  }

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
