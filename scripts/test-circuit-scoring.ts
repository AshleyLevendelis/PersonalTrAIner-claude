// ---------------------------------------------------------------------------
// CIRCUIT SCORING (his request 19 Dec 2026, "build the circuit scoring after the current work"; Builder C1;
// docs/plans/circuit-scoring.md). Holds:
//   1. the words: "AMRAP", "EMOM", "for time" and "as many rounds" are a design ask, never a mention;
//   2. the designs: an AMRAP's stations and minutes, an EMOM sized inside the minute, a For Time ALWAYS capped, the
//      beginner and health-caution rules, the hard stops;
//   3. the round timer: each format run honestly (AMRAP counts down with a tally, EMOM names the minute's station, For
//      Time counts UP to its cap), and what it hands the score;
//   4. the score: its line, last time beside it, never a judgement word, a first time says nothing of last time;
//   5. circuit sets: what a score logs, and the ONE reader that marks them;
//   6. progression never reads a circuit set (the card's last time, the weight anchor, the testing week's sweep);
//      personal bests still do;
//   7. both sides of the migration;
//   8. the coach's half: the score from HIS words, one save for both surfaces;
//   9. wired on screen;
//  10. a score, its log, its sets and its workout together, sent when the signal returns (22 Dec 2026);
//  11. the plan's own EMOM, AMRAP, circuit and class on the round timer.
// The screen itself is verify:circuit-scoring.
// ---------------------------------------------------------------------------
import { historyRows } from '../src/lib/exercise-history'
import { readFileSync } from 'node:fs'

const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) }, removeItem: k => { store.delete(k) },
  clear: () => store.clear(), key: () => null, length: 0,
} as Storage

import { setSupabaseClient } from '../src/lib/supabase'
import { formatSaid, designAsked } from '../src/lib/offer-rules'
import { designWorkout, kitAllowance, type DesignInput } from '../src/lib/workout-designer'
import { getExerciseEntry } from '../src/lib/exercise-db'
import {
  roundStyleOf, protocolNameOf, roundHeadline, roundSubline, scoredClockMs, scoredLogSummary, blockShape, roundDoneLabel, computeRoundState, roundNow, finishedLogSummary, roundLogAt, type RoundConfig,
} from '../src/lib/timer-engine'
import {
  scoreLine, compareLine, lastScoreFor, scoreIsValid, sameWorkoutKey, putCircuitScore, circuitScores, removeCircuitScore,
  circuitRoundConfig, circuitFormatOf, scoreFromTimer, stationEntriesFor, planCircuitSets, scoreSaid,
  circuitLength, circuitMinutes, runOf, configOfRecord, syncCircuitScores, type CircuitScoreRecord, type CircuitScore, type LastScore,
} from '../src/lib/circuit-score'
import { pregnancyExclusion } from '../src/lib/pregnancy-rules'
import { isCircuitSet, progressionSets } from '../src/lib/circuit-sets'
import { nextOwnSetNumber } from '../src/lib/own-workout'
import { formatRoundConfig } from '../src/lib/training-format'
import { circuitNote, readCircuitNote } from '../src/lib/circuit-note'
import { readRoundsOf, roundsOfLine } from '../src/lib/rounds-of'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail).slice(0, 400)})` : ''}`) }
}
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

// A fake database: every query records what it asked and answers from `rows` (by table).
let tables: Record<string, Record<string, unknown>[]> = {}
const asked: { table: string; op: string; filters: [string, unknown][]; row?: unknown }[] = []
let upsertError: ((row: Record<string, unknown>) => { message: string; code?: string } | null) | null = null
function fakeFrom(table: string) {
  const q = { table, op: 'select', filters: [] as [string, unknown][], row: undefined as unknown }
  asked.push(q)
  const api: Record<string, unknown> = {}
  for (const m of ['select', 'order', 'limit', 'in', 'gte', 'lte']) api[m] = () => api
  api.eq = (c: string, v: unknown) => { q.filters.push([c, v]); return api }
  api.lt = (c: string, v: unknown) => { q.filters.push([`${c}<`, v]); return api }
  api.upsert = (row: Record<string, unknown>) => { q.op = 'upsert'; q.row = row; return Promise.resolve({ error: upsertError ? upsertError(row) : null }) }
  api.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => {
    let data = (tables[table] ?? []).filter(r => q.filters.every(([c, v]) => c.endsWith('<') ? String(r[c.slice(0, -1)]) < String(v) : r[c] === v))
    data = [...data].sort((a, b) => String(b.completed_at ?? '').localeCompare(String(a.completed_at ?? '')))
    return Promise.resolve({ data, error: null }).then(res, rej)
  }
  return api
}
setSupabaseClient({ from: fakeFrom } as never)

const base = (over: Partial<DesignInput>): DesignInput => ({
  planned: null, minutes: 25, level: 'intermediate', allows: kitAllowance(['kettlebell']), pieces: ['kettlebell'], kg: { kettlebell: 16 },
  format: 'amrap', caution: false, stop: () => null, ...over,
})
const seconds = (target: string, name: string) => {
  const e = getExerciseEntry(name)!
  const n = Number(/(\d+)/.exec(target)?.[1] ?? 0)
  if (/\bs$/.test(target)) return n
  if (/each side/.test(target)) return n * 2 * (e.equipment.some(q => q !== 'bodyweight') ? 3 : 2.5)
  if (/kcal|\bm$|skips/.test(target)) return null
  return n * (e.mechanics_tier === 'cardio' ? 1.5 : e.equipment.some(q => q !== 'bodyweight') ? 3 : 2.5)
}

async function main() {
  console.log('1. The words: a scored shape is a design ask, never a mention')
  const cases: [string, string | null, number | null][] = [
    ['give me a 20-minute AMRAP with my kettlebell', 'amrap', 20], ['AMRAP 20', 'amrap', 20], ['EMOM 12 please', 'emom', 12],
    ['can you build me an emom for 15 minutes', 'emom', 15], ['5 rounds for time with dumbbells', 'fortime', null],
    ['give me 4 rounds for time with a 20 minute cap', 'fortime', 20], ['as many rounds as possible in 15 minutes, give me that', 'amrap', null],
    ['I did an AMRAP yesterday', null, null], ["I'm pressed for time today, shorten it", null, null], ['my EMOM class is tonight', null, null],
    ['I want to do it for time', null, null],
  ]
  for (const [m, format, block] of cases) {
    const f = formatSaid(m)
    check(`"${m}" reads as ${format ?? 'no shape'}${block ? `, ${block} minutes the block` : ''}`, f.format === format && (format == null || (f.blockMinutes ?? null) === block) && designAsked(m) === (format != null), f)
  }
  check('"5 rounds for time" keeps his rounds', formatSaid('5 rounds for time with dumbbells').rounds === 5)

  console.log('\n2. The designs')
  for (const level of ['beginner', 'intermediate'] as const) {
    const a = designWorkout(base({ format: 'amrap', level }))
    check(`AMRAP (${level}): an AMRAP of 4-5 stations, its minutes the block, a scored circuit with a target per station`,
      a.format === 'amrap' && a.circuit?.scored?.format === 'amrap' && a.circuit.stations.length >= 4 && a.circuit.stations.length <= 5
      && a.circuit.scored.blockMinutes === 20 && a.circuit.workSeconds === 1200 && a.circuit.scored.targets.length === a.circuit.stations.length && a.minutes === 25, a.circuit)
  }
  check('AMRAP from 20 minutes holds 5 stations, under it 4', designWorkout(base({ format: 'amrap', minutes: 25 })).circuit!.stations.length === 5 && designWorkout(base({ format: 'amrap', minutes: 20 })).circuit!.stations.length === 4)
  check('a beginner AMRAP rests 30 seconds after each round, an intermediate one is not told to', designWorkout(base({ format: 'amrap', level: 'beginner' })).notes.includes('Rest 30 seconds after each round.') && !designWorkout(base({ format: 'amrap' })).notes.includes('Rest 30 seconds after each round.'))
  check('his block minutes win ("AMRAP 12" is 12 minutes of AMRAP, the warm-up on top)', designWorkout(base({ format: 'amrap', blockMinutes: 12, minutes: 17 })).circuit!.scored!.blockMinutes === 12)
  for (const [level, caution, want] of [['intermediate', false, 40], ['beginner', false, 30], ['intermediate', true, 30]] as const) {
    const e = designWorkout(base({ format: 'emom', level, caution, minutes: 30 }))
    const st = e.circuit!.stations
    const work = e.circuit!.scored!.targets.map((t, k) => seconds(t, st[k])).filter((x): x is number => x != null)
    check(`EMOM (${level}${caution ? ', caution' : ''}): every station's work fits inside the minute, about ${want} s, the minutes a whole number of turns`,
      e.circuit!.workSeconds === 60 && e.circuit!.restSeconds === 0 && e.circuit!.rounds === e.circuit!.scored!.blockMinutes
      && e.circuit!.scored!.blockMinutes % st.length === 0 && work.length > 0 && work.every(w => w <= 60 && Math.abs(w - want) <= 8), { work, st, b: e.circuit!.scored!.blockMinutes })
  }
  for (const [level, caution, share] of [['intermediate', false, 0.8], ['beginner', false, 0.7], ['intermediate', true, 0.7]] as const) {
    const f = designWorkout(base({ format: 'fortime', level, caution }))
    const c = f.circuit!
    // Each station is sized to its seconds of work (30, or 25 gentle) and 10 s to move on: the round the design prices.
    const round = c.stations.length * ((level === 'beginner' || caution ? 25 : 30) + 10)
    check(`For Time (${level}${caution ? ', caution' : ''}): ALWAYS a cap, and as many rounds as finish inside ${share * 100}% of it`,
      c.scored!.format === 'fortime' && c.workSeconds === c.scored!.blockMinutes * 60 && c.workSeconds > 0 && c.rounds === Math.max(1, Math.min(10, Math.floor(c.workSeconds * share / round))), { rounds: c.rounds, round, cap: c.workSeconds })
  }
  // WHERE THE SHARE BINDS: a beginner's round is 140 s, so a 15-minute cap holds 4 at 70% and would hold 5 at 80%.
  check('a gentle For Time aims at 70% of the cap: 4 rounds at 15 minutes, where 80% would give 5',
    designWorkout(base({ format: 'fortime', level: 'beginner', minutes: 20 })).circuit!.rounds === 4,
    [designWorkout(base({ format: 'fortime', level: 'beginner', minutes: 20 })).circuit!.rounds, designWorkout(base({ format: 'fortime', minutes: 20 })).circuit!.rounds])
  check('For Time with his rounds keeps them where they fit the cap, and says when they do not',
    designWorkout(base({ format: 'fortime', rounds: 3 })).circuit!.rounds === 3 && designWorkout(base({ format: 'fortime', rounds: 10, blockMinutes: 6, minutes: 11 })).notes.some(n => /rounds? fits? inside the 6-minute cap/.test(n)))
  check('every scored design caps effort at RPE 7 under the health caution, never "go hard"', ['amrap', 'emom', 'fortime'].every(fm => { const n = designWorkout(base({ format: fm as 'amrap', caution: true })).notes; return n.some(x => /RPE 7/.test(x)) && !n.some(x => /Go hard/.test(x)) }))
  check("a beginner's For Time is a pace, not a race (never \"go hard\")", (() => { const n = designWorkout(base({ format: 'fortime', level: 'beginner' })).notes; return n.some(x => /pace, not a race/.test(x)) && !n.some(x => /Go hard/.test(x)) })())
  {
    const m = designWorkout(base({ format: 'amrap', pieces: ['assault_bike', 'rower', 'kettlebell'], allows: kitAllowance(['assault_bike', 'rower', 'kettlebell']) }))
    const t = (n: string) => m.circuit!.scored!.targets[m.circuit!.stations.indexOf(n)]
    check('an AMRAP machine is calories or metres (Assault Bike kcal, Rowing Machine metres)', /^\d+ kcal$/.test(t('Assault Bike') ?? '') && /^\d+ m$/.test(t('Rowing Machine') ?? ''), m.circuit)
    const em = designWorkout(base({ format: 'emom', pieces: ['assault_bike', 'kettlebell'], allows: kitAllowance(['assault_bike', 'kettlebell']) }))
    check('...and an EMOM machine is its seconds', /^\d+ s$/.test(em.circuit!.scored!.targets[em.circuit!.stations.indexOf('Assault Bike')] ?? ''), em.circuit)
  }
  {
    const pregnant = (e: { name: string }) => pregnancyExclusion(e as never, { isPregnant: true } as never) ? 'pregnant' : null
    const all = ['amrap', 'emom', 'fortime'].flatMap(fm => designWorkout(base({ format: fm as 'amrap', pieces: [], allows: kitAllowance([]), kg: {}, stop: e => pregnant(e) })).circuit!.stations)
    check('every move passes the hard stops (pregnant: no impact move in any scored design)', all.length > 0 && all.every(n => !pregnant({ name: n })), all)
  }
  check('no barbell or pull-up to the clock in a scored design', ['amrap', 'emom', 'fortime'].every(fm => designWorkout(base({ format: fm as 'amrap', pieces: ['barbell', 'rack', 'pullup_bar'], allows: kitAllowance(['barbell', 'rack', 'pullup_bar']), kg: {} })).circuit!.stations.every(n => !/Barbell|Pull-Ups/.test(n))))

  console.log('\n3. The round timer runs each format honestly')
  const amrapCfg: RoundConfig = { rounds: 1, workSeconds: 1200, restSeconds: 0, style: 'amrap', stations: ['A', 'B'] }
  const forTimeCfg: RoundConfig = { rounds: 1, workSeconds: 900, restSeconds: 0, style: 'fortime', roundsTarget: 5 }
  const emomCfg: RoundConfig = { rounds: 12, workSeconds: 60, restSeconds: 0, style: 'emom', stations: ['Goblet Squats', 'Push-Ups', 'Plank'], targets: ['10 reps', '12 reps', '40 s'] }
  check('the styles are read back', roundStyleOf(amrapCfg) === 'amrap' && roundStyleOf(forTimeCfg) === 'fortime' && roundStyleOf(emomCfg) === 'emom' && roundStyleOf({ rounds: 8, workSeconds: 20, restSeconds: 10 }) === 'intervals')
  check('an AMRAP counts down (its clock is the time left)', scoredClockMs(amrapCfg, 'work', 600_000) === 600_000)
  check('a For Time counts UP from 0:00 to its cap', scoredClockMs(forTimeCfg, 'work', 900_000) === 0 && scoredClockMs(forTimeCfg, 'work', 300_000) === 600_000 && scoredClockMs(forTimeCfg, 'done', 0) === 900_000)
  check('one block on the engine: an AMRAP of 20 minutes completes at 20:00, never before', !computeRoundState(amrapCfg, new Date(0).toISOString(), 1_199_000).isComplete && computeRoundState(amrapCfg, new Date(0).toISOString(), 1_200_000).isComplete)
  check('the headline names the format, never "Round 1 of 1"', roundHeadline(amrapCfg, 1) === 'AMRAP' && roundHeadline(forTimeCfg, 1) === 'For time')
  check('an AMRAP says to tap +1 round, a For Time names its cap and Done', /\+1 round/.test(roundSubline(amrapCfg, 'work', 1)) && /Cap 15:00/.test(roundSubline(forTimeCfg, 'work', 1)) && /Done/.test(roundSubline(forTimeCfg, 'work', 1)))
{
    // WHAT TO DO NOW (the audit of 22 Dec 2026: the running screen said "Round 1 of 15 · Work" and named no move).
    const at = (c: RoundConfig, phase: 'ready' | 'work' | 'rest', n: number, tally = 0) => roundNow(c, phase, n, tally)
    check("an EMOM names each minute's station in turn, with its target, and the one after", [1, 5, 6].map(n => { const x = at(emomCfg, 'work', n); return `${x.place}|${x.move?.name}, ${x.move?.target}|${x.next?.name}` }).join(' / ')
      === 'Minute 1 of 12|Goblet Squats, 10 reps|Push-Ups / Minute 5 of 12|Push-Ups, 12 reps|Plank / Minute 6 of 12|Plank, 40 s|Goblet Squats', [1, 5, 6].map(n => at(emomCfg, 'work', n)))
    check('...and nothing after its last minute', at(emomCfg, 'work', 12).next === null && at(emomCfg, 'work', 12).move?.name === 'Plank', at(emomCfg, 'work', 12))
    const c15: RoundConfig = { rounds: 15, workSeconds: 40, restSeconds: 20, stations: ['A', 'B', 'C', 'D', 'E'] }
    check('a circuit counts whole rounds and moves, never intervals', at(c15, 'work', 1).place === 'Round 1 of 3 · move 1 of 5' && at(c15, 'work', 7).place === 'Round 2 of 3 · move 2 of 5' && at(c15, 'work', 15).place === 'Round 3 of 3 · move 5 of 5', [1, 7, 15].map(n => at(c15, 'work', n).place))
    check('...the move in work, the next one in its rest and in the get-ready count', at(c15, 'work', 7).move?.name === 'B' && at(c15, 'rest', 7).next?.name === 'C' && at(c15, 'rest', 7).move == null && at(c15, 'ready', 1).next?.name === 'A', [at(c15, 'work', 7), at(c15, 'rest', 7), at(c15, 'ready', 1)])
    check("an AMRAP's count is his taps", at(amrapCfg, 'work', 1, 0).count === '0 rounds' && at(amrapCfg, 'work', 1, 1).count === '1 round' && at(amrapCfg, 'work', 1, 6).count === '6 rounds')
    check("a For Time's count is of its rounds", at(forTimeCfg, 'work', 1, 0).count === '0 of 5 rounds' && at(forTimeCfg, 'work', 1, 2).count === '2 of 5 rounds')
    check('plain intervals name no move and no place of their own', at({ rounds: 8, workSeconds: 20, restSeconds: 10 }, 'work', 3).move == null && at({ rounds: 8, workSeconds: 20, restSeconds: 10 }, 'work', 3).count == null)
    check('a finished AMRAP hands over his taps, not 0 (its end read the block, not the tally)', finishedLogSummary(amrapCfg, 6).scored?.tally === 6)
    check("a watch's log of an AMRAP carries them too", roundLogAt(amrapCfg, 1200, 6).scored?.tally === 6, roundLogAt(amrapCfg, 1200, 6))
  }
  check('the corner names the shape, never "Custom"', protocolNameOf(amrapCfg) === 'AMRAP' && protocolNameOf(forTimeCfg) === 'For time' && protocolNameOf(emomCfg) === 'EMOM' && protocolNameOf({ rounds: 7, workSeconds: 33, restSeconds: 11 }) === 'Custom')
  check('the end and the log name the format', roundDoneLabel(amrapCfg) === "Time's up" && roundDoneLabel(forTimeCfg) === 'Time cap reached' && blockShape(amrapCfg) === 'AMRAP 20 min' && blockShape(forTimeCfg) === 'For time, 15 min cap')
  check('a scored log carries the time run and the tally', (() => { const s = scoredLogSummary(forTimeCfg, { elapsedSeconds: 754, tally: 0 }); return s.scored?.elapsedSeconds === 754 && s.durationMinutes === 13 && s.activityName === 'For time' })())

  console.log('\n4. The config each format runs, and the score it hands over')
  const on = { name: '20-minute AMRAP', date: '2026-09-16', stations: 4, rounds: 1, workSeconds: 1200, restSeconds: 0, names: ['A', 'B', 'C', 'D'], kg: [16, null, null, null] }
  const ca = circuitRoundConfig({ ...on, scored: { format: 'amrap', names: on.names, targets: ['10 reps', '12 reps', '30 s', '8 reps'], blockMinutes: 20 } }, 10)
  const cf = circuitRoundConfig({ ...on, name: '5 rounds for time', rounds: 5, scored: { format: 'fortime', names: on.names, targets: ['1', '2', '3', '4'], blockMinutes: 15 } }, 10)
  const ce = circuitRoundConfig({ ...on, name: '12-minute EMOM', scored: { format: 'emom', names: on.names, targets: ['1', '2', '3', '4'], blockMinutes: 12 } }, 10)
  const cr = circuitRoundConfig({ ...on, name: '30-minute circuit', stations: 4, rounds: 3, workSeconds: 40, restSeconds: 20 }, 10)
  check('an AMRAP is one counted-down block of its minutes, tagged and named', ca.style === 'amrap' && ca.rounds === 1 && ca.workSeconds === 1200 && ca.planned?.activity === '20-minute AMRAP' && ca.stations?.length === 4 && ca.stationKg?.[0] === 16)
  check('a For Time is one block of its cap, with its rounds to pre-fill', cf.style === 'fortime' && cf.workSeconds === 900 && cf.roundsTarget === 5)
  check('an EMOM is a minute a station for its minutes', ce.style === 'emom' && ce.rounds === 12 && ce.workSeconds === 60 && ce.restSeconds === 0)
  check('a rounds circuit is every station a round', cr.rounds === 12 && cr.workSeconds === 40 && !cr.style && circuitFormatOf(cr) === 'rounds')
  check('AMRAP: the tally is the score\'s rounds, reps his to add', JSON.stringify(scoreFromTimer(ca, { scored: { elapsedSeconds: 1200, tally: 6 } })) === JSON.stringify({ kind: 'amrap', rounds: 6, reps: 0 }))
  check('For Time under the cap: the time', JSON.stringify(scoreFromTimer(cf, { scored: { elapsedSeconds: 754, tally: 0 } })) === JSON.stringify({ kind: 'fortime', seconds: 754 }))
  check('For Time at the cap: capped, the rounds his to add', (() => { const s = scoreFromTimer(cf, { scored: { elapsedSeconds: 900, tally: 0 } }); return s.kind === 'fortime' && s.capped === true && s.capSeconds === 900 && s.rounds === 0 })())
  const early = (c: RoundConfig, done: number) => scoreFromTimer(c, { endedEarly: { done, of: c.rounds } })
  // HIS RULING OF 11 DEC 2026: a round ended early is logged as what was done, under one whole round too (22 Dec 2026).
  check('ENDED EARLY, WHAT WAS DONE CAN BE SAVED: 3 of 4 moves, then 2 of 3 rounds + 1 move', scoreLine(early(cr, 3)) === '3 of 4 moves' && scoreIsValid(early(cr, 3)) && scoreLine(early(cr, 9)) === '2 of 3 rounds + 1 move' && scoreLine(early(cr, 8)) === '2 of 3 rounds' && [1, 3, 5, 8, 9, 11].every(n => scoreIsValid(early(cr, n))), [1, 3, 5, 8, 9, 11].map(n => scoreLine(early(cr, n))))
  check('...its minutes by hand are the moves it ran', circuitMinutes(cr, early(cr, 3), null) === Math.max(1, Math.round((3 * cr.workSeconds + 2 * cr.restSeconds) / 60)))
  const klass = formatRoundConfig({ type: 'classes', kind: 'class', stations: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], minutes: 24, rounds: 24, workSeconds: 40, restSeconds: 20, blocks: 2 } as never)!
  check('A CLASS IS COUNTED IN ITS OWN ORDER: half way is 12 of 24 moves, never "1 of 3 rounds"', scoreLine(early(klass, 12)) === '12 of 24 moves' && scoreIsValid(early(klass, 12)) && scoreLine(scoreFromTimer(klass, null)) === '3 of 3 rounds', scoreLine(early(klass, 12)))
  check('...and its first moves are the ones done: A three times, E none', planCircuitSets({ config: klass, score: early(klass, 12), entries: klass.stations!.map(name => ({ name, unit: 'kg_reps' as const, value: 10, kg: 8 })), idOf: n => n, takenOn: () => [] }).map(s => s.exerciseId).join('') === 'AAABBBCCCDDD')
  check('nothing done still saves nothing', !scoreIsValid(early(cr, 0)) && !scoreIsValid(early(klass, 0)) && !scoreIsValid({ kind: 'rounds', rounds: 3, of: 3, moves: { done: 2, of: 5 } }))
  check('every score is read back out of its log', ([early(cr, 3), early(cr, 9), early(klass, 12), scoreFromTimer(ce, { endedEarly: { done: 9, of: 12 } })] as CircuitScore[]).every(s => readCircuitNote(circuitNote({ score: scoreLine(s), shape: 'x', effortSaid: false }))?.score === scoreLine(s)))
  check('...and a day ended early says so in those words', (() => { const r = readRoundsOf('3 of 5 moves · x'); return r?.logged === 3 && r.planned === 5 && roundsOfLine(3, 5, r.noun) === '3 of 5 moves' })())
  check('a rounds circuit not ended early is all of it', JSON.stringify(scoreFromTimer(cr, null)) === JSON.stringify({ kind: 'rounds', rounds: 3, of: 3 }))
  check('an EMOM finished: all its minutes', JSON.stringify(scoreFromTimer(ce, null)) === JSON.stringify({ kind: 'rounds', rounds: 12, of: 12, minutes: true }))
  check('AN EMOM IS MINUTES ALL THE WAY: on the timer, on its score, by hand and to the coach', roundHeadline(ce, 3) === 'Minute 3 of 12' && scoreLine(scoreFromTimer(ce, { endedEarly: { done: 2, of: 12 } })) === '2 of 12 minutes' && scoreLine(scoreSaid('9 rounds', 'emom', 12)!) === '9 of 12 minutes')

  console.log('\n5. The score, last time beside it, never a judgement')
  check('the lines read as written down', scoreLine({ kind: 'amrap', rounds: 6, reps: 3 }) === '6 + 3' && scoreLine({ kind: 'amrap', rounds: 6, reps: 0 }) === '6 rounds'
    && scoreLine({ kind: 'fortime', seconds: 872 }) === '14:32' && scoreLine({ kind: 'fortime', capped: true, capSeconds: 1200, rounds: 4 }) === 'capped at 20:00, 4 rounds'
    && scoreLine({ kind: 'rounds', rounds: 8, of: 10 }) === '8 of 10 rounds')
  const lastOf = (score: CircuitScore, length: string | null = '20 minutes', same = true): LastScore => ({ score, length, same })
  check('"Last time 5 + 12 · today 6 + 3"', compareLine(lastOf({ kind: 'amrap', rounds: 5, reps: 12 }), { kind: 'amrap', rounds: 6, reps: 3 }, '20 minutes') === 'Last time 5 + 12 · today 6 + 3')
  check('a first time says nothing about last time', compareLine(null, { kind: 'amrap', rounds: 6, reps: 3 }) === 'Today 6 + 3' && !/last/i.test(compareLine(null, { kind: 'amrap', rounds: 6, reps: 3 })))
  check('ANOTHER LENGTH IS SAID, both ends, never compared as if the same', compareLine(lastOf({ kind: 'amrap', rounds: 5, reps: 0 }, '10 minutes', false), { kind: 'amrap', rounds: 8, reps: 0 }, '18 minutes') === 'Last time, 10 minutes: 5 rounds · today, 18 minutes: 8 rounds')
  check('...and one whose length was never kept says so', /its length was not kept/.test(compareLine(lastOf({ kind: 'amrap', rounds: 5, reps: 0 }, null, false), { kind: 'amrap', rounds: 8, reps: 0 }, '18 minutes')))
  const judge = /better|worse|best|\bpb\b|well done|great|nice|improv|beat|down on|up on|slower|faster|!/i
  const samples: CircuitScore[] = [{ kind: 'amrap', rounds: 3, reps: 0 }, { kind: 'amrap', rounds: 9, reps: 14 }, { kind: 'fortime', seconds: 600 }, { kind: 'fortime', seconds: 1300 }, { kind: 'fortime', capped: true, capSeconds: 900, rounds: 2 }, { kind: 'rounds', rounds: 1, of: 12 }]
  const lines = samples.flatMap(a => samples.flatMap(b => [compareLine(lastOf(a), b, '20 minutes'), compareLine(lastOf(a, '10 minutes', false), b, '20 minutes')]))
  const words = readFileSync('src/lib/circuit-score-words.ts', 'utf8')
  check('never a judgement word, in any pairing or anywhere in the score words', lines.every(l => !judge.test(l)) && !/better|worse|\bPB\b|well done|great job|nice work|improv/i.test(strip(words)), lines.find(l => judge.test(l)))
  const rec = (id: string, date: string, score: CircuitScore, key = sameWorkoutKey('amrap', ['A', 'B']), updatedAt = `${date}T10:00:00Z`): CircuitScoreRecord => ({ id, key, name: 'x', date, format: 'amrap', score, stations: [], circuitSets: [], updatedAt })
  const recs = [rec('1', '2026-09-01', { kind: 'amrap', rounds: 4, reps: 0 }), rec('2', '2026-09-08', { kind: 'amrap', rounds: 5, reps: 12 }), rec('3', '2026-09-10', { kind: 'amrap', rounds: 9, reps: 0 }, sameWorkoutKey('amrap', ['A', 'C'])), rec('4', '2026-09-20', { kind: 'amrap', rounds: 7, reps: 0 })]
  const lastRounds = (rs: CircuitScoreRecord[], length: string | null = null) => { const l = lastScoreFor(rs, sameWorkoutKey('amrap', ['A', 'B']), '2026-09-16', length); return l && l.score.kind === 'amrap' ? l.score.rounds : null }
  check('last time is the newest score for the SAME workout (format and stations), never another workout\'s, never a later one', lastRounds(recs) === 5)
  {
    const run = (minutes: number) => runOf({ rounds: 1, workSeconds: minutes * 60, restSeconds: 0, style: 'amrap', stations: ['A', 'B'] }, null, minutes)
    const two = [{ ...recs[0], run: run(20) }, { ...recs[1], run: run(10) }]
    const l = lastScoreFor(two, sameWorkoutKey('amrap', ['A', 'B']), '2026-09-16', '20 minutes')
    check('...the last one of the SAME LENGTH, over a newer one of another', l?.same === true && lastRounds(two, '20 minutes') === 4 && lastRounds(two, '10 minutes') === 5, l)
    const none = lastScoreFor(two, sameWorkoutKey('amrap', ['A', 'B']), '2026-09-16', '15 minutes')
    check('...and none of that length: the newest, marked as not the same', none?.same === false && none.length === '10 minutes', none)
    check('a circuit\'s length is its rounds and its on and off, a For Time\'s its rounds, not its cap', circuitLength('rounds', { names: ['A', 'B', 'C', 'D', 'E'], intervals: 15, workSeconds: 40, restSeconds: 20 }) === '3 rounds of 40s on, 20s off'
      && circuitLength('fortime', { names: ['A'], intervals: 1, workSeconds: 900, restSeconds: 0, roundsTarget: 4 }) === '4 rounds' && circuitLength('emom', { names: ['A'], intervals: 14, workSeconds: 60, restSeconds: 0 }) === '14 minutes')
  }
  check('...the same stations in another format are another workout', sameWorkoutKey('amrap', ['A', 'B']) !== sameWorkoutKey('emom', ['A', 'B']) && sameWorkoutKey('amrap', ['A', 'B']) !== sameWorkoutKey('amrap', ['B', 'A']))
  check('...and a removed score is never last time', lastRounds([...recs.slice(0, 2), { ...recs[1], id: '2b', date: '2026-09-15', score: { kind: 'amrap', rounds: 8, reps: 0 }, deleted: true }]) === 5)
  check('a score must hold something done, in whole numbers', !scoreIsValid({ kind: 'amrap', rounds: 0, reps: 0 }) && scoreIsValid({ kind: 'amrap', rounds: 0, reps: 7 }) && !scoreIsValid({ kind: 'fortime', seconds: 0 }) && !scoreIsValid({ kind: 'rounds', rounds: 11, of: 10 }) && !scoreIsValid({ kind: 'amrap', rounds: 2.5, reps: 0 }) && !scoreIsValid({ kind: 'fortime', capped: true, capSeconds: 900, rounds: 0 }) && !scoreIsValid({ kind: 'rounds', rounds: 0, of: 3 }))

  console.log('\n6. Circuit sets: what a score logs, and the one reader that marks them')
  const entries = stationEntriesFor({ rounds: 1, workSeconds: 1200, restSeconds: 0, style: 'amrap', stations: ['Goblet Squats', 'Push-Ups', 'Assault Bike', 'Rowing Machine', 'Plank'], targets: ['10 reps', '12 reps', '10 kcal', '250 m', '30 s'], stationKg: [16, null, null, null, null] })
  check('each station in its own unit, pre-filled from the design', entries.map(e => `${e.unit}:${e.value}${e.kg != null ? `@${e.kg}` : ''}`).join(',') === 'kg_reps:10@16,reps:12,kcal:10,metres:250,seconds:30', entries)
  const sets = planCircuitSets({ config: ca, score: { kind: 'amrap', rounds: 4, reps: 5 }, entries, idOf: n => getExerciseEntry(n) ? n.toLowerCase().replace(/ /g, '-') : null, takenOn: id => id === 'goblet-squats' ? [1, 2, 3] : [] })
  check('a kg × reps station logs one set a whole round, numbered clear of the plan\'s sets of that lift, done or still to do', sets.length === 4 && sets.every(s => s.exerciseId === 'goblet-squats' && s.weightKg === 16 && s.reps === 10) && sets.map(s => s.setNumber).join() === '101,102,103,104', sets)
  check('...and after another circuit of it that day', planCircuitSets({ config: ca, score: { kind: 'amrap', rounds: 2, reps: 0 }, entries, idOf: n => n, takenOn: () => [1, 2, 101, 102] }).map(s => s.setNumber).join() === '103,104')
  check('his own workout numbers its sets past the plan, never past a circuit', nextOwnSetNumber([1, 2, 3, 101, 102], { sets: [] }) === 51 && nextOwnSetNumber([51, 101], { sets: [] }) === 52)
  check('...nothing for a station with no weight, or one left blank', planCircuitSets({ config: ca, score: { kind: 'amrap', rounds: 4, reps: 0 }, entries: entries.map(e => e.unit === 'kg_reps' ? { ...e, value: null } : e), idOf: n => n, takenOn: () => [] }).length === 0)
  check('...and never more than 10 sets a station', planCircuitSets({ config: ca, score: { kind: 'amrap', rounds: 30, reps: 0 }, entries, idOf: n => n, takenOn: () => [] }).length === 10)
  check('an EMOM station logs the minutes it had', planCircuitSets({ config: { ...ce, stations: ['Goblet Squats', 'B', 'C', 'D'] }, score: { kind: 'rounds', rounds: 10, of: 12 }, entries: [entries[0], entries[1], entries[1], entries[1]], idOf: n => n, takenOn: () => [] }).length === 3)
  const U = 'user-circuit'
  check('a set carrying its own mark is a circuit set', isCircuitSet({ circuit: true }, null))
  check('a set with no mark and no score naming it is not', !isCircuitSet({ date: '2026-09-16', exercise_id: 'goblet-squats', set_number: 4 }, U))
  putCircuitScore(U, { id: 's1', key: 'k', name: 'x', date: '2026-09-16', format: 'amrap', score: { kind: 'amrap', rounds: 4, reps: 0 }, stations: [], circuitSets: [{ date: '2026-09-16', exerciseId: 'goblet-squats', setNumber: 4 }], updatedAt: '2026-09-16T10:00:00Z' })
  check('BEFORE THE MIGRATION the score\'s own record marks its sets (a server row read by its completed_at, a phone row by its date)', isCircuitSet({ date: '2026-09-16', exercise_id: 'goblet-squats', set_number: 4 }, U) && isCircuitSet({ completed_at: '2026-09-16T10:05:00Z', exercise_id: 'goblet-squats', set_number: 4 }, U))
  check('...only that set: not its neighbour, not another lift, not another person', !isCircuitSet({ date: '2026-09-16', exercise_id: 'goblet-squats', set_number: 3 }, U) && !isCircuitSet({ date: '2026-09-16', exercise_id: 'push-ups', set_number: 4 }, U) && !isCircuitSet({ date: '2026-09-16', exercise_id: 'goblet-squats', set_number: 4 }, 'someone-else'))
  check('the store keeps it and gives it back', circuitScores(U).some(r => r.id === 's1') && asked.some(a => a.table === 'circuit_scores' && a.op === 'upsert'))
  removeCircuitScore(U, 's1', '2026-09-16T11:00:00Z')
  check('a removed score is gone, and its sets stop being marked', !circuitScores(U).some(r => r.id === 's1') && !isCircuitSet({ date: '2026-09-16', exercise_id: 'goblet-squats', set_number: 4 }, U))

  console.log('\n7. Progression never reads a circuit set; personal bests do')
  const { getLastSessionSets } = await import('../src/lib/set-log-store')
  const { getLastLoggedWeight } = await import('../src/lib/progression-engine')
  const row = (date: string, set: number, kg: number, extra: Record<string, unknown> = {}) => ({
    session_id: `s-${date}`, user_id: U, exercise_id: 'goblet-squats', exercise_name: 'Goblet Squats', set_number: set, weight_kg: kg, reps_completed: 10, rpe: null, unit: 'reps', is_bodyweight: false, is_warmup: false, drop_index: 0, completed_at: `${date}T10:0${set}:00Z`, ...extra,
  })
  tables = { exercise_set_logs: [row('2026-09-09', 1, 20), row('2026-09-09', 2, 20), row('2026-09-14', 1, 16, { circuit: true }), row('2026-09-14', 2, 16, { circuit: true })] }
  const last = await getLastSessionSets(U, 'goblet-squats', '2026-09-16')
  check('the card\'s "last time" skips the newer circuit session and reads the plan\'s own (20 kg, 9 Sep)', last.length === 2 && last.every(s => s.weight_kg === 20 && s.date === '2026-09-09'), last)
  const anchor = await getLastLoggedWeight(U, 'Goblet Squats')
  check('the weight anchor skips a circuit set too', anchor?.weight_kg === 20, anchor)
  tables = { exercise_set_logs: [row('2026-09-09', 1, 20), row('2026-09-14', 5, 16)] }
  putCircuitScore(U, { id: 's2', key: 'k', name: 'x', date: '2026-09-14', format: 'amrap', score: { kind: 'amrap', rounds: 1, reps: 0 }, stations: [], circuitSets: [{ date: '2026-09-14', exerciseId: 'goblet-squats', setNumber: 5 }], updatedAt: '2026-09-14T10:00:00Z' })
  const lastPre = await getLastSessionSets(U, 'goblet-squats', '2026-09-16')
  check('...before the migration too (the row has no mark; the score names it)', lastPre.length === 1 && lastPre[0].weight_kg === 20, lastPre)
  check('progressionSets takes out exactly the circuit sets', progressionSets([{ circuit: true }, { circuit: false }, {}], U).length === 2)
  const engine = strip(readFileSync('src/lib/calibration-anchor.ts', 'utf8'))
  const ramp = strip(readFileSync('src/lib/ramp-done.ts', 'utf8'))
  check('the testing week\'s sweep and its finish anchor read through progressionSets', /getSetsForDates\(profileId, dates\)\.then\(m => progressionSetsByDate\(m, profileId\)\)/.test(engine) && /progressionSets\(await getSetsForDate\(profileId, sessionDate\), profileId\)/.test(engine))
  check('...and so does the block build-up\'s', /getSetsForDates\(profileId, dates, \{ throwOnFail: true \}\)\.then\(m => progressionSetsByDate\(m, profileId\)\)/.test(ramp))
  const pr = strip(readFileSync('src/lib/pr-engine.ts', 'utf8'))
  const hist = strip(readFileSync('src/lib/exercise-history.ts', 'utf8'))
  // RE-ANCHORED 20 Dec 2026 on the PROPERTY (the forecast now reads history with `progression`, which asks isCircuitSet):
  // history and bests, read as they are by default, still count a circuit set.
  const circuitRow = { session_id: 's1', completed_at: '2026-12-14T10:00:00Z', exercise_id: 'x', set_number: 2, weight_kg: 60, reps_completed: 10, rpe: null, is_bodyweight: false, drop_index: 0, circuit: true }
  check('personal bests and history never ask isCircuitSet: a circuit set counts there', !/isCircuitSet|progressionSets/.test(pr) && historyRows([circuitRow], 'u1').length === 1 && /!opts\.progression \|\| !isCircuitSet\(/.test(hist))

  console.log('\n8. Both sides of the migration')
  const sql = readFileSync('supabase/migrations/20261219120000_circuit_scoring.sql', 'utf8')
  check('the migration adds the mark (default false) and the scores table with its owner rules', /ALTER TABLE exercise_set_logs ADD COLUMN IF NOT EXISTS circuit boolean NOT NULL DEFAULT false/.test(sql) && /CREATE TABLE IF NOT EXISTS circuit_scores/.test(sql) && (sql.match(/ON circuit_scores FOR (SELECT|INSERT|UPDATE|DELETE)/g) ?? []).length === 4 && /ENABLE ROW LEVEL SECURITY/.test(sql))
  const store2 = strip(readFileSync('src/lib/set-log-store.ts', 'utf8'))
  check('a set write naming `circuit` retries without it on a missing column, never losing the set', /if \(set\.circuit != null && isMissingColumnError\(error, 'circuit'\)\) \{[\s\S]{0,120}const \{ circuit: _c, \.\.\.without \} = full[\s\S]{0,80}error = await attempt\(without, CONFLICT_WITH_DROP\)/.test(store2))
  check('...and an ordinary set never names it', /\.\.\.\(set\.circuit \? \{ circuit: true \} : \{\}\)/.test(store2))
  const cs = strip(readFileSync('src/lib/circuit-score.ts', 'utf8'))
  check('the scores are read with select(\'*\'), and a missing table leaves the phone\'s copy', /from\('circuit_scores'\)\.select\('\*'\)/.test(cs) && /if \(error \|\| !Array\.isArray\(data\)\) return/.test(cs))

  console.log('\n9. The coach\'s half: the score from HIS words, one save for both surfaces')
  const said: [string, Parameters<typeof scoreSaid>[1], string | null][] = [
    ['did the circuit, 6 rounds plus 3', 'amrap', '6 + 3'], ['got 6 rounds and 3 reps', 'amrap', '6 + 3'], ['6+3', 'amrap', '6 + 3'], ['seven rounds', 'amrap', '7 rounds'],
    ['finished in 14:32', 'fortime', '14:32'], ['took me 14 minutes 32', 'fortime', '14:32'], ['hit the cap, 4 rounds done', 'fortime', 'capped at 20:00, 4 rounds'],
    ['finished the emom', 'emom', '12 of 12 minutes'], ['got all of them done, every minute', 'emom', '12 of 12 minutes'], ['only got through 3 of 5 moves', 'rounds', '3 of 5 moves'], ['8 of 10', 'rounds', '8 of 10 rounds'], ['managed 9 rounds', 'rounds', '9 of 10 rounds'],
    ['that was hard', 'amrap', null], ['loved it', 'fortime', null],
  ]
  for (const [m, f, want] of said) {
    const s = scoreSaid(m, f, f === 'emom' ? 12 : 10, 1200)
    check(`"${m}" (${f}) reads ${want ?? 'no score'}`, (s ? scoreLine(s) : null) === want, s)
  }
  const fn = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  const handler = fn.slice(fn.indexOf('if (name === "propose_circuit_score")'), fn.indexOf('if (name === "propose_circuit_log")'))
  check('the coach\'s server declares the tool and hands the app only the date, never a number of the model\'s', /name: "propose_circuit_score"/.test(fn) && /kind: "propose_circuit_score", rawArgs: \{ date: context\.current_local_date \}/.test(handler) && !/args\.(score|rounds|reps|time)/.test(handler))
  check('the coach\'s own-workout tool takes the three formats', /enum: \["strength", "circuit", "intervals", "amrap", "emom", "fortime"\]/.test(fn))
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  const build = chat.slice(chat.indexOf('const buildCircuitScoreProposal'), chat.indexOf('const buildCircuitLogProposal'))
  check('the app reads the score from his words (scoreSaid) and asks when they hold none', /const score = scoreSaid\(said, format,/.test(build) && /refusal: CIRCUIT_SCORE_WORDS\.coachUnread\(format\)/.test(build) && /buildCircuitScoreProposal\(userSaid\)/.test(chat))
  const confirmAt = chat.indexOf("row.kind === 'propose_circuit_score') {")
  const confirm = confirmAt < 0 ? '' : chat.slice(confirmAt, chat.indexOf("row.kind === 'propose_circuit_log') {", confirmAt))
  check('the coach\'s Apply saves through the sheet\'s own function, and leaves the stations and the effort as his sheet wrote them', /saveCircuitScore\(\{[\s\S]*entries: null, effort: undefined[\s\S]*\}\)/.test(confirm))
  const sheet = strip(readFileSync('src/components/timers/CircuitScoreSheet.tsx', 'utf8'))
  check('...and the sheet saves through it, the stations only when he opened them', /saveCircuitScore\(\{[\s\S]*entries: stationsOpen \? entries : /.test(sheet))
  const save = strip(readFileSync('src/components/timers/circuit-score-save.ts', 'utf8'))
  check('the save writes the marks BEFORE the sets, and every set it logs is marked circuit', save.indexOf('putCircuitScore(') > 0 && save.indexOf('putCircuitScore(') < save.indexOf('args.logOwnSet(') && /circuit: true/.test(save))

  console.log('\n10. Wired on screen')
  const tools = strip(readFileSync('src/components/ToolsTab.tsx', 'utf8'))
  check('a designed circuit\'s round (tagged for today), and the plan\'s own EMOM, AMRAP, circuit or class, opens the score, never "What was this block?"', /const designedRound = plannedRound \? \(endsOnAScore\(plannedRound\.config\) \? plannedRound\.config : null\)\s*: timers\.roundConfig\?\.planned && timers\.roundConfig\.planned\.date === todayDate \? timers\.roundConfig : null/.test(tools) && /designedRound \? \(\s*roundToLog \? \(\s*<Suspense fallback=\{null\}>\s*<CircuitScoreSheet/.test(tools))
  const card = strip(readFileSync('src/components/timers/RoundCard.tsx', 'utf8'))
  const field = strip(readFileSync('src/components/timers/RoundField.tsx', 'utf8'))
  check('the card and the full screen both carry the AMRAP\'s +1 round and the For Time\'s Done', [card, field].every(t => /data-round-tally/.test(t) && /timers\.addRoundTally\(1\)/.test(t) && /forTimeDone \? 'Done'/.test(t) && /if \(forTimeDone\) \{ logScored\(\); return \}/.test(t)))
  check('the receipt\'s Start runs each format through circuitRoundConfig, its label naming the format (circuitPillShape: AMRAP / EMOM / For time, test:live-report-dec20)', /timers\.startRound\(circuitRoundConfig\(cc, intervalLeadIn\), 'plan'\)/.test(chat) && /`\$\{circuitPillShape\(cc\)\} · \$\{startLabel\(intervalLeadIn\)\}`/.test(chat))

  console.log('\n11. A score, its log, its sets and its workout move together (the audit of 22 Dec 2026)')
  {
    const { saveCircuitScore, undoCircuitScore } = await import('../src/components/timers/circuit-score-save')
    const { readCardioLogsForDate, removeCardioLog, restoreCardioLog } = await import('../src/lib/cardio-log-store')
    const { ownWorkoutsOn, saveOwnWorkout, newOwnWorkout } = await import('../src/lib/own-workout')
    const { getLocalSetsForDate, saveSet, deleteSet, putBackCircuitSet } = await import('../src/lib/set-log-store')
    const { deleteCircuitScore, circuitLogRestored } = await import('../src/lib/circuit-day')
    const { rpeSaid, readCircuitNote } = await import('../src/lib/circuit-note')
    const { cardioLine } = await import('../src/lib/cardio-lines')
    tables = {}
    const P = 'person-22', D = '2026-09-16', NAME = '20-minute AMRAP'
    const config: RoundConfig = { rounds: 1, workSeconds: 1200, restSeconds: 0, style: 'amrap', stations: ['Goblet Squats', 'Push-Ups'], targets: ['10 reps', '12 reps'], stationKg: [16, null], planned: { activity: NAME, date: D } }
    const own = (input: Parameters<typeof saveSet>[0]) => saveSet(input)
    const args = (rounds: number, over: Record<string, unknown> = {}) => ({ profileId: P, date: D, name: NAME, config, score: { kind: 'amrap' as const, rounds, reps: 0 }, entries: stationEntriesFor(config), effort: null, timerMinutes: 14, liveWeek: 2, taken: () => [1, 2, 3, ...setsNow()], logOwnSet: own, nowIso: `${D}T10:00:00Z`, ...over })
    const logs = async () => (await readCardioLogsForDate(P, D)).rows
    const setsNow = () => getLocalSetsForDate(P, D).rows.map(r => r.set_number).sort((a, b) => a - b)
    ;(await import('../src/lib/gp-hold-now')).noteGpHold({ id: P, health_symptoms: null }) // not waiting for a GP
    const own1 = newOwnWorkout(D, 'live', `${D}T09:30:00Z`)
    saveOwnWorkout(P, { ...own1, name: NAME })
    const first = await saveCircuitScore(args(4))
    check('one save: one log carrying the score, sets clear of his own 3, the workout finished with its score', typeof first !== 'string' && (await logs()).length === 1 && (await logs())[0].notes?.startsWith('4 rounds · ') === true && setsNow().join() === '101,102,103,104' && !!ownWorkoutsOn(P, D)[0].finishedAtIso && ownWorkoutsOn(P, D)[0].scoreLine === '4 rounds', { first, l: await logs(), s: setsNow(), w: ownWorkoutsOn(P, D) })
    const said = (await logs())[0]
    check('no effort given: kept as prescribed (RPE 7) for the sums, and no screen says one', said.intensity_rpe === 7 && rpeSaid(said) === null && !/Hard|Steady|Easy/.test(cardioLine(said)), { rpe: said.intensity_rpe, line: cardioLine(said) })
    const second = await saveCircuitScore(args(5, { entries: null, effort: undefined, timerMinutes: null }))
    check('told again, it CHANGES: one score, one log, the timer\'s own minutes kept (14, ended early), its sets written again', typeof second !== 'string' && second.before != null && circuitScores(P).length === 1 && (await logs()).length === 1 && (await logs())[0].notes?.startsWith('5 rounds · ') === true && (await logs())[0].duration_minutes === 14 && setsNow().join() === '101,102,103,104,105', { n: circuitScores(P).length, l: await logs(), s: setsNow() })
    check("...and the receipt's Undo puts back what it said before", typeof second !== 'string' && await undoCircuitScore(P, second, own, `${D}T10:20:00Z`) && (await logs()).length === 1 && (await logs())[0].notes?.startsWith('4 rounds · ') === true && setsNow().join() === '101,102,103,104', { l: await logs(), s: setsNow() })
    await saveCircuitScore(args(4, { effort: 'hard' }))
    check('a tapped effort is said', rpeSaid((await logs())[0]) != null && /Hard/.test(cardioLine((await logs())[0])), cardioLine((await logs())[0]))
    // A second circuit that day with the same lift in it: beside the first one's sets, never over them.
    const other = await saveCircuitScore(args(2, { name: 'Second circuit' }))
    check('a second circuit of the same lift that day writes over none of the first one\'s sets', typeof other !== 'string' && setsNow().join() === '101,102,103,104,105,106' && await deleteCircuitScore(P, circuitScores(P).find(r => r.name === 'Second circuit')!) && setsNow().join() === '101,102,103,104', setsNow())
    const log = (await logs())[0]
    check('its log taken off takes the score, its sets and the "done" with it', await removeCardioLog(log) && circuitScores(P).length === 0 && setsNow().length === 0 && (await logs()).length === 0 && !ownWorkoutsOn(P, D)[0]?.finishedAtIso, { s: setsNow(), w: ownWorkoutsOn(P, D) })
    restoreCardioLog(log)
    await new Promise(r => setTimeout(r, 50)) // the score follows its log once its code is fetched
    check('...and its Undo brings all four back', circuitScores(P).length === 1 && setsNow().join() === '101,102,103,104' && (await logs()).length === 1 && ownWorkoutsOn(P, D)[0]?.scoreLine === '4 rounds', { n: circuitScores(P).length, s: setsNow(), l: (await logs()).length, w: ownWorkoutsOn(P, D) })
    check('deleting the score takes the log too', circuitScores(P).length === 1 && await deleteCircuitScore(P, circuitScores(P)[0]) && circuitScores(P).length === 0 && (await logs()).length === 0 && setsNow().length === 0)

    // A REAL SET IS NEVER THE SCORE'S (22 Dec 2026). Marks saved 19 to 22 Dec sit on the plan's own numbers, so that is the
    // case that binds: he clears the circuit's rows off his press and logs his three real sets.
    const real = (n: number, extra: Record<string, unknown> = {}) => saveSet({ userId: P, date: D, weekNumber: 1, day: 'Wednesday', exerciseId: 'goblet-squats', exerciseName: 'Goblet Squats', setNumber: n, weightKg: 24, repsCompleted: 12, ...extra })
    const press = () => getLocalSetsForDate(P, D).rows.filter(r => r.exercise_id === 'goblet-squats').map(r => `${r.set_number}:${r.weight_kg}${r.circuit ? 'c' : ''}`).sort().join()
    const oldScore = (numbers: number[]) => {
      for (const n of numbers) putBackCircuitSet({ userId: P, date: D, weekNumber: 1, day: 'Wednesday', exerciseId: 'goblet-squats', exerciseName: 'Goblet Squats', setNumber: n, weightKg: 16, repsCompleted: 10 })
      const r = { ...rec('old', D, { kind: 'amrap', rounds: 3, reps: 0 }), name: NAME, stations: [{ name: 'Goblet Squats', unit: 'kg_reps' as const, value: 10, kg: 16 }], circuitSets: numbers.map(n => ({ date: D, exerciseId: 'goblet-squats', setNumber: n })), run: runOf(ca, null, 20) }
      putCircuitScore(P, r)
      return r
    }
    oldScore([1, 2, 3])
    check('(the case that binds: three circuit sets on the plan\'s own numbers)', press() === '1:16c,2:16c,3:16c', press())
    for (const n of [1, 2]) deleteSet({ userId: P, date: D, exerciseId: 'goblet-squats', setNumber: n, isWarmup: false, dropIndex: 0 })
    check('a set he deletes is let go of by its score', circuitScores(P)[0].circuitSets.map(m => m.setNumber).join() === '3', circuitScores(P)[0].circuitSets)
    for (const n of [1, 2, 3]) real(n)
    check('a real set saved where a circuit\'s was, is a real set: read by progression, and no longer the score\'s', press() === '1:24,2:24,3:24' && circuitScores(P)[0].circuitSets.length === 0 && [1, 2, 3].every(n => !isCircuitSet({ date: D, exercise_id: 'goblet-squats', set_number: n }, P)), { p: press(), m: circuitScores(P)[0].circuitSets })
    await deleteCircuitScore(P, circuitScores(P)[0])
    check('DELETING THE SCORE LEAVES HIS REAL SETS', circuitScores(P).length === 0 && press() === '1:24,2:24,3:24', press())
    // ...and the Undo of a score already taken off never writes over a set he has logged since.
    for (const n of [1, 2, 3]) deleteSet({ userId: P, date: D, exerciseId: 'goblet-squats', setNumber: n, isWarmup: false, dropIndex: 0 })
    const gone = oldScore([1, 2, 3])
    await deleteCircuitScore(P, circuitScores(P)[0])
    real(1)
    circuitLogRestored({ user_id: P, date: D, activity_name: NAME, notes: `${scoreLine(gone.score)} · AMRAP 20 min` } as never)
    check('...nor does the Undo of a score write over one', press() === '1:24,2:16c,3:16c', press())
    await deleteCircuitScore(P, circuitScores(P)[0])
    check('...and taking it off once more leaves his real one', press() === '1:24', press())
    deleteSet({ userId: P, date: D, exerciseId: 'goblet-squats', setNumber: 1, isWarmup: false, dropIndex: 0 })
    // ONE CIRCUIT SET DELETED, THEN PUT BACK (the re-check of 22 Dec 2026).
    const { scoreHolding, putBackSetOfScore } = await import('../src/lib/circuit-day')
    const set3 = { exerciseId: 'goblet-squats', setNumber: 103 }
    const asWas = { userId: P, date: D, weekNumber: 1, day: 'Wednesday', exerciseId: 'goblet-squats', exerciseName: 'Goblet Squats', setNumber: 103, weightKg: 16, repsCompleted: 10 }
    oldScore([101, 102, 103])
    const holder = scoreHolding(P, D, set3)
    check('the score holding a set is known, and none holds a number it did not log', holder === 'old' && scoreHolding(P, D, { ...set3, setNumber: 104 }) === null && scoreHolding(P, '2026-09-15', set3) === null, holder)
    deleteSet({ userId: P, date: D, ...set3, isWarmup: false, dropIndex: 0 })
    check('(deleted: off his log, and off the score)', press() === '101:16c,102:16c' && scoreHolding(P, D, set3) === null)
    check('PUT BACK IT IS THE CIRCUIT\'S AGAIN, on its score: before the migration too, when only the score can say so', putBackSetOfScore(P, holder, asWas) && press() === '101:16c,102:16c,103:16c' && isCircuitSet({ date: D, exercise_id: 'goblet-squats', set_number: 103 }, P), press())
    deleteSet({ userId: P, date: D, ...set3, isWarmup: false, dropIndex: 0 })
    await deleteCircuitScore(P, circuitScores(P)[0])
    check('...and with its score deleted since, nothing comes back on its own', putBackSetOfScore(P, holder, asWas) === false && press() === '', press())
    check('A DAY THAT CANNOT BE READ takes no weighted set: nothing is saved at all', await saveCircuitScore(args(3, { taken: null })) === 'day_unread' && circuitScores(P).length === 0 && (await logs()).length === 0 && setsNow().length === 0)
    check('...but a score with no weights still saves there', typeof await saveCircuitScore(args(3, { taken: null, entries: [] })) !== 'string' && (await logs()).length === 1)
    check('0 rounds saves nothing', await saveCircuitScore(args(0)) === 'not_saved')
    const cir: RoundConfig = { rounds: 15, workSeconds: 40, restSeconds: 20, stations: ['A', 'B', 'C', 'D', 'E'] }
    check("by hand, the minutes are the timer's: 15 for 3 rounds of 5 at 40 on, 20 off (10 before: the rests left out)", circuitMinutes(cir, { kind: 'rounds', rounds: 3, of: 3 }, null) === 15 && circuitMinutes(cir, { kind: 'rounds', rounds: 1, of: 3 }, null) === 5, circuitMinutes(cir, { kind: 'rounds', rounds: 3, of: 3 }, null))
    check("a For Time's minutes are his time, or the cap", circuitMinutes(forTimeCfg, { kind: 'fortime', seconds: 680 }, null) === 11 && circuitMinutes(forTimeCfg, { kind: 'fortime', capped: true, capSeconds: 900, rounds: 3 }, null) === 15)
    check('a For Time by hand is blank, never "you hit the cap"', JSON.stringify(scoreFromTimer(cf, null)) === JSON.stringify({ kind: 'fortime', seconds: 0 }) && !scoreIsValid(scoreFromTimer(cf, null)))
    const kept = configOfRecord({ ...rec('k', D, { kind: 'amrap', rounds: 4, reps: 0 }), run: runOf(ca, null, 20) })
    check('a saved score opens again as the round it was', kept?.workSeconds === 1200 && kept.style === 'amrap' && kept.stations?.join() === 'A,B,C,D' && kept.stationKg?.[0] === 16 && configOfRecord(rec('k', D, { kind: 'amrap', rounds: 4, reps: 0 })) === null, kept)
    check('a note of his own is never read as a score', readCircuitNote('felt good, 3 rounds') === null && readCircuitNote('10 rounds · 3 min on, 1 min off') === null)

    // Offline: the phone keeps it, and it is SENT when the signal returns.
    const Q = 'person-offline'
    upsertError = () => ({ message: 'Failed to fetch' })
    const sent = () => asked.filter(a => a.table === 'circuit_scores' && a.op === 'upsert' && (a.row as { user_id: string }).user_id === Q)
    putCircuitScore(Q, { ...rec('q1', D, { kind: 'amrap', rounds: 4, reps: 0 }), run: runOf(ca, null, 20) })
    await new Promise(r => setTimeout(r, 0))
    const tried = sent().length
    upsertError = null
    tables = { circuit_scores: [] }
    await syncCircuitScores(Q)
    const out = sent()[tried]?.row as { id: string; score: { rounds: number; run?: { workSeconds: number } } } | undefined
    check('a score saved offline is sent once there is signal, with its length', tried === 1 && out?.id === 'q1' && out.score.rounds === 4 && out.score.run?.workSeconds === 1200, { tried, out })
    tables = { circuit_scores: [out as unknown as Record<string, unknown>] }
    await syncCircuitScores(Q)
    check('...and not again once it is there', sent().length === tried + 1, sent().length)
    tables = { circuit_scores: [{ ...(out as unknown as Record<string, unknown>), score: { kind: 'amrap', rounds: 7, reps: 0 }, updated_at: '2026-09-17T10:00:00+00:00' }] }
    await syncCircuitScores(Q)
    const got = circuitScores(Q)[0]
    check("a newer one from his other phone wins, and is not sent back", got?.score.kind === 'amrap' && got.score.rounds === 7 && sent().length === tried + 1, got)
  }

  console.log("\n12. The plan's own formats run as themselves (the audit of 22 Dec 2026: none reached the round timer)")
  {
    const { plannedRoundsOf, endsOnAScore } = await import('../src/lib/planned-rounds')
    const { formatActivity } = await import('../src/lib/training-format')
    const { splitActivity, cardioLine } = await import('../src/lib/cardio-lines')
    const fmt = (over: Record<string, unknown>) => ({ type: 'hiit', kind: 'emom', stations: ['Kettlebell Swings', 'Goblet Squats'], minutes: 14, rounds: 14, workSeconds: 60, restSeconds: 0, reps: 10, ...over }) as never
    const cfg = (over: Record<string, unknown>) => plannedRoundsOf({ activity: formatActivity(fmt(over)), format: fmt(over), duration: 14 } as never)
    const e = cfg({}), a = cfg({ kind: 'amrap', rounds: 1, workSeconds: 840 }), c = cfg({ type: 'circuits', kind: 'circuit', stations: ['A', 'B', 'C', 'D'], rounds: 12, workSeconds: 40, restSeconds: 20, reps: undefined })
    check('an EMOM of 14 minutes is a minute a round, each move with its reps', e?.style === 'emom' && e.rounds === 14 && e.workSeconds === 60 && roundNow(e, 'work', 2, 0).move?.name === 'Goblet Squats' && roundNow(e, 'work', 2, 0).move?.target === '10 reps', e)
    check('an AMRAP is one count-down with his rounds', a?.style === 'amrap' && a.rounds === 1 && a.workSeconds === 840 && a.stations?.length === 2, a)
    check('a circuit is its stations in turn, in whole rounds', !!c && !c.style && roundNow(c, 'work', 5, 0).place === 'Round 2 of 3 · move 1 of 4' && roundNow(c, 'work', 5, 0).move?.name === 'A', c)
    const k = cfg({ type: 'classes', kind: 'class', stations: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], blocks: 2, rounds: 16, workSeconds: 40, restSeconds: 20, reps: undefined })
    check('a class works its first four moves over before the next four', !!k && [1, 5, 8, 9, 16].map(n => roundNow(k, 'work', n, 0).move?.name).join() === 'A,A,D,E,H', k)
    check('every one of them ends on the score sheet; plain intervals do not', [e, a, c, k].every(x => endsOnAScore(x)) && !endsOnAScore({}))
    check('an eased one keeps its easy pace: no EMOM or AMRAP against the clock', cfg({ kind: 'amrap', rounds: 6, workSeconds: 40, restSeconds: 20, eased: true })?.style == null)
    check('its name is the format, never the whole station list', splitActivity(formatActivity(fmt({}))).name === 'EMOM' && cardioLine({ activity_name: formatActivity(fmt({})), duration_minutes: 14, intensity_rpe: 8, notes: '14 of 14 rounds · EMOM 14 min · circuit, effort not given' } as never) === 'EMOM · 14 of 14 rounds · 14 min')
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.log(`${failures} FAILED.`); process.exit(1) }
  console.log('Circuit scoring holds.')
}
main().catch(e => { console.log(`FAIL: crashed: ${e?.stack ?? e}`); console.log(`\n${ran} checks ran.`); process.exit(1) })
