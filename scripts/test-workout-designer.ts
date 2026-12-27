// ANY WORKOUT FROM THE CHAT (his request 18 Dec 2026; docs/plans/workout-designer.md), and the lead's review of the merged
// home-workout fix (job A). Holds:
//   1. his words are read both ways: no gym (the five over-matches the review found), the kit he names, the shape, the
//      weekdays, and whether a coach's list is his own;
//   2. the route: home, kit and circuit words leave EVERY gym-session tool (kind, shorten, rebuild, train today) for the
//      designer; "short on time" alone stays on the shorten;
//   3. the hard stops, with real stops: the health caution (RPE 7, no max-effort finisher), an injury the app cannot place
//      or a list not read (no impact), from 65 no jump with a landing, pregnancy, and the level as the app KNOWS it;
//   4. the minutes are a ceiling at every length 5-60, recomputed here from the items, and under 15 is designed to his
//      minutes with at least a 3-minute warm-up;
//   5. the kit he names is a hard filter, and a weight he names is never exceeded;
//   6. a circuit: no two stations in a row on the same area, every machine he named is a station (or said to be left out),
//      the timing defaults, and the card's clock is the round timer's;
//   7. recurrence: weekdays only, eight weeks, a trained day skipped, each date written out;
//   8. the catalogue: an air bike with its shoulder stop, a steady treadmill, neither in the generator's pool;
//   9. the chat and the coach are wired to all of it.
// His six examples on a real screen are verify:workout-designer. Run with: npm run test:workout-designer
import { readFileSync } from 'node:fs'
import { saysNoGym, kitSaid, formatSaid, weekdaysSaid, designerWanted, designAsked, designOf, itemsNamedByHim, noGymWorkout, minutesSaid, saysRecurring, GYM_SESSION_TOOLS, type KitPiece } from '../src/lib/offer-rules'
import { DESIGNER_WORDS } from '../src/lib/designer-words'
import { circuitRoundConfig } from '../src/lib/circuit-score'
import { estimateSlotsSeconds } from '../src/lib/session-duration'
import { beginnerSafeguardExclusion } from '../src/lib/older-beginner'
import { PREGNANCY_LATE_EXCLUDED, pregnancyExclusion } from '../src/lib/pregnancy-rules'
import { planOwnWorkoutOffer, ownWorkoutStopAtApply, applyOwnWorkout, undoOwnWorkout, type OwnWorkoutPayload } from '../src/lib/own-workout-offer'
import { ownPlans, setPlanOnDate } from '../src/lib/own-workout-plans'
import { setSupabaseClient } from '../src/lib/supabase'
import { addDays } from '../src/lib/session-move'
import { routeNoGym } from '../supabase/functions/chat-gemini/home-route'
import { designWorkout, designForProfile, designerStop, kitAllowance, kitFits, arrangeStations, circuitSafe, circuitMinutes, type DesignInput, type DesignedWorkout } from '../src/lib/workout-designer'
import { repeatDates, weekdayList } from '../src/lib/own-workout-repeat'
import { getExerciseEntry, EXERCISE_DATABASE, DESIGNER_STATIONS } from '../src/lib/exercise-db'
import { HEALTH_NOT_READ } from '../src/lib/health-conditions'
import { INJURIES_NOT_READ } from '../src/lib/injuries-known'
import { LEVEL_NOT_READ } from '../src/lib/training-level'
import { PREGNANCY_IMPACT } from '../src/lib/pregnancy-rules'

setSupabaseClient({ from: () => ({ upsert: () => Promise.resolve({ error: null }) }) } as never)
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) }, removeItem: k => { store.delete(k) },
  clear: () => store.clear(), key: () => null, length: 0,
} as Storage
import type { UserProfile } from '../src/lib/types'
import { noteGpHold } from '../src/lib/gp-hold-now'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail).slice(0, 400)})` : ''}`) }
}
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const TODAY = '2026-12-18'
const LEVELS = ['beginner', 'novice', 'intermediate', 'advanced'] as const
const base = (over: Partial<UserProfile> = {}): UserProfile => ({ id: 'p', training_experience: 'intermediate', injuries: [], health_conditions: [], age: 35, equipment_access: 'full_gym', ...over } as unknown as UserProfile)
const names = (w: DesignedWorkout) => w.items.map(i => i.exercise ?? i.cardio ?? '')
const IMPACT = new Set([...PREGNANCY_IMPACT])

/**
 * The design's time, recomputed from its items ON THE APP'S OWN CLOCK (never read off its own number, and never the
 * designer's arithmetic: session-duration.ts prices a set, the rest is the one printed on the item, a per-side set is both
 * sides, a barbell main lift is built up to in two sets, a timed finisher is its rounds on and off).
 */
function priced(w: DesignedWorkout): number {
  const warm = w.items[0]?.minutes ?? 0
  if (w.circuit) return circuitMinutes(warm, w.circuit)
  const lifts = w.items.filter(i => i.exercise)
  let sec = warm * 60
  for (const i of lifts) {
    const e = getExerciseEntry(i.exercise!)
    const r = String(i.reps ?? '')
    if (/^\d+s$/.test(r) && e?.mechanics_tier === 'cardio') { sec += (i.sets ?? 0) * (Number(r.slice(0, -1)) + (i.rest_seconds ?? 0)); continue }
    const reps = /each side$/.test(r) ? r.replace(/\s*each side$/, '').replace(/\d+/g, n => String(2 * Number(n))) : r
    sec += estimateSlotsSeconds([{ entry: e, sets: i.sets ?? 0, reps, restSeconds: i.rest_seconds ?? 0 }])
    if (i === lifts[0] && e?.equipment.includes('barbell')) sec += 150
  }
  return sec / 60
}

function main() {
  console.log('1. His words, both ways')
  for (const [said, want] of [
    ['working from home today, can I train later?', false], ["I'm working from home, any tips?", false],
    // "at home" attached to a thing is not where he is (the lead's second review, 19 Dec 2026: when in doubt, the gym tool).
    ['at home I have a barbell and rack', false], ['10kg dumbbells and bands at home', false], ['no gym today, 10kg dumbbells and bands at home', true],
    ["I'm in a hotel that has a gym", false], ['staying at a hotel with a gym this week', false], ["the hotel's gym is decent", false],
    ["I've been travelling, back at the gym today", false], ['I was travelling all week, back in the gym now', false],
    ["no weights but I've got a skipping rope", true], ["I'm travelling this week", true],
    ['back at the gym today after a week in a hotel', false], ['I was travelling last week, what should I do today?', false], ['in a hotel room tonight', true],
    ["I can't make it to the gym today", true], ['working from home so give me a home workout', true],
  ] as [string, boolean][]) check(`"${said}" ${want ? 'says' : 'does not say'} no gym`, saysNoGym(said) === want)
  const kits: [string, KitPiece[], Record<string, number>, boolean][] = [
    ['at home I have a barbell and rack', ['barbell', 'rack'], {}, false],
    ['10kg dumbbells and bands at home', ['dumbbells', 'bands'], { dumbbells: 10 }, false],
    ["no weights but I've got a skipping rope", ['rope'], {}, true],
    ['a circuit with the elliptical, assault bike, treadmill and kettlebells', ['kettlebell', 'elliptical', 'assault_bike', 'treadmill'], {}, false],
    ['I have a 16kg kettlebell and a rower', ['kettlebell', 'rower'], { kettlebell: 16 }, false],
    ["I don't have dumbbells, just bands", ['bands'], {}, false],
    ['give me a short session', [], {}, false],
  ]
  for (const [said, pieces, kg, none] of kits) {
    const k = kitSaid(said)
    const ok = pieces.length === 0 && !none ? k === null : !!k && JSON.stringify([...k.pieces].sort()) === JSON.stringify([...pieces].sort()) && JSON.stringify(k.kg) === JSON.stringify(kg) && k.none === none
    check(`"${said}": kit ${pieces.join(', ') || 'none named'}${Object.keys(kg).length ? `, ${JSON.stringify(kg)}` : ''}`, ok, k)
  }
  const f = formatSaid('give me a 30 minute circuit with 5 stations, 3 rounds, 45s on 15s off')
  check('the shape he said: circuit, 5 stations, 3 rounds, 45 on, 15 off', f.format === 'circuit' && f.stations === 5 && f.rounds === 3 && f.work === 45 && f.rest === 15, f)
  check('"20 minutes of intervals" is intervals', formatSaid('20 minutes of intervals').format === 'intervals')
  check('no shape said: none', formatSaid('give me a short session').format === null)
  check('"every Monday and Thursday" is Monday and Thursday', JSON.stringify(weekdaysSaid('set it up every Monday and Thursday')) === '[1,4]')
  check('"every Tuesday" is Tuesday, and a plural in passing ("on Tuesdays") is no repeat', JSON.stringify(weekdaysSaid('can I do this every Tuesday')) === '[2]' && weekdaysSaid('can I do this on Tuesdays').length === 0)
  check('one day named, not every week: none', weekdaysSaid('do it on Monday').length === 0)
  check('a list he named is his (a kit word the coach adds is not: "Barbell Rows" is not his "rows")', itemsNamedByHim([{ exercise: 'Bench Press' }, { exercise: 'Squats' }, { exercise: 'Rows' }], 'set me up bench, squats and rows for Saturday') && !itemsNamedByHim([{ exercise: 'Bench Press' }, { exercise: 'Squats' }, { exercise: 'Barbell Rows' }], 'set me up bench, squats and rows for Saturday'))
  check("the model's own list for his circuit is not his", !itemsNamedByHim([{ exercise: 'Burpees' }, { exercise: 'Goblet Squat' }], 'give me a 30 minute circuit with 5 stations'))

  console.log('\n2. The route, every gym-session tool')
  // H7 (19 Dec 2026, the lead's decision): the app moves only the kind card, as on main; shorten, rebuild and train today
  // follow the coach's choice for every message (test:designer-routing holds the corpus).
  check('the gym-session tool the app moves is the kind card only (H7)', JSON.stringify(GYM_SESSION_TOOLS) === '["propose_session_kind_today"]', GYM_SESSION_TOOLS)
  const shortenAtHome = routeNoGym([{ functionCall: { name: 'propose_session_shorten', args: { minutes: 30 } } }], "I'm at home today, only got 30 mins", TODAY)
  const call = shortenAtHome.parts[0]?.functionCall
  check('"I\'m at home today, only got 30 mins" on the shorten stays a shorten (H7: the coach decides)', call?.name === 'propose_session_shorten' && shortenAtHome.rerouted === null, shortenAtHome)
  check('...the same words on the kind card become the designed workout, 30 minutes', routeNoGym([{ functionCall: { name: 'propose_session_kind_today', args: {} } }], "I'm at home today, only got 30 mins", TODAY).parts[0]?.functionCall?.args?.minutes === 30)
  check(`propose_session_kind_today on "no gym today, 10kg dumbbells and bands at home" becomes a 'designed' workout`, noGymWorkout('propose_session_kind_today', 'no gym today, 10kg dumbbells and bands at home', TODAY)?.args.design === 'designed')
  for (const tool of ['propose_session_rebuild', 'propose_train_today']) {
    check(`${tool} on "no gym today, 10kg dumbbells and bands at home" stays where the coach put it (H7)`, noGymWorkout(tool, 'no gym today, 10kg dumbbells and bands at home', TODAY) === null)
  }
  check('kit alone, no place: "I\'ve only got 10kg dumbbells and bands today" stays where the coach put it (H6: the coach decides)', noGymWorkout('propose_session_shorten', "I've only got 10kg dumbbells and bands today", TODAY) === null)
  check('"short on time today, give me a short session" stays on the shorten', noGymWorkout('propose_session_shorten', 'short on time today, give me a short session', TODAY) === null && !designerWanted('short on time today, give me a short session'))
  check('"a short HIIT session" asks for the designer', designerWanted('a short HIIT session please'))
  check('"working from home" on the shorten stays on the shorten', noGymWorkout('propose_session_shorten', "I'm working from home, can we keep it to 40 minutes", TODAY) === null)
  check('no kit and no shape is the no-kit design; a rope, or a circuit, is designed', designOf('home, no weights') === 'no_kit' && designOf("no weights but I've got a skipping rope") === 'designed' && designOf('a 30 minute circuit') === 'designed')

  console.log('\n3. The hard stops, with real stops')
  const design = (profile: UserProfile, said: string, minutes: number, over: Partial<Parameters<typeof designForProfile>[0]> = {}) => {
    const sh = formatSaid(said)
    return designForProfile({ profile, exclusions: [], date: TODAY, planned: null, minutes, kit: kitSaid(said), noGym: saysNoGym(said), profileAllows: () => true, format: sh.format ?? 'strength', stations: sh.stations, rounds: sh.rounds, ...over })
  }
  const SAYS = ['home workout, no weights', "hotel with a skipping rope", 'a 30 minute circuit with 5 stations', '10kg dumbbells and bands', 'circuit with the elliptical, assault bike, treadmill and kettlebells', '20 minutes of intervals']
  const health = base({ health_conditions: ['high_blood_pressure'] } as Partial<UserProfile>)
  const notRead = base(); (notRead as unknown as Record<symbol, boolean>)[HEALTH_NOT_READ] = true
  for (const [who, p] of [['a condition ticked', health], ['a health list not read', notRead]] as [string, UserProfile][]) {
    const out = SAYS.map(s => design(p, s, 40))
    check(`${who}: every design says RPE 7`, out.every(w => w.notes.some(n => /RPE 7/.test(n))), out.map(w => w.notes))
    check(`${who}: no max-effort finisher in a strength design`, out.filter(w => w.format === 'strength').every(w => !w.items.some(i => /^\d+s$/.test(String(i.reps ?? '')) && getExerciseEntry(i.exercise ?? '')?.mechanics_tier === 'cardio')), out.map(names))
    check(`${who}: a circuit is 30 on, 30 off`, out.filter(w => w.format === 'circuit').every(w => w.circuit?.workSeconds === 30 && w.circuit.restSeconds === 30))
  }
  const fit = design(base(), 'a 30 minute circuit with 5 stations', 30)
  check('no caution: a circuit is 40 on, 20 off at intermediate, with no RPE cap', fit.circuit?.workSeconds === 40 && fit.circuit.restSeconds === 20 && !fit.notes.some(n => /RPE 7/.test(n)), fit.circuit)
  const older = base({ age: 68 })
  const olderAll = SAYS.flatMap(s => names(design(older, s, 40)))
  check('68: no burpees, box or broad jumps, plyo push-ups or bounds in any design', !olderAll.some(n => ['Burpees', 'Box Jumps', 'Broad Jumps', 'Plyo Push-Ups', 'Skater Bounds'].includes(n)), olderAll)
  check('...and the stop is the designer\'s own, not only a list the designs happen to avoid', !!designerStop(older, [], TODAY)(getExerciseEntry('Burpees')!) && designerStop(base(), [], TODAY)(getExerciseEntry('Burpees')!) === null)
  const other = base({ injuries: ['my left calf, from football'] } as Partial<UserProfile>)
  const injNotRead = base(); (injNotRead as unknown as Record<symbol, boolean>)[INJURIES_NOT_READ] = true
  for (const [who, p] of [['an injury it cannot place ("Other")', other], ['an injuries list not read', injNotRead]] as [string, UserProfile][]) {
    const all = SAYS.flatMap(s => names(design(p, s, 40)))
    check(`${who}: no jumping move in any design (the rope becomes a low-impact station)`, !all.some(n => IMPACT.has(n)), all)
    check(`${who}: the stop names why`, /can't place/.test(designerStop(p, [], TODAY)(getExerciseEntry('Jump Rope')!) ?? ''))
  }
  const pregnant = base({ health_conditions: ['pregnancy'] } as Partial<UserProfile>)
  const pAll = SAYS.flatMap(s => names(design(pregnant, s, 40)))
  check('pregnant: no jumping move, the rope included', !pAll.some(n => IMPACT.has(n)), pAll)
  const knee = base({ injuries: ['knees'] } as Partial<UserProfile>)
  const kneeAll = SAYS.flatMap(s => names(design(knee, s, 40)))
  check('a sore knee: no move it contraindicates (the sprint treadmill becomes the steady one)', !kneeAll.some(n => (getExerciseEntry(n)?.contraindicated_joints ?? []).includes('knee')) && kneeAll.includes('Treadmill (Steady)'), kneeAll)
  const shoulder = design(base({ injuries: ['shoulders'] } as Partial<UserProfile>), 'circuit with the elliptical, assault bike, treadmill and kettlebells', 35)
  check('a sore shoulder: the air bike is left out and the card says why', !names(shoulder).includes('Assault Bike') && shoulder.notes.some(n => /^Assault Bike is left out: .*shoulder/.test(n)), shoulder.notes)
  check('his never-again list holds', !names(design(base(), 'home workout, no weights', 40, { exclusions: ['Push-Ups'] })).includes('Push-Ups'))
  const levelNotRead = base({ training_experience: 'novice' }); (levelNotRead as unknown as Record<symbol, boolean>)[LEVEL_NOT_READ] = true
  const lnr = design(levelNotRead, 'a 30 minute circuit with 5 stations', 30)
  check('a level not read is the beginner tier (30 on, 30 off), never the novice it was filled with', lnr.circuit?.workSeconds === 30 && lnr.circuit.restSeconds === 30, lnr.circuit)
  const begBar = designWorkout({ planned: { focus: 'Pull', exercises: ['Pull-Ups', 'Barbell Rows'] }, minutes: 40, level: 'beginner', allows: kitAllowance(['pullup_bar']), pieces: ['pullup_bar'], kg: {}, format: 'strength', caution: false, stop: () => null })
  const intBar = designWorkout({ planned: { focus: 'Pull', exercises: ['Pull-Ups', 'Barbell Rows'] }, minutes: 40, level: 'intermediate', allows: kitAllowance(['pullup_bar']), pieces: ['pullup_bar'], kg: {}, format: 'strength', caution: false, stop: () => null })
  check('a beginner with a pull-up bar on a pull day gets a row, never pull-ups; an intermediate gets pull-ups', !names(begBar).includes('Pull-Ups') && names(intBar).includes('Pull-Ups'), { b: names(begBar), i: names(intBar) })
  const begGym = SAYS.flatMap(s => names(design(base({ training_experience: 'beginner' }), s, 40)))
  check('a beginner gets no move that asks for more experience', !begGym.some(n => { const m = getExerciseEntry(n)?.capability_requirement?.minExperience; return !!m && m !== 'beginner' }), begGym)

  console.log('\n4. The minutes are a ceiling, 5-60')
  const over: unknown[] = []
  let cases = 0
  const shortWarm: unknown[] = []
  for (const lvl of LEVELS) for (const said of SAYS) for (let m = 5; m <= 60; m++) {
    const w = design(base({ training_experience: lvl }), said, m)
    cases++
    const real = priced(w)
    if (real > m + 1e-9 || w.minutes > m) over.push({ lvl, said, m, real, said_min: w.minutes })
    if (m < 15 && ((w.items[0]?.minutes ?? 0) < 3 || !w.items[0]?.cardio)) shortWarm.push({ m, said, first: w.items[0] })
  }
  check(`every level, example and length 5-60 (${cases} designs): at or under his minutes, priced from the items`, over.length === 0, over.slice(0, 5))
  check('under 15 minutes: never rounded up, and a warm-up of at least 3 minutes first', shortWarm.length === 0, shortWarm.slice(0, 3))
  const ten = design(base(), "I'm at home, 10 minutes", 10)
  check('10 minutes at home: 3 warm-up, a short block, about 9-10 minutes, said on the card', ten.minutes <= 10 && ten.minutes >= 7 && (ten.items[0]?.minutes ?? 0) === 3 && ten.notes.some(n => /quick warm-up/.test(n)), ten)
  const five = design(base(), 'home, 5 minutes', 5)
  check('5 minutes: the warm-up and one short block, 5 or under', five.minutes <= 5 && five.items.length >= 3, five)

  console.log('\n5. The kit he names is a hard filter')
  const KITS: KitPiece[][] = [[], ['rope'], ['bands'], ['dumbbells'], ['dumbbells', 'bands'], ['kettlebell'], ['barbell', 'rack', 'bench'], ['kettlebell', 'elliptical', 'assault_bike', 'treadmill'], ['rower', 'bike']]
  const outside: unknown[] = []
  for (const pieces of KITS) for (const format of ['strength', 'circuit', 'intervals'] as const) for (const lvl of LEVELS) for (const m of [12, 20, 30, 45, 60]) {
    const allows = kitAllowance(pieces)
    const w = designWorkout({ planned: null, minutes: m, level: lvl, allows, pieces, kg: {}, format, caution: false, stop: () => null })
    for (const n of names(w).slice(1)) { const e = getExerciseEntry(n); if (!e || !kitFits(e, allows)) outside.push({ pieces, format, lvl, m, n }) }
  }
  check('every move in every design fits the kit he named (or needs none)', outside.length === 0, outside.slice(0, 5))
  const ten10 = design(base(), 'I only have 10kg dumbbells and bands', 40)
  const loaded = ten10.items.filter(i => i.weight_kg != null)
  check('10 kg dumbbells: every weighted move is printed at 10 kg, never more', loaded.length >= 2 && loaded.every(i => i.weight_kg === 10), ten10.items)
  check('...the reps carry the progression, and the card says so', loaded.every(i => /^10-15/.test(String(i.reps))) && ten10.notes.some(n => /weights are fixed, so add a rep or two/.test(n)), ten10.notes)
  const capped = designWorkout({ planned: null, minutes: 40, level: 'intermediate', allows: kitAllowance(['dumbbells']), pieces: ['dumbbells'], kg: { dumbbells: 30 }, format: 'strength', caution: false, stop: () => null, ceilingKg: n => (n === 'Goblet Squats' ? 20 : null) })
  check('a stated weight over the plan\'s ceiling for a lift passes that lift over', !names(capped).includes('Goblet Squats'), names(capped))
  const pullDay = designWorkout({ planned: { focus: 'Upper Pull & Core', exercises: ['Pull-Ups', 'Barbell Rows', 'Face Pull', 'Plank'] }, minutes: 40, level: 'intermediate', allows: kitAllowance(['dumbbells', 'bands']), pieces: ['dumbbells', 'bands'], kg: { dumbbells: 10 }, format: 'strength', caution: false, stop: () => null })
  const groupsOf = names(pullDay).slice(1).map(n => getExerciseEntry(n)!.substitution_group)
  check('a pull day with 10 kg dumbbells and bands: the dumbbells are used, and no movement twice (a band pulldown and its kneeling twin)', names(pullDay).includes('Bent-Over Dumbbell Row') && new Set(groupsOf).size === groupsOf.length, names(pullDay))
  const rope = design(base(), "I'm in a hotel, no weights but I've got a skipping rope", 30)
  check('hotel and a rope: the rope is in it, nothing else needs kit', names(rope).includes('Jump Rope') && names(rope).slice(1).every(n => getExerciseEntry(n)!.equipment.every(q => q === 'bodyweight' || q === 'jump rope')), names(rope))
  check('barbell and rack at home: the barbell is used (his kit kept, never a bodyweight-only design)', names(design(base(), 'at home I have a barbell and rack, 45 minutes', 45)).some(n => /Barbell/.test(n)))
  check('a circuit at home with no kit named: every station bodyweight, never the gym profile\'s kit', names(design(base(), "I'm at home, give me a 30 minute circuit", 30)).slice(1).every(n => getExerciseEntry(n)!.equipment.every(q => q === 'bodyweight')))
  check('no gym and no kit named: bodyweight only, never the gym profile\'s kit', names(design(base(), "I'm at home today", 30)).slice(1).every(n => getExerciseEntry(n)!.equipment.every(q => q === 'bodyweight')))

  console.log('\n6. A circuit')
  const areaOf = (n: string) => { const e = getExerciseEntry(n)!; return e.mechanics_tier === 'cardio' ? 'cardio' : /core|anti/.test(e.movement_pattern) || ['Plank', 'Dead Bug', 'Side Plank', 'Bird Dog', 'Pallof Press', 'Dumbbell Woodchop'].includes(n) ? 'core' : /knee|hip|single_leg|quad|hamstring|glute|calf/.test(e.movement_pattern) ? 'lower' : 'upper' }
  const adj: unknown[] = []
  const missing: unknown[] = []
  for (const pieces of KITS) for (const lvl of LEVELS) for (const st of [null, 4, 5, 6]) for (const m of [20, 30, 45]) {
    const w = designWorkout({ planned: null, minutes: m, level: lvl, allows: kitAllowance(pieces), pieces, kg: {}, format: 'circuit', stations: st, caution: false, stop: () => null })
    const s = w.circuit!.stations
    // Possible only when no one area holds more than half the stations (rounded up): three machines in four cannot split.
    const most = Math.max(...['lower', 'upper', 'cardio', 'core'].map(a => s.filter(n => areaOf(n) === a).length))
    if (most <= Math.ceil(s.length / 2)) for (let k = 1; k < s.length; k++) if (areaOf(s[k]) === areaOf(s[k - 1])) adj.push({ pieces, st, m, s })
    const machines = pieces.filter(p => ['elliptical', 'assault_bike', 'treadmill', 'rower', 'bike'].includes(p))
    if (machines.length > 0 && s.length >= machines.length && s.filter(n => getExerciseEntry(n)!.mechanics_tier === 'cardio').length < Math.min(machines.length, s.length)) missing.push({ pieces, st, s })
  }
  check('no two stations in a row load the same area, wherever a split is possible', adj.length === 0, adj.slice(0, 3))
  check('every machine he named is a station', missing.length === 0, missing.slice(0, 3))
  const e = design(base(), 'a circuit with the elliptical, assault bike, treadmill and kettlebells, 35 mins', 35)
  check('a treadmill in a circuit is the steady one (no stepping off a sprinting belt); in intervals it can be the sprint', e.circuit!.stations.includes('Treadmill (Steady)') && designWorkout({ planned: null, minutes: 25, level: 'intermediate', allows: kitAllowance(['treadmill']), pieces: ['treadmill'], kg: {}, format: 'intervals', caution: false, stop: () => null }).circuit!.stations.includes('Treadmill Intervals'), e.circuit)
  check('his elliptical, assault bike, treadmill and kettlebell circuit holds all three machines and kettlebell work', ['Elliptical', 'Assault Bike'].every(n => e.circuit!.stations.includes(n)) && e.circuit!.stations.some(n => /Treadmill/.test(n)) && e.circuit!.stations.some(n => getExerciseEntry(n)!.equipment.includes('kettlebell')), e.circuit)
  const c5 = design(base(), 'a 30 minute circuit with 5 stations', 30)
  check('his 30-minute circuit with 5 stations: 5 stations, as many rounds as fit, never a barbell or a pull-up to the clock', c5.circuit!.stations.length === 5 && c5.minutes <= 30 && c5.circuit!.rounds >= 3 && c5.circuit!.stations.every(n => circuitSafe(getExerciseEntry(n)!)), c5.circuit)
  check('...the barbell lift is not circuit-safe; a band pulldown is', !circuitSafe(getExerciseEntry('Barbell Squats')!) && !circuitSafe(getExerciseEntry('Pull-Ups')!) && circuitSafe(getExerciseEntry('Band Lat Pulldown')!))
  check('a beginner\'s circuit is 30 on, 30 off', design(base({ training_experience: 'beginner' }), 'a 30 minute circuit', 30).circuit?.workSeconds === 30)
  const asked = design(base(), 'a 20 minute circuit with 5 stations, 8 rounds', 20)
  check('rounds he asked for that do not fit his minutes: the minutes win, and the card says how many fit', asked.minutes <= 20 && asked.circuit!.rounds < 8 && asked.notes.some(n => /rounds? fits? your 20 minutes/.test(n)), { c: asked.circuit, n: asked.notes })
  check('the card\'s clock is the round timer\'s: no rest between rounds is promised', fit.circuit!.roundRestSeconds === 0 && !fit.notes.some(n => /between rounds/.test(n)))
  check('arranging keeps every station and splits a pair', JSON.stringify(arrangeStations([{ area: 'cardio' as const, n: 1 }, { area: 'cardio' as const, n: 2 }, { area: 'lower' as const, n: 3 }]).map(x => x.area)) === '["cardio","lower","cardio"]')

  console.log('\n7. Every week')
  const r = repeatDates({ weekdays: [1, 4], from: TODAY, trained: d => d === '2026-12-21' })
  const wd = (d: string) => new Date(`${d}T12:00:00`).getDay()
  check('Monday and Thursday, eight weeks: only those days, from today, written out', r.dates.every(d => [1, 4].includes(wd(d))) && r.dates[0] >= TODAY && r.weeks === 8 && r.dates.length === 15, r)
  check('a day already trained is skipped, and counted', !r.dates.includes('2026-12-21') && r.skipped === 1)
  check('the days read in week order', weekdayList([4, 1]) === 'Monday and Thursday' && weekdayList([0, 1, 3]) === 'Monday, Wednesday and Sunday')

  console.log('\n8. The catalogue')
  const ab = getExerciseEntry('Assault Bike')
  check('the assault bike resolves, keeps a sore shoulder out, and is low impact', !!ab && (ab.contraindicated_joints ?? []).includes('shoulder') && ab.joint_stress === 'low' && ab.equipment.includes('air bike'))
  check('a steady treadmill resolves, as steady work', getExerciseEntry('Treadmill (Steady)')?.prescription_type === 'steady_state')
  check('neither is in the plan generator\'s pool (generated plans are unchanged)', DESIGNER_STATIONS.every(d => !EXERCISE_DATABASE.some(x => x.name === d.name)) && DESIGNER_STATIONS.length === 2)
  check('"air bike" and "assault bike" are both the air bike', kitSaid('an air bike')?.pieces.includes('assault_bike') === true && !kitSaid('an assault bike')?.pieces.includes('bike'))

  console.log('\n9. Wired')
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  const build = chat.slice(chat.indexOf('const buildOwnWorkoutProposal'), chat.indexOf('const buildRestDayProposal'))
  check('the chat designs through designForProfile, never the old novice fill', /designForProfile\(\{/.test(build) && !/training_experience \?\? 'novice'/.test(build))
  check('a designed workout with no day named is for its day (today, or the day his words name), so the card asks instead or as well', /date: repeat \? repeat\.dates\[0\] \?\? null : rawArgs\.date \?\? \(designed \? forDate : undefined\)/.test(build))
  check('...whenever his words ask for a design and the coach\'s list is not his; HIS list wins over a coach design', /const hisList = itemsNamedByHim\(rawArgs\.items, said\)/.test(build) && /const wantsDesign = !hisList && \(rawArgs\.design === 'no_kit' \|\| rawArgs\.design === 'designed' \|\| designAsked\(said\)\)/.test(build))
  check('...his words decide the shape; the coach only fills what he left out', /format: shape\.format \?\? argFormat \?\? 'strength'/.test(build) && /stations: shape\.stations \?\? argNum\('stations'\)/.test(build))
  check('...the kit is what he said this turn, never written to Profile', /kit: kitSaid\(said\)/.test(build) && !/propose_kit_change|saveKit/.test(build))
  check('a repeating one is written out and asks instead-or-as-well once, over every day it lands on a session', /repeatDates\(\{\s*weekdays, from: activeSession\.date/.test(build) && /replacesAll\.length > 0 \? \{ editable: \[\{ field: 'scope', options: \['instead', 'alongside'\]/.test(build))
  const startAt = chat.indexOf('data-testid="start-circuit"')
  const startBlock = chat.slice(Math.max(0, startAt - 1400), startAt + 900)
  // THE PROPERTY, NOT THE LINE (circuit scoring, 19 Dec 2026, re-anchored): Start hands the receipt's circuit to the one
  // config builder, and that builder runs a rounds circuit as every station a round, tagged with its name and day.
  {
    const cfg = circuitRoundConfig({ name: '30-minute circuit', date: '2026-09-16', stations: 5, rounds: 4, workSeconds: 40, restSeconds: 20 }, 10)
    check('the circuit\'s Start runs the round timer, every station a round, tagged with its name and day (one-tap log)', startAt > 0 && /timers\.startRound\(circuitRoundConfig\(cc, intervalLeadIn\), 'plan'\)/.test(startBlock)
      && cfg.rounds === 20 && cfg.workSeconds === 40 && cfg.restSeconds === 20 && cfg.leadInSeconds === 10 && cfg.planned?.activity === '30-minute circuit' && cfg.planned?.date === '2026-09-16' && !cfg.style, cfg)
  }
  check('...only on its own day, and never over a running timer', /result\?\.circuit\?\.date === activeSession\.date/.test(startBlock) && /if \(liveTimer\) \{ openTimers\(\); return \}/.test(startBlock))
  check('an Undo puts back every day a repeating one stood in for that still names it, and says the ones it could not', /insteadOfAll \?\? \[\]\)\) \{\s*const r = await clearSwapIfNamed\(profile\.id, sw\.date, sw\.activityName, \(row\.payload as unknown as OwnWorkoutPayload\)\.id\)\s*if \(r === 'failed'\) couldNot\.push\(sw\.dayName\)/.test(chat) && /Undone, except \$\{couldNot\.join/.test(chat))
  const fn = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  check('the coach\'s tool takes the design, the shape and the weekdays', /design: \{ type: "string", enum: \["no_kit", "designed"\]/.test(fn) && /weekdays: \{ type: "array"/.test(fn) && /stations: \{ type: "number"/.test(fn))
  check('...and is told never to list exercises for a design', /the APP chooses every move from the kit they named \(this workout only\)/.test(fn))
  const offerSrc = readFileSync('src/lib/own-workout-offer.ts', 'utf8')
  check('a repeating one is saved with every date it goes on', /p\.repeatDates && p\.repeatDates\.length > 0 \? \[\.\.\.p\.repeatDates\]/.test(offerSrc))

  // ---------------------------------------------------------------------------------------------------------------------
  // THE LEAD'S REVIEW OF 18 DEC 2026: every case below gives the wrong answer on the code before it (776c3e4).
  // ---------------------------------------------------------------------------------------------------------------------
  console.log('\n10. Every week only when he says so (H1)')
  for (const said of ['a 5-station circuit, 40 seconds each, for Friday', 'every station 40s, Saturday', 'every muscle group, this month', 'every time I go to a wedding I skip it', 'every week I see friends on the weekend', 'each session I sat down between sets', 'do it on Monday']) {
    check(`"${said}": not every week`, weekdaysSaid(said).length === 0, weekdaysSaid(said))
  }
  for (const [said, want] of [['every Monday and Thursday', [1, 4]], ['each Tue and Thu', [2, 4]], ['Mondays and Thursdays every week', [1, 4]], ['can I do this on Tuesdays', []], ['weekly on Tuesdays', [2]], ['every Mon, Wed & Fri', [1, 3, 5]], ['Monday and Thursday, every week', [1, 4]], ['weekly on Saturday', [6]]] as [string, number[]][]) {
    check(`"${said}": ${JSON.stringify(want)}`, JSON.stringify(weekdaysSaid(said)) === JSON.stringify(want), weekdaysSaid(said))
  }
  const chatSrc = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  const buildSrc = chatSrc.slice(chatSrc.indexOf('const buildOwnWorkoutProposal'), chatSrc.indexOf('const buildRestDayProposal'))
  check('the coach\'s weekdays only where HIS words ask for a repeat', /saysRecurring\(said\) && Array\.isArray\(rawArgs\.weekdays\)/.test(buildSrc) && saysRecurring('make it weekly') && !saysRecurring('a 5-station circuit, 40 seconds each, for Friday'))

  console.log('\n11. Kit, read clause by clause; a gym request stays a gym request (H2)')
  for (const [said, pieces, none] of [
    ["I don't have any dumbbells", [], false], ['no dumbbells or kettlebells, just bodyweight', [], true], ["I haven't got dumbbells, only bands", ['bands'], false],
    ["I left my kettlebell at home, I'm at the hotel", [], false], ["it's bench day", [], false], ['the rack is taken', [], false], ['I have band practice tonight', [], false],
  ] as [string, KitPiece[], boolean][]) {
    const k = kitSaid(said)
    check(`"${said}": kit ${pieces.join(', ') || 'none'}`, JSON.stringify(k?.pieces ?? []) === JSON.stringify(pieces) && (k?.none ?? false) === none, k)
  }
  check('"the rack is taken" is busy kit, not his kit', JSON.stringify(kitSaid('the rack is taken')?.busy) === '["rack"]')
  check('"my circuit class tonight" and "the train station" are not a design ask', formatSaid('my circuit class tonight').format === null && formatSaid("I'm at the train station").format === null && !designerWanted('my circuit class tonight'))
  check('"a 5-station circuit" still is', formatSaid('a 5-station circuit').format === 'circuit' && formatSaid('a 5-station circuit').stations === 5)
  for (const [tool, said] of [['propose_session_shorten', "Only 30 mins today, shorten it, the squat rack's busy"], ['propose_session_rebuild', "rebuild my session, the barbells are taken, I'll use dumbbells"], ['propose_session_shorten', 'shorten it, bench day and the bench is busy'], ['propose_session_kind_today', 'the hotel gym has dumbbells, make it bodybuilding']] as [string, string][]) {
    check(`"${said}" stays on ${tool}`, noGymWorkout(tool, said, TODAY) === null)
  }
  // H6: kit alone or a shape asked for is the coach's call (its tool wording); the app reroutes a plain "away today" only.
  for (const [tool, said] of [['propose_session_shorten', "I've only got 10kg dumbbells today"], ['propose_session_rebuild', "all I've got is a kettlebell"], ['propose_session_shorten', 'give me a 20 minute circuit instead']] as [string, string][]) {
    check(`"${said}" on ${tool} is left to the coach`, noGymWorkout(tool, said, TODAY) === null)
  }
  check('"I\'m at home today, 10kg dumbbells and bands" on the kind tool becomes a designed workout', noGymWorkout('propose_session_kind_today', "I'm at home today, 10kg dumbbells and bands", TODAY)?.args.design === 'designed')
  check('"the rack\'s busy, I\'ve only got dumbbells free" stays on the shorten (busy kit: he is at a gym)', noGymWorkout('propose_session_shorten', "the rack's busy, I've only got dumbbells free", TODAY) === null)
  check('kit named for his own workout is designed (wider than the gym-tool route)', designAsked('10kg dumbbells and bands, give me something') && !designerWanted('10kg dumbbells and bands, give me something'))

  console.log('\n12. Every date a weekly one goes on (H3)')
  const lateName = [...PREGNANCY_LATE_EXCLUDED].find(n => { const e = getExerciseEntry(n); return !!e && !pregnancyExclusion(e) && e.equipment.every(q => q === 'bodyweight') })!
  const due = addDays(TODAY, 14 * 7) // 26 weeks today, 29 three weeks on
  const preg = base({ health_conditions: ['pregnancy'], due_date: due } as Partial<UserProfile>)
  const resolve = (n: string) => getExerciseEntry(n) ?? null
  const offerOn = (dates?: string[]) => planOwnWorkoutOffer({ mode: 'plan', name: 'Weekly', date: TODAY, items: [{ exercise: lateName, sets: 3, reps: '10' }], today: TODAY, dayName: d => d, resolve, profile: preg, exclusions: [], newId: () => 'w', checkDates: dates })
  check(`${lateName} at 26 weeks, today only: allowed`, offerOn().ok, offerOn())
  check(`...every week for 4 weeks crosses 28 weeks: refused on the later date`, !offerOn([TODAY, addDays(TODAY, 7), addDays(TODAY, 14), addDays(TODAY, 21)]).ok)
  const payload: OwnWorkoutPayload = { id: 'w', mode: 'plan', date: TODAY, name: 'Weekly', items: [{ kind: 'lift', name: lateName, sets: 3, reps: '10', weight: '' }], repeatDates: [TODAY, addDays(TODAY, 21)] }
  check('...and at Apply, read on every date', !!ownWorkoutStopAtApply(payload, preg, [], TODAY) && !ownWorkoutStopAtApply({ ...payload, repeatDates: [TODAY] }, preg, [], TODAY))
  const left = repeatDates({ weekdays: [1, 4], from: TODAY, trained: () => false, dueDate: addDays(TODAY, 21), planEndsBefore: null, pausedSince: null })
  check('dates on or after her due date are left off, and counted', left.dates.every(d => d < addDays(TODAY, 21)) && left.leftOff.due > 0 && left.dates.length + left.leftOff.due === 16, left)
  const ends = repeatDates({ weekdays: [1, 4], from: TODAY, trained: () => false, planEndsBefore: addDays(TODAY, 28) })
  check('dates after the plan ends are left off, and counted', ends.dates.every(d => d < addDays(TODAY, 28)) && ends.leftOff.end > 0, ends)
  const paused = repeatDates({ weekdays: [1, 4], from: TODAY, trained: () => false, pausedSince: addDays(TODAY, 10) })
  check('dates inside a running pause are left off, and counted', paused.dates.every(d => d < addDays(TODAY, 10)) && paused.leftOff.pause > 0, paused)
  check('the card says how many were left off and why', /DESIGNER_WORDS\.repeatLeftOff\(repeat\.leftOff\[k\], k\)/.test(buildSrc) && /due date/.test(DESIGNER_WORDS.repeatLeftOff(3, 'due')))
  check('the design is made for its LATEST date', /const designDate = repeat \? repeat\.dates\[repeat\.dates\.length - 1\] : forDate/.test(buildSrc) && /date: designDate,/.test(buildSrc) && /checkDates: repeat\.dates/.test(buildSrc))

  console.log('\n13. The numbers he says (M1, M2, M3)')
  check('"10 kg adjustable dumbbells" is 10 kg', kitSaid('I have 10 kg adjustable dumbbells')?.kg.dumbbells === 10, kitSaid('I have 10 kg adjustable dumbbells'))
  check('"12.5 kg adjustable dumbbells" is 12.5 kg', kitSaid('12.5 kg adjustable dumbbells')?.kg.dumbbells === 12.5, kitSaid('12.5 kg adjustable dumbbells'))
  const read10 = design(base(), 'I have 10 kg adjustable dumbbells', 40)
  check('...and the card says what it read', read10.notes.some(n => /read your kit as 10 kg dumbbells/.test(n)), read10.notes)
  const kbOver = designWorkout({ planned: null, minutes: 40, level: 'intermediate', allows: kitAllowance(['kettlebell']), pieces: ['kettlebell'], kg: { kettlebell: 30 }, format: 'strength', caution: false, stop: () => null, ceilingKg: n => (n === 'Goblet Squats' ? 20 : null) })
  check('a 30 kg kettlebell over the goblet squat\'s ceiling: no goblet squat (the piece he has is priced)', !names(kbOver).includes('Goblet Squats'), names(kbOver))
  const both = designWorkout({ planned: null, minutes: 40, level: 'intermediate', allows: kitAllowance(['dumbbells', 'kettlebell']), pieces: ['dumbbells', 'kettlebell'], kg: { dumbbells: 10, kettlebell: 30 }, format: 'strength', caution: false, stop: () => null, ceilingKg: n => (n === 'Goblet Squats' ? 20 : null) })
  const gob = both.items.find(i => i.exercise === 'Goblet Squats')
  check('...with 10 kg dumbbells as well, the goblet squat is done with the dumbbells, at 10', !!gob && gob.weight_kg === 10, both.items)
  const tooHeavy = designWorkout({ planned: null, minutes: 40, level: 'intermediate', allows: kitAllowance(['dumbbells']), pieces: ['dumbbells'], kg: { dumbbells: 40 }, format: 'strength', caution: false, stop: () => null, ceilingKg: () => 20 })
  check('40 kg dumbbells over every ceiling: no weight printed, no fixed-weight line, not called a dumbbell workout, and it says why', !tooHeavy.items.some(i => i.weight_kg != null) && !tooHeavy.notes.includes(DESIGNER_WORDS.fixedWeight) && !/Dumbbell/.test(tooHeavy.name) && tooHeavy.notes.some(n => /^Your dumbbells aren't in it: at 40 kg/.test(n)), { name: tooHeavy.name, notes: tooHeavy.notes })
  const rack = design(base(), 'at home I have a rack', 40)
  check('a rack alone: said to be unused, and why', rack.notes.some(n => /^Your rack isn't in it: .*barbell/.test(n)), rack.notes)

  console.log('\n14. The real time, never clamped; his shape at every length (M4)')
  const long = designWorkout({ planned: null, minutes: 15, level: 'intermediate', allows: kitAllowance([]), pieces: [], kg: {}, format: 'circuit', workSeconds: 180, restSeconds: 180, caution: false, stop: () => null })
  check('one round of two stations at 180 on, 180 off in 15 minutes: the card says the real time, more than 15', long.minutes >= priced(long) - 1e-9 && long.minutes > 15 && long.notes.some(n => /This takes about \d+ minutes, more than your 15/.test(n)), { m: long.minutes, p: priced(long), n: long.notes })
  const tab = formatSaid('10-minute tabata, 20 on 10 off')
  check('"10-minute tabata, 20 on 10 off" reads 20 on, 10 off', tab.format === 'intervals' && tab.work === 20 && tab.rest === 10, tab)
  check('"a 12-minute circuit, 45 on 15 off" reads 45 on, 15 off (no unit said)', formatSaid('a 12-minute circuit, 45 on 15 off').work === 45 && formatSaid('a 12-minute circuit, 45 on 15 off').rest === 15, formatSaid('a 12-minute circuit, 45 on 15 off'))
  check('a tabata with no numbers is 20 on, 10 off, 8 rounds', JSON.stringify(formatSaid('a quick tabata please')) === JSON.stringify({ format: 'intervals', stations: null, rounds: 8, work: 20, rest: 10 }), formatSaid('a quick tabata please'))
  const tabW = design(base(), '10-minute tabata, 20 on 10 off', 10, { workSeconds: tab.work, restSeconds: tab.rest })
  check('...and the 10-minute design runs 20 on, 10 off, never 30 / 30', tabW.circuit?.workSeconds === 20 && tabW.circuit.restSeconds === 10 && tabW.minutes <= 10, tabW.circuit)
  const allOver: unknown[] = []
  for (const lvl of LEVELS) for (const said of SAYS) for (const m of [5, 8, 12, 20, 30, 45, 60]) {
    const w = design(base({ training_experience: lvl }), said, m)
    if (w.minutes + 1e-9 < priced(w) || (priced(w) > m + 1e-9 && !w.notes.some(n => /This takes about/.test(n)))) allOver.push({ lvl, said, m, card: w.minutes, real: priced(w) })
  }
  check('never fewer minutes on the card than the design takes, and over his minutes only with the line saying so', allOver.length === 0, allOver.slice(0, 4))
  check('a circuit says to do the warm-up before Start', design(base(), 'a 30 minute circuit with 5 stations', 30).notes.includes(DESIGNER_WORDS.warmUpFirst))

  console.log('\n15. Nothing slows a lift the plan does not; nothing the app cannot keep (M5)')
  // The designer's own why-sheet lines (anchored on workout-designer.ts), not the plan's.
  const why = readFileSync('supabase/functions/_shared/app-decisions.ts', 'utf8').split(/\n  \{ area:/).filter(b => /file: 'src\/lib\/workout-designer\.ts'/.test(b)).join('\n')
  const designerFiles = ['src/lib/designer-words.ts', 'src/lib/workout-designer.ts'].map(f => strip(readFileSync(f, 'utf8'))).join('\n')
  check('no designer line or why-sheet line slows the lowering, names a tempo or promises the reps go up', !/lowering|tempo|3 seconds|the reps (?:go up|do the work)/i.test(DESIGNER_WORDS.fixedWeight + designerFiles.replace(/estimateSlotsSeconds|\btempo\?:/g, '')) && why.length > 500 && !/lowering|the reps go up/.test(why))
  check('the line is the plain one', DESIGNER_WORDS.fixedWeight === 'Your weights are fixed, so add a rep or two when the sets feel easy.')

  console.log('\n16. The coach forwards every argument (M6)')
  const fnSrc = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
  const decl = fnSrc.slice(fnSrc.indexOf('name: "propose_own_workout"'), fnSrc.indexOf('items: {', fnSrc.indexOf('name: "propose_own_workout"')))
  const declared = [...decl.matchAll(/^\s{8}(\w+): \{ type:/gm)].map(m => m[1])
  const courier = fnSrc.slice(fnSrc.indexOf('if (name === "propose_own_workout") {'), fnSrc.indexOf('if (name === "propose_own_workout") {') + 1600)
  const dropped = [...declared, 'items'].filter(a => !new RegExp(`\\b${a}: args\\.${a}\\b`).test(courier))
  check(`every declared argument of propose_own_workout reaches the app (${declared.length + 1} read)`, declared.length >= 10 && dropped.length === 0, { declared, dropped })

  console.log('\n17. A beginner from 60 gets the safer list (M7)')
  const bars: unknown[] = []
  for (const age of [60, 61, 62, 63, 64]) {
    const p = base({ age, training_experience: 'beginner' })
    for (const said of [...SAYS, 'at home I have a barbell, a rack and a pull-up bar', 'kettlebell and a pull-up bar']) for (const m of [20, 40]) for (const n of names(design(p, said, m)).slice(1)) {
      const e = getExerciseEntry(n)
      if (e && beginnerSafeguardExclusion(p, e)) bars.push({ age, said, n })
    }
  }
  check('ages 60-64, a beginner: no technique, barbell, hanging or jumping lift in any design', bars.length === 0, bars.slice(0, 4))
  check('...the stop is the designer\'s, and it says why', /barbell lift/.test(designerStop(base({ age: 62, training_experience: 'beginner' }), [], TODAY)(getExerciseEntry('Barbell Squats')!) ?? '') && designerStop(base({ age: 59, training_experience: 'beginner' }), [], TODAY)(getExerciseEntry('Barbell Squats')!) === null)
  const ownOld = planOwnWorkoutOffer({ mode: 'plan', name: 'Mine', date: TODAY, items: [{ exercise: 'Barbell Squats', sets: 3, reps: '8' }], today: TODAY, dayName: d => d, resolve, profile: base({ age: 62, training_experience: 'beginner' }), exclusions: [], newId: () => 'o' })
  check('...his OWN list keeps it, with the line (advise then allow, his 28 Nov ruling)', ownOld.ok && ownOld.warnings.some(w => /barbell lift.*It's in because you asked for it\./.test(w)), ownOld)

  console.log('\n18. His list is his only when he named each whole exercise (M8)')
  check('"Plyo Push-Ups" is not "push-ups"', !itemsNamedByHim([{ exercise: 'Plyo Push-Ups' }], 'push-ups and squats for Saturday'))
  check('"Goblet Squat" is not "squats"', !itemsNamedByHim([{ exercise: 'Push-Ups' }, { exercise: 'Goblet Squat' }], 'push-ups and squats for Saturday'))
  check('"Push-Ups" and "Squats" are', itemsNamedByHim([{ exercise: 'Push-Ups' }, { exercise: 'Squats' }], 'push-ups and squats for Saturday'))
  check('"pullups" names Pull-Ups', itemsNamedByHim([{ exercise: 'Pull-Ups' }], 'pullups and dips'))

  console.log('\n19. A weekly "instead", taken off or undone (M9)')
  const PID = 'p-undo'
// Nobody here is waiting for a GP (gp-hold-now.ts: nothing noted is held).
for (const id of [PID]) noteGpHold({ id, health_symptoms: null })
  const wk: OwnWorkoutPayload = { id: 'wk1', mode: 'plan', date: '2026-12-21', name: 'Weekly circuit', items: [{ kind: 'lift', name: 'Push-Ups', sets: 3, reps: '10', weight: '' }], repeatDates: ['2026-12-21', '2026-12-24', '2026-12-28'], designed: true }
  check('applied: saved on every date', applyOwnWorkout(PID, wk, '2026-12-18T10:00:00Z', () => []) && JSON.stringify(ownPlans(PID).find(p => p.id === 'wk1')?.onDates) === JSON.stringify(wk.repeatDates))
  setPlanOnDate(PID, 'wk1', '2026-12-24', false, '2026-12-18T11:00:00Z')
  const back = undoOwnWorkout(PID, wk, '2026-12-18T12:00:00Z')
  check('a day taken off with the screen\'s control does not stop the Undo of the rest', back.ok && !ownPlans(PID).some(p => p.id === 'wk1'), back)
  const od = strip(readFileSync('src/components/exercise/OwnWorkoutDay.tsx', 'utf8'))
  check('Take off and Delete put back the plan session it stood in for (a swap naming it)', /const takeOff = \(p: OwnPlan\) => \{ setPlanOnDate\(profileId!, p\.id, date, false, nowIso\(\)\); releaseSwaps\(p, \[date\]\) \}/.test(od) && /onDeleted=\{p => releaseSwaps\(p, p\.onDates\)\}/.test(od) && /swapsToRelease\(ds\.readDesignerSwaps\(profileId\), p\.id, p\.name, ahead\)/.test(od) && /m\.clearSwapIfNamed\(profileId, r\.date, r\.activity, p\.id\)/.test(od))
  const dt = strip(readFileSync('src/lib/daily-tracking.ts', 'utf8'))
  check('...only a swap that names it', /swapped_for_activity !== activity\) return 'not-ours'/.test(dt))
  check('Apply\'s rollback is checked: "nothing was saved" only when every put-back went through', /if \(!\(await undoSwapForActivity\(profile\.id, sw\)\)\) stillSwapped\.push\(sw\.dayName\)/.test(chatSrc) && /leftOver\.length === 0 \? 'nothing was saved'/.test(chatSrc))

  console.log('\n20. The app\'s own rests, and his minutes filled (M10)')
  const restBad: unknown[] = []
  for (const lvl of LEVELS) for (const said of ['at home I have a barbell and rack', 'I only have 10kg dumbbells and bands', 'home workout, no weights', 'kettlebell and a pull-up bar']) for (const m of [30, 45, 60]) {
    const w = design(base({ training_experience: lvl }), said, m)
    const lifts = w.items.filter(i => i.exercise && !(/^\d+s$/.test(String(i.reps)) && getExerciseEntry(i.exercise)?.mechanics_tier === 'cardio'))
    lifts.forEach((i, k) => {
      const e = getExerciseEntry(i.exercise!)!
      const loadedCompound = e.equipment.some(q => q !== 'bodyweight') && (e.mechanics_tier === 'tier1_compound' || e.mechanics_tier === 'tier2_compound')
      const need = k === 0 && loadedCompound && Number(/(\d+)\D*$/.exec(String(i.reps))?.[1] ?? 99) <= 12 ? 120 : loadedCompound ? 75 : 60
      if ((i.rest_seconds ?? 0) < need) restBad.push({ said, m, n: i.exercise, rest: i.rest_seconds, need })
    })
  }
  const finNoRest = LEVELS.flatMap(lvl => SAYS.map(said => design(base({ training_experience: lvl }), said, 40))).flatMap(w => w.items.filter(i => /^\d+s$/.test(String(i.reps)) && getExerciseEntry(i.exercise ?? '')?.mechanics_tier === 'cardio' && !w.circuit && i.rest_seconds == null))
  check('every timed finisher carries its rest, so its time is on the card', finNoRest.length === 0, finNoRest.slice(0, 3))
  check('every designed set rests by the app\'s rules: a loaded main lift 2 minutes, a loaded compound 75 s, the rest 60 s', restBad.length === 0, restBad.slice(0, 4))
  const setsBad: unknown[] = []
  for (const lvl of LEVELS) for (const said of ['at home I have a barbell and rack', 'I only have 10kg dumbbells and bands', 'home workout, no weights']) for (const m of [45, 60]) {
    const w = design(base({ training_experience: lvl }), said, m)
    const lifts = w.items.filter(i => i.exercise && !/^\d+s$/.test(String(i.reps)))
    lifts.forEach((i, k) => { if ((i.sets ?? 0) > (k === 0 && lvl !== 'beginner' ? 4 : 3)) setsBad.push({ lvl, said, m, n: i.exercise, sets: i.sets }) })
  }
  check('filling his minutes: the main lift 4 sets at most (3 for a beginner), an accessory 3, then another move', setsBad.length === 0, setsBad.slice(0, 4))
  const sixty = design(base(), 'at home I have dumbbells, a bench and bands', 60)
  check('a 60-minute ask fills toward its time (50 or more, never over)', priced(sixty) >= 50 && priced(sixty) <= 60, { p: priced(sixty), items: sixty.items })
  const fortyFive = design(base(), 'at home I have a barbell and rack', 45)
  check('a 45-minute barbell ask: 38 or more, never over', priced(fortyFive) >= 38 && priced(fortyFive) <= 45, { p: priced(fortyFive), items: fortyFive.items })

  console.log('\n21. The small ones (LOW)')
  check('"4 x 5 min rounds" is not 5 minutes', minutesSaid('4 x 5 min rounds please') === null, minutesSaid('4 x 5 min rounds please'))
  check('"1 min rest, 30 min total" is 30', minutesSaid('1 min rest, 30 min total') === 30, minutesSaid('1 min rest, 30 min total'))
  check('"a 30-minute workout" is still 30, "5 min rounds, 25 minutes" is 25', minutesSaid('a 30-minute workout') === 30 && minutesSaid('5 min rounds, 25 minutes') === 25)
  check('"the bike for 10 min, 40 min total" is 40', minutesSaid('the bike for 10 min, 40 min total') === 40, minutesSaid('the bike for 10 min, 40 min total'))
  check('a designed "start" on a day with a plan session goes on the day and asks', /mode: repeat \|\| \(designed && \(rawArgs\.mode !== 'start' \|\| todayHasSession\)\) \? 'plan' : rawArgs\.mode/.test(buildSrc))
  check('"As well as" says its recovery cost', /\.\.\.\(replaces \|\| replacesAll\.length > 0 \? \[\{ severity: 'info' as const, text: DESIGNER_WORDS\.alongsideCost \}\] : \[\]\)/.test(buildSrc))
  check('a saved card tapped after midnight for a day gone by is stale', /\(!!payload\.date && payload\.date < activeSession\.date\) \|\| \(payload\.repeatDates \?\? \[\]\)\.some\(d => d < activeSession\.date\)/.test(chatSrc))

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.log(`${failures} FAILED.`); process.exit(1) }
  console.log('Any workout, designed by the app.')
}
main()
