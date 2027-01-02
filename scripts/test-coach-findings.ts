// ---------------------------------------------------------------------------
// test:coach-findings — THE FACTS A MESSAGE MAY BE ABOUT (his brief of 22 Dec 2026; docs/plans/coach-messages-that-
// coach.md step 3). The log is a fake database, the plan is made up, and every finding comes out of the app's own readers
// (scripts/coach-findings-world.ts). What is asked of each: just over and just under its line, the number the next card
// shows, nothing on a read that failed, and nothing where the plan or the person means it should not be said.
// ---------------------------------------------------------------------------
import { db, goodClient, plan, log, at, bw, belt, fresh, facts, finished, daysHeld, dayOn, dateOf, person, record, allSets, type Lift } from './coach-findings-world'
import { setSupabaseClient } from '../src/lib/supabase'
import { afterFindings, beforeFindings, otherFindings, liftSaid, type AheadFacts, type FinishedSession, type OtherFacts, type PlanFacts } from '../src/lib/coach-findings'
import { coachButtons, coachSays, readPacket, type FactData } from '../src/lib/coach-says'
import { buildPacket, packetKey, sendPacket } from '../src/lib/coach-packet'
import { nextCards, nextSessionLines, todaysCardWeights, liveRowExercise, type CardWeightsReads } from '../src/lib/todays-card-weights'
import { getLastSessionSets, lastSessionReader } from '../src/lib/set-log-store'
import { getDoubleProgressionRecommendation } from '../src/lib/progression-engine'
import { stallMessage } from '../src/lib/stall-words'
import { NO_LAYOFF, layoffStatus } from '../src/lib/layoff'
import { FACT_ORDER, type Finding } from '../src/lib/coach-decide'
import { sleepPicture } from '../src/lib/sleep-nights'
import { recoveryFlag, easyRanHard } from '../src/lib/heart-trends'
import { addDays } from '../src/lib/session-move'
import { HEALTH_NOT_READ } from '../src/lib/health-conditions'
import { bestFor } from '../src/lib/hold-best'
import { readingFor, computeSessionPRs } from '../src/lib/pr-engine'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (!ok) failures++; console.log(`  ${ok ? 'ok' : 'FAIL'}: ${name}${ok || detail === undefined ? '' : ` — ${JSON.stringify(detail)?.slice(0, 700)}`}`) }

const BENCH = 'Barbell Bench Press', DB = 'Dumbbell Shoulder Press', CHIN = 'Chin-Ups', ROW = 'Seated Cable Row', RAISE = 'Cable Lateral Raises', SQUAT = 'Barbell Squats', HELPED = 'Pull-Ups (Assisted)', WALK = "Farmer's Walk"
const MO = (w: number) => dateOf(w, 'Monday'), WE = (w: number) => dateOf(w, 'Wednesday'), FR = (w: number) => dateOf(w, 'Friday')
/** Block 2 is weeks 5 to 8: 5, 6 and 7 load, 8 is the deload. The printed bench never matches what he lifts, so a message read off the plan would show. */
const lifts = (o: { benchRest?: string; pair?: string; bench?: Lift['slot'] } = {}): Lift[] => [
  { day: 'Monday', name: BENCH, main: true, rest: o.benchRest, pair: o.pair, slot: o.bench ?? (w => ({ kg: w % 4 === 0 ? 50 : 72.5, reps: '6-8' })) },
  { day: 'Monday', name: DB, slot: () => ({ kg: 20, reps: '8-10' }) },
  { day: 'Monday', name: RAISE, slot: () => ({ kg: 10, reps: '10-15' }) },
  { day: 'Wednesday', name: CHIN, main: true, slot: () => ({ reps: '6-8' }) },
  { day: 'Wednesday', name: ROW, slot: () => ({ kg: 60, reps: '8-10' }) },
  { day: 'Friday', name: SQUAT, main: true, rest: '180s', slot: w => (w % 4 === 0 ? { kg: 70, reps: '4-6' } : w > 8 ? { kg: 95, reps: '3-5' } : { kg: 90, reps: '4-6' }) },
  { day: 'Friday', name: WALK, slot: () => ({ kg: 24, reps: '40m' }) },
]
const M = plan(lifts())
const data = <K extends keyof FactData>(f: Finding | undefined): FactData[K] => f?.data as never
const one = (fs: Finding[], id: string, subject?: string) => fs.find(f => f.id === id && (!subject || f.subject === subject))
const said = (f: Finding | undefined, today: string) => (f ? coachSays(f, { today }) : null)

type AfterMore = { m?: MesocycleWeek[]; who?: UserProfile; done?: Partial<FinishedSession>; plan?: Partial<PlanFacts>; recent?: boolean }
const after = (date: string, o: AfterMore = {}) => afterFindings(facts(o.m ?? M, date, o.who, o.plan), finished(o.m ?? M, date, o.done), { recentSets: o.recent === false ? [] : allSets() })
const before = (today: string, o: { m?: MesocycleWeek[]; who?: UserProfile; plan?: Partial<PlanFacts>; ahead?: Partial<AheadFacts> } = {}) =>
  beforeFindings(facts(o.m ?? M, today, o.who, o.plan), { days: daysHeld(o.m ?? M, today), recentSets: allSets(), ...o.ahead })
const other = (today: string, o: { m?: MesocycleWeek[]; who?: UserProfile; plan?: Partial<PlanFacts>; facts?: Partial<OtherFacts> } = {}) =>
  otherFindings(facts(o.m ?? M, today, o.who, o.plan), { days: daysHeld(o.m ?? M, today), recentSets: allSets(), ...o.facts })
/** Week 5 as it went, so week 6 has a last time. */
// (A rep short on a set before the last: short on the last alone is the step, since 2 Jan 2027.)
const usual = () => { fresh(); log(MO(5), BENCH, at(80, 8, 7, 8)); log(MO(5), DB, at(24, 9, 9, 8)); log(MO(5), RAISE, at(10, 15, 14, 14)); log(WE(5), CHIN, bw(8, 7, 6)); log(WE(5), ROW, at(60, 10, 9, 10)); log(FR(5), SQUAT, at(100, 5, 5, 5)) }

/** What the finish card and the next card show for a lift, asked of them directly. */
async function shown(date: string, name: string, o: { m?: MesocycleWeek[]; who?: UserProfile } = {}) {
  const p = facts(o.m ?? M, date, o.who), workout = dayOn(o.m ?? M, date)
  const input = { ...p, workout, layoff: NO_LAYOFF }
  const line = (await nextSessionLines({ ...input, doneToday: new Set([name]) })).find(([n]) => n === name)?.[1].note ?? ''
  const card = (await nextCards(input, [name])).get(name)
  return { line, kg: card?.row.suggested_load_kg ?? null, reps: card?.row.reps ?? '', date: card?.date }
}
/** The card on the day itself, the road Exercise takes. */
async function cardOf(date: string, name: string, m = M) {
  const p = facts(m, date), workout = dayOn(m, date)!
  const w = await todaysCardWeights({ ...p, workout, layoff: layoffStatus(p.trainedDates.filter(d => d < date).pop() ?? null, date) })
  const row = liveRowExercise(workout.exercises.find(e => e.name === name)!, { progressedLoads: w.loads, progressedAddedLoads: w.added, layoff: NO_LAYOFF, profile: person(), notes: w.notes }).rowEx
  return { kg: row.suggested_load_kg, top: Number(row.reps.split('-').pop()), note: w.notes[name]?.note ?? '' }
}

async function main() {
  console.log('\n[1] The last set fell short')
  {
    usual(); log(MO(6), BENCH, at(80, 8, 8, 4))
    const two = one(await after(MO(6)), 'short_set')
    const card = await shown(MO(6), BENCH)
    check('two reps under the bottom of the range is said, about that lift', data<'short_set'>(two)?.short === 2 && two?.subject === 'barbell-bench-press' && two.forDate === MO(6) && two.kind === 'after' && Number.isFinite(two.at), two)
    check('the weight it names is the next card\'s and the finish card\'s, not the plan\'s printed 72.5', card.kg === 80 && /80kg/.test(card.line) && data<'short_set'>(two)?.next?.w.words === '80kg' && /We stay at 80kg next time/.test(said(two, MO(6)) ?? ''), { card, two })
    check('...and the reps to aim for are that card\'s', data<'short_set'>(two)?.next?.low === Number(card.reps.split('-')[0]), card)
    usual(); log(MO(6), BENCH, at(80, 8, 8, 5))
    check('one rep under is ordinary: nothing', !one(await after(MO(6)), 'short_set'))
    usual(); log(MO(6), RAISE, at(10, 15, 14, 6))
    check('an isolation lift\'s last set is not raised', !one(await after(MO(6)), 'short_set'))
    usual(); log(MO(6), BENCH, at(80, 8, 3))
    check('a session stopped before its last set says nothing about it', !one(await after(MO(6)), 'short_set'))
    usual(); log(MO(6), BENCH, [...at(80, 8, 8), ...at(90, 3)])
    check('a heavier try on the last set is not a set that fell away', !one(await after(MO(6)), 'short_set'))
    usual(); log(MO(6), BENCH, at(80, 8, 8, 40))
    check('a count nobody did makes nothing', (await after(MO(6))).filter(f => f.subject === 'barbell-bench-press').length === 0)
    usual(); log(MO(6), DB, at(24, 10, 9, 6))
    check('a dumbbell pair is said per hand', /24kg per hand/.test(said(one(await after(MO(6)), 'short_set'), MO(6)) ?? ''))
    usual(); log(MO(6), BENCH, at(80, 8, 8, 3)); log(MO(6), DB, at(24, 10, 10, 5))
    check('two short lifts: the main lift is first', (await after(MO(6))).filter(f => f.id === 'short_set').map(f => f.subject).join() === 'barbell-bench-press,dumbbell-shoulder-press')
  }

  console.log('\n[2] Rest is advised only where the log shows a short one')
  {
    const rest = async (gap: number, reps = [8, 8, 3], m = M) => { usual(); log(MO(6), BENCH, at(80, ...reps), { gaps: [180, gap] }); return data<'short_set'>(one(await after(MO(6), { m }), 'short_set')) }
    check('15 seconds under the lift\'s own 2 minutes: rest, with both numbers from the log and the card', JSON.stringify((await rest(105))?.rest) === JSON.stringify({ gap: 105, want: 120 }))
    check('14 under: not a short rest, so none is named', (await rest(106)) != null && (await rest(106))!.rest == null)
    check('...and the words then name no rest', !/rest|minutes/.test(said(one(await after(MO(6)), 'short_set'), MO(6)) ?? 'rest'))
    check('sets ticked in one go (44 seconds) say nothing about rest', (await rest(44))?.rest == null && (await rest(45))?.rest?.gap === 45)
    check('every set short: the weight is the matter, not the rest', (await rest(60, [5, 4, 3]))?.fell === false && (await rest(60, [5, 4, 3]))?.rest == null)
    check('a paired lift shares its rest, so its gap says nothing', (await rest(60, [8, 8, 3], plan(lifts({ pair: 'A' }))))?.rest == null)
    check('the rest it names is the lift\'s own', (await rest(90, [8, 8, 3], plan(lifts({ benchRest: '180s' }))))?.rest?.want === 180)
  }

  console.log('\n[3] Weeks and people it is not said to')
  {
    const weekOf = async (w: number, o: AfterMore = {}) => { fresh(); log(MO(Math.max(1, w - 1)), BENCH, at(80, 8, 8, 7)); log(MO(w), BENCH, at(80, 8, 8, 3)); return after(MO(w), o) }
    check('a deload: nothing', !one(await weekOf(8), 'short_set'))
    fresh(); log(addDays(MO(1), -7), BENCH, at(80, 8, 8, 7)); log(MO(1), BENCH, at(80, 8, 8, 3))
    check('the testing week: nothing', !one(await after(MO(1)), 'short_set'))
    fresh(); log(MO(6), BENCH, at(80, 8, 8, 3))
    check('the lift\'s first session ever: nothing', !one(await after(MO(6)), 'short_set'))
    fresh(); log(MO(3), BENCH, at(80, 8, 8, 7)); log(MO(6), BENCH, at(80, 8, 8, 3))
    check('the first session back after a break: nothing', !one(await after(MO(6)), 'short_set'))
    fresh(); log(MO(3), BENCH, at(80, 8, 8, 7)); log(WE(5), CHIN, bw(8, 7, 6)); log(MO(6), BENCH, at(80, 8, 8, 3))
    check('...or the lift\'s own first after three weeks away', !one(await after(MO(6)), 'short_set'))
    check('the week before a deload: the lighter week is the answer, and it is the card\'s', await (async () => { const f = one(await weekOf(7), 'short_set'); const c = await shown(MO(7), BENCH); return data<'short_set'>(f)?.next?.lighterWeek === true && new RegExp(`Next week is lighter, so it's ${c.kg}kg: keep that one easy`).test(said(f, MO(7)) ?? '') })())
    fresh(); log(MO(5), BENCH, at(80, 8, 8, 7)); log(MO(7), BENCH, at(80, 8, 8, 3))
    check('...a fortnight with no training at all is a break too', !one(await after(MO(7)), 'short_set'))
    usual(); log(MO(6), BENCH, at(80, 8, 8, 3), { circuit: true })
    check('a circuit\'s sets are not the lift\'s', !one(await after(MO(6)), 'short_set'))
    usual(); log(MO(6), BENCH, at(80, 8, 8, 3))
    check('a workout of his own has no prescription to judge it by', !one(await after(MO(6), { done: { workout: null } }), 'short_set'))
    for (const [who, o] of [['a health condition', { health_conditions: ['high_blood_pressure'] }], ['an injury the app cannot place', { injuries: ['a sore spot'] }], ['injuries not read', { injuries: undefined }], ['a joint this lift loads', { injuries: ['shoulder'] }]] as const) {
      const f = one(await after(MO(6), { who: person(o as never) }), 'short_set'), words = said(f, MO(6)) ?? ''
      check(`${who}: the card's weight, and no push for more`, data<'short_set'>(f)?.careful === true && /no need to push it/.test(words) && !/aim for/.test(words), words)
    }
    for (const [who, o] of [['pregnant', { health_conditions: ['pregnancy'], gender: 'female' }], ['health not read, so she may be', { [HEALTH_NOT_READ]: true }]] as const) {
      const all = await after(MO(6), { who: person(o as never) })
      check(`${who}: no word of a set that came in short`, !one(all, 'short_set') && !all.some(f => /short of|under the|asks for/.test(said(f, MO(6)) ?? '')), all.map(f => said(f, MO(6))))
    }
    check('nobody read at all: nothing', (await after(MO(6), { plan: { profile: null } })).length === 0)
    check('paused, or after a red flag: nothing', (await after(MO(6), { plan: { quiet: true } })).length === 0)
  }

  console.log('\n[4] Every set at the top')
  {
    usual(); log(MO(6), BENCH, at(80, 8, 8, 8))
    const f = one(await after(MO(6)), 'all_top'), card = await shown(MO(6), BENCH)
    check('the next weight is the card\'s', card.kg === 82.5 && /82\.5kg/.test(card.line) && data<'all_top'>(f)?.next.w.words === '82.5kg', { f, card })
    check('not answered yet: said as a condition, and it asks', data<'all_top'>(f)?.effortKnown === false && /If the last one felt comfortable, we go to 82\.5kg next time\. How did it feel\?/.test(said(f, MO(6)) ?? ''))
    usual(); log(MO(6), BENCH, at(80, 8, 8, 8), { effort: 'right' })
    check('answered: said plainly', said(one(await after(MO(6)), 'all_top'), MO(6)) === 'Every bench set hit 8. We go to 82.5kg next time.', said(one(await after(MO(6)), 'all_top'), MO(6)))
    fresh(); log(FR(5), SQUAT, at(100, 6, 6, 6)); log(FR(6), SQUAT, at(100, 9, 9, 9))
    const pick = data<'all_top'>(one(await after(FR(6)), 'all_top'))?.next, ask = (await nextCards({ ...facts(M, FR(6)), workout: null, layoff: NO_LAYOFF }, [SQUAT])).get(SQUAT)?.note?.easyAsk
    check('where the card will ask which step, so does this, with the card\'s two weights', !!ask && JSON.stringify(pick?.choose) === JSON.stringify([`${ask.smallKg}kg`, `${ask.largeKg}kg`]) && ask.smallKg > 100, { ask, pick })
    usual(); log(MO(6), BENCH, at(80, 8, 8, 7))
    check('one set a rep short: nothing', !one(await after(MO(6)), 'all_top'))
    usual(); log(MO(6), BENCH, at(80, 8, 8, 8), { effort: 'hard' })
    check('Too hard, and the card holds: nothing', !said(one(await after(MO(6)), 'all_top'), MO(6)))
    usual(); log(MO(6), RAISE, at(10, 13, 13, 13), { effort: 'right' })
    const small = await shown(MO(6), RAISE)
    check('a small load whose card asks for more reps first: nothing', small.kg === 10 && !said(one(await after(MO(6)), 'all_top'), MO(6)), small)
    usual(); log(WE(6), CHIN, bw(8, 8, 8))
    check('a bodyweight lift: the card\'s offer, as an offer', /try \+2\.5kg or go for one more rep/.test(said(one(await after(WE(6)), 'all_top'), WE(6)) ?? ''), said(one(await after(WE(6)), 'all_top'), WE(6)))
    fresh(); log(MO(6), BENCH, at(80, 8, 8, 8)); log(MO(7), BENCH, at(82.5, 8, 8, 8), { effort: 'right' })
    const eased = said(one(await after(MO(7)), 'all_top'), MO(7)) ?? ''
    check('into a deload: the lighter week and its card\'s weight, nothing about going up', eased === `Every bench set hit 8. Next week is lighter, so it's ${(await shown(MO(7), BENCH)).kg}kg: keep that one easy.`, eased)
    fresh(); log(MO(6), DB, at(24, 10, 10, 10)); log(MO(7), DB, at(24, 10, 10, 10), { effort: 'right' })
    check('...and an accessory at the top says nothing into one', !one(await after(MO(7)), 'all_top', 'dumbbell-shoulder-press') && !!one(await after(MO(6)), 'all_top', 'dumbbell-shoulder-press'))
    fresh(); log(FR(6), SQUAT, at(100, 6, 6, 6), { effort: 'right' })
    check('the lift\'s first session ever, every set at the top: true, and its card answers it', said(one(await after(FR(6)), 'all_top'), FR(6)) === `Every squat set hit 6. We go to ${(await shown(FR(6), SQUAT)).kg}kg next time.`, said(one(await after(FR(6)), 'all_top'), FR(6)))
    fresh(); log(FR(3), SQUAT, at(100, 6, 6, 5)); log(WE(5), CHIN, bw(8, 7, 6)); log(FR(6), SQUAT, at(100, 6, 6, 6), { effort: 'right' })
    check('...but its first after weeks away is a restart: nothing', !one(await after(FR(6)), 'all_top'))
    usual(); log(MO(6), BENCH, at(80, 8, 8, 8), { effort: 'right' }); log(MO(6), DB, at(24, 10, 10, 10), { effort: 'right' })
    const tops = (await after(MO(6))).filter(f => f.id === 'all_top')
    check('once a fortnight about a lift whatever the weight, and an accessory\'s is a small win', tops.map(f => `${f.subject}|${f.state}|${!!f.small}`).join() === 'barbell-bench-press|top|false,dumbbell-shoulder-press|top|true', tops)
    const record80 = { [BENCH]: record({ maxWeight: 75, maxE1RM: 95 }), [DB]: record({ maxWeight: 18, maxE1RM: 24 }) }
    const both = (await after(MO(6), { done: { prBaseline: record80 } })).filter(f => f.id === 'all_top' && f.subject === 'barbell-bench-press')
    check('a best on the same sets: one message says both, and the plain one stands behind it', both.length === 2 && said(both[0], MO(6)) === 'Every bench set hit 8 at 80kg, your heaviest yet. We go to 82.5kg next time.' && both[0].also?.[0].point === 'barbell-bench-press/new_best' && both[0].also[0].state === '80' && said(both[1], MO(6)) === 'Every bench set hit 8. We go to 82.5kg next time.' && !both[1].also?.some(a => /new_best/.test(a.point)), both.map(f => said(f, MO(6))))
    const helped = plan([{ day: 'Monday', name: HELPED, main: true, slot: w => ({ help: 40 - 2.5 * w, reps: '8-10' }) }])
    fresh(); log(MO(5), HELPED, bw(10, 10, 10)); log(MO(6), HELPED, bw(10, 10, 10), { effort: 'right' })
    check('an assisted lift with the row not known: nothing', (await after(MO(6), { m: helped })).length === 0)
    check('...known: the help comes down to the card\'s', said(one(await after(MO(6), { m: helped, done: { rowsShown: dayOn(helped, MO(6))!.exercises } }), 'all_top'), MO(6)) === 'Every assisted pull-up set hit 10. The help comes down to 22.5kg next time.')
  }

  console.log('\n[4b] The lift\'s other day is another job')
  {
    const both = plan([{ day: 'Monday', name: SQUAT, main: true, slot: () => ({ kg: 100, reps: '4-6' }) }, { day: 'Thursday', name: SQUAT, main: true, slot: () => ({ kg: 75, reps: '12-15' }) }])
    const TH = (w: number) => dateOf(w, 'Thursday')
    const week = (...reps: number[]) => { fresh(); log(MO(5), SQUAT, at(100, 6, 6, 5)); log(TH(5), SQUAT, at(75, 20, 20, 20)); log(MO(6), SQUAT, at(100, ...reps)) }
    week(6, 6, 2)
    const low = one(await after(MO(6), { m: both }), 'short_set'), card = await shown(MO(6), SQUAT, { m: both })
    check('a short set of sixes is never answered with Thursday\'s weight for fifteens', card.kg! < 100 && data<'short_set'>(low)?.next?.otherReps === true && said(low, MO(6)) === null, { card, low })
    week(6, 6, 6)
    check('...nor sixes at the top', said(one(await after(MO(6), { m: both }), 'all_top'), MO(6)) === null)
    week(9, 8, 8)
    const pr = said(one(await after(MO(6), { m: both, done: { prBaseline: { [SQUAT]: record({ maxWeight: 100, maxE1RM: 120 }) } } }), 'new_best'), MO(6)) ?? ''
    check('a best names what comes next plainly: no "step" to a lighter weight', /^100kg for 9 on squats is your best set yet\. Next time it's 80kg: go for \d+ to \d+ on every set\.$/.test(pr), { pr, ask: (await nextCards({ ...facts(both, MO(6)), workout: null, layoff: NO_LAYOFF }, [SQUAT])).get(SQUAT)?.note })
  }

  {
    const gap = plan([{ day: 'Monday', name: BENCH, main: true, slot: w => (w % 4 === 0 ? null : { kg: 80, reps: '6-8' }) }])
    fresh(); log(MO(6), BENCH, at(80, 8, 8, 7)); log(MO(7), BENCH, at(80, 8, 8, 4))
    const f = one(await after(MO(7), { m: gap }), 'short_set'), card = await shown(MO(7), BENCH, { m: gap })
    check('a new block, whatever its reps, is another job too', card.kg != null && data<'short_set'>(f)?.next?.otherReps === true && said(f, MO(7)) === null, { card, f })
    const light = plan([{ day: 'Monday', name: BENCH, main: true, slot: w => ({ kg: w % 4 === 0 ? 55 : 80, reps: w % 4 === 0 ? '3-5' : '6-8' }) }])
    fresh(); log(MO(6), BENCH, at(80, 8, 8, 7)); log(MO(7), BENCH, at(80, 8, 8, 4))
    check('...but a lighter week with fewer reps is still the lighter week', /Next week is lighter/.test(said(one(await after(MO(7), { m: light }), 'short_set'), MO(7)) ?? ''))
  }

  console.log('\n[5] A best, over an earlier record')
  {
    // Two ordinary steps under what he lifts here: news. One step is the plan going up.
    const base = { [BENCH]: record({ maxWeight: 77.5, maxE1RM: 103 }) }
    usual(); log(MO(6), BENCH, at(82.5, 8, 7, 7))
    const f = one(await after(MO(6), { done: { prBaseline: base } }), 'new_best'), card = await shown(MO(6), BENCH)
    const hit = computeSessionPRs(base, allSets().filter(s => s.date === MO(6)))[0]
    check('it is the finish card\'s best, in its words', data<'new_best'>(f)?.best.words === '82.5kg' && bestFor(BENCH, readingFor(hit.result)).startsWith('82.5kg'), f)
    check('...and what comes next is the next card\'s', said(f, MO(6)) === `82.5kg for 8 on bench is your heaviest yet. Next time it's ${card.kg}kg again: go for ${card.reps.replace('-', ' to ')} on every set.`, { said: said(f, MO(6)), card })
    usual(); log(MO(6), BENCH, [...at(80, 8), ...at(87.5, 3), ...at(80, 8)])
    const middle = said(one(await after(MO(6), { done: { prBaseline: { [BENCH]: record({ maxWeight: 80, maxE1RM: 103 }) } } }), 'new_best'), MO(6)) ?? ''
    check('a best in the middle, lighter after it: the next weight is not "again"', /^87\.5kg for 3 on bench is your heaviest yet\. Next time it's 80kg: go for/.test(middle), middle)
    usual(); log(MO(6), BENCH, at(82.5, 8, 7, 7))
    check('no earlier record: a first log is not a best', !one(await after(MO(6)), 'new_best'))
    check('pregnant, or the health list not read: not raised', !one(await after(MO(6), { done: { prBaseline: base }, who: person({ health_conditions: ['pregnancy'] }) }), 'new_best') && !one(await after(MO(6), { done: { prBaseline: base }, who: person({ [HEALTH_NOT_READ]: true } as never) }), 'new_best'))
    usual(); log(MO(6), BENCH, at(80, 8, 8, 3))
    const third = allSets().filter(l => l.date === MO(6)), withThird = (n: number) => after(MO(6), { done: { logs: third.map(l => (l.set_number === 3 ? { ...l, set_number: n } : l)) } })
    check('his own workout\'s set of the same lift that day is not the plan\'s last set (as the plan\'s third it is)', !!one(await withThird(3), 'short_set') && !one(await withThird(51), 'short_set'), [one(await withThird(3), 'short_set'), one(await withThird(51), 'short_set')])
    usual(); log(MO(6), BENCH, at(82.5, 8, 7, 7), { circuit: true })
    check('a circuit station is not one', !one(await after(MO(6), { done: { prBaseline: base } }), 'new_best'))
    usual(); log(MO(6), DB, at(26, 10, 9, 9)); log(MO(6), BENCH, at(82.5, 8, 7, 7))
    const both = (await after(MO(6), { done: { prBaseline: { ...base, [DB]: record({ maxWeight: 20, maxE1RM: 27 }) } } })).filter(x => x.id === 'new_best')
    check('two bests: one is said, the main lift\'s', both.length === 1 && both[0].subject === 'barbell-bench-press', both)
    // THE PLAN WENT UP A STEP AND HE DID IT: the plan working, not news.
    const card82 = [{ ...dayOn(M, MO(6))!.exercises[0], suggested_load_kg: 82.5, per_set_load: undefined }] as never
    const step = { [BENCH]: record({ maxWeight: 80, maxE1RM: 103 }) }
    const best = async (sets: Parameters<typeof log>[2], b: Record<string, ReturnType<typeof record>>, rows?: never, name = BENCH) => { usual(); log(MO(6), name, sets); return one(await after(MO(6), { done: { prBaseline: b, rowsShown: rows } }), 'new_best', name === BENCH ? 'barbell-bench-press' : undefined) }
    check('a record beaten by the plan\'s own step is not raised', !(await best(at(82.5, 8, 7, 7), step, card82)) && !(await best(at(82.5, 8, 7, 7), step)))
    const past = await best([...at(85, 6), ...at(82.5, 7, 7)], { [BENCH]: record({ maxWeight: 82.5, maxE1RM: 103 }) }, card82)
    check('...lifting past what the card asked is, and it says by how much', said(past, MO(6))?.startsWith('Your card asked for 82.5kg on bench and you did 85kg for 6, your heaviest yet.') === true, said(past, MO(6)))
    check('...and so are more reps at its weight than its range holds', !!(await best(at(82.5, 11, 9, 9), { [BENCH]: record({ maxWeight: 80, maxE1RM: 111 }) }, card82)) && !(await best(at(82.5, 8, 8, 8), { [BENCH]: record({ maxWeight: 80, maxE1RM: 103 }) }, card82)))
    const pair = (from: number) => ({ [DB]: record({ maxWeight: from, maxE1RM: 27 }) })
    check('an accessory: two steps past its record or nothing, whatever its card asked', !!(await best(at(26, 9, 9, 9), pair(22), undefined, DB)) && !(await best(at(26, 9, 9, 9), pair(24), [{ ...dayOn(M, MO(6))!.exercises[1], suggested_load_kg: 24 }] as never, DB)))
    check('a rep more at bodyweight is a step, two are news', !(await (async () => { fresh(); log(MO(6), 'Push-Ups', bw(14)); return one(await after(MO(6), { done: { workout: null, prBaseline: { 'Push-Ups': record({ maxReps: 13 }) } } }), 'new_best') })()) && !!(await (async () => { fresh(); log(MO(6), 'Push-Ups', bw(14)); return one(await after(MO(6), { done: { workout: null, prBaseline: { 'Push-Ups': record({ maxReps: 12 }) } } }), 'new_best') })()))
    fresh(); log(MO(8), BENCH, at(85, 6, 5, 5))
    check('in a deload week it may still be said', !!said(one(await after(MO(8), { done: { prBaseline: base } }), 'new_best'), MO(8)))
    fresh(); log(MO(6), 'Push-Ups', bw(14))
    check('his own workout, a lift the plan does not hold: the number to beat', said(one(await after(MO(6), { done: { workout: null, prBaseline: { 'Push-Ups': record({ maxReps: 10 }) } } }), 'new_best'), MO(6)) === "14 reps in one set on push-ups is your best yet. That's the number to beat when you do it again.")
    fresh(); log(MO(6), 'Plank', bw(70))
    check('a hold is in seconds', /^70 seconds on plank is your longest yet/.test(said(one(await after(MO(6), { done: { workout: null, prBaseline: { Plank: record({ maxReps: 60 }) } } }), 'new_best'), MO(6)) ?? ''))
    fresh(); log(MO(6), 'Push-Ups', bw(400))
    check('a count nobody did is no best', !one(await after(MO(6), { done: { workout: null, prBaseline: { 'Push-Ups': record({ maxReps: 10 }) } } }), 'new_best'))
  }

  console.log('\n[6] A lift that has not moved')
  {
    const flat = (weeks: number[], effort?: 'right' | 'hard') => { fresh(); for (const w of weeks) { if (w % 4 === 0) log(FR(w), SQUAT, at(70, 5, 5)); else log(FR(w), SQUAT, at(100, 5, 5, 5), { effort }) } }
    flat([2, 3, 4, 5, 6])
    const f = one(await after(FR(6)), 'stuck_lift'), card = await shown(FR(6), SQUAT)
    check('three sessions or more at one weight, read past the deload between them', data<'stuck_lift'>(f)?.sessions === 4 && data<'stuck_lift'>(f)?.weight === '100kg' && f?.kind === 'after', f)
    check('...the weight is the one the next card still shows', card.kg === 100, card)
    check('the option and its words are the app\'s own (stall-words.ts)', (() => { const d = data<'stuck_lift'>(f), tail = (t: string) => t.slice(t.indexOf('. ') + 2); return tail(said(f, FR(6)) ?? '') === tail(stallMessage('', { lift: 'x', weight: d?.weight ?? '', sessions: d?.sessions ?? 0, option: d?.option, repsTop: d?.repsTop, lighter: d?.lighter, easy: d?.easy }) ?? '-') })(), said(f, FR(6)))
    check('on a day it was not trained it is one of the others', one(await other(addDays(FR(6), 1)), 'stuck_lift')?.kind === 'other')
    flat([5, 6])
    check('two sessions: nothing', !one(await after(FR(6)), 'stuck_lift'))
    flat([2, 3, 4, 5, 6], 'right')
    check('About right short of the top does not move the card, so the finding stands', (await shown(FR(6), SQUAT)).kg === 100 && !!one(await after(FR(6)), 'stuck_lift'))
    flat([3, 5, 6, 7])
    check('the next one is a deload: the plan has its answer', !one(await after(FR(7)), 'stuck_lift'))
    flat([2, 3, 4, 5, 6])
    check('somebody the app holds back is never asked for more', !one(await after(FR(6), { who: person({ health_conditions: ['high_blood_pressure'] }) }), 'stuck_lift') && !one(await after(FR(6), { who: person({ injuries: undefined }) }), 'stuck_lift') && !one(await after(FR(6), { who: person({ injuries: ['knee'] }) }), 'stuck_lift'))
    const later = plan(lifts().map(l => (l.name === SQUAT ? { ...l, slot: (w: number) => ({ kg: 100, reps: w > 4 ? '4-6' : '8-10' }) } : l)))
    flat([2, 3, 4, 5, 6])
    check('the same weight at another block\'s reps is another job, not a stall', !one(await after(FR(6), { m: later }), 'stuck_lift'))
    const twice = plan([...lifts(), { day: 'Tuesday', name: SQUAT, main: true, slot: () => ({ kg: 90, reps: '4-6' }) }])
    flat([5, 6, 7]); log(MO(9), BENCH, at(80, 8)); log(WE(9), CHIN, bw(5))
    check('not trained for over a fortnight: not what is happening now', !!one(await other(addDays(FR(7), 14), { m: twice }), 'stuck_lift') && !one(await other(addDays(FR(7), 15), { m: twice }), 'stuck_lift'))
    const steady = plan(lifts().map(l => (l.name === SQUAT ? { ...l, slot: () => ({ kg: 100, reps: '4-6' }) } : l)))
    fresh(); for (const w of [5, 6, 7]) log(FR(w), SQUAT, at(100, 5, 5, 5))
    check('...and a deload that cannot go lighter is still a deload', !one(await after(FR(7), { m: steady }), 'stuck_lift'))
    fresh(); for (const w of [2, 3, 5, 6]) log(FR(w), SQUAT, at(100, 5, 5, w === 6 ? 4 : 5), { effort: w === 6 ? 'right' : undefined })
    const rep = one(await after(FR(6)), 'stuck_lift'), goal = (await shown(FR(6), SQUAT)).line
    check('a rep to add: the number is the one on the card', data<'stuck_lift'>(rep)?.option === 'add_a_rep' && goal.includes(`${data<'stuck_lift'>(rep)?.repsTop} on every set`) && /every set reaches 6 reps/.test(said(rep, FR(6)) ?? ''), { rep, goal })
  }

  console.log('\n[7] Before a session')
  {
    usual()
    const eve = addDays(MO(6), -1), f = one(await before(eve), 'before_session'), card = await cardOf(MO(6), BENCH)
    check('last time\'s sets, and the number that day\'s card names', said(f, eve) === `Push tomorrow. Last time you got 8, 7 and 8 at ${card.kg}kg on bench. Get ${card.top} on all three sets and the weight goes up.` && /8 on every set moves the weight up/.test(card.note), { said: said(f, eve), card })
    check('the same fact said on the day says today', /^Push today\./.test(said(one(await before(MO(6)), 'before_session'), MO(6)) ?? ''))
    check('two days early it has no sentence', said(f, addDays(eve, -1)) === null)
    log(MO(6), BENCH, at(80, 8, 8, 8))
    const up = one(await before(addDays(MO(7), -1)), 'before_session'), upCard = await cardOf(MO(7), BENCH)
    check('the weight went up: the card\'s weight and reps', upCard.kg === 82.5 && /It goes up to 82\.5kg this time: go for 6 to 8 a set\./.test(said(up, addDays(MO(7), -1)) ?? ''), said(up, addDays(MO(7), -1)))
    check('trained already today: nothing before it', !(await before(MO(6))).some(x => x.forDate === MO(6)))
    fresh(); log(WE(5), CHIN, bw(8, 7, 6))
    check('a main lift with no last time: nothing for that day', !(await before(eve)).some(x => x.forDate === MO(6)) && (await before(eve)).some(x => x.forDate === WE(6)))
    usual()
    check('a day with nothing on it (moved away, swapped, rest): nothing', !(await before(eve, { ahead: { days: { ...daysHeld(M, eve), [MO(6)]: null } } })).some(x => x.forDate === MO(6)))
    const moved = await before(eve, { ahead: { days: { ...daysHeld(M, eve), [MO(6)]: null, [addDays(MO(6), 1)]: dayOn(M, MO(6)) } } })
    check('...and the day it moved to has it', moved.some(x => x.forDate === addDays(MO(6), 1) && x.subject === 'barbell-bench-press'))
    usual(); log(MO(6), BENCH, at(80, 8, 8, 8)); log(MO(7), BENCH, at(82.5, 8, 7, 7))
    const light = one(await before(addDays(MO(8), -1)), 'before_session')
    check('a deload says so, at the card\'s weight', new RegExp(`your lighter week\\. It's ${(await cardOf(MO(8), BENCH)).kg}kg on bench, down from 82\\.5kg: keep it easy`).test(said(light, addDays(MO(8), -1)) ?? ''), said(light, addDays(MO(8), -1)))
    log(MO(8), BENCH, at(57.5, 8, 8))
    const block = one(await before(addDays(MO(9), -1)), 'before_session'), words = said(block, addDays(MO(9), -1)) ?? ''
    check('a new block: from before the deload, never the deload\'s own light sets', /first of a new block\. Before your lighter week you got 8, 7 and 7 at 82\.5kg/.test(words) && new RegExp(`starts at ${(await cardOf(MO(9), BENCH)).kg}kg`).test(words), words)
    const blocks = (await before(addDays(MO(9), -1))).filter(x => x.id === 'before_session' && x.forDate === MO(9))
    check('...and the same heads-up without the news of the block, for when that is already said; both make the lift\'s own point', blocks.length === 2 && blocks[0].also?.map(a => a.point).slice(0, 2).join() === 'barbell-bench-press/new_block,new-block/begun' && blocks[1].also?.[0].point === 'barbell-bench-press/new_block' && !blocks[1].also.some(a => a.point === 'new-block/begun') && !/new block/.test(said(blocks[1], addDays(MO(9), -1)) ?? 'new block'), blocks.map(b => said(b, addDays(MO(9), -1))))
    check('the lighter week: every heads-up in it makes one shared point, so it is said once', (await before(MO(8), { plan: { trainedDates: [MO(6), MO(7)] } })).filter(x => x.id === 'before_session' && x.forDate! <= FR(8)).every(x => x.also?.[0].point === 'lighter-week/keep_it_easy' && x.also[0].state === 'week-8'))
    // AFTER A LAST SET THAT FELL A LONG WAY: the card holds the weight and asks for the bottom of the range; one more rep is the step to it.
    usual(); log(MO(6), BENCH, at(80, 8, 8, 3), { gaps: 180 })
    const eve7 = addDays(MO(7), -1), low = one(await before(eve7), 'before_session'), lowCard = await cardOf(MO(7), BENCH)
    check('a last set a long way short: one more rep on it, at the card\'s weight and heading for the card\'s reps', lowCard.kg === 80 && lowCard.top === 8 && JSON.stringify(data<'before_session'>(low)?.far) === JSON.stringify({ got: 3, fell: true, proven: true }) && said(low, eve7) === 'Push tomorrow. Last time your final bench set fell to 3 at 80kg. Same 80kg tomorrow: beat that by a rep and you\'re on the way back to 6.', { said: said(low, eve7), lowCard })
    usual(); log(MO(6), BENCH, at(80, 8, 8, 3), { gaps: [180, 60] })
    check('...after a rest the log shows was short, the rest is the thing to do', data<'before_session'>(one(await before(eve7), 'before_session'))?.far?.restWant === 120)
    usual(); log(MO(6), BENCH, at(80, 8, 8, 5))
    check('...one rep short is ordinary: the day\'s own aim', data<'before_session'>(one(await before(eve7), 'before_session'))?.far === undefined)
    usual()
    check('reps still to find before the weight moves, counted off the card\'s number', data<'before_session'>(one(await before(eve), 'before_session'))?.toGo === 1, one(await before(eve), 'before_session'))
    check('the testing week has no aim', !(await (async () => { fresh(); log(addDays(MO(1), -7), BENCH, at(80, 8, 8, 8)); return before(addDays(MO(1), -1), { plan: { liveWeek: 1 } }) })()).some(x => x.id === 'before_session' && x.forDate === MO(1)))
    fresh(); log(MO(5), BENCH, at(80, 8, 8, 7))
    check('the first session back is the welcome\'s, not this', !(await before(addDays(MO(7), -1))).some(x => x.id === 'before_session' && x.forDate === MO(7)) && (await before(eve)).some(x => x.id === 'before_session'))
    const kit = plan([{ day: 'Monday', name: DB, slot: () => ({ kg: 24, reps: '8-10' }) }, { day: 'Monday', name: RAISE, slot: () => ({ kg: 10, reps: '10-15' }) }])
    fresh(); log(MO(5), DB, at(24, 10, 9, 9)); log(MO(5), RAISE, at(10, 12, 12, 12))
    check('a day with no lift marked main is named by the one its week row names', /10, 9 and 9 at 24kg per hand on dumbbell shoulder press/.test(said(one(await before(eve, { m: kit }), 'before_session'), eve) ?? ''))
    const lightBench = plan([{ day: 'Monday', name: DB, main: true, slot: () => ({ kg: 10, reps: '8-10' }) }])
    fresh(); log(MO(5), DB, at(10, 10, 10, 10))
    const aim = said(one(await before(eve, { m: lightBench }), 'before_session'), eve) ?? '', small = await cardOf(MO(6), DB, lightBench)
    check('a small load on its way to a bigger number: the row\'s reps, and no promise the card does not make', (aim.endsWith(`aim for ${small.top} on all three sets.`) || aim.endsWith('See if you can beat one of those.')) && /\d+ on every set, then up/.test(small.note), { aim, small })
    usual()
    const hers = said(one(await before(eve, { who: person({ gender: 'female', health_conditions: ['pregnancy'] }) }), 'before_session'), eve) ?? ''
    check('pregnant: the card\'s number and a comfortable effort, nothing to beat', /keep the effort comfortable/.test(hers) && !/goes up|aim for|get 8/i.test(hers), hers)
    const two = plan([{ day: 'Monday', name: BENCH, main: true, slot: () => ({ kg: 80, reps: '4-6' }) }, { day: 'Thursday', name: BENCH, main: true, slot: () => ({ kg: 65, reps: '10-12' }) }])
    fresh(); log(dateOf(5, 'Thursday'), BENCH, at(65, 12, 11, 10)); log(MO(6), BENCH, at(80, 6, 5, 5))
    const th = dateOf(6, 'Thursday'), pair = said(one(await before(addDays(th, -1), { m: two }), 'before_session'), addDays(th, -1)) ?? ''
    check('the lift\'s other day at other reps is not this day\'s last time', /Last time at these reps you got 12, 11 and 10 at 65kg/.test(pair), pair)
    const climb = plan([{ day: 'Monday', name: SQUAT, main: true, slot: () => ({ kg: 100, reps: '3-5', perSet: [80, 90, 100] }) }])
    fresh(); log(MO(5), SQUAT, [{ kg: 80, reps: 5 }, { kg: 90, reps: 5 }, { kg: 100, reps: 4 }])
    check('sets that climbed: the top set, never three weights as one', /Last time your top squat set was 100kg for 4\./.test(said(one(await before(eve, { m: climb }), 'before_session'), eve) ?? ''))
    const helped = plan([{ day: 'Monday', name: HELPED, main: true, slot: w => ({ help: 40 - 2.5 * w, reps: '8-10' }) }])
    fresh(); log(MO(5), HELPED, bw(10, 9, 8))
    const help = said(one(await before(eve, { m: helped }), 'before_session'), eve) ?? ''
    check('an assisted lift: last time\'s help is not on the log, so it is not claimed', /Last time you got 10, 9 and 8 on assisted pull-ups\. It's 25kg of help this time/.test(help), help)
    const freed = plan([{ day: 'Monday', name: HELPED, main: true, slot: w => ({ help: w < 6 ? 5 : 0, reps: '8-10' }) }])
    check('...and the day it comes off says so', /No help this time: go for 8 to 10 a set\.$/.test(said(one(await before(eve, { m: freed }), 'before_session'), eve) ?? ''), said(one(await before(eve, { m: freed }), 'before_session'), eve))
    usual(); log(dateOf(5, 'Saturday'), BENCH, at(60, 10, 10)); log(addDays(MO(6), -1), 'Push-Ups', bw(10))
    check('two light sets in a workout of his own are not last time, as the card reads it', /8, 7 and 8 at 80kg/.test(said(one(await before(eve), 'before_session'), eve) ?? ''))
    const belted = plan([{ day: 'Monday', name: CHIN, main: true, slot: () => ({ belt: 10, reps: '6-8' }) }])
    fresh(); log(MO(5), CHIN, belt(10, 8, 7, 6))
    check('a belt is said as added weight', /8, 7 and 6 at \+10kg on chin-ups/.test(said(one(await before(eve, { m: belted }), 'before_session'), eve) ?? ''))
  }

  console.log('\n[8] A hard class beside heavy legs')
  {
    const thai = (days: string[], more = {}) => person({ concurrent_activities: [{ name: 'Muay Thai', days, sessions_per_week: days.length, movement_demands: ['striking'], ...more }] } as never)
    usual()
    const eve = addDays(FR(6), -1)
    check('the class the day before heavy legs', /^Muay Thai yesterday and squats today/.test(said(one(await before(FR(6), { who: thai(['Thursday']) }), 'class_clash'), FR(6)) ?? ''))
    check('...and the evening before, when nothing can be tapped, no offer', /^Muay Thai today and squats tomorrow.*drop the extras if you're flat\.$/.test(said(one(await before(eve, { who: thai(['Thursday']) }), 'class_clash'), eve) ?? ''))
    check('two days before: nothing', !one(await before(FR(6), { who: thai(['Wednesday']) }), 'class_clash'))
    check('beside a push day: nothing', !(await before(MO(6), { who: thai(['Sunday']) })).some(x => x.id === 'class_clash' && x.forDate === MO(6)))
    check('a hard class the plan put the legs with is the plan (his 20 Dec ruling)', !one(await before(FR(6), { who: thai(['Friday'], { intensity: 0.9, sessions_per_week: 3 }) }), 'class_clash'))
    check('a deload\'s legs are light: nothing', !(await before(FR(8), { who: thai(['Thursday']) })).some(x => x.id === 'class_clash' && x.forDate === FR(8)))
  }

  console.log('\n[9] Too hard piling up, short nights, a raised resting heart rate')
  {
    const hard = (n: number) => { fresh(); [[MO(5), BENCH, 80], [MO(5), DB, 24], [WE(5), ROW, 60]].slice(0, n).forEach(([d, l, k]) => log(d as string, l as string, at(k as number, 8, 8, 8), { effort: 'hard' })); return before(addDays(WE(5), 1)) }
    const three = await hard(3)
    check('three in seven days: offered before the next session, and on its own', three.filter(f => f.id === 'too_hard').map(f => f.kind).join() === 'before,other' && one(three, 'too_hard')?.forDate === FR(5), three)
    check('two: one or two hard lifts is training', !one(await hard(2), 'too_hard'))
    fresh()
    const felt = (...f: string[]) => f.map((x, i) => ({ date: addDays(FR(5), -i), felt: x as never }))
    check('two rough sessions of the last three', /Two of your last three sessions have felt rough/.test(said(one(await before(addDays(FR(5), 1), { ahead: { felt: felt('rough', 'good', 'rough') } }), 'too_hard'), addDays(FR(5), 1)) ?? ''))
    check('one rough session is one session', !one(await before(addDays(FR(5), 1), { ahead: { felt: felt('rough', 'good', 'good') } }), 'too_hard'))
    const old = (ago: number) => before(addDays(FR(5), 1), { ahead: { felt: felt('rough', 'rough', 'rough').map((x, i) => ({ ...x, date: addDays(FR(5), 1 - ago - i) })) } })
    check('answers from over a fortnight ago are not now', !!one(await old(12), 'too_hard') && !one(await old(13), 'too_hard'))
    check('going into a deload: the plan is already lighter', !one(await before(addDays(FR(7), 1), { ahead: { felt: felt('rough', 'rough', 'rough').map(x => ({ ...x, date: FR(7) })) } }), 'too_hard'))
    usual()
    const nights = (short: number) => new Map(Array.from({ length: 16 }, (_, i) => [addDays(MO(6), -i), i < short ? 330 : 460]))
    const asleep = (short: number, who?: UserProfile) => before(MO(6), { who, ahead: { sleep: sleepPicture(nights(short), MO(6)).flag } })
    check('one bad night makes nothing', !one(await asleep(1), 'short_nights'))
    check('two in a row do, for today\'s session, keeping its main lift', /^Two short nights in a row.*Keep the bench/.test(said(one(await asleep(2), 'short_nights'), MO(6)) ?? ''))
    check('...and again as one of the others, for a morning whose heads-up went the evening before', (await asleep(2)).filter(f => f.id === 'short_nights').map(f => `${f.kind} ${f.forDate} ${f.state}`).join('|').replace(/before/, 'other').split('|').every((x, _, a) => x === a[0]) && (await asleep(2)).filter(f => f.id === 'short_nights').length === 2)
    const beats = recoveryFlag(Array.from({ length: 17 }, (_, i) => ({ date: addDays(MO(6), -i), bpm: i < 3 ? 61 : 54 })), MO(6))
    check('three raised mornings, with the numbers seen and no cause', said(one(await before(MO(6), { ahead: { resting: beats } }), 'raised_rhr'), MO(6)) === 'Your resting heart rate has been about 7 above your usual 54 for three mornings. Want the shortest version today, with the bench kept?')
    check('never with a health condition, in pregnancy, or with either not read', !(await Promise.all([{ health_conditions: ['high_blood_pressure'] }, { health_conditions: ['pregnancy'] }, { [HEALTH_NOT_READ]: true }].map(h => before(MO(6), { who: person(h as never), ahead: { resting: beats } })))).flat().some(f => f.id === 'raised_rhr'))
    check('on a day with no session neither is raised', !(await before(addDays(MO(6), 1), { ahead: { resting: beats, sleep: { nights: 3, since: MO(6), line: '' } } })).some(f => f.id === 'raised_rhr' || f.id === 'short_nights'))
    const gap = easyRanHard({ logs: [{ date: MO(6), activity_name: 'Easy jog', duration_minutes: 30, avg_heart_rate: 172 }], plannedOn: () => ({ activity: 'Easy jog', targetRpe: 3 }), zoneScale: { kind: 'max', maxBpm: 188 } as never, today: MO(6) })
    check('an easy session that ran hard: the app\'s own line and its question', !!gap && said((await afterFindings(facts(M, MO(6)), finished(M, MO(6)), { effortGap: gap }))[0], MO(6)) === `${gap.line} Want the next one slower, or was that on purpose?`, gap)
  }

  console.log('\n[10] The Saturday week')
  {
    const sat = dateOf(5, 'Saturday')
    usual()
    const week = async (done: number, planned: number, o: Partial<OtherFacts> = {}, day = sat, who?: UserProfile) => (await other(day, { who, facts: { week: { done, planned }, ...o } })).filter(f => f.id === 'week')
    const best = [{ exerciseName: SQUAT, metric: 'load' as const, value: 100, previous: 95, date: FR(5) }]
    check('three of four is on plan, with a lift to go after: its gap and its card\'s number', said((await week(3, 4))[0], sat) === "Three of four sessions done this week. You're one rep off going up on seated cable row. Get 10 on every set next time.", said((await week(3, 4))[0], sat))
    check('two of four and nothing moved: silence', (await week(2, 4)).length === 0)
    check('two of four and a best: the best, never the bare count', /^A new best this week: 100kg on squats\./.test(said((await week(2, 4, { recentBests: best }))[0], sat) ?? ''), said((await week(2, 4, { recentBests: best }))[0], sat))
    const both = await week(3, 3, { recentBests: best })
    check('each choice carries the points it makes, so one already said is passed over', both.length === 2 && JSON.stringify(both.map(f => f.also?.map(a => a.point))) === JSON.stringify([['barbell-squats/new_best', 'seated-cable-row/nearly_there'], ['seated-cable-row/nearly_there']]), both.map(f => f.also))
    fresh(); log(FR(5), SQUAT, at(102.5, 5, 5, 5))
    const pr = one(await after(FR(5), { done: { prBaseline: { [SQUAT]: record({ maxWeight: 97.5, maxE1RM: 116 }) } } }), 'new_best')
    const wk = (await week(3, 3, { recentBests: [{ ...best[0], value: 102.5 }] }))
    check('...under the same point and state the after-session message uses', wk.length === 0 || wk[0].also?.[0].state === pr?.state, { pr, wk })
    usual()
    const withBest = (await week(3, 3, { recentBests: [{ ...best[0], value: 102.5 }] }))[0]
    check('...for a heaviest as well', withBest?.also?.[0].state === '102.5' && pr?.state === '102.5', { withBest, pr })
    const quietly = async (b: object) => (await week(2, 4, { recentBests: [{ ...best[0], ...b }] })).length
    check('...and by the same rule: the plan\'s own step, or a record with nothing to compare, is not news', (await quietly({ previous: 97.5 })) === 0 && (await quietly({ previous: undefined })) === 0 && (await quietly({})) > 0)
    // (The raise is two reps off its fifteen since 2 Jan 2027, and nearer than the row: put well short, so the row is the one.)
    db.table('exercise_set_logs').filter(r => r.exercise_name === RAISE).forEach(r => { r.reps_completed = 11 })
    db.table('exercise_set_logs').filter(r => r.exercise_name === ROW).forEach(r => { r.reps_completed = 9 })
    check('three reps to find is near', /three reps off going up/.test(said((await week(3, 3))[0], sat) ?? ''))
    db.table('exercise_set_logs').filter(r => r.exercise_name === ROW).slice(0, 1).forEach(r => { r.reps_completed = 8 })
    check('four is not: with no lift to go after, nothing', (await week(3, 3)).length === 0)
    usual()
    check('not worked out on a Tuesday', (await week(1, 1, {}, addDays(MO(6), 1))).length === 0 && (await week(3, 3, {}, WE(5))).length > 0)
    check('the week not read: nothing', (await other(sat)).every(f => f.id !== 'week'))
    check('its sentence belongs to that week', said((await week(3, 3))[0], addDays(sat, 7)) === null)
    check('somebody the app holds back is sent no lift to go after, so no week', (await week(3, 3, { recentBests: best }, sat, person({ health_conditions: ['pregnancy'] }))).length === 0)
  }

  console.log('\n[11] A block done, protein, a session not logged')
  {
    fresh(); log(FR(5), SQUAT, at(95, 6, 6, 5)); log(FR(6), SQUAT, at(100, 5, 5, 5)); log(FR(7), SQUAT, at(105, 5, 5, 5)); log(FR(8), SQUAT, at(75, 5, 5))
    const f = one(await other(MO(9)), 'block_done'), card = await cardOf(FR(9), SQUAT)
    check('the first and last loading sessions, and the card that opens the new block', said(f, MO(9)) === `Over the last block you went from 95kg to 105kg on squats. The new one asks for 3 to 5 reps a set. Start it at ${card.kg}kg.`, { said: said(f, MO(9)), card })
    check('...and it makes the new block\'s points, so no heads-up makes them again', JSON.stringify(f?.also) === JSON.stringify([{ point: 'barbell-squats/new_block', state: 'block-3' }, { point: 'new-block/begun', state: 'block-3' }]), f?.also)
    check('worked out once the lift\'s last session of the old block is in (Friday\'s here), said from the weekend before the new block to its third day', !one(await other(addDays(MO(9), -4)), 'block_done') && !!one(await other(addDays(MO(9), -3)), 'block_done') && said(f, addDays(MO(9), -3)) === null
      && said(f, addDays(MO(9), -2)) === `This block took you from 95kg to 105kg on squats. The new one starts on Monday and asks for 3 to 5 reps a set. Start it at ${card.kg}kg.` && !!said(f, addDays(MO(9), 2)) && said(f, addDays(MO(9), 3)) === null && !one(await other(addDays(MO(9), 3)), 'block_done'))
    const handed = plan(lifts().flatMap(l => (l.name === SQUAT ? [{ ...l, slot: (w: number) => (w > 8 ? null : l.slot(w)) }, { ...l, name: 'Front Squat', slot: (w: number) => (w > 8 ? { kg: 75, reps: '3-5', ramp: 'block' as const } : null) }] : [l])))
    const front = one(await other(MO(9), { m: handed }), 'block_done'), its = await cardOf(FR(9), 'Front Squat', handed)
    check('the new block hands the lift\'s day to its close variation: named, at that lift\'s own card', said(front, MO(9)) === `Over the last block you went from 95kg to 105kg on squats. The new one moves you to front squat, 3 to 5 reps a set. Build up to about ${its.kg}kg.` && front?.also?.[0].point === 'front-squat/new_block', { said: said(front, MO(9)), its, also: front?.also })
    fresh(); log(MO(5), BENCH, at(80, 7, 7, 7)); log(MO(6), BENCH, at(85, 7, 7, 7)); for (const w of [7, 8]) log(FR(w), SQUAT, at(100, 5, 5, 5))
    const away = plan(lifts({ bench: w => ({ kg: w > 8 ? 72.5 : 80, reps: '6-8' }) }))
    check('a new block that opens the lift lighter for the same reps (it has been away) does not follow from it going up: nothing', (await cardOf(MO(9), BENCH, away)).kg! < 85 && !one(await other(addDays(MO(9), -1), { m: away }), 'block_done'), await cardOf(MO(9), BENCH, away))
    fresh(); log(FR(5), SQUAT, at(100, 5, 5, 5)); log(FR(6), SQUAT, at(100, 5, 5, 5)); log(FR(7), SQUAT, at(100, 5, 5, 5))
    check('nothing moved: nothing', !one(await other(MO(9)), 'block_done'))
    fresh(); log(FR(5), SQUAT, at(95, 6, 6, 6)); log(FR(7), SQUAT, at(100, 1, 1, 1))
    check('heavier for so few reps that it is no stronger is not progress', !one(await other(MO(9)), 'block_done'))
    fresh(); log(FR(5), SQUAT, at(100, 5, 5, 5)); log(FR(7), SQUAT, at(95, 9, 9, 9))
    check('a lighter weight at the end is never "went from 100 to 95"', !one(await other(MO(9)), 'block_done'))
    fresh(); log(FR(5), SQUAT, at(95, 6, 6, 5)); log(FR(7), SQUAT, at(105, 5, 5, 5))
    check('its history not read: nothing', !one(await other(MO(9), { plan: { history: async () => { throw new Error('no answer') } } }), 'block_done') && !one(await other(MO(9), { plan: { history: undefined } }), 'block_done'))
    const eaten = (g: number[], from = 1) => ({ proteinTargetG: 160, eaten: Object.fromEntries(g.map((p, i) => [addDays(WE(6), -(from + i)), { protein: p, meals: 3 }])) })
    check('three logged days under 80%', !!one(await other(WE(6), { facts: eaten([100, 110, 127]) }), 'protein_low'))
    {
      const low = async (who: Partial<UserProfile>) => one(await other(WE(6), { who: { ...person(), ...who }, facts: eaten([100, 110, 127]) }), 'protein_low')!
      const [with4, none3, asked3] = [await low({ meals_per_day: 4 }), await low({ meals_per_day: 3, include_snacks: false }), await low({ meals_per_day: 3, include_snacks: true })]
      const asks = (f: Finding) => coachButtons(f, { today: WE(6) }).asks && /snack/.test(said(f, WE(6))!)
      check('a snack is offered only where their plan has one to put it in; without, a bigger portion at dinner and nothing to say no to', asks(with4) && asks(asked3) && !asks(none3) && /dinner/.test(said(none3, WE(6))!) && !/snack|\?/.test(said(none3, WE(6))!), [with4, none3, asked3].map(f => said(f, WE(6))))
    }
    check('one at 80%: nothing, and two days are not three', !one(await other(WE(6), { facts: eaten([100, 110, 128]) }), 'protein_low') && !one(await other(WE(6), { facts: eaten([100, 110]) }), 'protein_low'))
    check('three from last week are not now', !one(await other(WE(6), { facts: eaten([100, 110, 90], 4) }), 'protein_low'))
    check('eating very little, or a health turn in the chat: no food message', !one(await other(WE(6), { facts: { ...eaten([60, 60, 60]), foodQuiet: true } }), 'protein_low'))
    fresh()
    const missed = (await other(addDays(MO(6), 1))).filter(x => x.id === 'not_logged')
    check('yesterday, by the session\'s name', missed.length === 1 && said(missed[0], addDays(MO(6), 1)) === "Monday's Push isn't logged. If you did it, tell me and your next weights follow. If not, shall we move it?", missed)
    log(MO(6), DB, at(20, 8))
    check('logged: nothing', !(await other(addDays(MO(6), 1))).some(x => x.id === 'not_logged'))
  }

  console.log('\n[12] A read that failed is not known')
  {
    usual(); log(MO(6), BENCH, at(80, 8, 8, 3)); log(MO(6), DB, at(24, 10, 10, 10))
    const sets = allSets()
    const p = facts(M, MO(6)), done = finished(M, MO(6), { prBaseline: { [DB]: record({ maxWeight: 22, maxE1RM: 29 }) } })
    check('read: there is something to say', (await afterFindings(p, done, { recentSets: sets })).length >= 2)
    const bad = { from: () => { const q: Record<string, unknown> = {}; const chain = new Proxy(q, { get: (_t, k) => (k === 'then' ? (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message: 'down' } }).then(ok) : () => chain) }); return chain } }
    const quiet = console.error, warn = console.warn; console.error = () => {}; console.warn = () => {}
    setSupabaseClient(bad as never)
    const a = await afterFindings(p, done, { recentSets: sets })
    const b = await beforeFindings(facts(M, addDays(MO(6), 1), person(), { trainedDates: [MO(5), MO(6)] }), { days: daysHeld(M, addDays(MO(6), 1)), recentSets: [] })
    const o = await otherFindings(facts(M, dateOf(5, 'Saturday'), person(), { trainedDates: [MO(5), WE(5), FR(5)] }), { days: daysHeld(M, dateOf(5, 'Saturday')), recentSets: sets, week: { done: 3, planned: 3 } })
    setSupabaseClient(goodClient as never); console.error = quiet; console.warn = warn
    check('every number after a session: gone', a.length === 0, a)
    check('...before one: gone', b.length === 0, b)
    check('...the week and the rest: gone', o.length === 0, o)
    // ONLY THE CARD'S OWN READ FAILS, and the plan prints just what he lifts, so a number taken anyway would look right.
    const same = plan(lifts({ bench: () => ({ kg: 80, reps: '6-8' }) }).map(l => (l.name === SQUAT ? { ...l, slot: (w: number) => ({ kg: w % 4 === 0 ? 70 : 100, reps: '4-6' }) } : l)))
    const real: CardWeightsReads = { lastSessionSets: getLastSessionSets, recommendation: getDoubleProgressionRecommendation, sessionReader: lastSessionReader }
    const halfRead: CardWeightsReads = { ...real, recommendation: async (_u, _n, _d, _h, ctx) => { ctx?.onReadFail?.(); return null } }
    usual(); for (const w of [2, 3, 6]) log(FR(w), SQUAT, at(100, 5, 5, 5)); log(MO(6), BENCH, at(80, 8, 8, 3))
    const sat = dateOf(6, 'Saturday'), eve = addDays(MO(7), -1)
    const three = (g: CardWeightsReads) => Promise.all([
      afterFindings(facts(same, MO(6)), finished(same, MO(6)), {}, g), beforeFindings(facts(same, eve), { days: daysHeld(same, eve), recentSets: [] }, g),
      otherFindings(facts(same, sat), { days: daysHeld(same, sat), recentSets: allSets(), week: { done: 3, planned: 3 } }, g)])
    const [okA, okB, okO] = await three(real), [noA, noB, noO] = await three(halfRead)
    check('only the card\'s own read failing: nothing either (a chin-up\'s card does not use it)', okA.length > 0 && okB.length > 0 && okO.some(f => f.id === 'stuck_lift') && okO.some(f => f.id === 'week') && noA.length === 0 && noO.length === 0 && noB.every(f => f.subject === 'chin-ups'), { ok: [okA, okB, okO].map(x => x.map(f => f.id)), no: [noA, noB, noO].map(x => x.map(f => f.id)) })
  }

  console.log('\n[13] What travels to the server')
  {
    usual(); log(MO(6), BENCH, at(80, 8, 8, 3), { gaps: 90 })
    const days = daysHeld(M, MO(6))
    const all = [...await after(MO(6)), ...await before(addDays(MO(6), -1), { plan: { trainedDates: [MO(5)] }, ahead: {} }), ...await before(MO(6), { plan: { trainedDates: [MO(5)] }, ahead: { sleep: { nights: 2, since: MO(6), line: '' }, resting: { above: 7, usual: 54, since: MO(6), line: 'heart' } } }),
      { id: 'easy_ran_hard', kind: 'after', subject: 'cardio', state: 'k', data: { line: 'your heart rate averaged 172' } } as Finding,
      ...await (async () => { usual(); log(MO(6), DB, at(24, 10, 10, 10), { effort: 'right' }); return after(MO(6)) })()]
    const usualTime = { zone: 'Europe/London', zoneSince: null, usual: { Monday: { min: 1080, basis: 'learnt' as const }, Tuesday: null } }
    const packet = buildPacket({ now: Date.parse(`${MO(6)}T19:31:00Z`), today: MO(6), usual: usualTime, days, findings: all, foodQuiet: true })
    const wire = JSON.stringify(packet)
    const sorted = (fs: readonly object[]) => JSON.stringify(fs.map(f => Object.entries(f).sort(([a], [b]) => a.localeCompare(b))))
    check('sleep, resting heart rate and an easy session\'s heart rate never do', all.some(f => f.id === 'short_nights') && all.some(f => f.id === 'raised_rhr') && packet.findings.length > 2 && !/sleep|short_nights|heart|raised|rhr|easy_ran/i.test(wire), wire.match(/sleep|short_nights|heart|raised|rhr|easy_ran/i))
    const read = readPacket({ asOf: 'old', coach: JSON.parse(wire) })!
    check('the server reads back the same facts, days and times', sorted(read.findings) === sorted(packet.findings) && JSON.stringify(read.days) === JSON.stringify(packet.days) && JSON.stringify(read.usual) === JSON.stringify(usualTime.usual) && read.foodQuiet && read.at === Date.parse(packet.at), read)
    check('an accessory\'s small win is still one when it arrives, so the server holds it to one a week as well', packet.findings.some(f => f.id === 'all_top' && f.small === true) && read.findings.some(f => f.id === 'all_top' && f.small === true) && read.findings.filter(f => f.small).length === packet.findings.filter(f => f.small).length)
    check('...and says the same words', packet.findings.every((f, i) => coachSays(f as Finding, { today: MO(6) }) === coachSays(read.findings[i], { today: MO(6) })))
    check('yesterday to a week ahead, a rest day as nothing planned', Object.keys(packet.days).sort()[0] === addDays(MO(6), -1) && Object.keys(packet.days).length === 9 && packet.days[MO(6)].session === 'Push' && packet.days[addDays(MO(6), 1)].session === null, packet.days)
    check('a packet that is not one is null; a bad fact in a good one is dropped', readPacket(null) === null && readPacket({ days: {} }) === null && readPacket({ coach: { v: 1 } }) === null
      && readPacket({ coach: { ...packet, findings: [{ id: 'short_nights', kind: 'before', subject: 's', state: 's' }, { id: 'week', kind: 'before', subject: 's', state: 's' }, { id: 'week', kind: 'other', subject: 4, state: 's' }, ...packet.findings] } })!.findings.length === packet.findings.length)
    check('sent again when he has trained since, though no fact changed; not for the time alone', packetKey(packet, 1) !== packetKey(packet, 2) && packetKey(packet, 1) === packetKey({ ...packet, at: 'later' }, 1))
    const wrote: Record<string, unknown>[] = []
    const table = (error: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: error ? null : { days_ahead: { asOf: 'old', days: {} } }, error }) }) }), upsert: async (r: Record<string, unknown>) => { wrote.push(r); return { error: null } } }) })
    setSupabaseClient(table(null) as never)
    const ok = await sendPacket('p', packet)
    check('it is written beside the older keys, for that person', ok === 'sent' && wrote[0].user_id === 'p' && (wrote[0].days_ahead as Record<string, unknown>).asOf === 'old' && !!(wrote[0].days_ahead as Record<string, unknown>).coach, wrote[0])
    setSupabaseClient(table({ message: 'down' }) as never)
    check('the older keys not read: nothing is written over them', (await sendPacket('p', packet)) === 'failed' && wrote.length === 1)
    setSupabaseClient(goodClient as never)
  }

  console.log('\n[14] A lift, as a coach says it')
  {
    const words = Object.fromEntries([BENCH, SQUAT, 'Barbell Rows', 'Dumbbell Bench Press', 'Romanian Deadlifts', HELPED, 'Split Squat (Bodyweight)', 'T-Bar Rows', 'Single-Leg RDL (Bodyweight)', 'Walking Lunges', 'Leg Press', 'Smith Machine Squat', CHIN].map(n => [n, `${liftSaid(n).set}/${liftSaid(n).on}`]))
    check('names', JSON.stringify(words) === JSON.stringify({ [BENCH]: 'bench/bench', [SQUAT]: 'squat/squats', 'Barbell Rows': 'barbell row/barbell rows', 'Dumbbell Bench Press': 'dumbbell bench/dumbbell bench', 'Romanian Deadlifts': 'Romanian deadlift/Romanian deadlifts', [HELPED]: 'assisted pull-up/assisted pull-ups', 'Split Squat (Bodyweight)': 'split squat/split squat', 'T-Bar Rows': 'T-bar row/T-bar rows', 'Single-Leg RDL (Bodyweight)': 'single-leg RDL/single-leg RDL', 'Walking Lunges': 'walking lunge/walking lunges', 'Leg Press': 'leg press/leg press', 'Smith Machine Squat': 'Smith machine squat/Smith machine squat', [CHIN]: 'chin-up/chin-ups' }), words)
    const arm = plan([{ day: 'Monday', name: 'Single-Arm Kettlebell Press', slot: () => ({ kg: 16, reps: '8-10' }) }])
    fresh(); log(MO(5), 'Single-Arm Kettlebell Press', at(16, 9, 9, 8)); log(MO(6), 'Single-Arm Kettlebell Press', at(16, 9, 9, 6))
    check('one arm at a time is "each side"', /We stay at 16kg each side next time/.test(said(one(await after(MO(6), { m: arm }), 'short_set'), MO(6)) ?? ''), said(one(await after(MO(6), { m: arm }), 'short_set'), MO(6)))
    const ids = new Set(FACT_ORDER)
    check('every fact is on the decision\'s order', ['short_set', 'all_top', 'new_best', 'stuck_lift', 'before_session', 'class_clash', 'too_hard', 'short_nights', 'raised_rhr', 'easy_ran_hard', 'week', 'block_done', 'protein_low', 'not_logged', 'run_done', 'run_ahead', 'plan_done'].every(i => ids.has(i as never)) && ids.size === 17)
  }

  console.log('\n[15] What the review of 23 December found')
  {
    // A DROP SET IS NOT PART OF LAST TIME: 12 at 60 after the last set of 80 is not a fourth set, nor a mixed session.
    // The app's own reader leaves drops out, and so must these two where a reader does not (they are handed theirs).
    const withDrops: CardWeightsReads = { lastSessionSets: async (u, id, d, o) => { const xs = await getLastSessionSets(u, id, d, o); return xs.length ? [...xs.slice(0, -1), { ...xs[xs.length - 1], id: 'drop', drop_index: 1, weight_kg: 40, reps_completed: 15 }, xs[xs.length - 1]] : xs }, recommendation: getDoubleProgressionRecommendation, sessionReader: lastSessionReader }
    usual(); log(MO(5), BENCH, at(60, 12), { drop: 1, at: '18:20' })
    const eve = addDays(MO(6), -1), main = one(await beforeFindings(facts(M, eve), { days: daysHeld(M, eve), recentSets: allSets() }, withDrops), 'before_session')
    check('a drop set is no part of last time in the heads-up', JSON.stringify(data<'before_session'>(main)?.last.reps) === '[8,7,8]' && !data<'before_session'>(main)?.last.top, data<'before_session'>(main)?.last)
    usual(); log(WE(5), ROW, at(40, 15), { drop: 1, at: '18:20' })
    const sat = dateOf(5, 'Saturday'), near = one(await otherFindings(facts(M, sat), { days: daysHeld(M, sat), recentSets: allSets(), week: { done: 3, planned: 4 } }, withDrops), 'week')
    check('...nor of the lift the week says is nearly there', (data<'week'>(near)?.act as { reps?: number } | undefined)?.reps === 1 && near?.also?.[0].point === 'seated-cable-row/nearly_there', near)

    // THE NEW BLOCK, ONCE IT HAS BEEN TRAINED, IS NOT NEWS.
    const blockLog = () => { fresh(); log(FR(5), SQUAT, at(95, 6, 6, 5)); log(FR(6), SQUAT, at(100, 5, 5, 5)); log(FR(7), SQUAT, at(105, 5, 5, 5)); log(FR(8), SQUAT, at(75, 5, 5)) }
    blockLog(); const untouched = one(await other(addDays(MO(9), 1)), 'block_done')
    blockLog(); log(MO(9), SQUAT, at(105, 4, 4, 4)); const touched = one(await other(addDays(MO(9), 1)), 'block_done')
    check('a block\'s message goes until its lift is trained in the new one, and not after', !!untouched && !touched, [untouched?.id, touched?.data])

    // JUDGED ON WHAT THE CARD ASKED. The plan prints 11 to 13; the card on the day said 6 to 8.
    const eleven = plan(lifts({ bench: w => ({ kg: w % 4 === 0 ? 50 : 72.5, reps: '11-13' }) }))
    const shownRow = (reps: string) => [{ ...dayOn(eleven, MO(6))!.exercises.find(e => e.name === BENCH)!, reps, suggested_load_kg: 80 }]
    const judged = async (sets: number[], rows: Exercise[] | null) => { fresh(); log(MO(5), BENCH, at(80, 8, 8, 7)); log(MO(6), BENCH, at(80, ...sets)); return one(await after(MO(6), { m: eleven, done: { rowsShown: rows } }), 'short_set') }
    check('eights on a card that asked for 6 to 8 fell short of nothing, whatever the plan prints', !(await judged([8, 8, 8], shownRow('6-8'))) && !(await judged([8, 8, 6], shownRow('6-8'))))
    const four = data<'short_set'>(await judged([8, 8, 4], shownRow('6-8')))
    check('...and a set under it is short of the card\'s 6', four?.low === 6 && four.short === 2, four)
    check('...a lift whose card could not be worked out is not judged', !(await judged([8, 8, 4], [])))

    // A WEIGHT TOO HEAVY FOR THE REPS: lighter, or another version, never one more at it.
    const heavy = async (sets: number[], name = BENCH, d = MO, kgs = 80) => { usual(); log(d(6), name, name === CHIN ? bw(...sets) : at(kgs, ...sets)); return one(await after(d(6)), 'short_set') }
    const ones = await heavy([2, 1, 1]), oneText = said(ones, MO(6)) ?? '', offer = data<'short_set'>(ones)?.lighter
    const kgOf = (w?: string | null) => Number(/[\d.]+/.exec(w ?? '')?.[0])
    check('2, 1 and 1 where 6 were asked: a lighter weight, under the next card\'s, with a button for it', !!offer && kgOf(offer) < kgOf(data<'short_set'>(ones)?.next?.w.words) && oneText.includes(offer) && !/one more|one better|back to/.test(oneText) && coachButtons(ones!, { today: MO(6) }).chips[0] === `Drop it to ${offer}`, { oneText, offer })
    check('...which would let him do them: his best set at it reaches the range, by the app\'s own reading', kgOf(offer) * (1 + 6 / 30) <= 80 * (1 + 2 / 30) + 2.5, offer)
    const chin1 = await heavy([2, 2, 1], CHIN, WE), chinText = said(chin1, WE(6)) ?? ''
    check('a bodyweight lift he gets twice: an easier version, and the button asks for it', /easier version/.test(chinText) && coachButtons(chin1!, { today: WE(6) }).chips[0] === 'Swap chin-ups for something easier', chinText)
    const chin5 = await heavy([5, 3, 3], CHIN, WE)
    check('...one he nearly has is one more rep, not a change of lift', !!chin5 && !data<'short_set'>(chin5)?.swap && /first set|One more rep/.test(said(chin5, WE(6)) ?? ''), said(chin5, WE(6)))

    // THE SAME POINT TWICE: the heads-up for a lift carries the point the note after its last session made.
    for (const [what, sets, id] of [['every set at the top', [8, 8, 8], 'all_top'], ['a last set a long way short', [8, 8, 3], 'short_set']] as const) {
      usual(); log(MO(6), BENCH, at(80, ...sets), { gaps: 180 })
      const note = one(await after(MO(6)), id), heads = (await before(addDays(MO(7), -1))).filter(f => f.id === 'before_session' && f.forDate === MO(7))
      const told = note?.also?.find(a => a.point.endsWith('/next')), lead = heads.find(f => f.subject === 'barbell-bench-press')
      check(`${what}: the next heads-up about that lift makes the point already made, so it is passed over`, !!told && !!lead?.also?.some(a => a.point === told.point && a.state === told.state), { told, lead: lead?.also })
      log(MO(7), BENCH, at(82.5, 8, 7, 7))
      const later = (await before(addDays(MO(7), 1))).filter(f => f.id === 'before_session' && f.subject === 'barbell-bench-press')
      check('...until it has been trained again', later.every(f => !f.also?.some(a => a.point === told?.point && a.state === told?.state)), later.map(f => f.also))
    }
    fresh(); log(MO(5), BENCH, at(80, 8, 8, 7)); log(MO(5), DB, at(40, 9, 9, 9)); log(MO(6), BENCH, at(80, 8, 8, 8)); log(MO(6), DB, at(40, 10, 10, 10))
    const both = (await before(addDays(MO(7), -1))).filter(f => f.id === 'before_session' && f.forDate === MO(7))
    check('...and another lift of the day that is on the move stands behind it', both[0]?.subject === 'barbell-bench-press' && both.some(f => f.subject === 'dumbbell-shoulder-press' && data<'before_session'>(f).beside === true), both.map(f => f.subject))
    const eve8 = one(await (async () => { usual(); log(MO(6), BENCH, at(80, 8, 7, 7)); return before(addDays(MO(7), -1)) })(), 'before_session')
    check('the week before a lighter one: no "and the weight goes up", since it comes down first', data<'before_session'>(eve8)?.next.promise === undefined && !/goes up/.test(said(eve8, addDays(MO(7), -1)) ?? 'goes up'), said(eve8, addDays(MO(7), -1)))

    // HIS OWN WORKOUT IS NOT THE TESTING WEEK.
    fresh(); log(dateOf(1, 'Tuesday'), BENCH, at(70, 8, 8, 8))
    const own = one(await before(addDays(MO(2), -1)), 'before_session')
    fresh(); log(MO(1), BENCH, at(70, 8, 8, 8))
    const tested = one(await before(addDays(MO(2), -1)), 'before_session')
    check('a workout of his own in the testing week is "last time"; the plan\'s own is the testing week\'s', data<'before_session'>(own)?.last.when === 'last' && data<'before_session'>(tested)?.last.when === 'testing', [data<'before_session'>(own)?.last.when, data<'before_session'>(tested)?.last.when])

    // ONE SESSION IS ONE SESSION, however many lifts he marked in it.
    const LIFTS3: [string, number][] = [[BENCH, 80], [DB, 24], [RAISE, 10]]
    fresh(); for (const [n, k] of LIFTS3) log(MO(5), n, at(k, 8, 8, 8), { effort: 'hard' })
    check('three lifts too hard in one session: one hard day, nothing said', !one(await before(addDays(MO(5), 1)), 'too_hard'))

    // THE SAME FACTS ON ANOTHER DAY ARE THE SAME POINT. A state read off the calendar (this week's Monday, the night a run of
    // short nights began) says it all again days later with nothing new in the log.
    const again = async (what: string, ids: string[], days: string[], seen: (d: string) => Promise<Finding[]>) => {
      const by = await Promise.all(days.map(seen))
      check(`${what}: the same point a day and more later`, ids.every(id => { const s = by.map(fs => fs.filter(f => f.id === id).map(f => `${f.subject}|${f.state}`)[0]); return s.every(x => x !== undefined) && new Set(s).size === 1 }), by.map(fs => fs.map(f => `${f.id} ${f.subject}|${f.state}`)))
    }
    const hardWeek = () => { fresh(); log(WE(5), ROW, at(60, 8, 8, 8), { effort: 'hard' }); log(FR(5), SQUAT, at(100, 5, 5, 5), { effort: 'hard' }); log(FR(5), CHIN, bw(8, 8, 7), { effort: 'hard' }) }
    hardWeek(); await again('too hard, over a weekend', ['too_hard'], [addDays(FR(5), 1), addDays(FR(5), 2), addDays(FR(5), 3)], d => before(d))
    usual()
    const slept = new Map(Array.from({ length: 24 }, (_, i) => [addDays(MO(6), 2 - i), i < 4 ? 330 : 460]))
    const flagOn = (d: string) => sleepPicture(new Map([...slept].filter(([n]) => n <= d)), d).flag
    await again('short nights', ['short_nights'], [MO(6), WE(6)], d => before(d, { ahead: { sleep: flagOn(d) } }))
    const bpm = (d: string) => recoveryFlag(Array.from({ length: 21 }, (_, i) => ({ date: addDays(WE(6), -i), bpm: i < 6 ? 61 : 54 })).filter(x => x.date <= d), d)
    await again('a raised resting heart rate', ['raised_rhr'], [MO(6), WE(6)], d => before(d, { ahead: { resting: bpm(d) } }))
    const ate = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [addDays(WE(6), -i), { protein: 80, meals: 3 }]))
    await again('low protein', ['protein_low'], [MO(6), addDays(MO(6), 1), WE(6)], d => other(d, { facts: { eaten: ate as never, proteinTargetG: 160 } }))
    fresh(); for (const w of [2, 3, 5, 6]) log(FR(w), SQUAT, at(100, 5, 5, 5))
    await again('a stuck lift', ['stuck_lift'], [addDays(FR(6), 1), addDays(FR(6), 2), addDays(FR(6), 4)], d => other(d))

    // RUNS: the plan's walk-runs and first run, and only what he has really done.
    const walkRun = (rounds: number, run: string) => ({ activity: 'Walk-run', duration: 25, targetRpe: 4, reason: `${rounds} rounds: run ${run}, walk 90 seconds.` })
    const runs = M.map(w => ({ ...w, days: w.days.map(d => (d.day === 'Tuesday' ? { ...d, focus: w.week_number < 7 ? 'Walk-run' : 'Run', exercises: [], plannedActivity: w.week_number < 6 ? walkRun(6, '2 minutes') : w.week_number === 6 ? walkRun(5, '3 minutes') : { activity: 'Run', duration: 20, targetRpe: 4 } } : d)) })) as unknown as MesocycleWeek[]
    const TU = (w: number) => dateOf(w, 'Tuesday')
    const ahead = async (w: number, cardio: PlanFacts['cardio'], who = person()) => { const on = addDays(TU(w), -1); return (await beforeFindings(facts(runs, on, who, { cardio }), { days: { ...daysHeld(runs, on), [TU(w)]: runs.find(x => x.week_number === w)!.days[1] }, recentSets: [] })).find(f => f.id === 'run_ahead') }
    const did = (w: number, activity = 'Walk-run', minutes = 25) => ({ date: TU(w), activity, minutes })
    const longer = await ahead(6, [did(5)]), same = await ahead(5, [did(4)]), unrun = await ahead(6, [])
    check('a walk-run whose running stretch grows is said, one the same as last week\'s is not, and neither is one after no runs', /3 minutes/.test(said(longer, addDays(TU(6), -1)) ?? '') && /2 minutes/.test(said(longer, addDays(TU(6), -1)) ?? '') && !same && !unrun, [said(longer, addDays(TU(6), -1)), same, unrun])
    const firstRun = await ahead(7, [did(5), did(6)]), ranBefore = await ahead(7, [did(5), did(6, 'Run', 30)])
    check('the first run with no walking in it is said as that, unless he has already run one', /no walk(?:ing| breaks)/i.test(said(firstRun, addDays(TU(7), -1)) ?? '') && !ranBefore, [said(firstRun, addDays(TU(7), -1)), ranBefore])
    const ran = async (minutes: number, before_: number[], who = person()) => (await afterFindings(facts(runs, TU(7), who, { cardio: [...before_.map((m, i) => ({ date: addDays(TU(7), -3 * (i + 1)), activity: 'Run', minutes: m })), did(7, 'Run', minutes)] }), finished(runs, TU(7), { workout: runs[6].days[1], logs: [] }), {})).find(f => f.id === 'run_done')
    check('the longest run in a month is said after it, with the next one; a shorter one, or the first ever, is not', /44 minutes/.test(said(await ran(44, [40]), TU(7)) ?? '') && !(await ran(38, [40])) && !(await ran(44, [])), said(await ran(44, [40]), TU(7)))
    const sore = (injuries: string[] | null) => ({ ...person(), injuries }) as unknown as ReturnType<typeof person>
    const quietRuns = await Promise.all([['ankles'], ['knees'], ['hips'], ['lower_back'], ['a sore foot'], null].map(async i => [i, !(await ahead(6, [did(5)], sore(i))), !(await ran(44, [40], sore(i)))]))
    check('a sore leg or lower back, "Other", or a list not read: nothing is said of the next step up in running or the longest run', quietRuns.every(r => r[1] && r[2]), quietRuns)
    check('...a sore wrist does not quiet a run', !!(await ahead(6, [did(5)], sore(['wrists']))) && !!(await ran(44, [40], sore(['wrists']))))

    // THE PLAN'S END, from the lifts he did in it.
    blockLog(); log(FR(13), SQUAT, at(112.5, 5, 5, 5))
    const early = one(await other(addDays(MO(16), 7)), 'plan_done')
    for (let w = 1; w <= 12; w++) for (const d of [MO(w), WE(w), FR(w)]) if (!allSets().some(s => s.date === d)) log(d, d === MO(w) ? BENCH : d === WE(w) ? CHIN : SQUAT, d === FR(w) ? at(95, 5, 5, 5) : d === MO(w) ? at(80, 8, 8, 8) : bw(7, 7, 7))
    const over = one(await other(addDays(MO(16), 7)), 'plan_done')
    check('the plan finished: its weeks, what its lift went from and to, and one yes or no', /16 weeks/.test(said(over, addDays(MO(16), 7)) ?? '') && /from 95kg to 112\.5kg/.test(said(over, addDays(MO(16), 7)) ?? '') && coachButtons(over!, { today: MO(16) }).chips.join() === 'Set up my next plan,Not yet', said(over, addDays(MO(16), 7)))
    check('a few weeks of it done: it is over, never "all 16 weeks done", and no lift is praised', said(early, addDays(MO(16), 7)) === 'Your 16-week plan has come to its end. The next one starts with a week that finds your weights again. Shall I set it up?' && data<'plan_done'>(early)?.finished === undefined, said(early, addDays(MO(16), 7)))
    const three = async (weeks: number) => { fresh(); for (let w = 1; w <= weeks; w++) for (const d of [MO(w), WE(w), FR(w)]) log(d, d === MO(w) ? BENCH : d === WE(w) ? CHIN : SQUAT, d === WE(w) ? bw(7) : at(80, 8)); return data<'plan_done'>(one(await other(addDays(MO(16), 7)), 'plan_done'))?.finished }
    check('...three quarters of its sessions is done, a session under it is not', (await three(12)) === true && (await three(11)) === undefined)
    fresh(); for (let w = 1; w <= 16; w++) for (const d of w <= 8 ? Array.from({ length: 7 }, (_, i) => addDays(MO(w), i)) : [MO(w)]) log(d, BENCH, at(80, 8))
    check('...and extra sessions in one week never stand in for a week not done', data<'plan_done'>(one(await other(addDays(MO(16), 7)), 'plan_done'))?.finished === undefined)
    check('...and not while it still has a week to run', !(one(await other(MO(15)), 'plan_done')))
  }

  console.log('\n[16] What the review of 24 December found')
  {
    const blockLog = () => { fresh(); log(FR(5), SQUAT, at(95, 6, 6, 5)); log(FR(6), SQUAT, at(100, 5, 5, 5)); log(FR(7), SQUAT, at(105, 5, 5, 5)); log(FR(8), SQUAT, at(75, 5, 5)) }
    // HELD BACK ON A LIFT: no message about it asks for a rep or a kilo more.
    const PUSH = /goes? up|one better|by a rep|one more rep|add one rep|aim for|get \d+ on|go for|beat|earned|pick (?:your|the) step|on the way back|harder version/i
    const who = [['a joint this lift loads', { injuries: ['shoulder'] }], ['a health condition', { health_conditions: ['high_blood_pressure'] }], ['an injury the app cannot place', { injuries: ['a sore spot'] }], ['injuries not read', { injuries: undefined }], ['health not read', { [HEALTH_NOT_READ]: true }]] as const
    const every = (f: Finding, today: string) => Array.from({ length: 7 }, (_, shape) => coachSays({ ...f, shape }, { today })).filter((x): x is string => !!x)
    const eve7 = addDays(MO(7), -1), eve6 = addDays(MO(6), -1)
    const ways: [string, () => void, string][] = [
      ['the last set fell a long way', () => { usual(); log(MO(6), BENCH, at(80, 8, 8, 3)) }, eve7], ['...after a short rest', () => { usual(); log(MO(6), BENCH, at(80, 8, 8, 3), { gaps: [180, 60] }) }, eve7],
      ['a rep off going up', usual, eve6], ['the weight going up', () => { usual(); log(MO(6), BENCH, at(80, 8, 8, 8)) }, eve7],
    ]
    for (const [what, set, eve] of ways) {
      set()
      const open = every(one(await before(eve), 'before_session', 'barbell-bench-press')!, eve)
      const held = await Promise.all(who.map(async ([w, o]) => { const f = one(await before(eve, { who: person(o as never) }), 'before_session', 'barbell-bench-press'); return [w, f ? every(f, eve) : []] as const }))
      check(`heads-up, ${what}: the card's number and a comfortable effort, for each of ${who.length} kinds held back`, open.some(t => PUSH.test(t)) && held.every(([, ts]) => ts.length > 0 && ts.every(t => /comfortable/.test(t) && !PUSH.test(t))), [open[0], held.map(([w, t]) => [w, t[0]])])
    }
    // The note after: the same.
    const tops: [string, () => void, string, string, Partial<UserProfile>][] = [
      ['every set at the top', () => { usual(); log(MO(6), BENCH, at(80, 8, 8, 8), { effort: 'right' }) }, MO(6), 'barbell-bench-press', { injuries: ['shoulder'] }],
      ['a small win', () => { usual(); log(WE(6), ROW, at(60, 10, 10, 10), { effort: 'right' }) }, WE(6), 'seated-cable-row', { health_conditions: ['high_blood_pressure'] }],
      ['a bodyweight lift at the top', () => { usual(); log(WE(6), CHIN, bw(8, 8, 8)) }, WE(6), 'chin-ups', { health_conditions: ['high_blood_pressure'] }],
    ]
    for (const [what, set, date, subject, o] of tops) {
      set()
      const open = one(await after(date), 'all_top', subject), held = one(await after(date, { who: person(o) }), 'all_top', subject)
      const t = held ? every(held, date) : []
      check(`the note after, ${what}: held back, nothing more is asked for`, !!open && every(open, date).length > 0 && (t.length > 0) === (subject !== 'chin-ups') && t.every(x => /comfortable/.test(x) && !PUSH.test(x)) && data<'all_top'>(held)?.careful === true, [open && every(open, date)[0], t])
    }
    usual(); log(MO(6), BENCH, at(90, 6, 6, 6))
    const base = { 'Barbell Bench Press': record({ maxWeight: 80, maxE1RM: 101, maxReps: 8 }) }
    const best = async (o: Partial<UserProfile>, done = {}) => one(await after(MO(6), { who: person(o), done: { prBaseline: base, ...done } }), 'new_best')
    const mine = await best({}), hers = await best({ injuries: ['shoulder'] })
    usual(); log(MO(6), 'Dumbbell Bench Press', at(30, 10, 10))
    const his = (o: Partial<UserProfile>) => best(o, { workout: null, prBaseline: { 'Dumbbell Bench Press': record({ maxWeight: 22, maxE1RM: 29, maxReps: 10 }) } })
    const free = await his({}), own = await his({ injuries: ['shoulder'] })
    check('...and a best in a workout of his own is no number to beat', !!free && every(free, MO(6)).some(t => PUSH.test(t)) && !(own && every(own, MO(6)).length > 0), [free && every(free, MO(6)), own && every(own, MO(6))])
    check('...and a best: the next number, comfortably', !!mine && every(mine, MO(6)).some(t => PUSH.test(t)) && !!hers && every(hers, MO(6)).every(t => /comfortable/.test(t) && !PUSH.test(t)) , [mine && every(mine, MO(6)), hers && every(hers, MO(6))])
    blockLog()
    check('...and where a new block starts it is not called for', !!one(await other(addDays(MO(9), -2)), 'block_done') && !one(await other(addDays(MO(9), -2), { who: person({ health_conditions: ['high_blood_pressure'] }) }), 'block_done'))

    // A SESSION STILL TO COME IN THE OLD BLOCK, of the lift or its close variation, changes the card the new one opens with.
    const SUN = (w: number) => dateOf(w, 'Sunday')
    const sundays = (deload: string) => plan([{ day: 'Tuesday', name: SQUAT, main: true, slot: w => (w % 4 === 0 ? { kg: 70, reps: '4-6' } : { kg: 90, reps: '4-6' }) }, { day: 'Sunday', name: deload, main: true, slot: w => (w % 4 === 0 ? { kg: 50, reps: '4-6' } : { kg: 70, reps: '4-6' }) }])
    for (const [n, waits] of [[SQUAT, true], ['Front Squat', true], [CHIN, false]] as const) {
      const m = sundays(n), T = (w: number) => dateOf(w, 'Tuesday')
      fresh(); for (const [w, k] of [[5, 95], [6, 100], [7, 105]]) { log(T(w), SQUAT, at(k, 5, 5, 5)); if (n !== SQUAT) log(SUN(w), n, at(70, 5, 5, 5)) }
      log(T(8), SQUAT, at(70, 5, 5))
      const saturday = addDays(SUN(8), -1), sat = one(await other(saturday, { m }), 'block_done', 'barbell-squats')
      const moved = one(await other(saturday, { m, facts: { days: daysHeld(m, saturday, { [SUN(8)]: null }) } }), 'block_done', 'barbell-squats')
      log(SUN(8), n, at(50, 5, 5))
      const sun = one(await other(SUN(8), { m }), 'block_done', 'barbell-squats'), card = await cardOf(dateOf(9, 'Tuesday'), SQUAT, m)
      check(`Sunday's lighter session holds ${n}: ${waits ? 'nothing on Saturday, and on Sunday' : 'said on Saturday, at'} the card's own number`, !!sat === !waits && !!moved && data<'block_done'>(sun)?.next.words === `${card.kg}kg`, [sat && said(sat, saturday), sun && said(sun, SUN(8)), card])
    }

    {
      // The new block does the lift on Sunday, twelve days on, with its variation on the Tuesday before: held today, not by then.
      const T = (w: number) => dateOf(w, 'Tuesday')
      const m = plan([{ day: 'Tuesday', name: SQUAT, main: true, slot: w => (w > 8 ? null : w % 4 === 0 ? { kg: 70, reps: '4-6' } : { kg: 90, reps: '4-6' }) }, { day: 'Tuesday', name: 'Front Squat', main: true, slot: w => (w > 8 ? { kg: 70, reps: '4-6' } : null) }, { day: 'Sunday', name: SQUAT, main: true, slot: w => (w > 8 ? { kg: 95, reps: '3-5' } : null) }])
      const seed = () => { fresh(); for (const [w, k] of [[5, 95], [6, 100], [7, 105]]) log(T(w), SQUAT, at(k, 6, 6, 6)); log(T(8), SQUAT, at(70, 5, 5)) }
      seed(); const then = one(await other(SUN(8), { m }), 'block_done', 'barbell-squats'), now = await cardOf(SUN(9), SQUAT, m)
      log(T(9), 'Front Squat', at(70, 5, 5, 5)); const after9 = await cardOf(SUN(9), SQUAT, m)
      check('...nor a number the new block\'s own first session will change', now.kg !== after9.kg && !then, [then && said(then, SUN(8)), now, after9])
    }

    // "LAST WEEK YOU RAN" ONLY OFF THE LOG.
    const stretch = (rounds: number, run: string) => ({ activity: 'Walk-run', duration: 25, targetRpe: 4, reason: `${rounds} rounds: run ${run}, walk 90 seconds.` })
    const runs = M.map(w => ({ ...w, days: w.days.map(d => (d.day === 'Tuesday' || d.day === 'Saturday' ? { ...d, focus: w.week_number < 7 ? 'Walk-run' : 'Run', exercises: [], plannedActivity: w.week_number < 6 ? stretch(6, '2 minutes') : w.week_number === 6 ? stretch(5, '3 minutes') : { activity: 'Run', duration: 20, targetRpe: 4 } } : d)) })) as unknown as MesocycleWeek[]
    const ahead = async (date: string, cardio: PlanFacts['cardio']) => { const on = addDays(date, -1), f = (await beforeFindings(facts(runs, on, person(), { cardio }), { days: { ...daysHeld(runs, on), [date]: runs[Math.floor((Date.parse(date) - Date.parse(MO(1))) / 604_800_000)].days.find(d => d.day === (date === dateOf(6, 'Saturday') ? 'Saturday' : 'Tuesday'))! }, recentSets: [] })).find(x => x.id === 'run_ahead'); return f ? every(f, on) : [] }
    const ran = (date: string, activity = 'Walk-run') => ({ date, activity, minutes: 25 })
    const TUE = (w: number) => dateOf(w, 'Tuesday'), claims = (ts: string[]) => ts.length === 2 && ts.every(t => /last week/i.test(t)), honest = (ts: string[]) => ts.length === 2 && ts.every(t => !/last week|you ran/i.test(t))
    check('a walk-run logged last week: "last week you ran 2 minutes at a time"', claims(await ahead(TUE(6), [ran(TUE(5))])))
    check('...none last week, one the week before: the plan\'s step, and no claim', honest(await ahead(TUE(6), [ran(dateOf(4, 'Wednesday'))])), await ahead(TUE(6), [ran(dateOf(4, 'Wednesday'))]))
    check('...a plain run last week, or a walk-run already this week, is not it either', honest(await ahead(TUE(6), [ran(TUE(5), 'Run')])) && honest(await ahead(dateOf(6, 'Saturday'), [ran(TUE(6))])))
    check('...and the first run with no walking: the same', claims(await ahead(TUE(7), [ran(TUE(6))])) && honest(await ahead(TUE(7), [ran(TUE(5))])), await ahead(TUE(7), [ran(TUE(5))]))

    // A SET'S DAY IS THEIRS. 5am on Monday in Sydney is Sunday evening by UTC, which is the week (and here the block) before.
    const sydney = (d: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date(d))
    const early5 = (local: string, ...reps: number[]) => log(addDays(local, -1), BENCH, at(80, ...reps), { at: '18:00' })
    const syd = async (today: string) => one(await before(today, { plan: { dayOfSet: sydney, trainedDates: [MO(9)] } }), 'before_session', 'barbell-bench-press')
    fresh(); early5(MO(9), 8, 8, 7)
    const eve10 = addDays(MO(10), -1), f = await syd(eve10)
    check('Monday 5am in Sydney was this block\'s: no "first of a new block" the week after', !!f && !/block/.test(every(f, eve10).join(' ')) && /8, 8 and 7/.test(said(f, eve10) ?? '') && data<'before_session'>(f)?.last.when === 'last' && f.also?.[0].state.endsWith(`@${MO(9)}`), [f && said(f, eve10), f?.also])
    // A SESSION HE MOVED has no slot on the day he did it: the block is the date's.
    usual(); log(addDays(MO(6), 1), BENCH, at(80, 8, 8, 8))
    const shifted = one(await before(addDays(MO(7), -1)), 'before_session', 'barbell-bench-press')
    check('Monday\'s session done on Tuesday: the week after is not "the first of a new block"', !!shifted && /8 on all three/.test(said(shifted, addDays(MO(7), -1)) ?? '') && !/block/.test(every(shifted, addDays(MO(7), -1)).join(' ')), shifted && said(shifted, addDays(MO(7), -1)))
    const thursday = addDays(FR(9), -1), forFriday = async () => (await before(thursday)).filter(x => x.id === 'before_session' && x.subject === 'barbell-squats' && x.forDate === FR(9))
    fresh(); log(FR(7), SQUAT, at(100, 5, 5, 5)); log(FR(8), SQUAT, at(70, 5, 5)); const opens = await forFriday()
    log(MO(9), BENCH, at(80, 5, 5, 5)); const begun = await forFriday()
    check('...and a block is news once: with Monday\'s session done, Friday\'s does not "start" it', opens.length === 2 && /new block/.test(every(opens[0], thursday).join(' ')) && begun.length === 1 && !/new block/.test(every(begun[0], thursday).join(' ')) && /this block/.test(every(begun[0], thursday).join(' ')), [opens, begun].map(xs => xs.map(x => said(x, thursday))))
    fresh(); early5(MO(9), 8, 8, 7)
    check('...where the same sets on a clock at UTC were the block before\'s', /block/.test(every(one(await before(eve10, { plan: { dayOfSet: undefined, trainedDates: [addDays(MO(9), -1)] } }), 'before_session', 'barbell-bench-press')!, eve10).join(' ')))
  }

  console.log(`\n${ran} checks ran, ${failures} failed.`)
  if (failures > 0) process.exit(1)
  console.log('PASSED — every fact is the screens\' own, or it is not said.')
}
main().catch(e => { console.error(e); process.exit(1) })
