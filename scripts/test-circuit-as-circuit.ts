// ---------------------------------------------------------------------------
// A DESIGNED CIRCUIT IS ONE CIRCUIT (his live report, 21 Dec 2026, 06:21; own-circuit.ts). He asked for a hotel circuit
// and the workout screen drew thirty "[ kg ] × 40" set rows under gym cardio pills, titled "37-minute circuit".
//   1. The reader the screen asks: the shape in one line, the stations in order with their time or target, a weight only
//      where a station carries one, the stations read off the items when a copy lost their names, the round config the
//      chat's and the watch's Start run, the round counter, and the score saved for it today.
//   2. A hotel room is quiet: no-kit cardio stations lead with ones that never land, unless he asked to jump.
//   3. The title is the time it takes: a raw budget figure ("37") is never the name.
//   4. Away from a gym the cardio picks are the no-kit ones, whatever his Profile kit.
// The screen half is verify:circuit-as-circuit.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import type { OwnWorkout } from '../src/lib/own-workout'
import { workoutFromPlan, type OwnPlan } from '../src/lib/own-workout-plans'
import { ownCircuitView, ownCircuitConfig, ownCircuitCounter, ownCircuitScore, isOwnCircuit, circuitCardLine, roundIsThisCircuit, startCircuitLabel } from '../src/lib/own-circuit'
import { circuitRoundConfig, sameWorkoutKey, type CircuitScoreRecord } from '../src/lib/circuit-score'
import { designWorkout, designedName, circuitTitle, asksForJumps, kitAllowance } from '../src/lib/workout-designer'
import { designNoKitSession } from '../src/lib/no-kit-session'
import { getExerciseEntry } from '../src/lib/exercise-db'

let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

// HIS CIRCUIT, as the designer makes it for a hotel room (no kit, his 37 minutes), and as the chat's card hands it on.
const design = designWorkout({ planned: null, minutes: 37, level: 'intermediate', allows: kitAllowance([]), pieces: [], kg: {}, format: 'circuit', caution: false, stop: () => null, quiet: true })
const dc = design.circuit!
const plan: OwnPlan = {
  id: 'p1', name: design.name, onDates: ['2026-12-21'], updatedAt: '2026-12-21T06:21:00Z', noGym: true,
  items: design.items.map((i, k) => 'cardio' in i
    ? { kind: 'cardio' as const, key: `c${k}`, activity: String(i.cardio), minutes: String(i.minutes ?? '') }
    : { kind: 'lift' as const, key: `l${k}`, name: String(i.exercise), exerciseId: String(i.exercise).toLowerCase(), sets: Number(i.sets ?? 1), reps: String(i.reps ?? ''), weight: '', restSeconds: 20 }),
  circuit: { stations: dc.stations.length, rounds: dc.rounds, workSeconds: dc.workSeconds, restSeconds: dc.restSeconds, names: [...dc.stations], kg: dc.stations.map(() => null) },
}
const w: OwnWorkout = workoutFromPlan(plan, '2026-12-21', 'live', '2026-12-21T06:21:00Z', () => [])

console.log('\n1. The circuit, as the screen reads it')
{
  const v = ownCircuitView(w)
  check('a started designed circuit IS a circuit', isOwnCircuit(w) && !!v)
  check('a workout with no shape is not (it keeps its exercise cards)', !isOwnCircuit({ circuit: undefined }) && ownCircuitView({ ...w, circuit: undefined }) === null)
  check('the shape in one line', v?.shape === `${dc.rounds} rounds · ${dc.stations.length} moves · ${dc.workSeconds}s on, ${dc.restSeconds}s off`, v?.shape)
  check('the stations in the design\'s order', JSON.stringify(v?.stations.map(s => s.name)) === JSON.stringify(dc.stations), v?.stations)
  check('each station its work seconds, never reps and never kg', !!v && v.stations.every(s => s.detail === `${dc.workSeconds}s`), v?.stations)
  check('the warm-up first, with its minutes and moves', v?.warmUp === '5 min: march, arm circles, leg swings', v?.warmUp)
  check('the noGym mark travels from the saved workout to the started one', w.noGym === true)
  // Another phone: the table keeps no names, so the stations are read off the workout's own items after the warm-up.
  const copy = ownCircuitView({ ...w, circuit: { ...w.circuit!, names: undefined } })
  check('a copy that lost the names reads them off its items, in order', JSON.stringify(copy?.stations.map(s => s.name)) === JSON.stringify(dc.stations), copy?.stations)
  const weighted = ownCircuitView({ ...w, circuit: { ...w.circuit!, kg: dc.stations.map((_, k) => (k === 0 ? 12 : null)) } })
  check('a weight only on the station that carries one', weighted?.stations[0].detail === `${dc.workSeconds}s · 12 kg` && weighted.stations.slice(1).every(s => !/kg/.test(s.detail)), weighted?.stations)
  const amrap = ownCircuitView({ ...w, circuit: { ...w.circuit!, rounds: 1, workSeconds: 1200, restSeconds: 0, scored: { format: 'amrap', names: ['Air Squat', 'Push-Ups'], targets: ['12 reps', '10 reps'], blockMinutes: 20 } } })
  check('an AMRAP: its format and minutes, each station its target', amrap?.shape === 'AMRAP 20 min · 2 moves' && amrap.stations.map(s => s.detail).join() === '12 reps,10 reps', amrap)
  const emom = ownCircuitView({ ...w, circuit: { ...w.circuit!, rounds: 12, workSeconds: 60, restSeconds: 0, scored: { format: 'emom', names: ['Air Squat', 'Push-Ups', 'Plank'], targets: ['15 reps', '12 reps', '40 s'], blockMinutes: 12 } } })
  check('an EMOM: one a minute', emom?.shape === 'EMOM 12 min · 3 moves, one a minute', emom?.shape)
  const ft = ownCircuitView({ ...w, circuit: { ...w.circuit!, rounds: 5, workSeconds: 900, restSeconds: 0, scored: { format: 'fortime', names: ['Air Squat', 'Push-Ups'], targets: ['12 reps', '10 reps'], blockMinutes: 15 } } })
  check('a For Time: rounds, moves and its cap', ft?.shape === '5 rounds for time · 2 moves · 15 min cap', ft?.shape)
  check('the Exercise card says the shape, never "5 exercises · 30 sets"', circuitCardLine(w) === v?.shape && circuitCardLine({ circuit: undefined }) === null)
  check('Start says what it does, with his countdown', startCircuitLabel(10) === 'Start circuit · 10s countdown' && startCircuitLabel(0) === 'Start circuit now')
}

console.log('\n2. Start runs the round timer at the design\'s numbers; the counter counts whole rounds')
{
  const v = ownCircuitView(w)!
  const cfg = ownCircuitConfig(v, 10)
  const chat = circuitRoundConfig({ name: plan.name, date: '2026-12-21', ...plan.circuit! }, 10)
  check('the same round config the chat\'s Start builds', JSON.stringify(cfg) === JSON.stringify(chat), { cfg, chat })
  check('every station of every round, at the design\'s seconds', cfg.rounds === dc.stations.length * dc.rounds && cfg.workSeconds === dc.workSeconds && cfg.restSeconds === dc.restSeconds)
  check('tagged with its name and day', roundIsThisCircuit(cfg, v) && !roundIsThisCircuit({ ...cfg, planned: { activity: 'Other', date: '2026-12-21' } }, v) && !roundIsThisCircuit({ ...cfg, planned: { activity: plan.name, date: '2026-12-20' } }, v))
  const moves = dc.stations.length
  check('interval 1: round 1', ownCircuitCounter(v, { config: cfg, currentRound: 1, tally: 0, complete: false }) === `Round 1 of ${dc.rounds}`)
  check('the last station of round 1 is still round 1', ownCircuitCounter(v, { config: cfg, currentRound: moves, tally: 0, complete: false }) === `Round 1 of ${dc.rounds}`)
  check('the first station of round 2 is round 2', ownCircuitCounter(v, { config: cfg, currentRound: moves + 1, tally: 0, complete: false }) === `Round 2 of ${dc.rounds}`)
  check('done: every round', ownCircuitCounter(v, { config: cfg, currentRound: cfg.rounds, tally: 0, complete: true }) === `${dc.rounds} of ${dc.rounds} rounds done`)
  const amrapV = ownCircuitView({ ...w, circuit: { ...w.circuit!, rounds: 1, workSeconds: 1200, restSeconds: 0, scored: { format: 'amrap', names: ['Air Squat', 'Push-Ups'], targets: ['12 reps', '10 reps'], blockMinutes: 20 } } })!
  check('an AMRAP counts the rounds he taps', ownCircuitCounter(amrapV, { config: ownCircuitConfig(amrapV, 0), currentRound: 1, tally: 3, complete: false }) === '3 rounds so far')
  const emomV = ownCircuitView({ ...w, circuit: { ...w.circuit!, rounds: 12, workSeconds: 60, restSeconds: 0, scored: { format: 'emom', names: ['Air Squat', 'Push-Ups', 'Plank'], targets: ['15 reps', '12 reps', '40 s'], blockMinutes: 12 } } })!
  check('an EMOM counts its minutes', ownCircuitCounter(emomV, { config: ownCircuitConfig(emomV, 0), currentRound: 4, tally: 0, complete: false }) === 'Minute 4 of 12')
  const rec = (over: Partial<CircuitScoreRecord>): CircuitScoreRecord => ({ id: 'r', key: sameWorkoutKey('rounds', dc.stations), name: plan.name, date: '2026-12-21', format: 'rounds', score: { kind: 'rounds', rounds: dc.rounds, of: dc.rounds }, stations: [], circuitSets: [], updatedAt: '2026-12-21T07:00:00Z', ...over })
  check('its score today is found', ownCircuitScore([rec({})], v)?.id === 'r')
  check('...never yesterday\'s, another workout\'s, or a removed one', ownCircuitScore([rec({ date: '2026-12-20' }), rec({ name: 'Other' }), rec({ deleted: true }), rec({ key: 'rounds|x' })], v) === null)
}

console.log('\n3. A hotel room is quiet: no landing cardio unless he asks to jump')
{
  const make = (quiet: boolean, format: 'circuit' | 'intervals' = 'circuit', minutes = 37) => designWorkout({ planned: null, minutes, level: 'intermediate', allows: kitAllowance([]), pieces: [], kg: {}, format, caution: false, stop: () => null, quiet })
  const loud = make(false).circuit!.stations
  const quiet = make(true).circuit!.stations
  // The constant binds: without the quiet order this very design holds High Knees.
  check('without it, the same design holds High Knees (the order binds)', loud.includes('High Knees'), loud)
  check('quiet: no High Knees, a station that never lands instead', !quiet.includes('High Knees') && quiet.includes('Shadow Boxing'), quiet)
  check('quiet intervals too', !make(true, 'intervals', 20).circuit!.stations.includes('High Knees'), make(true, 'intervals', 20).circuit!.stations)
  check('quiet in a short block too', !make(true, 'circuit', 10).circuit!.stations.includes('High Knees'), make(true, 'circuit', 10).circuit!.stations)
  const quietFinisher = designNoKitSession({ planned: null, minutes: 30, level: 'intermediate', stop: () => null, quiet: true })
  const loudFinisher = designNoKitSession({ planned: null, minutes: 30, level: 'intermediate', stop: () => null })
  const fin = (s: typeof quietFinisher) => s.items.map(i => String((i as { exercise?: string }).exercise ?? '')).filter(n => ['Burpees', 'Mountain Climbers', 'High Knees', 'Shadow Boxing'].includes(n))
  check('a no-kit session\'s finisher never lands when quiet (Burpees otherwise)', fin(loudFinisher).includes('Burpees') && !fin(quietFinisher).some(n => n === 'Burpees' || n === 'High Knees'), { loud: fin(loudFinisher), quiet: fin(quietFinisher) })
  check('every quiet cardio station really is low impact', quiet.filter(n => getExerciseEntry(n)?.mechanics_tier === 'cardio').every(n => getExerciseEntry(n)?.joint_stress === 'low'), quiet)
  check('jumping he asked for is read', asksForJumps('give me a jumping circuit') && asksForJumps('burpees please') && asksForJumps('some plyo') && !asksForJumps("I'm in a hotel room, give me a circuit"))
  const src = strip(readFileSync('src/lib/workout-designer.ts', 'utf8'))
  check('quiet is where he has no gym, never his own home kit, never when he asked to jump', /quiet:\s*args\.noGym\s*&&\s*!fromProfile\s*&&\s*!args\.jumpsAsked/.test(src))
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('the chat passes his words to it', /jumpsAsked:\s*asksForJumps\(said\)/.test(chat))
}

console.log('\n4. The title is the time it takes')
{
  check('his report: 35 minutes of circuit inside a 37-minute budget reads "35-minute circuit"', circuitTitle('circuit', 37, 35) === '35-minute circuit')
  check('a round ask the design fills reads as asked (30, runs 29)', circuitTitle('circuit', 30, 29) === '30-minute circuit')
  check('...but not when it falls well short (30, runs 26)', circuitTitle('circuit', 30, 26) === '25-minute circuit')
  check('over his minutes: the real time, never his', circuitTitle('intervals', 10, 11.5) === '12-minute intervals')
  check('the design itself is named by it', /^\d+-minute circuit$/.test(design.name) && !/^37-/.test(design.name) && Number(design.name.split('-')[0]) <= design.minutes, design.name)
  check('the coach\'s "37-minute circuit" gives way to the design\'s name', designedName('37-minute circuit', { name: '35-minute circuit', minutes: 35 }) === '35-minute circuit')
  check('a coach name with no minutes stands', designedName('Hotel circuit', { name: '35-minute circuit', minutes: 35 }) === 'Hotel circuit')
  check('a coach name with the right minutes stands', designedName('35 min hotel circuit', { name: '35-minute circuit', minutes: 35 }) === '35 min hotel circuit')
  check('no coach name: the design\'s', designedName('', { name: '35-minute circuit', minutes: 35 }) === '35-minute circuit' && designedName(undefined, { name: 'X', minutes: 5 }) === 'X')
}

console.log('\n5. The workout screen asks the reader')
{
  const sheet = strip(readFileSync('src/components/exercise/OwnWorkoutSheet.tsx', 'utf8'))
  check('a circuit draws the circuit block in place of its exercise cards', /circuit \? \(/.test(sheet) && /<OwnCircuitBlock\b/.test(sheet) && sheet.indexOf('<OwnCircuitBlock') < sheet.indexOf('<LiftCard'))
  check('away from a gym the cardio picks are the no-kit ones', /cardioPresetsFor\(w\.noGym \? null : equipmentAccess\)/.test(sheet))
  check('a circuit he asked for is not thrown away when opened and closed', /!savedAnything && !w\.finishedAtIso && !circuit/.test(sheet))
}

console.log(`\n${ran} checks ran, ${failures} failed`)
process.exit(failures > 0 ? 1 : 0)
