/**
 * Gate: the readiness check-in and the coach looking ahead (docs/plans/readiness-checkin.md; his 15 Dec 2026 ruling
 * "When signs look off").
 *
 * WHAT THIS HOLDS:
 *   1. The signs: each one alone asks; none asks nothing; a signal not read never counts; missed and very hard sessions
 *      count together over the last seven days, by Home's own count.
 *   2. The decision: two worst answers, or 5 of 8, offers a lighter session; one bad answer alone is train as planned;
 *      an answer not given counts as good.
 *   3. "Lighter": weights kept; the main lift loses at most one set and never goes under 2; the rest about 40% fewer;
 *      RPE capped at 7; prep untouched; only today changes; the "make it easier" mark is written, so its Undo works.
 *   4. His words: what the chat's card reads from his own message, and that a pain word is triaged, never scored.
 *   5. The controller end to end on fakes: quiet, one offer at a time, never twice a day, never on a started day,
 *      Apply, stale key, Undo, Undo refused once trained, the coach's line, the chat's pain answer.
 *   6. The look-ahead line: heavy legs, hard classes, clashes, and nothing sent for an empty window.
 *   7. Wiring by source: the screen card, the coach's courier, its offer rule, the chat's dispatch through the controller.
 * What a test cannot prove is that the screen DRAWS it and the chat USES it: that is verify:readiness.
 */
import {
  readinessSigns, missedOrHard, readinessVerdict, readinessSets, readinessLighterDay, planReadinessLighter, readinessFromWords,
  SIGNS_TO_ASK, WORST_TO_OFFER, SCORE_TO_OFFER,
} from '../src/lib/readiness'
import { readinessCoachLine } from '../src/lib/readiness-record'
import { makeReadinessController, type ReadinessLive } from '../src/lib/readiness-controller'
import { buildDaysAround } from '../src/lib/days-around'
import { undoLighterToday, dayFingerprint } from '../src/lib/lighter-today'
import { SMART_NOTES } from '../src/lib/smart-blocks-apply'
import { READINESS_WORDS } from '../src/lib/coach-voice'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { planDayDate } from '../src/lib/plan-guard'
import { OFFER_RULES } from '../src/lib/offer-rules'
import type { LiftSessionPoint, SmartBlockDay } from '../src/lib/smart-blocks'
import type { ConcurrentActivity, Exercise, MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'
import { readFileSync } from 'node:fs'

let ran = 0
let failed = 0
const say = console.log
console.log = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('[')) return; say(...a) }
console.warn = () => {}
console.error = (...a: unknown[]) => { if (typeof a[0] === 'string' && a[0].startsWith('  FAIL')) say(...a) }
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failed++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const safe = (fn: () => boolean): boolean => { try { return fn() } catch { return false } }
const pt = (date: string, topKg: number, topReps: number): LiftSessionPoint => ({ date, topKg, topReps, e1rm: topKg * (1 + topReps / 30) })
const day = (date: string, o: Partial<SmartBlockDay> = {}): SmartBlockDay => ({ date, counts: true, done: true, worked: true, extra: false, effort: null, ...o })

// Today is Wednesday 7 Oct 2026; the last seven days are 30 Sep - 6 Oct.
const TODAY = '2026-10-07'
const clean = [day('2026-09-30'), day('2026-10-02'), day('2026-10-05')]

// ---------------------------------------------------------------------------
console.log('\n1. The signs that ask')
check('one sign is enough to ask (a question, never a change)', SIGNS_TO_ASK === 1)
check('nothing off: no signs', readinessSigns({ today: TODAY, days: clean, lifts: {} }).length === 0)
check('a run of short nights asks', readinessSigns({ today: TODAY, days: clean, lifts: {}, shortSleepRun: true }).join() === 'short_sleep')
check('a raised resting heart rate asks', readinessSigns({ today: TODAY, days: clean, lifts: {}, restingHrRaised: true }).join() === 'resting_hr')
check('a signal NOT READ never counts (absent is not false, and not true)', readinessSigns({ today: TODAY, days: clean, lifts: {}, shortSleepRun: undefined, restingHrRaised: undefined }).length === 0)
check('sleep or heart read as fine does not ask', readinessSigns({ today: TODAY, days: clean, lifts: {}, shortSleepRun: false, restingHrRaised: false }).length === 0)
const twoMissed = [day('2026-09-30', { done: false, worked: false }), day('2026-10-02', { done: false, worked: false }), day('2026-10-05')]
check('two sessions missed in the last seven days ask', readinessSigns({ today: TODAY, days: twoMissed, lifts: {} }).join() === 'missed_or_hard', missedOrHard(twoMissed, TODAY))
const oneMissed = [day('2026-09-30', { done: false, worked: false }), day('2026-10-02'), day('2026-10-05')]
check('one missed alone does not', readinessSigns({ today: TODAY, days: oneMissed, lifts: {} }).length === 0)
const missedAndHard = [day('2026-09-30', { done: false, worked: false }), day('2026-10-02'), day('2026-10-05', { effort: 9 })]
check('one missed plus one rated 9 asks (counted together)', missedOrHard(missedAndHard, TODAY) === 2 && readinessSigns({ today: TODAY, days: missedAndHard, lifts: {} }).includes('missed_or_hard'))
const twoHard = [day('2026-09-30'), day('2026-10-02', { effort: 10 }), day('2026-10-05', { effort: 9 })]
check('two sessions rated 9-10 ask', readinessSigns({ today: TODAY, days: twoHard, lifts: {} }).includes('missed_or_hard'))
const eightAndNine = [day('2026-09-30'), day('2026-10-02', { effort: 8 }), day('2026-10-05', { effort: 9 })]
check('an 8 is not very hard', !readinessSigns({ today: TODAY, days: eightAndNine, lifts: {} }).includes('missed_or_hard'))
const oldMissed = [day('2026-09-28', { done: false, worked: false }), day('2026-09-29', { done: false, worked: false }), ...clean]
check('a miss more than seven days ago does not count', missedOrHard(oldMissed, TODAY) === 0, missedOrHard(oldMissed, TODAY))
check('today itself is never counted as missed', missedOrHard([day(TODAY, { done: false, worked: false }), day('2026-10-08', { done: false, worked: false }), ...clean], TODAY) === 0)
check('a session rated 10 TODAY is not one of the last seven days', missedOrHard([day(TODAY, { effort: 10 }), day('2026-10-05', { effort: 9 }), ...clean.slice(0, 2)], TODAY) === 1)
check('reps falling on a main lift ask', readinessSigns({ today: TODAY, days: clean, lifts: { Squat: [pt('2026-09-21', 100, 8), pt('2026-09-28', 100, 7), pt('2026-10-05', 100, 6)] } }).join() === 'reps_falling')
check('a heavier set with fewer reps is progress, not a sign', readinessSigns({ today: TODAY, days: clean, lifts: { Squat: [pt('2026-09-21', 100, 8), pt('2026-09-28', 102.5, 7), pt('2026-10-05', 105, 6)] } }).length === 0)

// ---------------------------------------------------------------------------
console.log('\n2. What the answers decide')
check('the thresholds: two worst, or 5 of 8', WORST_TO_OFFER === 2 && SCORE_TO_OFFER === 5)
const v = (a: Parameters<typeof readinessVerdict>[0]) => readinessVerdict(a).kind
check('all good: as planned', v({ sleep: 'good', energy: 'good', soreness: 'none', stress: 'low' }) === 'as_planned')
check('one worst alone (a poor night): as planned', v({ sleep: 'poor', energy: 'good', soreness: 'none', stress: 'low' }) === 'as_planned')
check('one worst plus one middling (3 of 8): as planned', v({ sleep: 'poor', energy: 'ok', soreness: 'none', stress: 'low' }) === 'as_planned')
check('two worst: lighter', v({ sleep: 'poor', energy: 'low', soreness: 'none', stress: 'low' }) === 'lighter')
check('every answer middling (4 of 8): as planned', v({ sleep: 'ok', energy: 'ok', soreness: 'some', stress: 'some' }) === 'as_planned')
check('one worst and three middling (5 of 8): lighter', v({ sleep: 'poor', energy: 'ok', soreness: 'some', stress: 'some' }) === 'lighter')
check('very sore plus high stress (two worst): lighter', v({ sleep: 'good', energy: 'good', soreness: 'very', stress: 'high' }) === 'lighter')
check('answers not given count as good (the chat reads only what he said)', v({ sleep: 'poor' }) === 'as_planned' && v({ sleep: 'poor', energy: 'low' }) === 'lighter')

// ---------------------------------------------------------------------------
console.log('\n3. What "lighter" means')
const ex = (name: string, tier: Exercise['tier'], sets = 3, extra: Partial<Exercise> = {}): Exercise => ({ name, sets, reps: '6-8', rest: '120s', tier, intensity: 'RPE 7-8', ...extra })
const MAIN: Record<string, string> = { Monday: 'Barbell Squats', Wednesday: 'Barbell Bench Press', Friday: 'Deadlifts' }
function dayFor(d: string): WorkoutDay {
  return {
    day: d, focus: 'Full body', duration: 60,
    exercises: [
      ex('Band Pull-Aparts', 'tier_0_primer', 2),
      ex(MAIN[d], 'tier_1_primary', 4, { suggested_load_kg: 60, intensity: 'RPE 8' }),
      ex('Dumbbell Rows', 'tier_2_secondary', 3, { suggested_load_kg: 20 }),
      ex('Lateral Raises', 'tier_3_isolation', 3, { suggested_load_kg: 8 }),
      ex('Dead Bug', 'tier_4_finisher', 2),
    ],
  } as unknown as WorkoutDay
}
check('(the fixture binds: every lift is a catalogue entry)', ['Band Pull-Aparts', 'Barbell Squats', 'Barbell Bench Press', 'Deadlifts', 'Dumbbell Rows', 'Lateral Raises', 'Dead Bug'].every(n => !!getExerciseEntry(n)))
check('a main lift of 4 sets keeps 3 (one off at most)', readinessSets({ sets: 4, tier: 'tier_1_primary' }) === 3)
check('a main lift of 3 sets keeps 2', readinessSets({ sets: 3, tier: 'tier_1_primary' }) === 2)
check('a main lift of 2 sets keeps 2 (never under 2)', readinessSets({ sets: 2, tier: 'tier_1_primary' }) === 2)
check('a main lift of 6 sets keeps 5 (never 40% off the main lift)', readinessSets({ sets: 6, tier: 'tier_1_primary' }) === 5)
check('an accessory of 3 sets takes 2 (about 40% fewer)', readinessSets({ sets: 3, tier: 'tier_3_isolation' }) === 2)
check('an accessory of 5 sets takes 3', readinessSets({ sets: 5, tier: 'tier_2_secondary' }) === 3)
check('an accessory of 1 set keeps 1 (never under 1)', readinessSets({ sets: 1, tier: 'tier_3_isolation' }) === 1)
check('a prep drill is untouched', readinessSets({ sets: 2, tier: 'tier_0_primer' }) === 2)
const mon = readinessLighterDay(dayFor('Monday'))
check('every weight is kept', mon.exercises.every((e, i) => e.suggested_load_kg === dayFor('Monday').exercises[i].suggested_load_kg))
check('every working exercise is capped at RPE 7', mon.exercises.filter(e => e.tier !== 'tier_0_primer').every(e => /RPE (?:\d-)?7\b/.test(e.intensity ?? '')), mon.exercises.map(e => e.intensity))
check("the prep drill's words are untouched", mon.exercises[0].intensity === 'RPE 7-8')
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const HIM = {
  id: 'p1', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '45-60',
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Friday'].includes(d) })), health_conditions: [],
  concurrent_activities: [], dietary_preferences: [], recovery_capacity: 'moderate',
} as unknown as UserProfile
// A plan of 8 weeks begun Monday 7 Sep 2026; week 5 is 5-11 Oct, a loading week (week 4 and 8 are deloads).
const plan = (): MesocycleWeek[] => Array.from({ length: 8 }, (_, i) => {
  const n = i + 1
  const wib = ((n - 1) % 4) + 1
  return { week_number: n, block_number: Math.ceil(n / 4), week_in_block: wib, is_deload: wib === 4, isCalibrationWeek: n === 1, label: `Week ${n}`, days: ['Monday', 'Wednesday', 'Friday'].map(dayFor) } as unknown as MesocycleWeek
})
const P = planReadinessLighter({ mesocycle: plan(), profile: HIM, weekNumber: 5, dayName: 'Wednesday' })
const wedAfter = P.ok ? P.mesocycle.find(w => w.week_number === 5)!.days.find(d => d.day === 'Wednesday')! : null
check('the trial is built', P.ok, P)
check('only today changes: every other day and week is the same object', safe(() => P.ok && P.mesocycle.every((w, i) => w.week_number === 5 ? w.days.filter(d => d.day !== 'Wednesday').every(d => JSON.stringify(d) === JSON.stringify(plan()[i].days.find(x => x.day === d.day))) : JSON.stringify(w) === JSON.stringify(plan()[i]))))
check("the day carries the 'make it easier' mark, so its own Undo works", safe(() => !!wedAfter?.lightened_today && !!wedAfter.lightened_from && wedAfter.lightened_from.left === dayFingerprint(wedAfter)))
check('the lines name each set change and the effort cap', safe(() => P.ok && P.lines.some(l => l.startsWith('Barbell Bench Press: 4 → 3')) && P.lines.includes(READINESS_WORDS.effortLine)), P.ok ? P.lines : null)
const back = P.ok ? undoLighterToday(P.mesocycle, 5, 'Wednesday', 0) : null
check("lighter-today's Undo puts the planned day back", safe(() => !!back?.ok && JSON.stringify(back.mesocycle.find(w => w.week_number === 5)!.days.find(d => d.day === 'Wednesday')!.exercises.map(e => [e.name, e.sets])) === JSON.stringify(dayFor('Wednesday').exercises.map(e => [e.name, e.sets]))))
const atFloor = { ...dayFor('Monday'), exercises: [ex('Barbell Squats', 'tier_1_primary', 2, { intensity: 'RPE 6-7' }), ex('Lateral Raises', 'tier_3_isolation', 1, { intensity: 'RPE 7' })] } as WorkoutDay
const floorPlan = plan().map(w => (w.week_number === 5 ? { ...w, days: [atFloor] } : w))
const nothing = planReadinessLighter({ mesocycle: floorPlan, profile: HIM, weekNumber: 5, dayName: 'Monday' })
check('a day already at its floor is said so, never a card that changes nothing', !nothing.ok && nothing.refusal === READINESS_WORDS.nothingToLighten)

// ---------------------------------------------------------------------------
console.log('\n4. His words (the chat)')
const w = (t: string) => readinessFromWords(t)
check('"slept badly and I\'m knackered" is poor sleep and low energy', w("slept badly and I'm knackered").answers.sleep === 'poor' && w("slept badly and I'm knackered").answers.energy === 'low')
check('"legs are wrecked" is very sore, not low energy', w('my legs are wrecked').answers.soreness === 'very' && w('my legs are wrecked').answers.energy === undefined)
check('"a bit tired" is middling energy', w('a bit tired today').answers.energy === 'ok')
check('"not tired" is not low energy', w("I'm not tired at all").answers.energy !== 'low')
check('"really stressed at work" is high stress', w('really stressed at work').answers.stress === 'high')
check('"a bit sore" is some soreness', w('a bit sore from Monday').answers.soreness === 'some')
check('"only 4 hours" sleep is poor', w('only got 4 hours last night').answers.sleep === 'poor')
check('"slept great" is good sleep', w('slept great, feeling fresh').answers.sleep === 'good' && w('slept great, feeling fresh').answers.energy === 'good')
check('a PAIN word is triaged, never scored', w('my knee hurts and I slept badly').pain === true)
check('soreness is not pain', w('really sore legs').pain === false)
check('small talk says nothing', Object.keys(w('what is for dinner?').answers).length === 0)

// ---------------------------------------------------------------------------
console.log('\n5. The controller, end to end')
interface Fake { live: ReadinessLive; saved: MesocycleWeek[][]; shown: MesocycleWeek[][]; protectedDays: Set<string>; remembered: unknown[]; asked: number }
function fake(o: { mesocycle?: MesocycleWeek[]; quiet?: Partial<ReadinessLive['quiet']>; facts?: Partial<Awaited<ReturnType<ReadinessLive['loadFacts']>>>; other?: boolean; today?: string; clock?: { t: number }; readFailed?: boolean } = {}): Fake {
  const created = '2026-09-07T09:00:00'
  const today = o.today ?? TODAY
  const clock = o.clock ?? { t: 1_000_000 }
  const f: Fake = { saved: [], shown: [], protectedDays: new Set(), remembered: [], asked: 0, live: null as unknown as ReadinessLive }
  const memory = { record: null, landing: null }
  const build = (mesocycle: MesocycleWeek[]): ReadinessLive => ({
    profile: HIM, mesocycle, planCreatedAt: created, liveWeek: 5, today,
    quiet: { paused: false, pregnant: false, redFlag: false, ...o.quiet },
    loadFacts: async () => { f.asked++; return { days: twoMissed, lifts: {}, lastSessionBefore: '2026-10-05', ...o.facts } },
    otherOffer: async () => !!o.other,
    loadContext: async () => ({ isProtected: (wk: number, d: string) => f.protectedDays.has(`${wk}|${d}`) || (planDayDate(created, wk, d) ?? '9999') < today, constraints: NO_ACTIVE_ADAPTATIONS, calendar: { today, planCreatedAt: created, moves: [] }, constrainedUntil: null, ...(o.readFailed ? { readFailed: true } : {}) }) as never,
    save: async ws => { f.saved.push(ws) },
    show: ws => { f.shown.push(ws); f.live = build(ws) },
    memory, remember: r => { f.remembered.push(r) }, now: () => clock.t,
  })
  f.live = build(o.mesocycle ?? plan())
  return f
}
const BAD = { sleep: 'poor', energy: 'low', soreness: 'some', stress: 'some' } as const
const FINE = { sleep: 'good', energy: 'ok', soreness: 'none', stress: 'low' } as const
async function run() {
  const a = fake()
  const c = () => makeReadinessController(a.live)
  const due = await c().due()
  check('signs (two missed this week) ask, with the reason in his terms', due.ask && due.intro.includes(READINESS_WORDS.why.missed_or_hard), due)
  const t = await c().answer(BAD)
  check('two worst answers offer the lighter session, in the check-in\'s words', t.kind === 'offer' && t.saw === READINESS_WORDS.offerSaw, t)
  check('nothing is saved before the tap', a.saved.length === 0)
  check('the answers are kept on this phone for today', safe(() => (a.remembered.at(-1) as { outcome: string }).outcome === 'offered'))
  check('the coach is told the answers and that it was offered', c().coachLine().includes('sleep poor') && c().coachLine().includes('offered a lighter session'), c().coachLine())
  check('answered today: not asked again', !(await c().due()).ask)
  const r = t.kind === 'offer' ? await c().confirm(t.key) : null
  check('Apply saves the lighter session', !!r?.ok && a.saved.length === 1, r)
  const wed = a.saved[0]?.find(x => x.week_number === 5)?.days.find(d => d.day === 'Wednesday')
  check('...today (Wednesday) only, main lift 4 → 3, RPE 7', safe(() => wed!.exercises.find(e => e.tier === 'tier_1_primary')!.sets === 3 && /7/.test(wed!.exercises.find(e => e.tier === 'tier_1_primary')!.intensity ?? '') && !!wed!.lightened_today))
  check('...and the coach is told he took it', c().coachLine().includes('he took the lighter session'))
  check('Undo is offered for ten minutes', c().canUndo())
  const u = await c().undo()
  check('Undo puts the full session back', u.ok && JSON.stringify(a.saved.at(-1)!.find(x => x.week_number === 5)!.days.find(d => d.day === 'Wednesday')!.exercises.map(e => e.sets)) === JSON.stringify(dayFor('Wednesday').exercises.map(e => e.sets)), u)

  const b = fake()
  const tb = await makeReadinessController(b.live).answer(BAD)
  b.protectedDays.add('5|Wednesday')
  const rb = tb.kind === 'offer' ? await makeReadinessController(b.live).confirm(tb.key) : null
  check('a set logged since the card: Apply refuses and saves nothing', !!rb && !rb.ok && b.saved.length === 0, rb)
  const st = fake()
  const ts = await makeReadinessController(st.live).confirm('readiness:2026-10-07:5:Wednesday:stale')
  check('a stale key (the day changed since) saves nothing', !ts.ok && st.saved.length === 0)
  const un = fake({ clock: { t: 0 } })
  const cu = makeReadinessController(un.live)
  const tu = await cu.answer(BAD)
  if (tu.kind === 'offer') await cu.confirm(tu.key)
  un.protectedDays.add('5|Wednesday')
  const uu = await makeReadinessController(un.live).undo()
  check('Undo refuses once a set is logged on the lighter day', !uu.ok && uu.text === READINESS_WORDS.trainedSince, uu)

  const fine = fake()
  const tf = await makeReadinessController(fine.live).answer(FINE)
  check('one middling answer: train as planned, no card', tf.kind === 'as_planned' && fine.saved.length === 0, tf)

  for (const [name, q] of [['paused', { paused: true }], ['pregnant', { pregnant: true }], ['a red flag', { redFlag: true }]] as const) {
    const qf = fake({ quiet: q })
    const d = await makeReadinessController(qf.live).due()
    const ans = await makeReadinessController(qf.live).answer(BAD)
    check(`quiet when ${name}: not asked, nothing offered`, !d.ask && ans.kind === 'quiet' && qf.asked === 0)
  }
  const testing = fake({ mesocycle: plan().map(x => (x.week_number === 5 ? { ...x, isCalibrationWeek: true } : x)) })
  check('quiet in the testing week', !(await makeReadinessController(testing.live).due()).ask)
  const deload = fake({ mesocycle: plan().map(x => (x.week_number === 5 ? { ...x, is_deload: true } : x)) })
  check('not asked in a deload week (already lighter)', !(await makeReadinessController(deload.live).due()).ask)
  const eased = fake({ mesocycle: plan().map(x => (x.week_number === 5 ? { ...x, coach_note: SMART_NOTES.easierWeek } : x)) })
  check("not asked on a week phase 1 already made lighter", !(await makeReadinessController(eased.live).due()).ask)
  const other = fake({ other: true })
  check('one offer at a time: not asked while phase 1 has an offer up', !(await makeReadinessController(other.live).due()).ask)
  const started = fake()
  started.protectedDays.add('5|Wednesday')
  check('not asked once today has a set logged', !(await makeReadinessController(started.live).due()).ask)
  const rest = fake({ today: '2026-10-06' })
  check('not asked on a rest day (no session today)', !(await makeReadinessController(rest.live).due()).ask)
  const noSigns = fake({ facts: { days: clean } })
  check('no signs: not asked (never a daily nag)', !(await makeReadinessController(noSigns.live).due()).ask)
  const backFromBreak = fake({ facts: { lastSessionBefore: '2026-09-20' } })
  check('not asked on the first session back from a break (already eased)', !(await makeReadinessController(backFromBreak.live).due()).ask)
  const failedRead = fake({ facts: { readFailed: true } })
  check('a failed read asks nothing', !(await makeReadinessController(failedRead.live).due()).ask)
  const ctxFail = fake({ readFailed: true })
  check('a failed plan read asks nothing', !(await makeReadinessController(ctxFail.live).due()).ask)

  const chat = fake()
  const tc = await makeReadinessController(chat.live).fromChat("slept terribly and I'm absolutely knackered")
  check("the chat: his words offer the same lighter session, said as what HE said", tc.kind === 'offer' && tc.saw === READINESS_WORDS.offerSawChat && tc.change === READINESS_WORDS.offerChange, tc)
  check('...and the coach is told it came from what he said', makeReadinessController(chat.live).coachLine().includes('from what he told you'))
  const pain = fake()
  const tp = await makeReadinessController(pain.live).fromChat('my shoulder hurts and I slept badly')
  check('the chat: a pain word gets the triage question and builds nothing', tp.kind === 'hurts' && tp.text === READINESS_WORDS.hurtsQuestion && pain.saved.length === 0, tp)
  const oneBad = fake()
  const to = await makeReadinessController(oneBad.live).fromChat('bit of a rough night')
  check('the chat: one poor night alone is train as planned', to.kind === 'as_planned', to)
  check('a day not today is never the coach line', readinessCoachLine({ date: '2026-10-06', answers: { sleep: 'poor' }, outcome: 'offered', from: 'screen' }, TODAY) === '')

  // -------------------------------------------------------------------------
  console.log('\n6. The coach looks ahead')
  const legDay = dayFor('Monday')
  const pushDay = dayFor('Wednesday')
  const muay: ConcurrentActivity = { name: 'Muay Thai', days: ['Tuesday'], intensity: 'hard', movement_demands: ['striking'] } as unknown as ConcurrentActivity
  const around = buildDaysAround([
    { date: '2026-10-05', weekday: 'Monday', day: pushDay, deload: false },
    { date: '2026-10-06', weekday: 'Tuesday', day: null, deload: false },
    { date: '2026-10-07', weekday: 'Wednesday', day: legDay, deload: false },
    { date: '2026-10-08', weekday: 'Thursday', day: null, deload: false },
  ], [muay])
  check('heavy legs are named', around.includes('heavy legs'), around)
  check('his hard class is named', around.includes('Muay Thai (hard)'), around)
  check('a hard class the day before heavy legs is a CLASH', /Muay Thai Tuesday is the day before heavy legs \(Wednesday\)/.test(around), around)
  const deloadAround = buildDaysAround([
    { date: '2026-10-06', weekday: 'Tuesday', day: null, deload: true },
    { date: '2026-10-07', weekday: 'Wednesday', day: legDay, deload: true },
  ], [muay])
  check('a deload week is never heavy legs, so no clash', /CLASHES: none found/.test(deloadAround), deloadAround)
  const sameDay = buildDaysAround([{ date: '2026-10-06', weekday: 'Tuesday', day: legDay, deload: false }], [muay])
  check('a hard class on the day of heavy legs is a clash', /same day as heavy legs/.test(sameDay), sameDay)
  const backToBack = buildDaysAround([
    { date: '2026-10-05', weekday: 'Monday', day: legDay, deload: false },
    { date: '2026-10-06', weekday: 'Tuesday', day: legDay, deload: false },
  ], [])
  check('two hard days back to back is a clash', /back to back/.test(backToBack), backToBack)
  check('a window with no session and no class sends nothing', buildDaysAround([{ date: '2026-10-06', weekday: 'Tuesday', day: null, deload: false }], []) === '')
  check('a quiet window says none found (absence is never read as unread)', /CLASHES: none found/.test(buildDaysAround([{ date: '2026-10-05', weekday: 'Monday', day: pushDay, deload: false }], [])))

  // -------------------------------------------------------------------------
  console.log('\n7. Wiring')
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const read = (p: string) => strip(readFileSync(p, 'utf8'))
  const today = read('src/components/exercise/TodayPanel.tsx')
  check('Exercise draws the check-in with App\'s controller', /<ReadinessCheckin readiness=\{readiness\}/.test(today))
  check("...only before the session starts (idle, nothing logged)", /open=\{status === 'idle' && loggedWorkingToday === 0\}/.test(today))
  check('..."Something hurts" opens the one pain triage (the Tightness sheet at its hurt step)', /onHurts=\{\(\) => \{ setTightAtHurt\(true\); setTightOpen\(true\) \}\}/.test(today) && /startAtHurt=\{tightAtHurt\}/.test(today))
  const card = read('src/components/exercise/ReadinessCheckin.tsx')
  check('the card asks the controller whether to ask (never on its own)', /readiness\.due\(\)/.test(card) && /if \(closed \|\| \(!intro && !landed\)\) return null/.test(card))
  check('the card applies through the controller', /readiness\.confirm\(trial\.key\)/.test(card) && /readiness\.undo\(\)/.test(card))
  const fn = read('supabase/functions/chat-gemini/index.ts')
  check("the coach's tool is declared and is a courier (no server write)", /name: "propose_readiness_lighter"/.test(fn) && /kind: "propose_readiness_lighter",\s*rawArgs: \{ origin_verbatim_quote: args\.origin_verbatim_quote \}/.test(fn))
  check('the coach is given the check-in and the next days', /context\.readiness_today/.test(fn) && /context\.days_around/.test(fn))
  check('its offer rule: today only', JSON.stringify(OFFER_RULES.propose_readiness_lighter) === JSON.stringify({ words: ['today'] }))
  const chatSrc = read('src/components/ChatAssistant.tsx')
  check("the chat reads HIS words through the controller (never the model's)", /buildReadinessProposal\(result\.proposal\.rawArgs \?\? \{\}, userSaid\)/.test(chatSrc) && /readiness\.fromChat\(said\)/.test(chatSrc))
  check('Apply and Undo in the chat go through the same controller', /readiness\.confirm\(String\(payload\.key/.test(chatSrc) && /const back = await readiness\.undo\(\)/.test(chatSrc))
  check('the chat sends the check-in line and the next days', /readiness_today: or\(readiness\?\.coachLine\(\)/.test(chatSrc) && /m\.buildDaysAround\(/.test(chatSrc))
}

run().catch(err => { failed++; say(`  FAIL: the run threw — ${err?.stack ?? err}`) }).finally(() => {
  say(`\n${ran} checks ran, ${failed} failed`)
  if (failed > 0) process.exit(1)
})
