// ---------------------------------------------------------------------------
// THE WEEKS AHEAD FOLLOW HIS LOG (his ruling 17 Dec 2026, "Update automatically"; src/lib/reforecast.ts). The planner,
// against generated plans and handed-in history built FROM REAL SETS (exercise-history.ts groupSetsBySession, so a stored
// max is what the app itself would compute: the lead's review of W4+W5 found the old fixtures handed in a max and could
// see none of the blockers). No database.
//   1. a logged session above the plan raises the weeks AFTER the current one, one session's move a week at most, never
//      past 1.1x the heaviest weight lifted; the deload keeps its fraction of the last loading week; nothing behind moves;
//   2. it only raises; a session after today, or today's before Finish, is not read;
//   3. OUTLIERS (item 1): an impossible or confirmed-outlier set, and an untyped tick, never raise the plan past what the
//      sets support (the testing week's reader, readTestedSets);
//   4. LATE PREGNANCY (item 3): no week dated from 28 weeks rises above the week before, the forecast crossing 28 weeks;
//   5. lifters who may not climb freely (beginner, flagged joint, "Other", level / injuries / health list not known);
//   6. a lower-body lift's step; a binding kit limit with the deload under it; reps climbing within a block (item 8);
//   7. his own lighter workout (item 9) and a session from before a break (item 10) raise nothing;
//   8. the block-start carry; the forecast's own marker (item 5); Undo remembered on the plan (item 6);
//   9. every write all or nothing, and a screen that moved while saving (item 7);
//  10. the card's kept-up path against a re-forecast week (item 2) and a health condition barred from catch-up (item 11);
//  11. the coach's gates read a health list not known as cautious (item 4);
//  12. the line.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource, loadSetByAnotherRoad } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { DELOAD_LOAD_FRACTION, smallestStepKg, getLoadIncrementKg, categorize } from '../src/lib/load-prescription'
import { getWeekDateRange } from '../src/lib/block-review'
import { groupSetsBySession, type ExerciseHistorySession } from '../src/lib/exercise-history'
import { planReforecast, reforecastLine, adoptOnto, saveAllOrNothing, undoReforecast, reforecastPartLine, type AppliedReforecast } from '../src/lib/reforecast'
import { sessionRaiseCeilingKg } from '../src/lib/outgrown'
import { cardLoadFor, catchUpBarred, progressionShape } from '../src/lib/progression-engine'
import { coachLoadSourceKey } from '../src/lib/coach-load-source'
import { HEALTH_NOT_READ } from '../src/lib/health-conditions'
import { lifterContextOf } from '../src/lib/lifter-context'
import { ashleyBase } from './measure-ashley-profiles'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0, ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail).slice(0, 500)}`}`) }
}
const realLog = console.log, realWarn = console.warn
function gen(key: string, p: UserProfile): MesocycleWeek[] {
  setRandomSource(seededRngFromKey(key)); console.log = () => {}; console.warn = () => {}
  try { return generateMesocycle(p) } finally { console.log = realLog; console.warn = realWarn; resetRandomSource() }
}
const START = '2026-01-05T00:00:00.000Z' // a Monday
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const addDays = (d: string, n: number) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
/** The date in plan week `week` whose weekday the plan trains `name` on (the plan's own day: never "his own workout"). */
function liftDate(plan: MesocycleWeek[], week: number, name: string): string {
  const r = getWeekDateRange(START, week)
  const w = plan.find(x => x.week_number === week)!
  const day = w.days.find(d => d.exercises.some(e => e.name === name))?.day
  for (let i = 0; i < 7; i++) { const d = addDays(r.start, i); if (WD[new Date(d + 'T12:00:00Z').getUTCDay()] === day) return d }
  return r.start
}
/** A date in `week` whose plan day does NOT hold `name` (his own workout on a free day). */
function freeDate(plan: MesocycleWeek[], week: number, name: string): string {
  const r = getWeekDateRange(START, week)
  const w = plan.find(x => x.week_number === week)!
  for (let i = 0; i < 7; i++) {
    const d = addDays(r.start, i)
    const day = w.days.find(x => x.day === WD[new Date(d + 'T12:00:00Z').getUTCDay()])
    if (!day?.exercises.some(e => e.name === name)) return d
  }
  throw new Error('no free day')
}
let sid = 0
/**
 * A logged session from real sets: [kg, reps, rpe?], made WHOLE: the plan prescribes up to 4 sets of these lifts, and a
 * session with fewer working sets than prescribed is cut short, which the card holds and the forecast now reads past
 * (N1, test:forecast-holds). So a session is padded to 4 sets with copies of its first set, in front (the last set,
 * where an answer sits, stays last). A set past the prescribed count is read past by both.
 */
const PAD = 4
const session = (date: string, given: [number, number, number?][]): ExerciseHistorySession => {
  sid++
  const sets = [...Array(Math.max(0, PAD - given.length)).fill(given[0]), ...given] as [number, number, number?][]
  return groupSetsBySession(sets.map(([kg, reps, rpe], i) => ({ session_id: `s${sid}`, date, set_number: i + 1, weight_kg: kg, reps_completed: reps, rpe: rpe ?? null, is_bodyweight: false })))[0]
}
const rowOf = (plan: MesocycleWeek[], week: number, name: string) => {
  const rows = plan.find(w => w.week_number === week)!.days.flatMap(d => d.exercises).filter(e => e.name === name && e.suggested_load_kg != null)
  return rows.length ? rows.reduce((a, b) => ((b.suggested_load_kg ?? 0) > (a.suggested_load_kg ?? 0) ? b : a)) : null
}
const kgOf = (plan: MesocycleWeek[], week: number, name: string) => rowOf(plan, week, name)?.suggested_load_kg ?? null
const BENCH = 'Barbell Bench Press'
const bench = getExerciseEntry(BENCH)!

// A free intermediate who skipped the testing week; block 2's first week live.
const p = ashleyBase({ training_experience: 'intermediate', skip_calibration_week: true, concurrent_activities: [] } as Partial<UserProfile>)
const plan = gen('reforecast|base', p)
const B = plan.find(w => w.block_number === 2 && w.week_in_block === 1)!.week_number
const DLW = plan.find(w => w.block_number === 2 && w.is_deload)!.week_number
const w2 = rowOf(plan, B + 1, BENCH)!
const P2 = w2.suggested_load_kg!
const TODAY = addDays(liftDate(plan, B, BENCH), 1)
const LIVE = { liveWeek: B, today: TODAY }
// His bench: typed sets well above the plan (reps past the top, no answer: counted, read as taken to the limit).
const HEAVY = Math.round(P2 * 1.15 / 2.5) * 2.5
// 12, 12, 11 on a 6-8: far enough past the top that the log alone would ask more than one session may move (item 2).
const strong = session(liftDate(plan, B, BENCH), [[HEAVY, 12], [HEAVY, 12], [HEAVY, 11]])
const hist = (s: ExerciseHistorySession) => (n: string) => (n === BENCH ? [s] : [])

console.log('\n1. A logged session raises the weeks ahead, one session\'s move a week, under 1.1x the heaviest; nothing behind moves')
{
  const r = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(strong) }))
  const n2 = kgOf(r.next, B + 1, BENCH)!, n3 = kgOf(r.next, B + 2, BENCH)!
  const shape = progressionShape(BENCH, lifterContextOf(p) ?? {})
  const reach2 = sessionRaiseCeilingKg(HEAVY, getLoadIncrementKg(bench, categorize(bench), HEAVY), shape)
  check(`week 2 rises (${P2} -> ${n2}), no more than one session's move from his ${HEAVY} (${reach2})`, n2 > P2 && n2 <= reach2 + 1e-9, { P2, n2, reach2 })
  const reach3 = sessionRaiseCeilingKg(n2, getLoadIncrementKg(bench, categorize(bench), n2), shape)
  check(`week 3 climbs from week 2 by no more than one session's move (${n2} -> ${n3}, at most ${reach3})`, n3 >= n2 && n3 <= reach3 + 1e-9, [n2, n3, reach3])
  check(`every week ahead at most 1.1x his heaviest (${(HEAVY * 1.1).toFixed(1)})`, [B + 1, B + 2].every(k => (kgOf(r.next, k, BENCH) ?? 0) <= HEAVY * 1.1 + 1e-9))
  const d = kgOf(r.next, DLW, BENCH)
  check(`the deload keeps its fraction of the new last loading week (${d}, ~${(n3 * DELOAD_LOAD_FRACTION).toFixed(1)})`, d != null && Math.abs(d - n3 * DELOAD_LOAD_FRACTION) <= smallestStepKg(bench) + 1e-9, d)
  const untouched = [1, 2, B].every(k => JSON.stringify(plan.find(w => w.week_number === k)) === JSON.stringify(r.next.find(w => w.week_number === k)))
  check('the current week and earlier weeks are untouched', untouched)
  // THE NEXT BLOCK FOLLOWS HIS LOG TOO (22 Dec 2026, test:weights-truth 4 has the numbers): only ever up from a session like
  // this one, only the lift he trained, and never more than one session's move past this block's last loading week.
  const others = (w: MesocycleWeek) => JSON.stringify(w.days.map(d => d.exercises.map(e => (e.name === BENCH ? e.name : e))))
  const blockAfter = plan.filter(w => w.block_number === 3)
  const n3reach = sessionRaiseCeilingKg(n3, getLoadIncrementKg(bench, categorize(bench), n3), shape)
  check(`the next block opens on his log (${kgOf(plan, DLW + 1, BENCH)} -> ${kgOf(r.next, DLW + 1, BENCH)}, at most ${n3reach}), and no other lift in it moves`,
    blockAfter.length > 0 && blockAfter.every(w => (kgOf(r.next, w.week_number, BENCH) ?? 0) >= (kgOf(plan, w.week_number, BENCH) ?? 0) && others(w) === others(r.next.find(x => x.week_number === w.week_number)!))
    && (kgOf(plan, DLW + 1, BENCH) == null || kgOf(r.next, DLW + 1, BENCH)! <= Math.max(n3reach, kgOf(plan, DLW + 1, BENCH)!) + 1e-9), [kgOf(plan, DLW + 1, BENCH), kgOf(r.next, DLW + 1, BENCH), n3reach])
  check(`it says what moved, once (${r.moves.map(m => `${m.name} w${m.weekNumber} ${m.fromKg}->${m.toKg}`).join('; ')})`, r.moves.length === 1 && r.moves[0].weekNumber === B + 1 && r.moves[0].toKg === n2 && r.sources[0] === `${BENCH}|${strong.sessionId}`, [r.moves, r.sources])
  // ITEM 5: a forecast week is the plan's forecast, never his history.
  const fw = rowOf(r.next, B + 1, BENCH)!
  check('item 5: a forecast row carries its own marker (log_forecast), never load_from_log', fw.load_source === 'log_forecast' && !fw.load_from_log, { src: fw.load_source, log: fw.load_from_log })
  check('item 5: ...so the settle passes and the ramp pricer still treat it as printed plan (loadSetByAnotherRoad false)', !loadSetByAnotherRoad(fw))
  check('item 5: ...and the coach calls it the plan\'s forecast, not his history', coachLoadSourceKey(fw, false) === 'log_forecast')
}

console.log('\n2. It only raises; nothing after today, nothing of today\'s before Finish')
{
  const light = session(liftDate(plan, B, BENCH), [[P2 * 0.6, 8], [P2 * 0.6, 8]])
  const r = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(light) }))
  check('a log lighter than the plan moves nothing', r.moves.length === 0 && r.next === plan)
  const f = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(session(addDays(TODAY, 1), [[HEAVY, 9], [HEAVY, 9]])) }))
  check('a session dated after today is not read', f.moves.length === 0)
  const t = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, throughDate: addDays(TODAY, -1), historyFor: hist(session(TODAY, [[HEAVY, 9], [HEAVY, 9]])) }))
  check('today\'s session before Finish is not read (read through yesterday)', t.moves.length === 0)
}

console.log('\n3. Outliers (item 1): impossible reps, a confirmed outlier and an untyped tick never raise the plan past the sets')
{
  const day = liftDate(plan, B, BENCH)
  const normal = session(day, [[P2, 6], [P2, 6], [P2, 6]])
  const base = kgOf((await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(normal) })).next, B + 1, BENCH)
  // The same session with one set typed at 212 reps (his 14 Nov example; "Ask once, then save" stores it as typed).
  const withOutlier = session(day, [[P2, 6], [P2, 6], [P2, 212]])
  check('harness: the app\'s own stored max for that session is absurd (what the old forecast read)', withOutlier.topSetE1RM > P2 * 5, withOutlier.topSetE1RM)
  const r = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(withOutlier) }))
  check(`a 212-rep set changes nothing: week 2 as without it (${kgOf(r.next, B + 1, BENCH)} vs ${base})`, kgOf(r.next, B + 1, BENCH) === base, [kgOf(r.next, B + 1, BENCH), base])
  // A confirmed outlier on a loaded lift past 100 reps (MAX_PLAUSIBLE_LOADED_REPS) with no range to read against.
  const huge = session(day, [[P2, 6], [P2, 6], [P2, 120]])
  check('a 120-rep set (over the loaded ceiling) changes nothing either', kgOf((await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(huge) })).next, B + 1, BENCH) === base)
  // An UNTYPED TICK (reps at exactly the range's top, no answer) supports its own weight, never extrapolated through Epley.
  const top = Math.max(...(rowOf(plan, B, BENCH)!.reps.match(/\d+/g) ?? ['8']).map(Number))
  const tickKg = Math.round((P2 + 10) / 2.5) * 2.5
  const ticks = session(day, [[tickKg, top], [tickKg, top], [tickKg, top]])
  const tr = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(ticks) }))
  const t2 = kgOf(tr.next, B + 1, BENCH)!
  check(`ticks at ${tickKg} x ${top}: week 2 never past the tick's own weight (${t2})`, t2 <= tickKg + 1e-9, [t2, tickKg])
  // BINDING (the lead's re-review): at the SAME reps an Epley read of a tick lands on the tick's own weight, so the check
  // above could not see a tick read through Epley. The weeks ahead at FEWER reps (3-5) than the session (6-8): Epley
  // would say heavier than the tick; the tick supports its own weight and never more.
  const fewer = JSON.parse(JSON.stringify(plan)) as MesocycleWeek[]
  for (const w of fewer) if (w.week_number > B && w.block_number === 2) for (const d of w.days) for (const e of d.exercises) if (e.name === BENCH) e.reps = '3-5'
  const tf = (await planReforecast({ mesocycle: fewer, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(ticks) }))
  const tf2 = kgOf(tf.next, B + 1, BENCH)!
  check(`ticks at ${tickKg} x ${top}, the week ahead at 3-5: still never past the tick's own weight (${tf2})`, tf2 <= tickKg + 1e-9, [tf2, tickKg])
  const typedFewer = kgOf((await planReforecast({ mesocycle: fewer, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(session(day, [[tickKg, top - 1], [tickKg, top - 1], [tickKg, top - 1]])) })).next, B + 1, BENCH)!
  check(`harness: the same weight TYPED at ${top - 1} reps (counted, read through Epley) does go past it at 3-5 (${typedFewer})`, typedFewer > tickKg, [typedFewer, tickKg])
  // The same weight TYPED one rep under the top would have been read through Epley; a tick at the top must not read higher.
  const typed = session(day, [[tickKg, top + 2], [tickKg, top + 2], [tickKg, top + 2]])
  const ty2 = kgOf((await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(typed) })).next, B + 1, BENCH)!
  check(`...while typed reps past the top are read through Epley, under one session's move (${ty2} >= ${t2})`, ty2 >= t2, [ty2, t2])
  // 1.1x the heaviest lifted: a typed set at RPE 6 (4 in reserve) is answered and nothing Hard: the 1.2x cap.
  const rpe = session(day, [[P2, 6, 6], [P2, 6, 6]])
  const rr = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(rpe) }))
  check(`no week ahead past 1.2x the heaviest when answered with nothing Hard (${(P2 * 1.2).toFixed(1)})`, rr.next.filter(w => w.week_number > B && w.block_number === 2).every(w => (kgOf(rr.next, w.week_number, BENCH) ?? 0) <= Math.max(P2 * 1.2, kgOf(plan, w.week_number, BENCH) ?? 0) + 1e-9))
}

console.log('\n4. Late pregnancy (item 3): a forecast crossing 28 weeks never rises in a week dated 28+')
{
  // The bench's weeks in block 2 made to need a climb in the late week: week B+2 at lower reps than week B+1 (so the log
  // says more there), and her due date such that week B+1 is 27 weeks and week B+2 is 28.
  const steep = JSON.parse(JSON.stringify(plan)) as MesocycleWeek[]
  for (const w of steep) if (w.week_number === B + 2) for (const d of w.days) for (const e of d.exercises) if (e.name === BENCH) e.reps = '3-4'
  const b2Start = getWeekDateRange(START, B + 2).start
  const due = addDays(b2Start, 12 * 7) // B+2 starts exactly 28 weeks along
  const preg = { ...p, health_conditions: ['pregnancy'], due_date: due } as UserProfile
  const early = { ...preg, due_date: addDays(due, 70) } as UserProfile
  const steepHeavy = session(liftDate(plan, B, BENCH), [[HEAVY, 9], [HEAVY, 9]])
  const r = (await planReforecast({ mesocycle: steep, profile: preg, planCreatedAt: START, ...LIVE, historyFor: hist(steepHeavy) }))
  const e = (await planReforecast({ mesocycle: steep, profile: early, planCreatedAt: START, ...LIVE, historyFor: hist(steepHeavy) }))
  const r1 = kgOf(r.next, B + 1, BENCH)!, r2 = kgOf(r.next, B + 2, BENCH)!
  check(`harness: early in pregnancy the same log does climb into week B+2 (${kgOf(e.next, B + 1, BENCH)} -> ${kgOf(e.next, B + 2, BENCH)})`, (kgOf(e.next, B + 2, BENCH) ?? 0) > (kgOf(e.next, B + 1, BENCH) ?? 0), [kgOf(e.next, B + 1, BENCH), kgOf(e.next, B + 2, BENCH)])
  check(`crossing 28 weeks: week B+2 (28 weeks) no heavier than week B+1 (${r1} -> ${r2})`, r2 <= r1 + 1e-9, [r1, r2])
  const late = { ...preg, due_date: addDays(TODAY, 8 * 7) } as UserProfile
  check('from 28 weeks pregnant today nothing is raised', (await planReforecast({ mesocycle: plan, profile: late, planCreatedAt: START, ...LIVE, historyFor: hist(strong) })).moves.length === 0)
  check('pregnant with no due date: nothing is raised (read as late)', (await planReforecast({ mesocycle: plan, profile: { ...preg, due_date: null } as UserProfile, planCreatedAt: START, ...LIVE, historyFor: hist(strong) })).moves.length === 0)
}

console.log('\n5. Lifters who may not climb freely: held at the log, one step a week; a list not read moves nothing')
{
  // BINDING (the lead's re-review): a bench of 100 kg, where one session's move for a free lifter (5%) is two steps and a
  // barred lifter's is one, so the two can only agree if the bar is not applied. (At ~80 kg both are one plate step.)
  const H100 = Math.max(100, Math.ceil(P2 * 1.3 / 2.5) * 2.5)
  const strong100 = session(liftDate(plan, B, BENCH), [[H100, 10], [H100, 10], [H100, 9]])
  const step100 = getLoadIncrementKg(bench, categorize(bench), H100)
  const freeWeek = kgOf((await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(strong100) })).next, B + 1, BENCH)!
  check(`harness: a free lifter at ${H100} moves the week ahead MORE than one step (${freeWeek} > ${H100 + step100})`, freeWeek > H100 + step100 + 1e-9, [freeWeek, H100, step100])
  for (const [label, over] of [['a beginner', { training_experience: 'beginner' }], ['a flagged shoulder', { injuries: ['shoulder_pain'] }], ['a health condition', { health_conditions: ['high_blood_pressure'] }]] as [string, Partial<UserProfile>][]) {
    const wk = kgOf((await planReforecast({ mesocycle: plan, profile: { ...p, ...over } as UserProfile, planCreatedAt: START, ...LIVE, historyFor: hist(strong100) })).next, B + 1, BENCH)!
    check(`${label} at ${H100}: one step at most (${wk} <= ${H100 + step100})`, wk <= H100 + step100 + 1e-9, [wk, H100 + step100])
  }
  const who: [string, Partial<UserProfile>][] = [
    ['a beginner', { training_experience: 'beginner' }],
    ['a flagged shoulder', { injuries: ['shoulder_pain'] }],
    ['"Other" on the injuries list', { injuries: ['a dodgy rib'] }],
    ['a level not known', { training_experience: undefined }],
    ['an injuries list not read', { injuries: undefined }],
    ['a health condition', { health_conditions: ['high_blood_pressure'] }],
  ]
  for (const [label, over] of who) {
    const q = { ...p, ...over } as UserProfile
    const r = (await planReforecast({ mesocycle: plan, profile: q, planCreatedAt: START, ...LIVE, historyFor: hist(strong) }))
    const step = getLoadIncrementKg(bench, categorize(bench), HEAVY)
    const ws = [B + 1, B + 2].map(k => kgOf(r.next, k, BENCH)!)
    const was = [B + 1, B + 2].map(k => kgOf(plan, k, BENCH)!)
    // Each week either as printed, or at most one step a week over what he lifted (barred: one step; held at the log).
    const ok = ws[0] <= Math.max(was[0], HEAVY + step) + 1e-9 && ws[1] <= Math.max(was[1], ws[0] + step) + 1e-9
    check(`${label}: never more than one step a week past his ${HEAVY} (${ws.join(', ')})`, ok, { ws, was, step })
  }
  const nr = { ...p } as UserProfile; (nr as unknown as Record<symbol, boolean>)[HEALTH_NOT_READ] = true
  check('a health list not read (item 4): nothing moves', (await planReforecast({ mesocycle: plan, profile: nr, planCreatedAt: START, ...LIVE, historyFor: hist(strong) })).moves.length === 0)
}

console.log('\n6. A lower-body lift; a binding kit limit with the deload under it; reps climbing within a block (item 8)')
{
  // A lower-body compound in block 2 (the squat or the deadlift the plan holds), logged well above the plan.
  const lower = ['Barbell Squats', 'Deadlifts', 'Romanian Deadlifts', 'Leg Press'].find(n => kgOf(plan, B + 1, n) != null && kgOf(plan, B + 2, n) != null)
  if (lower) {
    const e = getExerciseEntry(lower)!
    const L2 = kgOf(plan, B + 1, lower)!
    const LH = Math.round(L2 * 1.2 / 5) * 5
    const r = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: B, today: addDays(liftDate(plan, B, lower), 1), historyFor: n => (n === lower ? [session(liftDate(plan, B, lower), [[LH, 9], [LH, 9]])] : []) }))
    const a = kgOf(r.next, B + 1, lower)!, b = kgOf(r.next, B + 2, lower)!
    const shape = progressionShape(lower, lifterContextOf(p) ?? {})
    // Far past the top (12s on a 6-8), no answer: the log alone says ~1.1x; every week ahead stays at or under 1.1x his
    // heaviest (the reader's cap), however many printed steps the block would add.
    const r12 = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: B, today: addDays(liftDate(plan, B, lower), 1), historyFor: n => (n === lower ? [session(liftDate(plan, B, lower), [[LH, 12], [LH, 12]])] : []) }))
    const all12 = plan.filter(w => w.block_number === 2 && w.week_number > B && !w.is_deload).map(w => kgOf(r12.next, w.week_number, lower) ?? 0)
    check(`${lower} at ${LH} x 12: every week ahead at most 1.1x his heaviest (${(LH * 1.1).toFixed(1)}): ${all12.join(', ')}`, all12.every(x => x <= LH * 1.1 + 1e-9) && all12.some(x => x > L2), all12)
    check(`${lower}: week 2 within 10% of his ${LH} (${a}), week 3 within one session's move of week 2 (${b})`, a > L2 && a <= sessionRaiseCeilingKg(LH, getLoadIncrementKg(e, categorize(e), LH), shape) + 1e-9 && b <= sessionRaiseCeilingKg(a, getLoadIncrementKg(e, categorize(e), a), shape) + 1e-9, { L2, LH, a, b })
  } else check('a lower-body compound in block 2', false)

  // A binding kit limit: a dumbbell lift in the weeks ahead, his stated heaviest dumbbell just above the printed number.
  const db = [...new Set(plan.filter(w => w.week_number > B && w.block_number === 2).flatMap(w => w.days.flatMap(d => d.exercises)).filter(x => x.suggested_load_kg != null && getExerciseEntry(x.name)?.equipment.includes('dumbbells')).map(x => x.name))][0]
  if (db) {
    const D2 = kgOf(plan, B + 1, db)!
    const limit = D2 + 2
    const q = { ...p, max_dumbbell_kg: limit } as UserProfile
    const r = (await planReforecast({ mesocycle: plan, profile: q, planCreatedAt: START, ...LIVE, historyFor: n => (n === db ? [session(liftDate(plan, B, db), [[D2 + 6, 10], [D2 + 6, 10]])] : []) }))
    const ahead = [B + 1, B + 2].map(k => kgOf(r.next, k, db) ?? 0)
    const dl = kgOf(r.next, DLW, db)
    const lastLoad = Math.max(...ahead)
    check(`kit limit ${limit} kg on ${db}: no week ahead past it (${ahead.join(', ')})`, ahead.every(x => x <= limit + 1e-9), ahead)
    check(`...and the deload under it stays lighter than the last loading week (${dl} < ${lastLoad})`, dl == null || dl < lastLoad, [dl, lastLoad])
  } else check('a dumbbell lift ahead in block 2', false)

  // Reps climbing within the block: week B+2 asks MORE reps than B+1 (6-8 then 10-12). The shared way (pinHeldWeek): week
  // B+2 holds at B+1's weight exactly (more reps at the same weight), never B+1's figure re-derived higher or lower.
  const climb = JSON.parse(JSON.stringify(plan)) as MesocycleWeek[]
  for (const w of climb) for (const d of w.days) for (const e of d.exercises) if (e.name === BENCH) { if (w.week_number === B + 1) e.reps = '6-8'; if (w.week_number === B + 2) e.reps = '10-12' }
  // (A 9, 9, 8 session: at 10-12 the log supports less than at 6-8, so week B+2's own figure sits under week B+1's.)
  const r = (await planReforecast({ mesocycle: climb, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(session(liftDate(plan, B, BENCH), [[HEAVY, 9], [HEAVY, 9], [HEAVY, 8]])) }))
  const c1 = kgOf(r.next, B + 1, BENCH)!, c2 = kgOf(r.next, B + 2, BENCH)!, cd = kgOf(r.next, DLW, BENCH)
  // Held the shared way (statedClimbKg / pinHeldWeek): at 10-12 the log supports less than at 6-8, so week B+2 holds at
  // week B+1's figure exactly, never re-derived above it.
  check(`reps climbing (6-8 then 10-12): week B+2 holds at week B+1's ${c1} exactly (${c2})`, c2 === c1, [c1, c2, kgOf(climb, B + 2, BENCH)])
  // ONE WEEK AT A TIME (item 8): a later week he set himself is his, never overwritten by an earlier week's figure.
  const mine = JSON.parse(JSON.stringify(plan)) as MesocycleWeek[]
  for (const w of mine) if (w.week_number === B + 2) for (const d of w.days) for (const e of d.exercises) if (e.name === BENCH) { e.weight_set_by_user = true; e.suggested_load_kg = 60 }
  const rm = (await planReforecast({ mesocycle: mine, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(strong) }))
  check(`a later week he set himself (60) is left as he set it while week B+1 rises (${kgOf(rm.next, B + 1, BENCH)}, ${kgOf(rm.next, B + 2, BENCH)})`, kgOf(rm.next, B + 2, BENCH) === 60 && (kgOf(rm.next, B + 1, BENCH) ?? 0) > P2)
  check(`...and the deload is its fraction of the LAST loading week as printed (${cd} ~ ${(c2 * DELOAD_LOAD_FRACTION).toFixed(1)}), never of an earlier heavier week (${(c1 * DELOAD_LOAD_FRACTION).toFixed(1)})`, cd != null && Math.abs(cd - c2 * DELOAD_LOAD_FRACTION) <= smallestStepKg(bench) + 1e-9, [cd, c1, c2])
}

console.log('\n7. His own lighter workout (item 9) and a session from before a break (item 10) raise nothing')
{
  // The plan's session strong, then a lighter workout of his own on a free day: the plan's session is read.
  const own = session(freeDate(plan, B, BENCH) > liftDate(plan, B, BENCH) ? freeDate(plan, B, BENCH) : liftDate(plan, B, BENCH), [[P2 * 0.7, 10], [P2 * 0.7, 10]])
  const ownDateIsFree = !plan.find(w => w.week_number === B)!.days.find(d => d.day === WD[new Date(own.date + 'T12:00:00Z').getUTCDay()])?.exercises.some(e => e.name === BENCH)
  const plansOwn = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: B, today: addDays(own.date, 1), historyFor: n => (n === BENCH ? [strong, own] : []) }))
  const plansAlone = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: B, today: addDays(own.date, 1), historyFor: hist(strong) }))
  check(`a lighter workout of his own after the plan's session is read past (week 2 ${kgOf(plansOwn.next, B + 1, BENCH)} as without it ${kgOf(plansAlone.next, B + 1, BENCH)})`, ownDateIsFree && own.date > strong.date && kgOf(plansOwn.next, B + 1, BENCH) === kgOf(plansAlone.next, B + 1, BENCH) && plansOwn.moves.length === 1, { ownDateIsFree, own: own.date, strong: strong.date })
  // A new block's first week, the last session 12 days ago (a break): the carry raises nothing.
  const b2w1 = B
  const lastBlockDay = liftDate(plan, b2w1 - 2, BENCH)
  const stale = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: b2w1, today: addDays(lastBlockDay, 12), historyFor: hist(session(lastBlockDay, [[HEAVY, 9], [HEAVY, 9]])) }))
  const fresh = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: b2w1, today: addDays(lastBlockDay, 9), historyFor: hist(session(lastBlockDay, [[HEAVY, 9], [HEAVY, 9]])) }))
  check(`a session 12 days old (a break) raises nothing; 9 days old it carries (${fresh.moves.length} vs ${stale.moves.length})`, stale.moves.length === 0 && fresh.moves.length === 1)
}

console.log('\n8. The block-start carry; Undo remembered on the plan (item 6)')
{
  const b2w1 = B
  const carryDay = liftDate(plan, b2w1 - 2, BENCH)
  const carried = session(carryDay, [[HEAVY, 9], [HEAVY, 9]])
  const today0 = addDays(getWeekDateRange(START, b2w1).start, 1)
  // He trained through the deload week (a lighter session, read past as evidence, but no break).
  const deloadSession = session(liftDate(plan, b2w1 - 1, BENCH), [[P2 * 0.7, 8], [P2 * 0.7, 8]])
  const r = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: b2w1, today: today0, historyFor: n => (n === BENCH ? [carried, deloadSession] : []) }))
  check('block 2\'s first week: the weeks after it rise from the last block\'s session', r.moves.some(m => m.name === BENCH && m.weekNumber === b2w1 + 1))
  const r2 = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, liveWeek: b2w1 + 1, today: addDays(today0, 7), historyFor: hist(carried) }))
  check('in a block\'s second week, the last block\'s session no longer counts', r2.moves.length === 0)
}

console.log('\n9. Undo and every write all or nothing (items 6, 7)')
{
  const r = (await planReforecast({ mesocycle: plan, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(strong) }))
  const applied: AppliedReforecast = { line: reforecastLine(r.moves)!, next: r.next, before: plan.filter(w => r.changedWeeks.includes(w.week_number)), after: r.next.filter(w => r.changedWeeks.includes(w.week_number)), liveWeek: B, sources: r.sources, signature: r.sources.join('|') }
  const saved: number[] = []
  const ok = await saveAllOrNothing('p', applied.after, applied.before, async (_p, w) => { saved.push(w.week_number) })
  check('all saved: ok', ok.ok && saved.length === applied.after.length)
  // One save fails: the ones that landed are put back (their previous version saved), nothing stuck.
  const writes: { n: number; kg: number | null }[] = []
  const failOn = applied.after[applied.after.length - 1].week_number
  const half = await saveAllOrNothing('p', applied.after, applied.before, async (_p, w) => { if (w.week_number === failOn && writes.filter(x => x.n === failOn).length === 0) { writes.push({ n: w.week_number, kg: -1 }); throw new Error('net') } writes.push({ n: w.week_number, kg: kgOf([w], w.week_number, BENCH) }) })
  const putBack = applied.before.filter(b => b.week_number !== failOn).every(b => writes.some(x => x.n === b.week_number && x.kg === kgOf([b], b.week_number, BENCH)))
  check('one save fails: not ok, and every week that landed is put back as it was', !half.ok && putBack && (half as { stuck: number[] }).stuck.length === 0, writes)
  const stuck = await saveAllOrNothing('p', applied.after, applied.before, async (_p, w) => { if (w.week_number === failOn) throw new Error('net'); if (writes.length > 100) throw new Error('x'); if (kgOf([w], w.week_number, BENCH) === kgOf(applied.before, w.week_number, BENCH)) throw new Error('rollback failed') })
  check('...and a put-back that fails too is reported, by week (never only a console line)', !stuck.ok && (stuck as { stuck: number[] }).stuck.length > 0)

  // UNDO marks every row of the lift ahead, in every block, with the session he undid: the same log never re-forecasts.
  const undone = await (async () => {
    const mod = await import('../src/lib/mesocycle-persistence')
    const real = mod.saveMesocycleWeek
    void real
    return undoReforecast // (the save itself is exercised through saveAllOrNothing above)
  })()
  void undone
  const back = new Map(applied.before.map(w => [w.week_number, w]))
  const restored = r.next.map(w => back.get(w.week_number) ?? w)
  // markUndone is internal: drive it through undoReforecast with a saver that cannot reach a database (module stub).
  const { setSupabaseClient } = await import('../src/lib/supabase')
  setSupabaseClient({ from: () => ({ upsert: async () => ({ error: null }) }) } as never)
  const u = await undoReforecast('p', applied, r.next)
  check('Undo puts the weeks back', u.ok && JSON.stringify(kgOf((u as { next: MesocycleWeek[] }).next, B + 1, BENCH)) === JSON.stringify(kgOf(restored, B + 1, BENCH)))
  const marked = u.ok ? u.next : plan
  const markedEverywhere = marked.filter(w => w.week_number > B).flatMap(w => w.days.flatMap(d => d.exercises)).filter(e => e.name === BENCH).every(e => e.forecast_undone === strong.sessionId)
  check('...and every bench row after this week, in every block, carries the session he undid (on the plan, not one phone)', markedEverywhere)
  const again = (await planReforecast({ mesocycle: marked, profile: p, planCreatedAt: START, ...LIVE, historyFor: hist(strong) }))
  check('the same log never re-forecasts it again (the next day too)', again.moves.length === 0 && (await planReforecast({ mesocycle: marked, profile: p, planCreatedAt: START, liveWeek: B, today: addDays(TODAY, 1), historyFor: hist(strong) })).moves.length === 0)
  const later = (await planReforecast({ mesocycle: marked, profile: p, planCreatedAt: START, liveWeek: B, today: addDays(TODAY, 3), historyFor: n => (n === BENCH ? [strong, session(addDays(strong.date, 2), [[HEAVY + 2.5, 9], [HEAVY + 2.5, 9]])] : []) }))
  check('...a newer session does', later.moves.length === 1)
  // Across a block: undone in block 1, block 2's first week carries block 1's last session: still not re-applied.
  const b1last = liftDate(plan, B - 2, BENCH)
  const s1 = session(b1last, [[HEAVY, 9], [HEAVY, 9]])
  const blockMarked = plan.map(w => (w.week_number <= B - 2 ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.name === BENCH ? { ...e, forecast_undone: s1.sessionId } : e)) })) }))
  const dl1 = session(liftDate(plan, B - 1, BENCH), [[P2 * 0.7, 8], [P2 * 0.7, 8]])
  const crossArgs = { profile: p, planCreatedAt: START, liveWeek: B, today: addDays(getWeekDateRange(START, B).start, 1), historyFor: (n: string) => (n === BENCH ? [s1, dl1] : []) }
  check('harness: unmarked, block 2\'s first week carries that session', (await planReforecast({ mesocycle: plan, ...crossArgs })).moves.length === 1)
  check('...nor across a new block (the block carry reads the session he undid: nothing moves)', (await planReforecast({ mesocycle: blockMarked, ...crossArgs })).moves.length === 0)

  // ITEM 7: the screen moved while saving. A week the screen still holds as read takes the forecast; a week changed meanwhile
  // keeps the screen's version, which is saved back; the line covers only what stands.
  const changedWeek = applied.after[0].week_number
  const screen = plan.map(w => (w.week_number === changedWeek ? { ...w, theme: 'edited' } as MesocycleWeek : w))
  const ad = adoptOnto(screen, applied)
  check('a week the screen changed meanwhile keeps the screen\'s version and is saved back', ad.next.find(w => w.week_number === changedWeek) === screen.find(w => w.week_number === changedWeek) && ad.resave.some(w => w.week_number === changedWeek))
  check('...the rest take the forecast, and the Undo covers only those', applied.after.length === 1 ? ad.applied == null : (ad.applied != null && !ad.applied.after.some(w => w.week_number === changedWeek) && ad.applied.after.length === applied.after.length - 1))

  // ITEM 7 (the lead's re-review): the save-back goes through saveAllOrNothing, and its failure is SAID, never overwritten
  // by the success line. settleAdopted is the one function App calls.
  const { settleAdopted } = await import('../src/lib/reforecast')
  const backWrites: number[] = []
  const okSave = await settleAdopted('p', applied, screen, false, async (_p, w) => { backWrites.push(w.week_number) })
  check('item 7: the screen\'s week is saved back, and nothing is said', okSave.said == null && backWrites.includes(changedWeek))
  const err = console.error; console.error = () => {}
  const failed = await settleAdopted('p', applied, screen, false, async (_p, w) => { if ((w as { theme?: string }).theme === 'edited') throw new Error('net') })
  console.error = err
  check(`item 7: a save-back that fails is said (${failed.said})`, failed.said === reforecastPartLine([changedWeek]))
  // A second screen-changed week whose save LANDS while the first fails: put back to the forecast as stored (all or nothing).
  if (applied.after.length > 1) {
    const second = applied.after[1].week_number
    const screen2 = screen.map(w => (w.week_number === second ? { ...w, theme: 'edited2' } as MesocycleWeek : w))
    const writes2: { n: number; theme?: string }[] = []
    console.error = () => {}
    const half2 = await settleAdopted('p', applied, screen2, false, async (_p, w) => { if ((w as { theme?: string }).theme === 'edited') throw new Error('net'); writes2.push({ n: w.week_number, theme: (w as { theme?: string }).theme }) })
    console.error = err
    const last = writes2.filter(x => x.n === second).pop()
    check('item 7: ...and a save-back that landed beside it is put back to the forecast as stored (all or nothing)', !!half2.said && last != null && last.theme !== 'edited2', writes2)
  } else check('item 7: (fixture) two forecast weeks to save back', false, applied.after.length)
  const plain = await settleAdopted('p', applied, plan, true, async () => { throw new Error('never called') })
  check('item 7: with the screen unchanged nothing is saved back and the forecast stands', plain.said == null && plain.next === applied.next)
  const app = readFileSync('src/App.tsx', 'utf8')
  const sweep = app.slice(app.indexOf("import('@/lib/reforecast').then(({ applyReforecast"), app.indexOf('const handleReforecastUndo'))
  check('item 7: App settles through settleAdopted, and its success line carries what it said (never overwrites it)',
    /await settleAdopted\(pid, r, mesocycleNow\.current, mesocycleNow\.current === basis\)/.test(sweep) && /\.\.\.\(settled\.said \? \{ said: settled\.said \} : \{\}\)/.test(sweep) && !/saveMesocycleWeek\(/.test(sweep))
}

console.log('\n10. The card (item 2): the kept-up path never jumps past one session\'s move; a health condition is barred (item 11)')
{
  const ahead = { printedKg: 110, printedThenKg: 100, todayIsDeload: false, lastWasDeload: false }
  const rec = { weightKg: 100, lastWeightKg: 100, didProgress: false, effort: null, fellShort: false, note: 'Held.' } as never
  const free = cardLoadFor(rec, { ...ahead, move: { lowerBodyCompound: false, noCatchUp: false } }, BENCH)
  check(`a re-forecast week at 110 over a kept-up 100: today ${free.weightKg}, at most 5% (105)`, free.weightKg <= 105 && free.weightKg > 100, free)
  const barredCard = cardLoadFor(rec, { ...ahead, move: { lowerBodyCompound: false, noCatchUp: true } }, BENCH)
  check(`...barred from catching up: one step (${barredCard.weightKg})`, barredCard.weightKg === 100 + getLoadIncrementKg(bench, categorize(bench), 100), barredCard)
  const noMove = cardLoadFor(rec, ahead, BENCH)
  check('...no lifter shape given: one step (fails safe)', noMove.weightKg === 100 + getLoadIncrementKg(bench, categorize(bench), 100))
  const near = cardLoadFor(rec, { printedKg: 102.5, printedThenKg: 100, todayIsDeload: false, lastWasDeload: false, move: { lowerBodyCompound: false, noCatchUp: false } }, BENCH)
  check('...a plan one step ahead is taken whole (102.5), as before', near.weightKg === 102.5 && /this week's 102.5kg/.test(near.note), near)
  const ctx = { experience: 'advanced', flaggedJoints: [] as string[], otherInjury: false, pregnant: false, healthKnown: true }
  check('item 11: a known health condition is barred from catch-up; none is not', catchUpBarred(BENCH, { ...ctx, healthCondition: true }) && !catchUpBarred(BENCH, ctx))
  check('item 11: lifterContextOf carries it', lifterContextOf({ ...p, health_conditions: ['high_blood_pressure'] })?.healthCondition === true && lifterContextOf(p)?.healthCondition === false)
}

console.log('\n11. The coach\'s gates (item 4): a health list not known reads as cautious in code')
{
  const nk = await import('../supabase/functions/chat-gemini/health-not-known.ts')
  const { fatLossSilenced } = await import('../supabase/functions/chat-gemini/fat-loss-silence.ts')
  const c = nk.cautiousHealth({ health_conditions: nk.HEALTH_LIST_NOT_KNOWN, pregnant: nk.HEALTH_LIST_NOT_KNOWN })
  check('not known reads as pregnant and with a condition', c.pregnant === true && c.healthConditions === nk.HEALTH_LIST_NOT_KNOWN)
  check('...a known list reads as itself', nk.cautiousHealth({ health_conditions: '', pregnant: false }).pregnant === false && nk.cautiousHealth({ health_conditions: 'asthma', pregnant: false }).healthConditions === 'asthma')
  check('the fat-loss card is silenced on an ordinary stall question when the list is not known (not when known)', fatLossSilenced('why am I stuck on my weight?', c) && !fatLossSilenced('why am I stuck on my weight?', nk.cautiousHealth({ health_conditions: '', pregnant: false })))
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const server = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  check('the three gates (fat-loss mark, fat-loss silence, More detail) ask cautiousHealth(...), never a bare `pregnant === true`',
    /markFatLossQuiet\(body, asked, cautiousHealth\(ctx\)\)/.test(server) && /fatLossSilencedOn\(message, cautiousHealth\(context\)\)/.test(server) && /detailAllowed\(message, previousUserMessage, priorCoachReply, cautiousHealth\(context\)\)/.test(server))
}

console.log('\n12. The line')
check('one lift', reforecastLine([{ name: 'Barbell Bench Press', weekNumber: 2, fromKg: 85, toKg: 90 }]) === 'Your next weeks now follow what you lifted: Barbell Bench Press 85 → 90 kg.')
check('three lifts', reforecastLine([{ name: 'A', weekNumber: 2, fromKg: 1, toKg: 2 }, { name: 'B', weekNumber: 2, fromKg: 3, toKg: 4 }, { name: 'C', weekNumber: 2, fromKg: 5, toKg: 6 }]) === 'Your next weeks now follow what you lifted: 3 lifts go up (A 1 → 2 kg, B 3 → 4 kg, …).')
check('nothing moved: no line', reforecastLine([]) === null)

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} reforecast check(s) FAILED`); process.exit(1) }
console.log('All reforecast checks passed.')
