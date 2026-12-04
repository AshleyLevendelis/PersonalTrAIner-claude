// ---------------------------------------------------------------------------
// A BODYWEIGHT LIFT MOVES ON WHEN HE DOES (4 Dec 2026, his report: "This is week 3 and prescribed pull ups haven't
// gone up at all. Is that correct?"). docs/plans/bodyweight-double-progression.md.
//
// Held here:
//   1. THE RULE (bodyweight-progression.ts) on cases where the cap BINDS: every set at the top, the top on 2 of 3, and
//      below the bottom; the order of the harder versions; what pauses it.
//   2. What opens added load: never assumed kit, never a beginner, never pregnant.
//   3. The next-set line: only the set just above, only 3+ over, never an impossible count.
//   4. TODAY'S CARD, DRIVEN: todaysCardWeights runs for real with its read swapped for a fake that answers by DATE
//      (the rule reads the session before last too).
//   5. The row carries a taken offer only on a lift that takes added weight.
//   6. The coach is told the card's own line, today only.
//   7. The week the saved plan does not hold is said, not silent.
//
// A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} — ${JSON.stringify(detail)?.slice(0, 400)}`) }
}

const { bodyweightNextStep, bodyweightSetNudge, addedLoadSourceFor, bodyweightEffortLine, BODYWEIGHT_ADDED_OFFER_KG } = await import('../src/lib/bodyweight-progression')

console.log('1. The rule, where the cap binds')
const s = (reps: number[], effort: 'easy' | 'right' | 'hard' | null = null) => ({ reps, effort })
const step = (last: ReturnType<typeof s> | null, over: Record<string, unknown> = {}) =>
  bodyweightNextStep({ last, before: null, repLow: 8, repHigh: 10, addedLoad: null, paused: false, ...over } as never)

const allTop = step(s([10, 10, 10]))
check('1a. every set at 10 of 8-10, nothing to hang: a 3-second lowering, same range', allTop?.kind === 'slow_lowering' && /3 seconds/.test(allTop.note) && /same 8-10/.test(allTop.note), allTop)
const allTopKit = step(s([10, 10, 10]), { addedLoad: 'dumbbells' })
check('1b. ...with dumbbells: +2.5 kg OFFERED, the lowering named beside it', allTopKit?.kind === 'add_load' && allTopKit.offerKg === BODYWEIGHT_ADDED_OFFER_KG && BODYWEIGHT_ADDED_OFFER_KG === 2.5
  && /^Hit 10 on every set last time: try \+2\.5 kg on a dumbbell held between your feet, or a 3-second lowering/.test(allTopKit.note), allTopKit)
const twice = step(s([10, 10, 10]), { before: s([10, 10, 10]) })
check('1c. at the top twice running, nothing to hang: one more rep, the lowering kept', twice?.kind === 'add_rep' && twice.targetReps === 11 && /aim for 11 on every set/.test(twice.note), twice)
const climbing = step(s([12, 11, 11]), { before: s([11, 11, 11]) })
check('1d. ...and it keeps climbing from his lowest set (11 -> 12), never back to the range top', climbing?.kind === 'add_rep' && climbing.targetReps === 12, climbing)
const twoOfThree = step(s([10, 10, 9]))
check('1e. the top on 2 of 3: not moved on; beat one of last time\'s numbers', twoOfThree?.kind === 'chase' && /10, 10, 9/.test(twoOfThree.note), twoOfThree)
const below = step(s([7, 7, 9]))
check('1f. two sets under the bottom: hold, and the line says why', below?.kind === 'hold' && /2 of 3 sets came in under 8/.test(below.note), below)
const oneUnder = step(s([7, 9, 9]))
check('1g. one set under is not a hold (it is chasing)', oneUnder?.kind === 'chase', oneUnder)
const easy = step(s([9, 9, 9], 'easy'))
check('1h. "Too easy" moves it on even under the top', easy?.kind === 'slow_lowering' && /^Too easy last time/.test(easy.note), easy)
const hard = step(s([10, 10, 10], 'hard'))
check('1i. "Too hard" holds even at the top', hard?.kind === 'hold' && /Too hard/.test(hard.note), hard)
check('1j. a deload, the testing week or a first session back says nothing', step(s([10, 10, 10]), { paused: true }) === null)
const preg = step(s([10, 10, 10]), { holdForPregnancy: true, addedLoad: 'plan' })
check('1k. from 28 weeks pregnant: no step up, said', preg?.kind === 'hold' && /28 weeks/.test(preg.note), preg)
check('1l. no session: nothing', step(null) === null)

console.log('\n2. What opens added load')
const open = (o: Record<string, unknown>) => addedLoadSourceFor({ acceptsAddedLoad: true, beginner: false, pregnant: false, planLoadsIt: false, kit: [], ...o } as never)
check('2a. nothing to hang: no offer (no kit is assumed)', open({}) === null)
check('2b. a beginner: no offer, kit or not', open({ beginner: true, kit: ['dumbbells'] }) === null)
check('2c. pregnant: no offer', open({ pregnant: true, kit: ['dumbbells'] }) === null)
check('2d. a lift that does not take added load (push-ups): no offer', open({ acceptsAddedLoad: false, kit: ['dumbbells'] }) === null)
check('2e. the plan already loads it: open (a belt), and a thing he owns is named first', open({ planLoadsIt: true }) === 'plan' && open({ planLoadsIt: true, kit: ['dumbbells'] }) === 'dumbbells')
check('2f. a kettlebell or a weighted bag counts', open({ kit: ['kettlebell'] }) === 'kettlebell' && open({ kit: ['weighted_bag'] }) === 'weighted_bag')
check('2g. the effort answer speaks of a harder version, never a weight', /harder version/.test(bodyweightEffortLine('easy')) && !/weight/i.test(bodyweightEffortLine('easy') + bodyweightEffortLine('right') + bodyweightEffortLine('hard')))

console.log('\n3. The next set')
const nudge = (logged: { set_number: number; reps_completed: number }[], setNumber = 2, over: Record<string, unknown> = {}) =>
  bodyweightSetNudge({ setNumber, logged, repHigh: 10, enabled: true, addedLoad: null, ...over } as never)
check('3a. 13 on set 1 of 8-10: set 2 says lower for 3 seconds', /^13 reps on set 1, well past 10: on this set, lower for 3 seconds/.test(nudge([{ set_number: 1, reps_completed: 13 }]) ?? ''))
check('3b. 12 (only 2 over): nothing', nudge([{ set_number: 1, reps_completed: 12 }]) === null)
check('3c. only the set just above: set 3 with set 2 not done says nothing', nudge([{ set_number: 1, reps_completed: 15 }], 3) === null)
check('3d. an impossible count (31) says nothing', nudge([{ set_number: 1, reps_completed: 31 }]) === null)
check('3e. off (testing week, a first session back, a held day): nothing', nudge([{ set_number: 1, reps_completed: 15 }], 2, { enabled: false }) === null)
check('3f. with kit, the line offers the added weight first', /add 2\.5 kg/.test(nudge([{ set_number: 1, reps_completed: 14 }], 2, { addedLoad: 'kettlebell' }) ?? ''))

console.log('\n4. Today\'s card, driven')
const { todaysCardWeights, liveRowExercise, isBodyweightRepLift } = await import('../src/lib/todays-card-weights')
const { NO_LAYOFF, layoffStatus } = await import('../src/lib/layoff')
const TODAY = '2026-12-04'
const daysBefore = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const chin = { name: 'Chin-Ups', sets: 3, reps: '8-10', rest: '120s', tier: 'tier_1_primary' }
const push = { name: 'Push-Ups', sets: 3, reps: '10-15', rest: '60s', tier: 'tier_2_secondary' }
const workout = { day: 'Thursday', focus: 'Upper Pull & Core', exercises: [chin, push] }
type Row = { set_number: number; reps_completed: number; weight_kg: number; is_bodyweight: boolean; date: string; rpe?: number | null; added_load_kg?: number | null }
const sess = (daysAgo: number, reps: number[], extra: Partial<Row> = {}): Row[] => reps.map((r, i) => ({ set_number: i + 1, reps_completed: r, weight_kg: 0, is_bodyweight: true, date: daysBefore(daysAgo), ...extra }))
// The fake answers by DATE: the latest session strictly before the date asked, as the real store does.
const reads = (byId: Record<string, Row[][]>) => ({
  recommendation: async () => null,
  lastSessionSets: async (_p: string, id: string, before: string) => {
    const sessions = (byId[id] ?? []).filter(x => x[0].date < before).sort((a, b) => b[0].date.localeCompare(a[0].date))
    return (sessions[0] ?? []) as never
  },
})
const male = { id: 'p1', weight_kg: 80, gender: 'male', age: 35, training_experience: 'intermediate', equipment_access: 'full_gym' }
const card = (byId: Record<string, Row[][]>, over: Record<string, unknown> = {}) => todaysCardWeights({
  profileId: 'p1', today: TODAY, liveWeek: 3, workout, liveWeekPlan: [], mesocycle: [], planCreatedAt: '2026-11-13',
  currentWeek: { week_number: 3, is_deload: false }, profile: male, layoff: NO_LAYOFF, ...over,
} as never, reads(byId) as never)

check('4a. a chin-up and a push-up are bodyweight rep lifts; a plank (timed), a band curl, the assisted pull-up and a loaded lift are not',
  isBodyweightRepLift(chin as never) && isBodyweightRepLift(push as never)
  && !isBodyweightRepLift({ name: 'Plank', sets: 3, reps: '30-45s' } as never)
  && !isBodyweightRepLift({ name: 'Band Curl', sets: 3, reps: '12-15' } as never)
  && !isBodyweightRepLift({ name: 'Pull-Ups (Assisted)', sets: 3, reps: '8-10', suggested_assistance_kg: 20 } as never)
  && !isBodyweightRepLift({ name: 'Barbell Bench Press', sets: 3, reps: '6-8', suggested_load_kg: 60 } as never))
const top = await card({ 'chin-ups': [sess(3, [10, 10, 10])] })
check('4b. his week 3: 10 on every set of 8-10 last time, a full gym: the card OFFERS +2.5 kg and names the lowering',
  top.notes['Chin-Ups']?.bodyweight?.kind === 'add_load' && top.notes['Chin-Ups']?.bodyweight?.offerKg === 2.5 && /^Hit 10 on every set last time: try \+2\.5 kg/.test(top.notes['Chin-Ups']?.note ?? ''), top.notes)
check('4c. ...and applies NOTHING: no added weight on the card until he taps', top.added['Chin-Ups'] == null && top.loads['Chin-Ups'] == null, top)
const two = await card({ 'chin-ups': [sess(3, [10, 10, 9])] })
check('4d. the top on 2 of 3: chase, not moved on', two.notes['Chin-Ups']?.bodyweight?.kind === 'chase', two.notes)
const low = await card({ 'chin-ups': [sess(3, [7, 6, 9])] })
check('4e. below the bottom on 2 sets: hold, said', low.notes['Chin-Ups']?.bodyweight?.kind === 'hold' && /under 8/.test(low.notes['Chin-Ups']?.note ?? ''), low.notes)
const home = await card({ 'push-ups': [sess(3, [15, 15, 15]), sess(6, [15, 15, 15])] })
check('4f. push-ups at the top twice running (no added load for push-ups): one more rep', home.notes['Push-Ups']?.bodyweight?.kind === 'add_rep' && /aim for 16/.test(home.notes['Push-Ups']?.note ?? ''), home.notes)
const once = await card({ 'push-ups': [sess(3, [15, 15, 15]), sess(6, [12, 12, 12])] })
check('4g. ...the first time at the top: the lowering first (the session before is read by its date)', once.notes['Push-Ups']?.bodyweight?.kind === 'slow_lowering', once.notes)
const bw = { ...male, equipment_access: 'bodyweight' }
const noKit = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { profile: bw })
check('4h. bodyweight kit, nothing ticked: no added-load offer, the lowering instead', noKit.notes['Chin-Ups']?.bodyweight?.kind === 'slow_lowering', noKit.notes)
const beginner = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { profile: { ...male, training_experience: 'beginner' } })
check('4i. a beginner: no added-load offer', beginner.notes['Chin-Ups']?.bodyweight?.kind === 'slow_lowering', beginner.notes)
const deload = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { currentWeek: { week_number: 4, is_deload: true } })
const testing = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { currentWeek: { week_number: 2, isCalibrationWeek: true } })
const back = await card({ 'chin-ups': [sess(40, [10, 10, 10])] }, { layoff: layoffStatus(daysBefore(40), TODAY) })
check('4j. a deload, the testing week and the first session back say nothing', !deload.notes['Chin-Ups'] && !testing.notes['Chin-Ups'] && !back.notes['Chin-Ups'], { deload, testing, back })
const belt = await card({ 'chin-ups': [sess(3, [10, 10, 10], { added_load_kg: 2.5 })] })
check('4k. last session carried a belt: the belt\'s own double progression takes over (+5 kg on the row)', belt.added['Chin-Ups'] === 5 && !belt.notes['Chin-Ups']?.bodyweight, belt)
const easyCard = await card({ 'chin-ups': [sess(3, [9, 9, 9]).map((r, i) => i === 2 ? { ...r, rpe: 5 } : r)] })
check('4l. "Too easy" tapped (kept on the last set) moves it on', easyCard.notes['Chin-Ups']?.bodyweight?.kind === 'add_load' && /^Too easy last time/.test(easyCard.notes['Chin-Ups']?.note ?? ''), easyCard.notes)
const pregnant = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { profile: { ...male, gender: 'female', health_conditions: ['pregnancy'], due_date: '2027-01-10' } })
check('4m. from 28 weeks pregnant: hold, no offer', pregnant.notes['Chin-Ups']?.bodyweight?.kind === 'hold', pregnant.notes)
const week1 = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { liveWeek: 1 })
check('4n. plan week 1 reads nothing (the card\'s standing rule)', Object.keys(week1.notes).length === 0, week1)

console.log('\n5. The row carries a taken offer')
const row = (ex: object, added: Record<string, number>) => liveRowExercise(ex as never, { progressedLoads: {}, progressedAddedLoads: added, layoff: NO_LAYOFF }).rowEx
check('5a. a taken offer on chin-ups: the row carries +2.5 kg', row(chin, { 'Chin-Ups': 2.5 }).suggested_added_load_kg === 2.5)
check('5b. never on push-ups (it does not take added weight)', row(push, { 'Push-Ups': 2.5 }).suggested_added_load_kg == null)

console.log('\n6. The coach is told the same line')
const { liveLoadFactsFromCard, buildCoachLiftDoses } = await import('../src/lib/coach-load-source')
const live = liveLoadFactsFromCard(top, false)
const doses = buildCoachLiftDoses({ days: [workout as never, { day: 'Monday', exercises: [chin] } as never], todayDayName: 'Thursday', calibrationWeek: false, live })
const chinDose = doses.find(d => d.name === 'Chin-Ups')
check('6a. today\'s chin-up reaches the coach with the card\'s own line', chinDose?.source === 'bodyweight' && chinDose.day === 'Thursday' && (chinDose.source_words ?? '').includes(top.notes['Chin-Ups']!.note), doses)
const otherDay = buildCoachLiftDoses({ days: [{ day: 'Monday', exercises: [chin] } as never], todayDayName: 'Thursday', calibrationWeek: false, live })
check('6b. another day\'s bodyweight lift is not given today\'s line', otherDay.length === 0, otherDay)

console.log('\n7. A week the saved plan does not hold')
const { liveWeekPlanOf, baseWeekLine } = await import('../src/lib/plan-week')
const base = [{ day: 'Monday', exercises: [] }] as never
const meso = [{ week_number: 1, days: [{ day: 'Monday', exercises: [chin] }] }, { week_number: 2, days: [{ day: 'Monday', exercises: [push] }] }] as never
const warn = console.warn; let warned = ''; console.warn = (m: string) => { warned = m }
const found = liveWeekPlanOf(meso, 2, base)
const gone = liveWeekPlanOf(meso, 3, base)
console.warn = warn
check('7a. a week it holds: its own days, nothing said', !found.missing && (found.days as { exercises: { name: string }[] }[])[0].exercises[0].name === 'Push-Ups')
check('7b. a week it does not: the base plan, and SAID (a flag and a console line naming the week)', gone.missing && gone.days === base && /week 3 is not in the saved plan/.test(warned), { gone, warned })
check('7c. no saved plan at all is not a missing week', !liveWeekPlanOf(null, 3, base).missing && !liveWeekPlanOf([], 3, base).missing)
check('7d. the card\'s line says the reps do not step up', /Week 3 isn't in your saved plan/.test(baseWeekLine(3)) && /reps don't step up/.test(baseWeekLine(3)))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
