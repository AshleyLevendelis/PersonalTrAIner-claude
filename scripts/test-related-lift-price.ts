// ---------------------------------------------------------------------------
// A NEVER-LOGGED LIFT PRICED FROM THE SAME LIFT ON THE OTHER FREE-WEIGHT IMPLEMENT (30 Nov 2026, his push day:
// barbell bench printed at 52.5 kg with Neutral-Grip Dumbbell Press logged at 25 kg x 9-10). related-lift-price.ts is
// asked directly; the card wiring (todays-card-weights.ts, TodayPanel, LoadChip) by source. One exit, at the bottom.
// ---------------------------------------------------------------------------

import { readFileSync } from 'fs'
import { relatedLiftsFor, priceFromRelatedLift, relatedLiftNote, DUMBBELL_PAIR_TO_BARBELL, BARBELL_TO_DUMBBELL_PAIR } from '../src/lib/related-lift-price'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { loadSourceLabel } from '../src/components/exercise/LoadChip'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail === '' ? '' : ` — ${JSON.stringify(detail)}`}`) }
}
const E = (n: string) => getExerciseEntry(n)!
const BB = E('Barbell Bench Press'), NG = E('Neutral-Grip Dumbbell Press'), DBB = E('Dumbbell Bench Press')
const INC_BB = E('Incline Barbell Bench Press')
const s = (kg: number, reps: number, extra: object = {}) => ({ weight_kg: kg, reps_completed: reps, ...extra })
check('0. fixtures exist', !!BB && !!NG && !!DBB && !!INC_BB)

// 1. what counts as related
const relBB = relatedLiftsFor(BB).map(e => e.name)
check('1a. barbell bench <- the flat dumbbell presses, neutral grip included', relBB.includes('Neutral-Grip Dumbbell Press') && relBB.includes('Dumbbell Bench Press'), relBB)
check('1b. never a machine, cable or Smith, either way', [BB, NG, DBB].every(t => relatedLiftsFor(t).every(e => !e.equipment.some(q => /machine|cable|smith/i.test(q)))), relatedLiftsFor(DBB).map(e => e.name))
check('1c. never across angles (incline is not flat)', !relBB.some(n => /incline|decline/i.test(n)) && relatedLiftsFor(INC_BB).every(e => /incline/i.test(e.name)), { relBB, inc: relatedLiftsFor(INC_BB).map(e => e.name) })
check('1d. never the same implement', relatedLiftsFor(BB).every(e => !/barbell/i.test(e.name)))

// 2. his push day: 25 kg per hand x 9-10 prices bench above the printed 52.5, on the light side
const his = [{ entry: NG, daysAgo: 7, sets: [s(24, 10), s(25, 9), s(25, 10)] }]
const p = priceFromRelatedLift(BB, '6-8', 52.5, his)
check('2a. raised from 52.5, to a real 2.5 kg step', p != null && p.kg > 52.5 && p.kg % 2.5 === 0, p)
// The low end: 25 x 10 -> 33.3 per hand, pair 66.7, x1.1 = 73.3 to the bar; 8 reps with two left is 76.9% -> 56.4.
check('2b. the conversion is the low end (55, never the pair x1.25)', p?.kg === 55, p)
check('2c. it names what it came from', p?.fromName === 'Neutral-Grip Dumbbell Press' && p.fromKg === 25 && p.fromPerHand, p)
check('2d. the ratios are the published low ends', DUMBBELL_PAIR_TO_BARBELL === 1.1 && BARBELL_TO_DUMBBELL_PAIR === 0.8)

// 3. where it must stay out
// RE-ANCHORED 4 Dec 2026 (the lead's review of e6b989f, S1): real evidence wins, at or below the printed number too.
const lighter = priceFromRelatedLift(BB, '6-8', 52.5, [{ entry: NG, daysAgo: 7, sets: [s(14, 10)] }])
check('3a. a related lift that reads LIGHTER is used, priced under the printed number', lighter != null && lighter.kg < 52.5, lighter)
check('3b. a log older than 8 weeks says nothing', priceFromRelatedLift(BB, '6-8', 52.5, [{ entry: NG, daysAgo: 60, sets: [s(25, 10)] }]) === null
  && priceFromRelatedLift(BB, '6-8', 52.5, [{ entry: NG, daysAgo: 55, sets: [s(25, 10)] }]) != null)
check('3c. warm-ups, bodyweight and 16+ rep sets are not evidence', priceFromRelatedLift(BB, '6-8', 52.5, [{ entry: NG, daysAgo: 7, sets: [s(30, 10, { is_warmup: true }), s(30, 16), s(0, 10, { is_bodyweight: true })] }]) === null)
check('3d. a timed prescription is not priced', priceFromRelatedLift(BB, '30s', 20, his) === null)
check('3e. never past a stated kit limit', (priceFromRelatedLift(DBB, '8-10', 10, [{ entry: BB, daysAgo: 7, sets: [s(80, 8)] }], 20)?.kg ?? 0) <= 20
  && (priceFromRelatedLift(DBB, '8-10', 10, [{ entry: BB, daysAgo: 7, sets: [s(80, 8)] }])?.kg ?? 0) > 20)

// 4. barbell -> dumbbells: per hand, at the 0.8 end. 80 x 8 -> e1rm 101.3 -> pair 81 -> 40.5 per hand -> 10 reps two
// left (12 to failure, 72.6%) = 29.4 -> 29 per hand on 1 kg dumbbell steps... read off the implement's own step.
const toDb = priceFromRelatedLift(DBB, '8-10', 10, [{ entry: BB, daysAgo: 7, sets: [s(80, 8)] }])
check('4. barbell -> dumbbells is per hand and lighter than half the bar', toDb != null && toDb.kg < 40 && toDb.kg > 20 && !toDb.fromPerHand, toDb)

const CG = E('Close-Grip Bench Press')
const cg = priceFromRelatedLift(CG, '6-8', 20, his)
check('4b. a lighter variant keeps its own discount (close-grip under flat bench)', !!CG && cg != null && p != null && cg.kg < p.kg, { cg, p })
// NEVER UNDER THE BAR (the simulator's D1, 5 Dec 2026): 8 kg a hand x 14 priced a close-grip bench at 15 kg.
const tiny = priceFromRelatedLift(CG, '8-10', 20, [{ entry: NG, daysAgo: 7, sets: [s(8, 14)] }])
check('4c. a related price under the empty bar opens at the bar (20 kg), never under it', tiny != null && tiny.kg === 20, tiny)

// 5. the words
check('5a. the note names the lift, the set and per hand', relatedLiftNote({ kg: 55, fromName: 'Neutral-Grip Dumbbell Press', fromKg: 25, fromReps: 9, fromPerHand: true })
  === 'From your Neutral-Grip Dumbbell Press (25 kg per hand × 9): about 55 kg here to start. Go up if it moves fast.')
check('5b. the chip says it is from a related lift, never "from your last session"', loadSourceLabel('related_lift') === 'from a related lift')

// 6. THE CARD, DRIVEN (the lead's review, 30 Nov 2026: M1-M4). todaysCardWeights runs for real, with the two reads it
// makes swapped for fakes, against every rule the lift's own log already obeys on the card.
const { todaysCardWeights, liveRowExercise } = await import('../src/lib/todays-card-weights')
const { NO_LAYOFF, layoffStatus } = await import('../src/lib/layoff')
const TODAY = '2026-11-30'
const daysBefore = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const benchRow = { name: 'Barbell Bench Press', sets: 3, reps: '6-8', rest: '120s', tier: 'tier_1_primary', suggested_load_kg: 52.5, load_source: 'estimate' } as never
const workout = { day: 'Monday', focus: 'Push & Press', exercises: [benchRow] } as never
const male = { id: 'p1', weight_kg: 80, gender: 'male', age: 35, training_experience: 'intermediate', equipment_access: 'full_gym', injuries: [], health_conditions: [] } as never
type Log = { set_number: number; weight_kg: number; reps_completed: number; is_bodyweight: boolean; is_warmup?: boolean; date: string }
const logsOf = (rows: Record<string, Log[]>) => ({
  recommendation: async () => null,
  lastSessionSets: async (_p: string, id: string) => (rows[id] ?? []) as never,
})
const ngLog = (daysAgo: number, kg = 25): Log[] => [24, kg, kg].map((w, i) => ({ set_number: i + 1, weight_kg: w, reps_completed: i === 1 ? 9 : 10, is_bodyweight: false, date: daysBefore(daysAgo) }))
const card = (over: Record<string, unknown> = {}, rows: Record<string, Log[]> = { 'neutral-grip-dumbbell-press': ngLog(7) }) => todaysCardWeights({
  profileId: 'p1', today: TODAY, liveWeek: 3, workout, liveWeekPlan: [], mesocycle: [], planCreatedAt: '2026-11-01',
  currentWeek: { week_number: 3, is_deload: false } as never, profile: male, layoff: NO_LAYOFF, ...over,
} as never, logsOf(rows) as never)
const base = await card()
check('6a. never logged, his dumbbell press logged: the card reads 55 with the related note', base.loads['Barbell Bench Press'] === 55
  && base.notes['Barbell Bench Press']?.related === 'Neutral-Grip Dumbbell Press' && /^From your Neutral-Grip Dumbbell Press \(25 kg per hand × 9\): about 55 kg/.test(base.notes['Barbell Bench Press']?.note ?? ''), base)
const short = await card({}, { 'neutral-grip-dumbbell-press': ngLog(7), 'barbell-bench-press': [{ set_number: 1, weight_kg: 60, reps_completed: 8, is_bodyweight: false, date: daysBefore(3) }, { set_number: 2, weight_kg: 60, reps_completed: 8, is_bodyweight: false, date: daysBefore(3) }] })
check('6b. M1: a lift with ANY working set of its own (2 of 3) is never priced from another', short.loads['Barbell Bench Press'] == null, short)
const warmOnly = await card({}, { 'neutral-grip-dumbbell-press': ngLog(7), 'barbell-bench-press': [{ set_number: 1, weight_kg: 20, reps_completed: 10, is_bodyweight: false, is_warmup: true, date: daysBefore(3) }] })
check('6c. ...while warm-ups alone are not a log of the lift', warmOnly.loads['Barbell Bench Press'] === 55, warmOnly)
const deload = await card({ currentWeek: { week_number: 4, is_deload: true } })
check('6d. M2: never in a deload week', deload.loads['Barbell Bench Press'] == null, deload)
const brk = layoffStatus(daysBefore(49), TODAY)
// A strong log from before the break, so the stale easing alone would NOT take it under the printed 52.5.
const strongOld = { 'neutral-grip-dumbbell-press': ngLog(49, 35) }
const back = await card({ layoff: brk }, strongOld)
const noBreak = await card({}, strongOld)
check('6e. M2: never on the first session back from a whole break (the printed number is eased, and labelled so)',
  brk.band !== 'none' && back.loads['Barbell Bench Press'] == null && (noBreak.loads['Barbell Bench Press'] ?? 0) > 52.5, { brk, back, noBreak })
const stale = await card({}, { 'neutral-grip-dumbbell-press': ngLog(30, 30) })
const fresh30 = await card({}, { 'neutral-grip-dumbbell-press': ngLog(7, 30) })
check('6f. M2: a related log 4 weeks old is eased by the stale-lift rule, and the note says so',
  (stale.loads['Barbell Bench Press'] ?? 0) < (fresh30.loads['Barbell Bench Press'] ?? 0) && /4 weeks ago, so eased/.test(stale.notes['Barbell Bench Press']?.note ?? ''), { stale, fresh30 })
check('6f2. a stale-eased related price carries the flag that holds today\'s nudge up (S4), a fresh one does not',
  stale.notes['Barbell Bench Press']?.staleEased === true && fresh30.notes['Barbell Bench Press']?.staleEased === false, { s: stale.notes, f: fresh30.notes })
// THE LIFT'S OWN READ FAILED (timed out): never "never logged" (the lead's follow-up M1).
const failing = { recommendation: async () => null, lastSessionSets: async (_p: string, id: string, _d: string, opts?: { throwOnFail?: boolean }) => {
  if (id === 'barbell-bench-press') { if (opts?.throwOnFail) throw new Error('no answer in time'); return [] }
  return ngLog(7) as never
} }
const timedOut = await todaysCardWeights({ profileId: 'p1', today: TODAY, liveWeek: 3, workout, liveWeekPlan: [], mesocycle: [], planCreatedAt: '2026-11-01', currentWeek: { week_number: 3, is_deload: false }, profile: male, layoff: NO_LAYOFF } as never, failing as never)
check('6f3. the lift\'s own read timing out: never "first time", and it opens light, its first week in the plan', timedOut.loads['Barbell Bench Press'] < 52.5 && !timedOut.notes['Barbell Bench Press']?.firstTime && /couldn't be read/.test(timedOut.notes['Barbell Bench Press']?.note ?? ''), timedOut)
const preg = { ...(male as object), gender: 'female', health_conditions: ['pregnancy'], due_date: '2027-01-10' }
const late = await card({ profile: preg })
// RE-ANCHORED 4 Dec 2026 (F8): a lift never logged now opens at the testing week's price when no related price stands,
// which can only be at or under the printed plan. The property held is the one named: never OVER the printed plan.
check('6g. M3: from 28 weeks pregnant no related price goes over the printed plan', late.loads['Barbell Bench Press'] == null || (late.loads['Barbell Bench Press'] <= 52.5 && !late.notes['Barbell Bench Press']?.related), late)
const capped = { ...(male as object), equipment_access: 'minimalist', dumbbell_max_kg: 22, max_dumbbell_kg: 22 }
const dbRow = { name: 'Dumbbell Bench Press', sets: 3, reps: '8-10', rest: '90s', tier: 'tier_2_secondary', suggested_load_kg: 14, load_source: 'estimate' } as never
const dbCard = await todaysCardWeights({ profileId: 'p1', today: TODAY, liveWeek: 3, workout: { day: 'Monday', focus: 'Push', exercises: [dbRow] }, liveWeekPlan: [], mesocycle: [], planCreatedAt: '2026-11-01', currentWeek: { week_number: 3, is_deload: false }, profile: capped, layoff: NO_LAYOFF } as never,
  logsOf({ 'barbell-bench-press': [{ set_number: 1, weight_kg: 100, reps_completed: 8, is_bodyweight: false, rpe: 8, date: daysBefore(5) }] }) as never)
check('6h. M4: a kit limit holds it, the card shows the held number, and the note says so',
  dbCard.loads['Dumbbell Bench Press'] === 22 && /about 22 kg here to start, held at your kit limit/.test(dbCard.notes['Dumbbell Bench Press']?.note ?? ''), dbCard)
const dbStale = await todaysCardWeights({ profileId: 'p1', today: TODAY, liveWeek: 3, workout: { day: 'Monday', focus: 'Push', exercises: [dbRow] }, liveWeekPlan: [], mesocycle: [], planCreatedAt: '2026-11-01', currentWeek: { week_number: 3, is_deload: false }, profile: capped, layoff: NO_LAYOFF } as never,
  logsOf({ 'barbell-bench-press': [{ set_number: 1, weight_kg: 100, reps_completed: 8, is_bodyweight: false, rpe: 8, date: daysBefore(30) }] }) as never)
check('6h2. an old log eased BELOW the kit limit never says "held at your kit limit"; it says it was eased', (dbStale.loads['Dumbbell Bench Press'] ?? 99) < 22
  && !/held at your kit limit/.test(dbStale.notes['Dumbbell Bench Press']?.note ?? '') && /so eased/.test(dbStale.notes['Dumbbell Bench Press']?.note ?? ''), dbStale)
// AN UNTYPED TICK IS DONE AS PRESCRIBED (the lead's review of 8893e70, item 1). 6h's sets carry an answer (rpe 8), so they are
// typed; the same 100 x 8 ticked (no answer) on a day that prescribed 6-8 supports no more reps than it logged.
const tickOn = (reps: string | null) => todaysCardWeights({ profileId: 'p1', today: TODAY, liveWeek: 3, workout: { day: 'Monday', focus: 'Push', exercises: [dbRow] }, liveWeekPlan: [], mesocycle: [], planCreatedAt: '2026-11-01', currentWeek: { week_number: 3, is_deload: false }, profile: male, layoff: NO_LAYOFF } as never,
  logsOf({ 'barbell-bench-press': [{ set_number: 1, weight_kg: 100, reps_completed: 8, is_bodyweight: false, date: daysBefore(5) }] }) as never)
const ticked = await tickOn(null)
check('6t1. a tick of 100 x 8 never prices 8-10 reps from it (a tick carries no more reps than it logged): the first-session card', !ticked.notes['Dumbbell Bench Press']?.related, ticked)
const { priceFromRelatedLift: prl } = await import('../src/lib/related-lift-price')
const DB = getExerciseEntry('Dumbbell Bench Press')!, BBP = getExerciseEntry('Barbell Bench Press')!
const typedP = prl(DB, '3-5', 14, [{ entry: BBP, daysAgo: 5, sets: [{ weight_kg: 100, reps_completed: 10 }] }])
const tickP = prl(DB, '3-5', 14, [{ entry: BBP, daysAgo: 5, sets: [{ weight_kg: 100, reps_completed: 10 }], prescribedTop: 10 }])
const tickHigh = prl(DB, '10-12', 14, [{ entry: BBP, daysAgo: 5, sets: [{ weight_kg: 100, reps_completed: 10 }], prescribedTop: 10 }])
const answeredP = prl(DB, '3-5', 14, [{ entry: BBP, daysAgo: 5, sets: [{ weight_kg: 100, reps_completed: 10, rpe: 8 }], prescribedTop: 10 }])
check('6t2. a tick (at its day\'s top, no answer) prices at most its own weight converted (40 a hand), never what 10 reps to the limit works up to for sets of 5',
  !!typedP && !!tickP && typedP.kg > 40 && tickP.kg <= 40, { typedP, tickP })
check('6t3. ...and toward MORE reps than it logged, nothing', tickHigh == null, tickHigh)
check('6t4. ...while the same set with his answer is typed evidence, read as before', !!answeredP && answeredP.kg === typedP?.kg, { answeredP, typedP })
const store = readFileSync(new URL('../src/lib/set-log-store.ts', import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
check('6h3. the shared reader can be told to throw on a failed read, and nothing else changes for its other callers', /opts: \{ throwOnFail\?: boolean(; onFail\?: \(\) => void)? \} = \{\}/.test(store) && /if \(opts\.throwOnFail\) throw e/.test(store))
// THE BUDGET (30 Nov 2026): a related lift's read that never answers must not hold the card, or a coach offer, back.
const { RELATED_PRICE_BUDGET_MS } = await import('../src/lib/todays-card-weights')
const hanging = { recommendation: async () => null, lastSessionSets: (_p: string, id: string) => id === 'barbell-bench-press' ? Promise.resolve([]) : new Promise<never>(() => {}) }
const t0 = performance.now()
// Bounded HERE too, so a missing budget fails this check rather than hanging the gate (a crash is not a catch).
const keepAlive = setInterval(() => {}, 1000)
const hung = await Promise.race([
  todaysCardWeights({ profileId: 'p1', today: TODAY, liveWeek: 3, workout, liveWeekPlan: [], mesocycle: [], planCreatedAt: '2026-11-01', currentWeek: { week_number: 3, is_deload: false }, profile: male, layoff: NO_LAYOFF } as never, hanging as never),
  new Promise<{ loads: Record<string, number>; hungForever: true }>(r => setTimeout(() => r({ loads: {}, hungForever: true }), 4000)),
])
clearInterval(keepAlive)
const took = performance.now() - t0
check(`6n. a related read that never answers opens the lift light, under the printed 52.5, within the ${RELATED_PRICE_BUDGET_MS} ms budget (took ${Math.round(took)} ms)`,
  !('hungForever' in hung) && hung.loads['Barbell Bench Press'] < 52.5 && hung.notes['Barbell Bench Press']?.findWeight === true && took < RELATED_PRICE_BUDGET_MS + 500 && RELATED_PRICE_BUDGET_MS <= 2000, { took, hung })
// A READ THAT RESOLVES WITH AN ERROR (the lead's review of 41853ba): with throwOnFail it throws, so it can never read
// as "never logged"; without it, the old answer.
const { lastSessionRowsOrThrow } = await import('../src/lib/set-log-store')
const refused = { data: null, error: { code: '42501', message: 'permission denied' } }
let threw = false
try { lastSessionRowsOrThrow(refused, true) } catch { threw = true }
check('6h4. a read that RESOLVES with an error throws for the related price, and answers as before for everyone else',
  threw && (() => { try { return lastSessionRowsOrThrow(refused, false) === null } catch { return false } })() && JSON.stringify(lastSessionRowsOrThrow({ data: [1], error: null }, true)) === '[1]')
check('6h5. the last-session reader asks it with the caller\'s throwOnFail', /const data = lastSessionRowsOrThrow\(answered, opts\.throwOnFail\)/.test(store))
const known = await todaysCardWeights({ profileId: 'p1', today: TODAY, liveWeek: 3, workout: { day: 'Monday', focus: 'Push', exercises: [{ ...(benchRow as object), load_source: 'known_weight' }] }, liveWeekPlan: [], mesocycle: [], planCreatedAt: '2026-11-01', currentWeek: { week_number: 3 }, profile: male, layoff: NO_LAYOFF } as never, logsOf({ 'neutral-grip-dumbbell-press': ngLog(7) }) as never)
check('6i. a number he told us at setup stands', known.loads['Barbell Bench Press'] == null, known)
const row = liveRowExercise(benchRow, { progressedLoads: base.loads, progressedAddedLoads: {}, layoff: NO_LAYOFF, profile: male, notes: base.notes }).rowEx
check('6j. today\'s row carries the number and its source for every reader (the coach included)', row.suggested_load_kg === 55 && row.load_source === 'related_lift' && row.load_source_from === 'Neutral-Grip Dumbbell Press', row)
const panel = readFileSync(new URL('../src/components/exercise/TodayPanel.tsx', import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
check('6k. the chip reads "related_lift", ahead of "eased_lift" and "logged", and the row gets the notes', panel.indexOf("?.related) return 'related_lift'") > 0
  && panel.indexOf("?.related) return 'related_lift'") < panel.indexOf("?.staleEased) return 'eased_lift'") && panel.indexOf("?.related) return 'related_lift'") < panel.indexOf("!= null) return 'logged'") && /notes: progressionNotes/.test(panel))
check('6l. a leg-drive or crushed press is never a relation (push press, squeeze, floor)', !relatedLiftsFor(E('Overhead Press')).some(e => /push press/i.test(e.name)) && relatedLiftsFor(E('Push Press')).length === 0 && !relBB.some(n => /squeeze|floor/i.test(n)))
check('6m. presses and rows only: a back squat never prices dumbbell front squats', relatedLiftsFor(E('Barbell Squats')).length === 0 && relatedLiftsFor(E('Dumbbell Front Squat')).length === 0)

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
