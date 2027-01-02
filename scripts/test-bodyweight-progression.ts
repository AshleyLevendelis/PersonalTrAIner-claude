// ---------------------------------------------------------------------------
// A BODYWEIGHT LIFT MOVES ON WHEN HE DOES (4 Dec 2026, his report: "This is week 3 and prescribed pull ups haven't
// gone up at all. Is that correct?"). docs/plans/bodyweight-double-progression.md. Revised the same day on the lead's
// review: every belt route goes through the plan's own gates, "Too hard" governs the belt, no slower lowering.
//
// Held here, each on a fixture where the rule BINDS:
//   1. THE RULE (bodyweight-progression.ts): the top on every PRESCRIBED set, the rep target without added weight
//      (beat the lowest set by one, up to 20), the belt's own steps as offers, "Too hard" once and twice.
//   2. What opens added load: the plan's gates (addedLoadAllowance) and the card's (bodyweightAllowanceOf): a deload,
//      the testing week, a phase that does not load it, more than 10 reps, a novice, pregnant, a step-up for a flagged
//      knee, the kit's own ceiling, and a hang phrase that fits the movement.
//   3. The next-set line: only with added weight open; nothing ever slows a lift.
//   4. TODAY'S CARD, DRIVEN: todaysCardWeights runs for real with its reads swapped for a fake that answers by DATE.
//   5. The row carries a taken offer only on a lift that takes added weight; the Log set label says "+15 kg".
//   6. The coach is told the card's own line, today only, and never "never by the week".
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

const { bodyweightNextStep } = await import('../src/lib/bodyweight-next-step')
const { bodyweightSetNudge, addedLoadSourceFor, bodyweightEffortLine, hangPhrase, BODYWEIGHT_ADDED_OFFER_KG, BODYWEIGHT_REP_CEILING } = await import('../src/lib/bodyweight-progression')

console.log('1. The rule, where it binds')
type L = 'easy' | 'right' | 'hard' | null
const s = (reps: number[], effort: L = null, addedKg: number | null = null) => ({ sets: reps.map(r => ({ reps: r, addedKg })), effort })
const OPEN = { maxKg: 25, phrase: 'a dip belt or a weighted vest' }
const step = (last: ReturnType<typeof s> | null, over: Record<string, unknown> = {}) =>
  bodyweightNextStep({ last, before: null, prescribedSets: 3, repLow: 8, repHigh: 10, allowance: null, ...over } as never)

const allTop = step(s([10, 10, 10]))
check('1a. every set at 10 of 8-10, no added weight open: beat the lowest set by one, 11 on every set', allTop?.kind === 'add_rep' && allTop.targetReps === 11 && /beat your lowest set by one, 11 on every set/.test(allTop.note), allTop)
check('1b. ...and nothing anywhere asks for a slower lowering or a tempo', !/second|lower for|tempo/i.test(JSON.stringify([allTop, step(s([10, 10, 10]), { allowance: OPEN }), step(s([10, 10, 10], null, 5), { allowance: OPEN })])))
const climbing = step(s([12, 11, 13]))
check('1c. it climbs from his LOWEST set (11 -> 12), never back to the range top', climbing?.kind === 'add_rep' && climbing.targetReps === 12, climbing)
// The ceiling is for a lift whose resistance can be raised (the caller passes it); bodyweight alone climbs on.
const ceiling = bodyweightNextStep({ last: s([14, 15, 15]), prescribedSets: 3, repLow: 12, repHigh: 15, allowance: null, repCeiling: BODYWEIGHT_REP_CEILING })
const atCeiling = bodyweightNextStep({ last: s([15, 15, 15]), prescribedSets: 3, repLow: 12, repHigh: 15, allowance: null, repCeiling: BODYWEIGHT_REP_CEILING })
check(`1d. a lift that takes added weight stops at ${BODYWEIGHT_REP_CEILING}: 14 -> 15, and 15 on every set holds there, said plainly`, BODYWEIGHT_REP_CEILING === 15 && ceiling?.kind === 'chase' && atCeiling?.kind === 'hold' && /15 on every set is the most reps this lift is taken to/.test(atCeiling.note) && !/as far as reps go/.test(atCeiling.note), { ceiling, atCeiling })
const noCeiling = bodyweightNextStep({ last: s([20, 20, 20]), prescribedSets: 3, repLow: 15, repHigh: 20, allowance: null })
check('1d2. bodyweight alone (no ceiling passed, a push-up): 20 on every set climbs to 21', noCeiling?.kind === 'add_rep' && noCeiling.targetReps === 21, noCeiling)
const twoLogged = step(s([10, 10]))
check('1e. the top on the 2 sets he logged of 3 prescribed is not "every set": chase', twoLogged?.kind === 'chase', twoLogged)
const twoOfThree = step(s([10, 10, 9]))
check('1f. the top on 2 of 3: chase, beat one of last time\'s numbers', twoOfThree?.kind === 'chase' && /10, 10, 9/.test(twoOfThree.note), twoOfThree)
const below = step(s([7, 7, 9]))
check('1g. two sets under the bottom: hold, and the line says why', below?.kind === 'hold' && /2 of 3 sets came in under 8/.test(below.note), below)
const easy = step(s([9, 9, 9], 'easy'), { allowance: OPEN })
check('1h. "Too easy" moves it on even under the top: the offer, total +2.5 kg from nothing', easy?.kind === 'add_load' && easy.offerKg === 2.5 && easy.fromKg === 0 && /^Too easy last time/.test(easy.note), easy)
const hard = step(s([10, 10, 10], 'hard'))
check('1i. "Too hard" holds even at the top', hard?.kind === 'hold' && /Too hard/.test(hard.note), hard)
const preg = step(s([10, 10, 10]))
check('1j. from 28 weeks pregnant: no step up, said', step(s([10, 10, 10]), { holdForPregnancy: true })?.kind === 'hold' && preg?.kind === 'add_rep')
check('1k. no session: nothing', step(null) === null)
const aboveTop = step(s([13, 12, 10]))
check('1k2. at the top, the target is never under the range top + 1 (lowest 10 -> 11)', aboveTop?.kind === 'add_rep' && aboveTop.targetReps === 11, aboveTop)
const oneUnder = step(s([6, 9, 9], 'easy'))
check('1k3. "Too easy" under the top: the target is never under the range bottom (lowest 6 -> 8, not 7)', oneUnder?.kind === 'add_rep' && oneUnder.targetReps === 8, oneUnder)
const extraTired = step(s([12, 12, 12, 5]))
check('1k4. a tired extra set past the plan does not set "lowest": 12, 12, 12 then 5 aims for 13', extraTired?.kind === 'add_rep' && extraTired.targetReps === 13, extraTired)
const topOpen = step(s([10, 10, 10]), { allowance: OPEN })
check('1l. at the top with added weight open: +2.5 kg OFFERED, the hang phrase named, one more rep the other choice', topOpen?.kind === 'add_load' && topOpen.offerKg === BODYWEIGHT_ADDED_OFFER_KG && BODYWEIGHT_ADDED_OFFER_KG === 2.5
  && topOpen.rowAddedKg == null && /^Hit 10 on every set last time: try \+2\.5 kg on a dip belt or a weighted vest, or aim for one more rep/.test(topOpen.note), topOpen)

const lastShort = s([10, 10, 9])
check('1l2. the last set a rep short earns the added weight too, said as it was; held to one step at a time, or with no weight to add, it does not', step(lastShort, { allowance: OPEN, strict: false })?.kind === 'add_load' && /^10 on all but the last set last time: try/.test(step(lastShort, { allowance: OPEN, strict: false })!.note)
  && step(lastShort, { allowance: OPEN })?.kind === 'chase' && step(lastShort, { strict: false })?.kind === 'chase', [step(lastShort, { allowance: OPEN, strict: false }), step(lastShort, { strict: false })])

console.log('\n   The belt')
const beltTop = step(s([10, 10, 10], null, 15), { allowance: OPEN })
check('1m. +15 kg at the top on every set: +17.5 OFFERED, the row keeps +15 until he taps (later steps are offers too)', beltTop?.kind === 'add_load' && beltTop.offerKg === 17.5 && beltTop.fromKg === 15 && beltTop.rowAddedKg === 15, beltTop)
const beltCapped = step(s([10, 10, 10], null, 15), { allowance: { ...OPEN, maxKg: 15 } })
check('1n. ...at its ceiling (0.35 of body weight or his heaviest implement): held at +15, no offer', beltCapped?.kind === 'hold' && beltCapped.rowAddedKg === 15 && beltCapped.offerKg == null, beltCapped)
const beltOver = step(s([10, 10, 10], null, 20), { allowance: { ...OPEN, maxKg: 15 } })
check('1o. a belt over today\'s ceiling is brought down to it, and said', beltOver?.rowAddedKg === 15 && /the most for this lift/.test(beltOver.note), beltOver)
const beltHard = step(s([10, 10, 10], 'hard', 15), { allowance: OPEN })
check('1p. "Too hard" on a belt at the top: HOLDS at +15 (no step up), and says twice comes down', beltHard?.kind === 'hold' && beltHard.rowAddedKg === 15 && beltHard.offerKg == null && /Twice running and it comes down/.test(beltHard.note), beltHard)
const beltHard2 = step(s([10, 10, 10], 'hard', 15), { allowance: OPEN, before: s([9, 9, 9], 'hard', 15) })
check('1q. "Too hard" twice running on a belt: down a step, +12.5', beltHard2?.kind === 'down' && beltHard2.rowAddedKg === 12.5, beltHard2)
const beltHard2Low = step(s([8, 8, 8], 'hard', 2.5), { allowance: OPEN, before: s([8, 8, 8], 'hard', 2.5) })
check('1r. ...from +2.5: down to bodyweight, no belt on the row', beltHard2Low?.kind === 'down' && beltHard2Low.rowAddedKg == null && /bodyweight today/.test(beltHard2Low.note), beltHard2Low)
const beltEasy = step(s([8, 8, 8], 'easy', 15), { allowance: OPEN })
check('1s. "Too easy" on a belt moves it on (offer +17.5) even under the top', beltEasy?.kind === 'add_load' && beltEasy.offerKg === 17.5, beltEasy)
const beltMixed = step({ sets: [{ reps: 10, addedKg: 15 }, { reps: 10, addedKg: 15 }, { reps: 10, addedKg: null }], effort: null }, { allowance: OPEN })
check('1t. a set done without the belt is not at the top: holding at +15', beltMixed?.kind === 'chase' && beltMixed.rowAddedKg === 15, beltMixed)
const beltShut = step(s([10, 10, 10], null, 15), { allowance: null })
check('1u. a belt last time and today shut (deload-like week, over 10 reps, pregnant): bodyweight today, said, no belt on the row', beltShut?.kind === 'hold' && beltShut.rowAddedKg == null && /Bodyweight today/.test(beltShut.note), beltShut)

// F9 (the simulator on main): a failed session, "1, 0, 0" with "Too easy", had stepped up to "2 on every set today".
const failedEasy = bodyweightNextStep({ last: s([1, 0, 0], 'easy'), prescribedSets: 3, repLow: 3, repHigh: 5, allowance: null })
check('1aa. F9: "1, 0, 0" of 3-5 marked Too easy: HOLDS (a set at 0 is a set under the range), never a step up', failedEasy?.kind === 'hold' && /3 of 3 sets came in under 3/.test(failedEasy.note), failedEasy)
const oneOfThree = bodyweightNextStep({ last: s([5], 'easy'), prescribedSets: 3, repLow: 3, repHigh: 5, allowance: OPEN })
check('1ab. ...and one set logged of 3 prescribed, Too easy: the two not done count as under, it holds', oneOfThree?.kind === 'hold', oneOfThree)
const beltFailed = step(s([10, 0, 0], 'easy', 5), { allowance: OPEN })
// RE-ANCHORED 22 Dec 2026 (the lead's E1: far short of the range is always a step down, a belt's as a bar's): it had held at +5.
check('1ac. ...and on a belt: down a step, no offer', beltFailed?.kind === 'down' && beltFailed.rowAddedKg === 2.5 && beltFailed.offerKg == null, beltFailed)
for (const effort of [null, 'right', 'easy', 'hard'] as const) {
  const singles = step(s([1, 1, 1], effort, 12.5), { allowance: OPEN })
  check(`1ad. three single reps at +12.5 of an 8-10, ${effort ?? 'no answer'}: +10 next time, and the line says why`, singles?.kind === 'down' && singles.rowAddedKg === 10 && /^Well short of 8 reps last time: down to \+10 kg/.test(singles.note), singles)
}
const beltNear = step(s([7, 7, 6], null, 12.5), { allowance: OPEN }), beltFade = step(s([9, 8, 4], null, 12.5), { allowance: OPEN }), beltLight = step(s([2, 2, 2], null, 2.5), { allowance: OPEN })
check('1ae. a rep or two short, or one last set that fell away: +12.5 again', beltNear?.rowAddedKg === 12.5 && beltFade?.rowAddedKg === 12.5, { beltNear, beltFade })
check('1af. from +2.5: bodyweight, no belt on the row', beltLight?.kind === 'down' && beltLight.rowAddedKg == null && /bodyweight today/.test(beltLight.note), beltLight)

console.log('\n   The plan\'s own belt and a belt carried over')
const planNoHistory = step(s([10, 10, 10]), { allowance: OPEN, planAddedKg: 10 })
check('1v. the plan prints +10 and he has no belt history: every set at the top earns the smallest plate, not the +10', planNoHistory?.rowAddedKg === 2.5, planNoHistory)
const planShort = step(s([9, 8, 7]), { allowance: OPEN, planAddedKg: 10 })
check('1v2. ...and short of the top, none of it', planShort?.rowAddedKg === 0, planShort)
const planBelt = step(s([10, 10, 10], null, 7.5), { allowance: OPEN, planAddedKg: 12.5 })
check('1w. the plan prints +12.5, he did +7.5 at the top: OFFERED the plan\'s +12.5 (never applied), the row keeps +7.5', planBelt?.kind === 'add_load' && planBelt.offerKg === 12.5 && planBelt.rowAddedKg === 7.5, planBelt)
const planHard = step(s([10, 10, 10], 'hard', 7.5), { allowance: OPEN, planAddedKg: 10 })
check('1x. ...and "Too hard" holds at +7.5 there too (one rule for a belt, wherever it was printed)', planHard?.kind === 'hold' && planHard.rowAddedKg === 7.5, planHard)
const planCapped = step(s([10, 10, 10], null, 15), { allowance: { ...OPEN, maxKg: 15 }, planAddedKg: 20 })
check('1y. ...and the cap holds the plan\'s figure too: +20 printed, 15 the most, held at 15, no offer', planCapped?.kind === 'hold' && planCapped.rowAddedKg === 15 && planCapped.offerKg == null, planCapped)
const carried = step(null, { allowance: OPEN, carriedBeltKg: 12.5 })
check('1z. a new block or after a deload, no session in it yet: the belt he earned is carried (+12.5)', carried?.kind === 'hold' && carried.rowAddedKg === 12.5 && /from before/.test(carried.note), carried)
check('1z2. ...under today\'s cap (30 earned, 25 the most: 25), and never where added weight is shut', step(null, { allowance: OPEN, carriedBeltKg: 30 })?.rowAddedKg === 25 && step(null, { allowance: null, carriedBeltKg: 12.5 }) === null)

console.log('\n2. What opens added load')
const open = (o: Record<string, unknown>) => addedLoadSourceFor({ acceptsAddedLoad: true, beginner: false, pregnant: false, planLoadsIt: false, kit: [], ...o } as never)
check('2a. nothing to hang: no source (no kit is assumed)', open({}) === null)
check('2b. a beginner or pregnant: no source, kit or not', open({ beginner: true, kit: ['dumbbells'] }) === null && open({ pregnant: true, kit: ['dumbbells'] }) === null)
check('2c. the plan already loads it: open, and a thing he owns is named first', open({ planLoadsIt: true }) === 'plan' && open({ planLoadsIt: true, kit: ['dumbbells'] }) === 'dumbbells')
const { getExerciseEntry } = await import('../src/lib/exercise-db')
const ent = (n: string) => getExerciseEntry(n)!
check('2d. the hang phrase fits the movement: a belt or vest on a pull-up and a dip (a kettlebell between the feet, no belt assumed), a dumbbell held on a step-up',
  /dip belt/.test(hangPhrase(ent('Chin-Ups'), 'plan') ?? '') && /kettlebell held between your feet/.test(hangPhrase(ent('Tricep Dips'), 'kettlebell') ?? '') && !/dip belt/.test(hangPhrase(ent('Chin-Ups'), 'kettlebell') ?? '')
  && /held at your side/.test(hangPhrase(ent('Low Box Step-Up'), 'dumbbells') ?? '') && !/between your feet/.test(hangPhrase(ent('Low Box Step-Up'), 'dumbbells') ?? ''))
check('2e. ...and no phrase (so no offer) where nothing he has fits: a push-up with only dumbbells', hangPhrase({ name: 'Push-Ups', movement_pattern: 'horizontal_push' }, 'dumbbells') === null)
check('2f. the effort words say what will happen: one more rep without a belt, 2.5 kg more with one open, a belt comes down when twice too hard',
  /one more rep/.test(bodyweightEffortLine('easy', { belted: false, offerOpen: false })) && /2\.5 kg more/.test(bodyweightEffortLine('easy', { belted: false, offerOpen: true }))
  && /comes down a step/.test(bodyweightEffortLine('hard', { belted: true, offerOpen: true })) && !/comes down/.test(bodyweightEffortLine('hard', { belted: false, offerOpen: false })))

const { bodyweightAllowanceOf } = await import('../src/lib/todays-card-weights')
const { NO_LAYOFF, layoffStatus } = await import('../src/lib/layoff')
const male = { id: 'p1', weight_kg: 80, gender: 'male', age: 35, training_experience: 'intermediate', equipment_access: 'full_gym', injuries: [] as string[] }
const HYP = { week_number: 3, is_deload: false, phase_label: 'Hypertrophy' }
const chin = { name: 'Chin-Ups', sets: 3, reps: '8-10', rest: '120s', tier: 'tier_1_primary' }
const allow = (ex: object, over: { profile?: object; week?: object } = {}) =>
  bodyweightAllowanceOf(ex as never, { profile: (over.profile ?? male) as never, mesocycle: [], currentWeek: (over.week ?? HYP) as never, layoff: NO_LAYOFF })
const open8 = allow(chin)
check('2g. an intermediate\'s chin-ups at 8-10 in a muscle-building block, a full gym: open, at most 0.35 x 80 = 28, 27.5 in whole steps', open8?.maxKg === 27.5 && /dip belt/.test(open8.phrase), open8)
check('2h. a DELOAD week: shut', allow(chin, { week: { ...HYP, is_deload: true } }) === null)
check('2i. the TESTING week: shut', allow(chin, { week: { ...HYP, isCalibrationWeek: true } }) === null)
check('2j. an ADAPTATION block (a phase the plan never belts): shut', allow(chin, { week: { ...HYP, phase_label: 'Anatomical Adaptation' } }) === null)
check('2k. 12-15 reps (past the belt\'s 10): shut', allow({ ...chin, reps: '12-15' }) === null)
check('2l. a NOVICE: shut (the plan belts past novice only)', allow(chin, { profile: { ...male, training_experience: 'novice' } }) === null)
check('2m. pregnant: shut', allow(chin, { profile: { ...male, gender: 'female', health_conditions: ['pregnancy'] } }) === null)
check('2n. the first session back after a break: shut', bodyweightAllowanceOf(chin as never, { profile: male as never, mesocycle: [], currentWeek: HYP as never, layoff: layoffStatus('2026-10-20', '2026-12-04') }) === null)
const stepUp = { name: 'Low Box Step-Up', sets: 3, reps: '8-10', rest: '60s' }
check('2o. a step-up with a flagged KNEE in its first block: shut', allow(stepUp, { profile: { ...male, injuries: ['knees'] } }) === null && allow(stepUp) != null, { knee: allow(stepUp, { profile: { ...male, injuries: ['knees'] } }), none: allow(stepUp) })
check('2o2. ...and from the second block it may carry dumbbells', allow(stepUp, { profile: { ...male, injuries: ['knees'] }, week: { ...HYP, block_number: 2 } }) != null)
const { addedLoadAllowance } = await import('../src/lib/load-prescription')
check('2m2. pregnant: the PLAN\'s belt gate is shut too (one gate for the generator and the card)', addedLoadAllowance(ent('Chin-Ups'), { ...male, gender: 'female', health_conditions: ['pregnancy'] } as never, { repRangeLabel: '8-10', phase: 'hypertrophy', isDeload: false }) === null
  && addedLoadAllowance(ent('Chin-Ups'), { ...male, gender: 'female' } as never, { repRangeLabel: '8-10', phase: 'hypertrophy', isDeload: false }) != null)
const tenKg = allow(chin, { profile: { ...male, equipment_access: 'home_gym', max_dumbbell_kg: 10 } })
check('2p. his heaviest dumbbell bounds it: 10 kg stated, at most 10', tenKg?.maxKg === 10, tenKg)

console.log('\n3. The next set')
const nudge = (logged: { set_number: number; reps_completed: number }[], setNumber = 2, over: Record<string, unknown> = {}) =>
  bodyweightSetNudge({ setNumber, logged, repHigh: 10, enabled: true, allowance: OPEN, ...over } as never)
check('3a. 13 on set 1 of 8-10 with added weight open: set 2 offers 2.5 kg, the movement\'s own way', /^13 reps on set 1, well past 10: on this set, add 2\.5 kg \(a dip belt or a weighted vest\)/.test(nudge([{ set_number: 1, reps_completed: 13 }]) ?? ''))
check('3b. 12 (only 2 over): nothing', nudge([{ set_number: 1, reps_completed: 12 }]) === null)
check('3c. only the set just above: set 3 with set 2 not done says nothing', nudge([{ set_number: 1, reps_completed: 15 }], 3) === null)
check('3d. an impossible count (31) says nothing', nudge([{ set_number: 1, reps_completed: 31 }]) === null)
check('3e. off (testing week, a first session back, a held day): nothing', nudge([{ set_number: 1, reps_completed: 15 }], 2, { enabled: false }) === null)
check('3f. with NO added weight open: nothing at all (nothing slows a lift the plan does not)', nudge([{ set_number: 1, reps_completed: 15 }], 2, { allowance: null }) === null)
const { bodyweightOfferOpen } = await import('../src/lib/bodyweight-progression')
check('3g. a row already at the cap (+25 of 25): no next-set line, and the effort words do not promise more', nudge([{ set_number: 1, reps_completed: 15 }], 2, { currentAddedKg: 25 }) === null
  && /add 2\.5 kg/.test(nudge([{ set_number: 1, reps_completed: 15 }], 2, { currentAddedKg: 22.5 }) ?? '') && !bodyweightOfferOpen(OPEN, 25) && bodyweightOfferOpen(OPEN, 22.5))

console.log('\n4. Today\'s card, driven')
const { todaysCardWeights, liveRowExercise, isBodyweightRepLift } = await import('../src/lib/todays-card-weights')
const TODAY = '2026-12-04'
const daysBefore = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
const push = { name: 'Push-Ups', sets: 3, reps: '10-15', rest: '60s', tier: 'tier_2_secondary' }
const workout = { day: 'Friday', focus: 'Upper Pull & Core', exercises: [chin, push] }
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
const card = (byId: Record<string, Row[][]>, over: Record<string, unknown> = {}) => todaysCardWeights({
  profileId: 'p1', today: TODAY, liveWeek: 3, workout, liveWeekPlan: [], mesocycle: [], planCreatedAt: '2026-11-13',
  currentWeek: HYP, profile: male, layoff: NO_LAYOFF, ...over,
} as never, reads(byId) as never)

check('4a. a chin-up and a push-up are bodyweight rep lifts; a plank (timed), a band curl, the assisted pull-up and a loaded lift are not',
  isBodyweightRepLift(chin as never) && isBodyweightRepLift(push as never)
  && !isBodyweightRepLift({ name: 'Plank', sets: 3, reps: '30-45s' } as never)
  && !isBodyweightRepLift({ name: 'Band Curl', sets: 3, reps: '12-15' } as never)
  && !isBodyweightRepLift({ name: 'Pull-Ups (Assisted)', sets: 3, reps: '8-10', suggested_assistance_kg: 20 } as never)
  && !isBodyweightRepLift({ name: 'Barbell Bench Press', sets: 3, reps: '6-8', suggested_load_kg: 60 } as never))
const top = await card({ 'chin-ups': [sess(3, [10, 10, 10])] })
check('4b. his week 3: 10 on every set of 8-10, a full gym, a loading block: +2.5 kg OFFERED', top.notes['Chin-Ups']?.bodyweight?.kind === 'add_load' && top.notes['Chin-Ups']?.bodyweight?.offerKg === 2.5 && /^Hit 10 on every set last time: try \+2\.5 kg/.test(top.notes['Chin-Ups']?.note ?? ''), top.notes)
check('4c. ...and applies NOTHING: no added weight on the card until he taps', top.added['Chin-Ups'] == null && top.loads['Chin-Ups'] == null, top)
const adapt = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { currentWeek: { ...HYP, phase_label: 'Anatomical Adaptation' } })
check('4d. the same session in an adaptation block: no offer, one more rep', adapt.notes['Chin-Ups']?.bodyweight?.kind === 'add_rep' && /11 on every set/.test(adapt.notes['Chin-Ups']?.note ?? ''), adapt.notes)
const novice = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { profile: { ...male, training_experience: 'novice' } })
check('4e. a novice: no offer, one more rep', novice.notes['Chin-Ups']?.bodyweight?.kind === 'add_rep', novice.notes)
const home = await card({ 'push-ups': [sess(3, [12, 12, 12])] }, { workout: { ...workout, exercises: [chin, { ...push, reps: '8-12' }] } })
check('4f. push-ups at the top (they take no added weight): one more rep, 13', home.notes['Push-Ups']?.bodyweight?.kind === 'add_rep' && /13 on every set/.test(home.notes['Push-Ups']?.note ?? ''), home.notes)
// THE CHASE STOPS AT 20 (11 Dec 2026, Builder B4): push-ups take no added weight, so they had no ceiling, and with a tick
// logging the top and the row widening to the target, a ticker climbed a rep every session (sim:users B2).
const push20 = await card({ 'push-ups': [sess(3, [20, 20, 20])] }, { workout: { ...workout, exercises: [chin, { ...push, reps: '15-20' }] } })
check('4f2. push-ups at 20 on every set: held at 20, never chased to 21', push20.notes['Push-Ups']?.bodyweight?.kind === 'hold' && /20 on every set is the most/.test(push20.notes['Push-Ups']?.note ?? '') && push20.notes['Push-Ups']?.repsTarget == null, push20.notes)
const push19 = await card({ 'push-ups': [sess(3, [14, 14, 14])] }, { workout: { ...workout, exercises: [chin, { ...push, reps: '10-14' }] } })
check('4f3. ...at 14 of 10-14: 15, the most (the ceiling binds one rep from the top)', push19.notes['Push-Ups']?.bodyweight?.kind === 'add_rep' && /15 on every set today/.test(push19.notes['Push-Ups']?.note ?? ''), push19.notes)
const push25 = await card({ 'push-ups': [sess(3, [25, 25, 25])] }, { workout: { ...workout, exercises: [chin, { ...push, reps: '20-25' }] } })
check('4f4. ...and a plan that prints 20-25 is not cut back to 20: 25 on every set holds at 25', push25.notes['Push-Ups']?.bodyweight?.kind === 'hold' && /25 on every set is the most/.test(push25.notes['Push-Ups']?.note ?? ''), push25.notes)
const beltDeload = await card({ 'chin-ups': [sess(3, [10, 10, 10], { added_load_kg: 15 })] }, { currentWeek: { ...HYP, week_number: 4, is_deload: true } })
check('4g. a BELT last time and today a DELOAD: no belt on the row (bodyweight, the plan\'s own sets), no step', beltDeload.added['Chin-Ups'] == null && !beltDeload.notes['Chin-Ups'], beltDeload)
const beltHigh = await card({ 'chin-ups': [sess(3, [10, 10, 10], { added_load_kg: 15 })] }, { workout: { ...workout, exercises: [{ ...chin, reps: '12-15' }] } })
check('4h. a belt last time and today 12-15 reps: no belt on the row (no history: a different range)', beltHigh.added['Chin-Ups'] == null, beltHigh)
const beltTopCard = await card({ 'chin-ups': [sess(3, [10, 10, 10], { added_load_kg: 15 })] })
check('4i. a belt at +15 at the top: the row keeps +15, +17.5 OFFERED', beltTopCard.added['Chin-Ups'] === 15 && beltTopCard.notes['Chin-Ups']?.bodyweight?.kind === 'add_load' && beltTopCard.notes['Chin-Ups']?.bodyweight?.offerKg === 17.5, beltTopCard)
const beltHardCard = await card({ 'chin-ups': [sess(3, [10, 10, 10], { added_load_kg: 15 }).map((r, i) => i === 2 ? { ...r, rpe: 9.5 } : r)] })
check('4j. a belt at the top marked "Too hard": held at +15, no offer', beltHardCard.added['Chin-Ups'] === 15 && beltHardCard.notes['Chin-Ups']?.bodyweight?.kind === 'hold', beltHardCard)
const beltNovice = await card({ 'chin-ups': [sess(3, [10, 10, 10], { added_load_kg: 15 })] }, { profile: { ...male, training_experience: 'novice' } })
check('4k. a belt in his log but a novice today: no belt on the row', beltNovice.added['Chin-Ups'] == null && beltNovice.notes['Chin-Ups']?.bodyweight?.kind === 'hold', beltNovice)
const low = await card({ 'chin-ups': [sess(3, [7, 6, 9])] })
check('4l. 7, 6 and 9 on an 8-10: today asks for 6-10, a range that holds what he did, and says what moves him on', (low.notes['Chin-Ups'] as { repsRow?: number[] })?.repsRow?.join() === '6,10' && /7, 6, 9.*up to 10/.test(low.notes['Chin-Ups']?.note ?? ''), low.notes)
const testing = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { currentWeek: { ...HYP, week_number: 2, isCalibrationWeek: true } })
const back = await card({ 'chin-ups': [sess(40, [10, 10, 10])] }, { layoff: layoffStatus(daysBefore(40), TODAY) })
check('4m. the testing week and the first session back say nothing', !testing.notes['Chin-Ups'] && !back.notes['Chin-Ups'], { testing, back })
const lastDeload = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, {
  mesocycle: [{ ...HYP, week_number: 1, days: [{ day: 'Tuesday', exercises: [chin] }] }, { week_number: 2, is_deload: true, days: [{ day: 'Tuesday', exercises: [chin] }] }, { ...HYP, week_number: 3, days: [workout] }],
  planCreatedAt: '2026-11-19', liveWeekPlan: [workout],
})
// The plan began Thursday 19 Nov, so the last session (1 Dec) is week 2 and today (4 Dec) week 3: the two are read
// from their own weeks (dates in one week would compare today's slot with itself and prove nothing).
const lastOrdinary = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, {
  mesocycle: [{ ...HYP, week_number: 1, days: [{ day: 'Tuesday', exercises: [chin] }] }, { ...HYP, week_number: 2, days: [{ day: 'Tuesday', exercises: [chin] }] }, { ...HYP, week_number: 3, days: [workout] }],
  planCreatedAt: '2026-11-19', liveWeekPlan: [workout],
})
check('4n. last session was in a DELOAD week: no history, nothing said (the same session in an ordinary week 2 is read)', !lastDeload.notes['Chin-Ups'] && lastOrdinary.notes['Chin-Ups']?.bodyweight?.kind === 'add_load', { lastDeload, lastOrdinary })
// A PREVIOUS BLOCK, with the belt still open today (8-10 in a loading block): last block's chin-ups were 10-12, so 12 on
// every set there is not "the top" of today's 8-10. Read as no history, not as an offer.
const lastRange = await card({ 'chin-ups': [sess(3, [12, 12, 12])] }, {
  currentWeek: { ...HYP, block_number: 2 },
  mesocycle: [{ ...HYP, week_number: 1, block_number: 1, days: [{ day: 'Tuesday', exercises: [chin] }] }, { ...HYP, week_number: 2, block_number: 1, days: [{ day: 'Tuesday', exercises: [{ ...chin, reps: '10-12' }] }] }, { ...HYP, week_number: 3, block_number: 2, days: [workout] }],
  planCreatedAt: '2026-11-19', liveWeekPlan: [workout],
})
// ...and the same block's week before, where the plan ramped the range up a rep (7-9 then 8-10): read against TODAY's
// range, so 9 on every set is not the top of 8-10 (the plan's own ramp is not counted twice).
const lastRamp = await card({ 'chin-ups': [sess(3, [9, 9, 9])] }, {
  currentWeek: { ...HYP, block_number: 1 },
  mesocycle: [{ ...HYP, week_number: 1, block_number: 1, days: [{ day: 'Tuesday', exercises: [chin] }] }, { ...HYP, week_number: 2, block_number: 1, days: [{ day: 'Tuesday', exercises: [{ ...chin, reps: '7-9' }] }] }, { ...HYP, week_number: 3, block_number: 1, days: [workout] }],
  planCreatedAt: '2026-11-19', liveWeekPlan: [workout],
})
// RE-ANCHORED 11 Dec 2026 (Builder B4, his Chin-Ups report via the lead: "it must never just repeat 6-8 at bodyweight"):
// a previous block's session is evidence when every set reached TODAY's top (12 on a 10-12 beats an 8-10 at bodyweight).
// One that did not reach it is still no history (test:progression-rules 7f).
check('4n2. last session in the PREVIOUS BLOCK (12s on 10-12, today 8-10): outgrown, so added weight is offered', lastRange.notes['Chin-Ups']?.bodyweight?.kind === 'add_load', lastRange)
check('4n3. last week in the SAME block, the plan having ramped 7-9 to 8-10: read against today (9, 9, 9 chases 10)', lastRamp.notes['Chin-Ups']?.bodyweight?.kind === 'chase', lastRamp.notes)
// ONE RULE FOR A BELT, WHEREVER IT WAS PRINTED (the lead's re-review of 4a53d10, MUST 1): the plan's own belt on the row
// goes through the card's rule, never a second one that applied a step on its own.
const planChin = { ...chin, suggested_added_load_kg: 10 }
const planWeeks = (w2: object = HYP) => ({ mesocycle: [{ ...HYP, week_number: 1, block_number: 1, days: [{ day: 'Tuesday', exercises: [planChin] }] }, { ...w2, week_number: 2, block_number: 1, days: [{ day: 'Tuesday', exercises: [planChin] }] }, { ...HYP, week_number: 3, block_number: 1, days: [{ ...workout, exercises: [planChin, push] }] }],
  planCreatedAt: '2026-11-19', liveWeekPlan: [{ ...workout, exercises: [planChin, push] }], workout: { ...workout, exercises: [planChin, push] } })
const planHardCard = await card({ 'chin-ups': [sess(3, [10, 10, 10], { added_load_kg: 7.5 }).map((r, i) => i === 2 ? { ...r, rpe: 9.5 } : r)] }, planWeeks())
check('4o. the PLAN prints +10, he did +7.5 at the top and said "Too hard": held at +7.5, no step applied', planHardCard.added['Chin-Ups'] === 7.5 && planHardCard.notes['Chin-Ups']?.bodyweight?.kind === 'hold', planHardCard)
const planTopCard = await card({ 'chin-ups': [sess(3, [10, 10, 10], { added_load_kg: 7.5 })] }, planWeeks())
check('4o2. ...at the top, not too hard: +10 OFFERED, the row keeps +7.5 until he taps', planTopCard.added['Chin-Ups'] === 7.5 && planTopCard.notes['Chin-Ups']?.bodyweight?.offerKg === 10, planTopCard)
const planShortCard = await card({ 'chin-ups': [sess(3, [10, 10], { added_load_kg: 7.5 })] }, planWeeks())
check('4o3. ...2 of the 3 prescribed sets at the top is not every set: no offer', planShortCard.notes['Chin-Ups']?.bodyweight?.offerKg == null, planShortCard)
// A BELT CARRIES OVER A DELOAD AND INTO THE NEXT BLOCK (SHOULD 3): earned, kept.
const overDeload = await card({ 'chin-ups': [sess(10, [10, 10, 10], { added_load_kg: 15 }), sess(3, [10, 10, 10])] }, planWeeks({ ...HYP, is_deload: true }))
check('4p. +15 earned in week 1, a deload in week 2 at bodyweight: week 3 opens at +15 again', overDeload.added['Chin-Ups'] === 15, overDeload)
const nextBlock = await card({ 'chin-ups': [sess(3, [12, 12, 12], { added_load_kg: 12.5 })] }, {
  currentWeek: { ...HYP, block_number: 2 },
  mesocycle: [{ ...HYP, week_number: 1, block_number: 1, days: [{ day: 'Tuesday', exercises: [chin] }] }, { ...HYP, week_number: 2, block_number: 1, days: [{ day: 'Tuesday', exercises: [{ ...chin, reps: '10-12' }] }] }, { ...HYP, week_number: 3, block_number: 2, days: [workout] }],
  planCreatedAt: '2026-11-19', liveWeekPlan: [workout],
})
// RE-ANCHORED 11 Dec 2026 (as 4n2): 12s at +12.5 outgrow today's 8-10, so the row opens at +12.5 and +15 is OFFERED.
check('4q. +12.5 in the last block, every set past today\'s top: the row opens at +12.5 and the next step is offered', nextBlock.added['Chin-Ups'] === 12.5 && nextBlock.notes['Chin-Ups']?.bodyweight?.offerKg === 15, nextBlock)
const beltCarried = await card({ 'chin-ups': [sess(3, [9, 9, 9], { added_load_kg: 12.5 })] }, {
  currentWeek: { ...HYP, block_number: 2 },
  mesocycle: [{ ...HYP, week_number: 1, block_number: 1, days: [{ day: 'Tuesday', exercises: [chin] }] }, { ...HYP, week_number: 2, block_number: 1, days: [{ day: 'Tuesday', exercises: [{ ...chin, reps: '10-12' }] }] }, { ...HYP, week_number: 3, block_number: 2, days: [workout] }],
  planCreatedAt: '2026-11-19', liveWeekPlan: [workout],
})
check('4q2. ...and short of today\'s top: the belt is carried, said as carried, nothing offered', beltCarried.added['Chin-Ups'] === 12.5 && /from before/.test(beltCarried.notes['Chin-Ups']?.note ?? '') && beltCarried.notes['Chin-Ups']?.bodyweight?.offerKg == null, beltCarried)
const kneeStep = { name: 'Low Box Step-Up', sets: 3, reps: '8-10', rest: '60s' }
const kneeCard = (block: number) => card({ 'low-box-step-up': [sess(3, [10, 10, 10])] }, { profile: { ...male, injuries: ['knees'] }, currentWeek: { ...HYP, block_number: block }, workout: { ...workout, exercises: [kneeStep] } })
const [kneeB1, kneeB2] = [await kneeCard(1), await kneeCard(2)]
check('4r. a flagged knee\'s step-up: no offer in the first block, an offer from the second', kneeB1.notes['Low Box Step-Up']?.bodyweight?.offerKg == null && kneeB2.notes['Low Box Step-Up']?.bodyweight?.kind === 'add_load', { kneeB1: kneeB1.notes, kneeB2: kneeB2.notes })
// RE-ANCHORED 4 Dec 2026 (F8): week 1 is read when it is NOT a testing week (a plan that skipped it); a testing week 1
// still reads nothing.
const week1 = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { liveWeek: 1, currentWeek: { ...HYP, week_number: 1, isCalibrationWeek: true } })
// THE LEAD'S REVIEW OF e6b989f.
// MUST 2: a failed session on a day off the plan (a moved, "Train anyway" or swapped day) is evidence, never read past.
const offPlanFail = await card({ 'chin-ups': [sess(3, [10, 10, 10]), sess(2, [1, 0, 0]).map((r, i) => i === 2 ? { ...r, rpe: 6 } : r)] }, planWeeks())
check('4v. 10, 10, 10 on the plan\'s Tuesday, then 1, 0, 0 "Too easy" on Wednesday (off the plan): holds, never steps up', offPlanFail.notes['Chin-Ups']?.bodyweight?.kind === 'hold', offPlanFail.notes)
// S4: the sets a session is judged against are that day's own prescription when it was smaller (a 2-set day, 2 of 2).
const twoSetDay = { ...planWeeks(), mesocycle: [{ ...HYP, week_number: 1, block_number: 1, days: [{ day: 'Tuesday', exercises: [chin] }] }, { ...HYP, week_number: 2, block_number: 1, days: [{ day: 'Tuesday', exercises: [{ ...chin, sets: 2 }] }] }, { ...HYP, week_number: 3, block_number: 1, days: [workout] }],
  liveWeekPlan: [workout], workout }
const twoOfTwo = await card({ 'chin-ups': [sess(3, [10, 10])] }, twoSetDay)
check('4w. a 2-set day done 10, 10 is every set at the top (2 of 2), not "2 of 3": it moves on', twoOfTwo.notes['Chin-Ups']?.bodyweight?.kind === 'add_load', twoOfTwo.notes)
// S7: a belt the plan PRINTS is taken off while pregnant, said as pregnancy; and a failed bodyweight session holds there.
const pregnantProfile = { ...male, gender: 'female', health_conditions: ['pregnancy'] }
const pregBelt = await card({ 'chin-ups': [sess(3, [10, 10, 10])] }, { ...planWeeks(), profile: pregnantProfile })
check('4x. pregnant, the plan prints +10: the row is bodyweight (0), and the line says pregnancy', pregBelt.added['Chin-Ups'] === 0 && /pregnant/.test(pregBelt.notes['Chin-Ups']?.note ?? ''), pregBelt)
const planBeltFailed = await card({ 'chin-ups': [sess(3, [1, 0, 0])] }, planWeeks())
check('4y. the plan prints +10, he managed 1, 0, 0 at bodyweight: bodyweight today (0), never the plan\'s belt', planBeltFailed.added['Chin-Ups'] === 0 && planBeltFailed.notes['Chin-Ups']?.bodyweight?.kind === 'hold', planBeltFailed)
const row0 = liveRowExercise(planChin as never, { progressedLoads: {}, progressedAddedLoads: { 'Chin-Ups': 0 }, layoff: NO_LAYOFF }).rowEx
const row5 = liveRowExercise(planChin as never, { progressedLoads: {}, progressedAddedLoads: { 'Chin-Ups': 5 }, layoff: NO_LAYOFF }).rowEx
check('4z. a belt of 0 takes the printed belt off the row (never "+0"); a real one is shown', row0.suggested_added_load_kg == null && row5.suggested_added_load_kg === 5, { row0: row0.suggested_added_load_kg, row5: row5.suggested_added_load_kg })
const negatives = { name: 'Pull-Up Negatives', sets: 3, reps: '3-5', rest: '120s' }
// "Too easy" is kept on the LAST set, as the tap records it (an answer on set 1 is the testing week's probe, never read).
const failedCard = await card({ 'pull-up-negatives': [sess(3, [1, 0, 0]).map((r, i) => i === 2 ? { ...r, rpe: 6 } : r)] }, { workout: { ...workout, exercises: [negatives] } })
check('4t. F9 on the card: Pull-Up Negatives "1, 0, 0" marked Too easy holds, never "2 on every set today"', failedCard.notes['Pull-Up Negatives']?.bodyweight?.kind === 'hold' && !/2 on every set/.test(failedCard.notes['Pull-Up Negatives']?.note ?? ''), failedCard.notes)
const zeroMid = await card({ 'pull-up-negatives': [sess(3, [5, 0, 5, 5])] }, { workout: { ...workout, exercises: [negatives] } })
check('4u. ...and a 0 in the middle is a set (5, 0, 5 then an extra 5): not every prescribed set at the top, no step', zeroMid.notes['Pull-Up Negatives']?.bodyweight?.kind === 'chase', zeroMid.notes)
check('4s. plan week 1 as a testing week reads nothing (the card\'s standing rule)', Object.keys(week1.notes).length === 0, week1)

console.log('\n5. The row carries a taken offer; the Log set label says it is added')
const row = (ex: object, added: Record<string, number>) => liveRowExercise(ex as never, { progressedLoads: {}, progressedAddedLoads: added, layoff: NO_LAYOFF }).rowEx
check('5a. a taken offer on chin-ups: the row carries +2.5 kg', row(chin, { 'Chin-Ups': 2.5 }).suggested_added_load_kg === 2.5)
check('5b. never on push-ups (it does not take added weight)', row(push, { 'Push-Ups': 2.5 }).suggested_added_load_kg == null)
const { nextSetLabel } = await import('../src/lib/next-set-label')
const lbl = (added: boolean) => nextSetLabel({ set: 'Set 2', name: 'Chin-Ups', weight: '15', unit: 'kg', added, reps: '8', weightBox: '', repsBox: '' })
check('5c. "Log set 2 · Chin-Ups +15 kg × 8" for added weight, a plain weight otherwise', lbl(true) === 'Log set 2 · Chin-Ups +15 kg × 8' && lbl(false) === 'Log set 2 · Chin-Ups 15 kg × 8', [lbl(true), lbl(false)])

console.log('\n6. The coach is told the same line')
const { liveLoadFactsFromCard, buildCoachLiftDoses } = await import('../src/lib/coach-load-source')
const live = liveLoadFactsFromCard(top, false)
const doses = buildCoachLiftDoses({ days: [workout as never, { day: 'Monday', exercises: [chin] } as never], todayDayName: 'Friday', calibrationWeek: false, live })
const chinDose = doses.find(d => d.name === 'Chin-Ups')
check('6a. today\'s chin-up reaches the coach with the card\'s own line', chinDose?.source === 'bodyweight' && chinDose.day === 'Friday' && (chinDose.source_words ?? '').includes(top.notes['Chin-Ups']!.note), doses)
check('6b. ...and never "never by the week" (the plan\'s week does decide a belt)', !/never by the week/.test(chinDose?.source_words ?? '') && /this week of the plan/.test(chinDose?.source_words ?? ''), chinDose)
const otherDay = buildCoachLiftDoses({ days: [{ day: 'Monday', exercises: [chin] } as never], todayDayName: 'Friday', calibrationWeek: false, live })
check('6c. another day\'s bodyweight lift is not given today\'s line', otherDay.length === 0, otherDay)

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
