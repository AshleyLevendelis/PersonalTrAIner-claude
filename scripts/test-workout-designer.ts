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
import { saysNoGym, kitSaid, formatSaid, weekdaysSaid, designerWanted, designOf, itemsNamedByHim, noGymWorkout, GYM_SESSION_TOOLS, type KitPiece } from '../src/lib/offer-rules'
import { routeNoGym } from '../supabase/functions/chat-gemini/home-route'
import { designWorkout, designForProfile, designerStop, kitAllowance, kitFits, arrangeStations, circuitSafe, circuitMinutes, type DesignInput, type DesignedWorkout } from '../src/lib/workout-designer'
import { repeatDates, weekdayList } from '../src/lib/own-workout-repeat'
import { getExerciseEntry, EXERCISE_DATABASE, DESIGNER_STATIONS } from '../src/lib/exercise-db'
import { HEALTH_NOT_READ } from '../src/lib/health-conditions'
import { INJURIES_NOT_READ } from '../src/lib/injuries-known'
import { LEVEL_NOT_READ } from '../src/lib/training-level'
import { PREGNANCY_IMPACT } from '../src/lib/pregnancy-rules'
import type { UserProfile } from '../src/lib/types'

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

/** The design's time, recomputed from its items (never read off its own number). */
function priced(w: DesignedWorkout): number {
  const warm = w.items[0]?.minutes ?? 0
  if (w.circuit) return circuitMinutes(warm, w.circuit)
  return warm + w.items.slice(1).reduce((a, i) => a + (/^\d+s$/.test(String(i.reps ?? '')) && getExerciseEntry(i.exercise ?? '')?.mechanics_tier === 'cardio' ? (i.sets ?? 0) : (i.sets ?? 3) * 1.5), 0)
}

function main() {
  console.log('1. His words, both ways')
  for (const [said, want] of [
    ['working from home today, can I train later?', false], ["I'm working from home, any tips?", false],
    ['at home I have a barbell and rack', true], ['10kg dumbbells and bands at home', true],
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
  check('"on Tuesdays" is Tuesday', JSON.stringify(weekdaysSaid('can I do this on Tuesdays')) === '[2]')
  check('one day named, not every week: none', weekdaysSaid('do it on Monday').length === 0)
  check('a list he named is his', itemsNamedByHim([{ exercise: 'Bench Press' }, { exercise: 'Squats' }, { exercise: 'Barbell Rows' }], 'set me up bench, squats and rows for Saturday'))
  check("the model's own list for his circuit is not his", !itemsNamedByHim([{ exercise: 'Burpees' }, { exercise: 'Goblet Squat' }], 'give me a 30 minute circuit with 5 stations'))

  console.log('\n2. The route, every gym-session tool')
  check('the gym-session tools are the four the review named', ['propose_session_kind_today', 'propose_session_shorten', 'propose_session_rebuild', 'propose_train_today'].every(t => GYM_SESSION_TOOLS.includes(t)) && GYM_SESSION_TOOLS.length === 4)
  const shortenAtHome = routeNoGym([{ functionCall: { name: 'propose_session_shorten', args: { minutes: 30 } } }], "I'm at home, only got 30 mins", TODAY)
  const call = shortenAtHome.parts[0]?.functionCall
  check('"I\'m at home, only got 30 mins" on the shorten becomes the designed workout, 30 minutes', call?.name === 'propose_own_workout' && call.args?.minutes === 30 && call.args?.design === 'no_kit', shortenAtHome)
  for (const tool of ['propose_session_rebuild', 'propose_train_today', 'propose_session_kind_today']) {
    check(`${tool} on "10kg dumbbells and bands at home" becomes a 'designed' workout`, noGymWorkout(tool, '10kg dumbbells and bands at home', TODAY)?.args.design === 'designed')
  }
  check('kit alone, no place: "I\'ve only got 10kg dumbbells and bands today" on the shorten is designed', noGymWorkout('propose_session_shorten', "I've only got 10kg dumbbells and bands today", TODAY)?.args.design === 'designed')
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
  check('...the reps carry the progression, and the card says so', loaded.every(i => /^10-15/.test(String(i.reps))) && ten10.notes.some(n => /weights stay the same/.test(n)), ten10.notes)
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
  check('...whenever his words ask for a design and the coach\'s list is not his', /designerWanted\(said\) && !itemsNamedByHim\(rawArgs\.items, said\)/.test(build))
  check('...his words decide the shape; the coach only fills what he left out', /format: shape\.format \?\? argFormat \?\? 'strength'/.test(build) && /stations: shape\.stations \?\? argNum\('stations'\)/.test(build))
  check('...the kit is what he said this turn, never written to Profile', /kit: kitSaid\(said\)/.test(build) && !/propose_kit_change|saveKit/.test(build))
  check('a repeating one is written out and asks instead-or-as-well once, over every day it lands on a session', /repeatDates\(\{ weekdays, from: activeSession\.date/.test(build) && /replacesAll\.length > 0 \? \{ editable: \[\{ field: 'scope', options: \['instead', 'alongside'\]/.test(build))
  const startAt = chat.indexOf('data-testid="start-circuit"')
  const startBlock = chat.slice(Math.max(0, startAt - 1400), startAt + 900)
  check('the circuit\'s Start runs the round timer, every station a round, tagged with its name and day (one-tap log)', startAt > 0 && /timers\.startRound\(\{ rounds: cc\.stations \* cc\.rounds, workSeconds: cc\.workSeconds, restSeconds: cc\.restSeconds, leadInSeconds: intervalLeadIn, planned: \{ activity: cc\.name, date: cc\.date \} \}\)/.test(startBlock))
  check('...only on its own day, and never over a running timer', /result\?\.circuit\?\.date === activeSession\.date/.test(startBlock) && /if \(liveTimer\) \{ openTimers\(\); return \}/.test(startBlock))
  check('an Undo puts back every day a repeating one stood in for', /insteadOfAll \?\? \[\]\)\) \{\s*if \(!\(await undoSwapForActivity\(profile\.id, sw\)\)\)/.test(chat))
  const fn = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  check('the coach\'s tool takes the design, the shape and the weekdays', /design: \{ type: "string", enum: \["no_kit", "designed"\]/.test(fn) && /weekdays: \{ type: "array"/.test(fn) && /stations: \{ type: "number"/.test(fn))
  check('...and is told never to list exercises for a design', /the APP chooses every move from the kit they named \(this workout only\)/.test(fn))
  const offerSrc = readFileSync('src/lib/own-workout-offer.ts', 'utf8')
  check('a repeating one is saved with every date it goes on', /p\.repeatDates && p\.repeatDates\.length > 0 \? \[\.\.\.p\.repeatDates\]/.test(offerSrc))

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.log(`${failures} FAILED.`); process.exit(1) }
  console.log('Any workout, designed by the app.')
}
main()
