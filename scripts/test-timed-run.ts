// ---------------------------------------------------------------------------
// test:timed-run — WHEN A ROUND RAN, AND WHAT THE PHONE IS ASKED FOR IT (his words 1 Jan 2027, "we should also see the heart
// rate zones like we do when I log a cardio session like a walk ... also ... calories burned"). src/lib/timed-run.ts.
//
//  §1 the window: work and rest, the countdown out, each pause out, a switched protocol's first rounds in
//  §2 the record's stops and pauses, written in one place for every road
//  §3 the walk's reader over a window with a pause: nothing of the pause in any figure
//  §4 a log's late figures go into that log, never into one he undid
//  §5 one definition: no second zone or calorie calculation, and every round log goes through it
// The screens are verify:round-figures'.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join } from 'path'

const store = new Map<string, string>()
;(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k) }
let asks: [string, number, number][] = []
const T0 = Date.parse('2026-09-16T10:00:00.000Z'), M = 60_000
// 140 beats while it ran, 190 in the pause from minute 5 to minute 25; 10 kcal a minute.
;(globalThis as any).__healthAdapterForTest = {
  platform: 'android', isAvailable: async () => ({ available: true }),
  stepsBetween: async (a: Date, b: Date) => { asks.push(['steps', +a, +b]); return 100 * ((+b - +a) / M) },
  distanceMetersBetween: async (a: Date, b: Date) => { asks.push(['m', +a, +b]); return 80 * ((+b - +a) / M) },
  activeKcalBetween: async (a: Date, b: Date) => { asks.push(['kcal', +a, +b]); return 10 * ((+b - +a) / M) },
  heartRateSamples: async (a: Date, b: Date) => { const out = []; for (let t = +a; t <= +b; t += 10_000) out.push({ bpm: t >= T0 + 5 * M && t < T0 + 25 * M ? 190 : 140, at: new Date(t).toISOString() }); return out },
}

let failures = 0, ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 300)}`}`) }
}
const ROOT = join(import.meta.dirname, '..')
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

async function main() {
  const { timedRunOf, withStops } = await import('../src/lib/timed-run')
  const { defaultTimerRecord } = await import('../src/lib/timer-store')
  const { gatherFigures, keepPauses } = await import('../src/lib/activity-recording')
  const C = { rounds: 5, workSeconds: 180, restSeconds: 60, leadInSeconds: 10 }
  const iso = (ms: number) => new Date(ms).toISOString()
  const rec = (o: object) => ({ ...defaultTimerRecord('round'), roundConfig: C, ...o })
  const len = (r: { startedAt: string; endedAt: string } | null) => (r ? (Date.parse(r.endedAt) - Date.parse(r.startedAt)) / 1000 : null)

  console.log('\n§1 The window')
  const whole = timedRunOf(rec({ accumulatedMs: 10_000 + (5 * 180 + 4 * 60) * 1000, stoppedAtIso: iso(T0) }))
  check('a finished round: its 19 minutes of work and rest, the countdown left out, ending when it ended', len(whole) === 19 * 60 && whole?.endedAt === iso(T0), whole)
  const early = timedRunOf(rec({ accumulatedMs: 10_000 + 400_000, stoppedAtIso: iso(T0) }))
  check('ended early: the time it ran', len(early) === 400, early)
  const P = { start: T0 - 5 * M, end: T0 - 2 * M }
  const paused = timedRunOf(rec({ accumulatedMs: 10_000 + 400_000, stoppedAtIso: iso(T0), pauses: [P] }))
  check('a pause moves the start back by its own length and is handed on', len(paused) === 400 + 180 && JSON.stringify(paused?.pauses) === JSON.stringify([P]), paused)
  const before = timedRunOf(rec({ accumulatedMs: 10_000 + 60_000, stoppedAtIso: iso(T0), pauses: [{ start: T0 - 10 * M, end: T0 - 9 * M }] }))
  check('a pause in the get-ready countdown is no part of it', len(before) === 60 && before?.pauses.length === 0, before)
  const switched = timedRunOf(rec({ roundConfig: { ...C, leadInSeconds: 0, carried: { rounds: 3, seconds: 180 } }, accumulatedMs: 120_000, stoppedAtIso: iso(T0) }))
  check('after a protocol switch: the first rounds are in it', len(switched) === 300, switched)
  check('a planned countdown: the time it counted', len(timedRunOf({ ...defaultTimerRecord('countdown'), countdownMs: 30 * M, accumulatedMs: 12 * M, stoppedAtIso: iso(T0) })) === 720)
  check('running, never run, still in the countdown, or a stopwatch: none', timedRunOf(withStops(rec({ accumulatedMs: 5 * M, stoppedAtIso: iso(T0) }), rec({ running: true, accumulatedMs: 5 * M, startedAtIso: iso(T0), stoppedAtIso: iso(T0) }), T0 + M)) === null && timedRunOf(rec({})) === null
    && timedRunOf(rec({ accumulatedMs: 6000, stoppedAtIso: iso(T0) })) === null && timedRunOf({ ...defaultTimerRecord('stopwatch'), accumulatedMs: 5 * M, stoppedAtIso: iso(T0) }) === null)

  console.log('\n§2 The record')
  const run = rec({ running: true, startedAtIso: iso(T0) })
  const stop = withStops(run, { ...run, running: false, accumulatedMs: 5 * M, startedAtIso: null }, T0 + 5 * M)
  check('a pause notes when it stopped', stop.stoppedAtIso === iso(T0 + 5 * M), stop.stoppedAtIso)
  const on = withStops(stop, { ...stop, running: true, startedAtIso: iso(T0 + 20 * M) }, T0 + 25 * M)
  check('going on writes the pause down', on.stoppedAtIso === null && JSON.stringify(on.pauses) === JSON.stringify([{ start: T0 + 5 * M, end: T0 + 25 * M }]), on.pauses)
  const late = withStops(on, { ...on, running: false, endedAtIso: iso(T0 + 39 * M) }, T0 + 90 * M)
  check('a round noticed finished an hour late stopped when it ran out', late.stoppedAtIso === iso(T0 + 39 * M), late.stoppedAtIso)
  check('a new round carries no old pause', withStops(late, rec({ running: true, startedAtIso: iso(T0 + 95 * M) }), T0 + 95 * M).pauses === undefined)
  check('a change while it runs writes nothing', withStops(run, { ...run, roundTally: 2 } as typeof run, T0 + M).stoppedAtIso === undefined)
  const timers = code('src/hooks/useTimers.tsx')
  check('...on every write of the record, and a switched protocol keeps its pauses', /withStops\(recordRef\.current, stamped, nowMs\(\)\)/.test(timers) && /pauses: record\.pauses/.test(timers))

  console.log('\n§3 The walk\'s own reader, a pause left out')
  const body = { weightKg: 80, age: 30, gender: 'male' as const }
  const window = { startedAt: iso(T0), endedAt: iso(T0 + 35 * M) }
  const pauses = [{ start: T0 + 5 * M, end: T0 + 25 * M }]
  const f = await gatherFigures({ activity: 'Assault Bike', ...window, pauses }, body)
  check('calories for the 15 minutes it ran (150), the two stretches asked for', f.kcal === 150 && !f.kcalEstimated && asks.filter(a => a[0] === 'kcal').length === 2, { kcal: f.kcal, asks })
  check('average and highest 140: none of the pause\'s 190', f.avgHeartRate === 140 && f.maxHeartRate === 140, f)
  check('minutes are the time it ran', f.minutes === 15, f.minutes)
  asks = []
  const w = await gatherFigures({ activity: 'Walk', ...window }, body)
  check('a walk with no pause is read exactly as before: the whole window, once each', w.kcal === 350 && w.steps === 3500 && w.maxHeartRate === 190 && w.minutes === 35 && asks.length === 3 && asks.every(a => a[1] === T0 && a[2] === T0 + 35 * M), { w, asks })
  keepPauses(window.startedAt, pauses, T0 + 40 * M)
  keepPauses(iso(T0 + 5 * 86_400_000), pauses, T0 + 5 * 86_400_000)
  check('a logged run\'s pauses are kept for a late sync, and let go after', Object.keys(JSON.parse(store.get('fitplan_run_pauses') ?? '{}')).length === 1, store.get('fitplan_run_pauses'))

  console.log('\n§4 Late figures')
  const { addRunFigures, amendCardioLog } = await import('../src/lib/cardio-log-store')
  const item = (o: object) => ({ clientId: 'c1', id: 's1', userId: 'u', date: '2026-09-16', activityName: 'Skipping', durationMinutes: 15, intensityRpe: 7, completedAt: iso(T0), savedAtMs: Date.now(), attempts: 0, status: 'synced', ...o })
  const put = (o: object) => store.set('fitplan_cardio_pending_v1', JSON.stringify([item(o)]))
  const held = () => JSON.parse(store.get('fitplan_cardio_pending_v1') ?? '[]')[0]
  const figs = { avgHeartRate: 140, maxHeartRate: 160, activeKcal: 120, kcalEstimated: true, startedAt: iso(T0 - 15 * M) }
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true })
  put({})
  check('into the log on the phone, and owed to the server as its columns', addRunFigures({ clientId: 'c1' }, figs) && held().activeKcal === 120 && held().lateFigures?.active_kcal === 120 && held().lateFigures?.kcal_estimated === true && held().lateFigures?.avg_heart_rate === 140 && !('steps' in held().lateFigures), held())
  put({ status: 'pending', id: undefined, pendingDelete: true })
  check('never into a log he undid', addRunFigures({ clientId: 'c1' }, figs) === false && held().activeKcal === undefined)
  store.set('fitplan_cardio_pending_v1', '[]')
  check('...nor one that is gone', addRunFigures({ clientId: 'c1' }, figs) === false && store.get('fitplan_cardio_pending_v1') === '[]')
  put({ avgHeartRate: 171, maxHeartRate: 180, activeKcal: 400, kcalEstimated: false })
  const log = { id: 's1', clientId: 'c1', user_id: 'u', date: '2026-09-16', activity_name: 'Skipping', duration_minutes: 15, intensity_rpe: 7 }
  const change = { notes: '4 rounds', durationMinutes: 12, intensityRpe: 7 }
  amendCardioLog(log as never, change)
  check('a score changed by hand keeps its run\'s figures', held().activeKcal === 400 && !('active_kcal' in held().lateFigures), held())
  amendCardioLog(log as never, change, { startedAt: iso(T0 + M), endedAt: iso(T0 + 13 * M) })
  check('done again on the timer: the log is the new run\'s, the old figures gone', held().activeKcal === null && held().lateFigures.active_kcal === null && held().lateFigures.avg_heart_rate === null && held().completedAt === iso(T0 + 13 * M) && held().lateFigures.started_at === iso(T0 + M), held())

  console.log('\n§5 One definition')
  const lib = code('src/lib/timed-run.ts'), ui = code('src/components/RunFigures.tsx')
  check('no zone or calorie arithmetic of its own: the walk\'s readers, scale and summary', !/0\.6309|estimateActiveKcal|zoneFloorBpm|zoneOf\(|208/.test(lib + ui) && /gatherFigures\(/.test(lib) && /readWatchHeart\(/.test(lib) && /useZoneBasis\(/.test(ui) && /<WorkoutFigures/.test(ui))
  check('zones are off where the walk\'s are, a profile not known included', /!zonesBarred\(him\?\.health_conditions\)/.test(ui))
  const row = code('src/components/exercise/CardioSetRow.tsx')
  check('the three round logs and his own block all carry their run', (row.match(/\.\.\.runColumns\(/g) ?? []).length === 4, (row.match(/\.\.\.runColumns\(/g) ?? []).length)
  check('calories burned never reach a food target', !/timed-run|active_kcal/.test(code('src/lib/macro-calculator.ts')))

  console.log(`\n${ran} checks ran, ${failures} failed`)
  process.exit(failures > 0 ? 1 : 0)
}
void main()
