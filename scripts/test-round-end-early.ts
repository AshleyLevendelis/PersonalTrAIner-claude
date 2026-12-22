// ---------------------------------------------------------------------------
// test:round-end-early — END AND LOG A ROUND BEFORE ITS LAST ROUND (his report 11 Dec 2026).
//
// The round timer paused in the rest after round 4 of 5 offered only Resume and Reset: "There's no way to end and log
// a workout on a round timer if all rounds haven't been completed." The lead's UX, the rule CSCS (mine):
//   - rounds done are the work intervals finished; one cut short counts only at half its work time or more;
//   - minutes are the time actually run, the countdown and every pause left out;
//   - zero rounds done offers nothing to log (Reset only);
//   - the log's note opens "4 of 5 rounds", and every screen that says the day is done reads it back (one reader).
// The button itself, the effort tap and the day's "4 of 5 rounds" on screen are verify:round-end-early's.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join } from 'path'
import { roundsDoneAt, roundEndedEarlySummary, roundLogAt, roundLogSummary, type RoundConfig } from '../src/lib/timer-engine'
import { countsAsSessionLog, readRoundsOf, roundsOfLine, watchPlannedLog } from '../src/lib/rounds-of'
import { classifyDay } from '../src/hooks/useTrainingWeek'
import { dayShortOfPlan, sessionRoundCount } from '../src/lib/session-count'
import { dayLabel } from '../src/lib/week-glyphs'
import { formatCardioLogsForAI } from '../src/lib/daily-tracking'
import { weekDayRow } from '../src/lib/exercise-week'
import { applyWatchTimerCommand, type WatchTimerApi } from '../src/lib/watch-timer-control'
import type { CardioLog, WorkoutDay } from '../src/lib/types'
import type { TrainingWeekDay } from '../src/hooks/useTrainingWeek'

const ROOT = join(import.meta.dirname, '..')
let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`) }
}
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

// His session: 5 × 3 min work, 1 min rest, with a 10 s countdown. Ms from the anchor (countdown included).
const C: RoundConfig = { rounds: 5, workSeconds: 180, restSeconds: 60, leadInSeconds: 10 }
const LEAD = 10_000
const at = (sec: number) => LEAD + sec * 1000

console.log('\n§1 Rounds done: the work intervals finished, one cut short counts at half its work or more')
check('in the rest after round 4 of 5: 4 rounds', roundsDoneAt(C, at(4 * 180 + 3 * 60 + 30)).rounds === 4, roundsDoneAt(C, at(4 * 180 + 3 * 60 + 30)))
check('the instant round 4\'s work ends: 4', roundsDoneAt(C, at(4 * 180 + 3 * 60)).rounds === 4)
// Round 5's work starts at 4 × 240 = 960 s. Half of 180 is 90.
check('round 5 at 89 s of 180 (under half): still 4', roundsDoneAt(C, at(960 + 89)).rounds === 4, roundsDoneAt(C, at(960 + 89)))
check('round 5 at 90 s of 180 (exactly half): 5', roundsDoneAt(C, at(960 + 90)).rounds === 5, roundsDoneAt(C, at(960 + 90)))
check('round 1 at 89 s: 0 rounds', roundsDoneAt(C, at(89)).rounds === 0)
check('round 1 at 90 s: 1 round', roundsDoneAt(C, at(90)).rounds === 1)
check('in the countdown: 0 rounds and 0 seconds', roundsDoneAt(C, 5_000).rounds === 0 && roundsDoneAt(C, 5_000).seconds === 0, roundsDoneAt(C, 5_000))

console.log('\n§2 Minutes: the time actually run, the countdown left out')
const r4 = roundsDoneAt(C, at(4 * 180 + 3 * 60 + 30))
check('seconds run = work and rest so far, never the countdown', Math.abs(r4.seconds - (4 * 180 + 3 * 60 + 30)) < 0.001, r4)
const s4 = roundEndedEarlySummary(C, at(4 * 180 + 3 * 60 + 30))
check('minutes: 15.5 min run logs 16, not the 19 the whole session would', s4?.durationMinutes === 16, s4)
check('minutes are never floored to 0 (one 30 s round logs 1)', roundEndedEarlySummary({ rounds: 5, workSeconds: 30, restSeconds: 30, leadInSeconds: 0 }, 31_000)?.durationMinutes === 1)

console.log('\n§3 The summary: "4 of 5 rounds" at the head of the note, the count carried')
check('note opens "4 of 5 rounds"', s4?.detail.startsWith('4 of 5 rounds · ') === true, s4?.detail)
check('note keeps the shape: "4 of 5 rounds · 5 × 3 min, 1 min rest"', s4?.detail === '4 of 5 rounds · 5 × 3 min, 1 min rest', s4?.detail)
check('endedEarly carries the count', s4?.endedEarly?.done === 4 && s4?.endedEarly?.of === 5, s4?.endedEarly)
check('the note reads back through the one reader', JSON.stringify(readRoundsOf(s4?.detail)) === JSON.stringify({ logged: 4, planned: 5, noun: 'rounds' }), readRoundsOf(s4?.detail))
check('the words are the one line', roundsOfLine(4, 5) === '4 of 5 rounds')

console.log('\n§4 Zero rounds: nothing to log (Reset only); a finished round logs whole')
check('zero rounds done: no summary', roundEndedEarlySummary(C, at(60)) === null)
check('in the countdown: no summary', roundEndedEarlySummary(C, 3_000) === null)
const total = LEAD + (5 * 180 + 4 * 60) * 1000
check('a complete round is Log session\'s, not End and log\'s', roundEndedEarlySummary(C, total) === null)
check('roundLogAt: complete gives the whole round', JSON.stringify(roundLogAt(C, total)) === JSON.stringify(roundLogSummary(C)))
check('roundLogAt: early gives what was done', roundLogAt(C, at(4 * 180 + 3 * 60 + 30))?.detail === s4?.detail)
// A round switched mid-session (carried): the count is the SESSION's.
const switched: RoundConfig = { rounds: 5, workSeconds: 40, restSeconds: 20, leadInSeconds: 0, carried: { rounds: 3, seconds: 180 } }
const sw = roundEndedEarlySummary(switched, 2 * 60_000 + 10_000)
check('after a protocol switch, the count is over the session (3 carried + 2 = 5 of 8)', sw?.endedEarly?.done === 5 && sw?.endedEarly?.of === 8 && sw.detail.startsWith('5 of 8 rounds · first 3, then '), sw)

console.log('\n§5 The day reads "4 of 5 rounds" through the one count')
const planned = { activity: 'Assault Bike Rounds', duration: 19, targetRpe: 8, rounds: { rounds: 5, workSeconds: 180, restSeconds: 60 } }
const day = { day: 'Wednesday', focus: 'Conditioning', exercises: [], plannedActivity: planned } as unknown as WorkoutDay
const shortLog = { activity_name: 'Assault Bike Rounds', notes: s4!.detail, date: '2026-12-09', duration_minutes: 16, intensity_rpe: 8 } as unknown as CardioLog
const fullLog = { ...shortLog, notes: '5 × 3 min, 1 min rest', duration_minutes: 19 } as unknown as CardioLog
check('sessionRoundCount reads the planned session\'s own log', JSON.stringify(sessionRoundCount(day, [shortLog])) === JSON.stringify({ logged: 4, planned: 5, noun: 'rounds' }))
check('another activity\'s log is not this session', sessionRoundCount(day, [{ ...shortLog, activity_name: 'Walk' } as CardioLog]) === null)
check('dayShortOfPlan: "4 of 5 rounds"', dayShortOfPlan(day, [], [shortLog]) === '4 of 5 rounds', dayShortOfPlan(day, [], [shortLog]))
check('dayShortOfPlan: a full session says nothing extra', dayShortOfPlan(day, [], [fullLog]) === null)
// The last round counted at half its work: "5 of 5 rounds" is the whole session, so nothing extra is said.
check('dayShortOfPlan: "5 of 5 rounds" (the last counted at half) is not short', dayShortOfPlan(day, [], [{ ...shortLog, notes: '5 of 5 rounds · 5 × 3 min, 1 min rest' } as CardioLog]) === null)
check('the reader reads only the words at the head of a note ("2 of 3 blocks", a count later in his own note: nothing)',
  readRoundsOf('Skipping rope 2 of 3 blocks') === null && readRoundsOf('Felt rough, 4 of 5 rounds') === null && readRoundsOf('6 of 5 rounds') === null)
const cell = { date: '2026-12-09', dayName: 'Wednesday', state: 'done', session: day, workingLogs: [], cardioLogs: [shortLog] } as unknown as TrainingWeekDay
check('the strips\' label: "Wednesday: done, 4 of 5 rounds"', dayLabel(cell) === 'Wednesday: done, 4 of 5 rounds', dayLabel(cell))
const row = weekDayRow(cell, () => null)
check('the week view\'s line names the count', row.kind === 'recovery' && row.line === 'Assault Bike Rounds · 4 of 5 rounds', row)
check('the coach\'s cardio line says it ended early', formatCardioLogsForAI([shortLog]).includes('ended early at 4 of 5 rounds'), formatCardioLogsForAI([shortLog]))
check('a full session is not told as ended early', !formatCardioLogsForAI([fullLog]).includes('ended early'))

console.log('\n§6 The watch\'s log command: a paused round ended early is logged as what was done')
const calls: string[] = []
const api = (record: Partial<WatchTimerApi['record']>): WatchTimerApi => ({
  record: { mode: 'round', running: false, accumulatedMs: 0, startedAtIso: null, roundConfig: C, customRoundConfig: null, ...record } as WatchTimerApi['record'],
  leadInSeconds: 10,
  startRound: () => calls.push('startRound'), startCountdown: () => calls.push('startCountdown'), startClock: () => calls.push('startClock'),
  pauseRound: () => calls.push('pauseRound'), resumeRound: () => calls.push('resumeRound'), stop: () => calls.push('stop'),
  start: () => calls.push('start'), reset: () => calls.push('reset'), lap: () => calls.push('lap'), openLog: () => calls.push('openLog'),
})
const target = (r: WatchTimerApi['record']) => `round:${r.running && r.startedAtIso ? 'r' + new Date(r.startedAtIso).getTime() : 'p' + r.accumulatedMs}`
const paused4 = api({ accumulatedMs: at(4 * 180 + 3 * 60 + 30) })
// Hours later on the wall clock: the banked time is what was run, the pause is not.
let out = applyWatchTimerCommand({ cmd: 'log', target: target(paused4.record) } as never, paused4, Date.now() + 3_600_000)
check('paused after round 4: logs early, nothing paused again', out.did === 'log early' && calls.join() === 'openLog', { out, calls })
calls.length = 0
const pausedEarly = api({ accumulatedMs: at(60) })
out = applyWatchTimerCommand({ cmd: 'log', target: target(pausedEarly.record) } as never, pausedEarly)
check('paused with no round done: nothing to log', out.did === 'not finished' && calls.length === 0, { out, calls })
calls.length = 0
const startedAt = new Date(Date.now() - at(4 * 180 + 3 * 60 + 30)).toISOString()
const running = api({ running: true, startedAtIso: startedAt })
out = applyWatchTimerCommand({ cmd: 'log', target: target(running.record) } as never, running)
check('running after round 4: paused, then logged', out.did === 'log early' && calls.join() === 'pauseRound,openLog', { out, calls })

console.log('\n§6b A watch session ended with NO round done is extra cardio; the planned session stays due (the lead, 11 Dec 2026)')
check('none done: logged under its own name, "Assault Bike Rounds (extra)", note "0 of 5 rounds"',
  JSON.stringify(watchPlannedLog('Assault Bike Rounds', 'Assault Bike Rounds', 0, 5)) === JSON.stringify({ activity: 'Assault Bike Rounds (extra)', notes: '0 of 5 rounds' }), watchPlannedLog('Assault Bike Rounds', 'Assault Bike Rounds', 0, 5))
check('some done: the planned session, its note "4 of 5 rounds"',
  JSON.stringify(watchPlannedLog('Assault Bike Rounds', 'Assault Bike Rounds', 4, 5)) === JSON.stringify({ activity: 'Assault Bike Rounds', notes: '4 of 5 rounds' }))
check('all done, a steady session, or an older watch that sends no rounds: logged as before',
  watchPlannedLog('Assault Bike Rounds', 'Assault Bike Rounds', 5, 5).notes === null && watchPlannedLog('Easy jog', 'Easy jog', null, null).activity === 'Easy jog' && watchPlannedLog('Easy jog', 'Easy jog', 0, 0).notes === null)
check('a "0 of N rounds" log never counts as the session; a short one and an ordinary one do',
  !countsAsSessionLog({ notes: '0 of 5 rounds' }) && countsAsSessionLog({ notes: '4 of 5 rounds · 5 × 3 min' }) && countsAsSessionLog({ notes: null }))
const plan = [{ ...day, day: 'Wednesday' } as WorkoutDay]
const dash = (logs: CardioLog[]) => ({ date: '2026-12-09', workingLogs: [], warmupLogs: [], cardioLogs: logs, session: null, exercises: [], metric: null, nutrition: null }) as never
const extraLog = { ...shortLog, activity_name: 'Assault Bike Rounds (extra)', notes: '0 of 5 rounds' } as CardioLog
check('the day with only that extra log is still due, never done', classifyDay('Wednesday', '2026-12-09', '2026-12-09', plan, dash([extraLog]), '2026-12-01') === 'due', classifyDay('Wednesday', '2026-12-09', '2026-12-09', plan, dash([extraLog]), '2026-12-01'))
check('...while a log with 4 of 5 rounds reads the day done', classifyDay('Wednesday', '2026-12-09', '2026-12-09', plan, dash([shortLog]), '2026-12-01') === 'done')
check('...and its card is not this session\'s ("0 of 5" is not a session)', sessionRoundCount(day, [extraLog]) === null && dayShortOfPlan(day, [], [extraLog]) === null)
const bridgeSrc = code('src/lib/watch-bridge.ts')
check('the phone logs a watch session under the name watchPlannedLog gives, and finds it again by that name too (no double log, the late fill finds it)',
  /recording: \{ \.\.\.recording, activity: asLogged\.activity \}/.test(bridgeSrc) && /sameWorkout\(l\.activity_name, Date\.parse\(l\.started_at\), asLogged\.activity, startMs\)/.test(bridgeSrc)
  && /sameWorkout\(r\.activity_name, Date\.parse\(r\.started_at\), loggedAs, startMs\)/.test(bridgeSrc))

console.log('\n§7 Wiring (a source check says the branch exists; verify:round-end-early proves it on screen)')
const card = code('src/components/timers/RoundCard.tsx')
const field = code('src/components/timers/RoundField.tsx')
check('the card offers End and log from the engine\'s own rule', /roundEndedEarlySummary\(config, timers\.roundElapsedMs\)/.test(card) && card.includes('End and log'))
check('the full-screen field offers it too', /roundEndedEarlySummary\(config, timers\.roundElapsedMs\)/.test(field) && field.includes('End and log'))
check('both go down Log session\'s road (onLogSession), never a second logger', /timers\.endRoundEarly\(\)[\s\S]{0,80}onLogSession\(summary\)/.test(card) && /timers\.endRoundEarly\(\)[\s\S]{0,80}onLogSession\(summary\)/.test(field))
const hook = code('src/hooks/useTimers.tsx')
check('endRoundEarly reads the banked time when paused (pauses never count)', /const endRoundEarly[\s\S]{0,400}r\.running && r\.startedAtIso \? nowMs\(\) - new Date\(r\.startedAtIso\)\.getTime\(\) : r\.accumulatedMs/.test(hook))
const tools = code('src/components/ToolsTab.tsx')
check('a planned session ended early logs its summary, not the whole round', /summary=\{roundToLog\?\.endedEarly \? roundToLog : undefined\}/.test(tools))
const bridge = code('src/lib/watch-bridge.ts')
check('a watch session ended early heads its note with the rounds', /logRecording\(\{[\s\S]{0,160}notes: asLogged\.notes \}\)/.test(bridge))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
