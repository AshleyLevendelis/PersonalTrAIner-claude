// ---------------------------------------------------------------------------
// THE USER SIMULATOR'S ENGINE FINDINGS, F1-F8 (the lead, 4 Dec 2026; Builder S1's sim:users, rounds 1 and 2). Each is
// held here on a fixture where it BINDS, driving the app's own functions (today's card runs for real against a database
// that answers the question it was asked):
//   F1 a session the set nudge raised keeps every logged working set (never reclassified by weight).
//   F2 the first session after a deload starts from what he lifted, never the plan's raw estimate.
//   F3 a deload wins over a lift's own "held at" after two weeks away.
//   F4 the set nudge never crosses the implement's ceiling, and says it stopped there.
//   F5 a floor-clamp swap to a timed hold is prescribed in seconds, never a carry's metres.
//   F6 a lighter workout of his own does not pull the plan's next weight down (a heavier one at the plan's reps counts).
//   F7 lives in test:lift-effort (1e, 1e2): "Too easy" survives a set added after Finish.
//   F8 a lift's first session opens at no more than the testing week's price, as a find-your-weight session.
//
// A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} — ${JSON.stringify(detail)?.slice(0, 500)}`) }
}
const quiet = async <T,>(fn: () => Promise<T> | T): Promise<T> => {
  const d = console.debug, w = console.warn, l = console.log
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}
  try { return await fn() } finally { console.debug = d; console.warn = w; console.log = l }
}

// --- a database that answers the question it was asked (test:lift-effort's) -----------------------------------------
type Row = Record<string, unknown> & { exercise_id: string; completed_at: string; is_warmup: boolean }
let rows: Row[] = []
function fakeFrom() {
  const q = { eq: {} as Record<string, unknown>, lt: {} as Record<string, unknown> }
  const api: Record<string, unknown> = {
    select: () => api,
    eq: (col: string, v: unknown) => { q.eq[col] = v; return api },
    lt: (col: string, v: unknown) => { q.lt[col] = v; return api },
    gt: () => api,
    order: () => api,
    limit: () => Promise.resolve({ data: rows
      .filter(r => Object.entries(q.eq).every(([c, v]) => r[c] === v))
      .filter(r => Object.entries(q.lt).every(([c, v]) => String(r[c]) < String(v)))
      .sort((a, b) => (a.completed_at < b.completed_at ? 1 : -1)), error: null }),
  }
  return api
}
const { setSupabaseClient } = await import('../src/lib/supabase')
setSupabaseClient({ from: fakeFrom } as never)
const store = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) },
  removeItem: (k: string) => { store.delete(k) }, clear: () => store.clear(), key: () => null, length: 0,
} as Storage

const { workingSetsOf } = await import('../src/lib/progression-engine')
const { todaysCardWeights } = await import('../src/lib/todays-card-weights')
const { NO_LAYOFF } = await import('../src/lib/layoff')
const { setNudgeFor } = await import('../src/lib/set-nudge')
const { setNudgeLine } = await import('../src/lib/coach-voice')
const { getExerciseEntry } = await import('../src/lib/exercise-db')
const { getLoadingCeilingKg, categorize, prescribeLoad } = await import('../src/lib/load-prescription')
const { generateMesocycle, setRandomSource, resetRandomSource } = await import('../src/lib/exercise-plan')
const { seededRngFromKey } = await import('../src/lib/seeded-random')

const BENCH = 'Barbell Bench Press'
const set = (date: string, n: number, kg: number, reps: number, lift = { id: 'barbell-bench-press', name: BENCH }): Row => ({
  id: `${date}-${lift.id}-${n}`, session_id: `s-${date}`, user_id: 'p1', exercise_id: lift.id, exercise_name: lift.name,
  set_number: n, weight_kg: kg, reps_completed: reps, is_bodyweight: false, is_warmup: false, drop_index: 0,
  completed_at: `${date}T10:0${n}:00.000Z`, rpe: null, date,
})
const sess = (date: string, sets: [number, number][], lift?: { id: string; name: string }) => sets.map(([kg, r], i) => set(date, i + 1, kg, r, lift))

console.log('F1. A session the set nudge raised keeps every logged working set')
{
  const nudged = sess('2026-10-05', [[22.5, 23], [25, 23], [27.5, 22]])
  check('F1a. 22.5, 25, 27.5 kg logged since warm-up rows exist: all three are working sets', workingSetsOf(nudged as never, { repRangeLow: 11, prescribedSets: 3 }).length === 3, workingSetsOf(nudged as never, { repRangeLow: 11, prescribedSets: 3 }).map(s => s.weight_kg))
  const legacy = sess('2026-09-01', [[20, 10], [50, 5], [95, 8]])
  check('F1b. ...while a session from before warm-up rows (20x10, 50x5, 95x8) is still read for its build-up', workingSetsOf(legacy as never, { repRangeLow: 8, prescribedSets: 1 }).length === 1, workingSetsOf(legacy as never, { repRangeLow: 8 }).map(s => s.weight_kg))
}

// A plan begun Monday 7 Sep 2026: week n's Monday is 7 days on. Monday holds the bench; Wednesday is a rest day.
const mondayOf = (wk: number) => new Date(Date.parse('2026-09-07T12:00:00Z') + (wk - 1) * 7 * 86_400_000).toISOString().slice(0, 10)
const wednesdayOf = (wk: number) => new Date(Date.parse(mondayOf(wk) + 'T12:00:00Z') + 2 * 86_400_000).toISOString().slice(0, 10)
const bench = (sets: number, kg: number) => ({ name: BENCH, sets, reps: '6-8', rest: '120s', intensity: 'RPE 7-8', tier: 'tier_1_primary', suggested_load_kg: kg, suggested_load: `${kg}kg`, load_source: 'estimate' })
const week = (wk: number, opts: { deload?: boolean; block?: number; kg?: number } = {}) => ({
  week_number: wk, block_number: opts.block ?? Math.ceil(wk / 4), phase_label: 'Hypertrophy', is_deload: !!opts.deload,
  days: [{ day: 'Monday', focus: 'Push', exercises: [bench(opts.deload ? 2 : 3, opts.kg ?? (opts.deload ? 42.5 : 62.5))] }],
})
const meso = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(w => week(w, { deload: w === 4 || w === 8 }))
const male = { id: 'p1', weight_kg: 85, gender: 'male', age: 35, training_experience: 'intermediate', equipment_access: 'full_gym', injuries: [] }
const card = async (wk: number, today: string, profile: object = male) => quiet(() => todaysCardWeights({
  profileId: 'p1', today, liveWeek: wk, workout: meso[wk - 1].days[0], liveWeekPlan: meso[wk - 1].days, mesocycle: meso,
  planCreatedAt: '2026-09-07T08:00:00Z', currentWeek: meso[wk - 1], profile, layoff: NO_LAYOFF,
} as never))

console.log('\nF2. The first session after a deload starts from what he lifted')
{
  rows = [...sess(mondayOf(7), [[57.5, 8], [57.5, 8], [57.5, 7]]), ...sess(mondayOf(8), [[40, 8], [40, 8]])]
  const c = await card(9, mondayOf(9))
  const kg = c.loads[BENCH]
  check('F2a. a 2-set deload (40 kg) before a 3-set week 9: the card reads it, "back from your deload"', kg != null && /Back from your deload/.test(c.notes[BENCH]?.note ?? ''), c)
  check('F2b. ...at about where he was before it (57.5 + a step), never the plan\'s untested 62.5', kg != null && kg >= 55 && kg <= 60, kg)
}

console.log('\nF7b. A set added after Finish, short of the range, does not turn "Too easy" into a hold')
{
  const { EFFORT_RPE } = await import('../src/lib/lift-effort')
  rows = [...sess(mondayOf(2), [[60, 8], [60, 8], [60, 8]]).map((r, i) => i === 2 ? { ...r, rpe: EFFORT_RPE.easy } : r), set(mondayOf(2), 4, 60, 5)]
  const c = await card(3, mondayOf(3))
  check('F7b. "Too easy" on set 3, then a tired 4th set of 5 reps: still a find-your-weight day, above 60', (c.loads[BENCH] ?? 0) > 60 && c.notes[BENCH]?.findWeight === true, c)
}

console.log('\nF3. A deload wins over a lift\'s own "held at" after two weeks away')
{
  rows = sess(mondayOf(6), [[60, 8], [60, 8], [60, 8]])
  const c = await card(8, mondayOf(8))
  check('F3a. last done 14 days before a deload week: the deload\'s lighter weight, said as a deload', (c.loads[BENCH] ?? 99) <= 42.5 && /Deload week/.test(c.notes[BENCH]?.note ?? ''), c)
}

console.log('\nF6. A lighter workout of his own does not pull the plan\'s weight down')
{
  rows = [...sess(mondayOf(2), [[60, 8], [60, 8], [60, 8]]), ...sess(wednesdayOf(2), [[45, 10], [45, 10], [45, 10]])]
  const c = await card(3, mondayOf(3))
  check('F6a. the plan\'s Monday 60 kg, then his own lighter Wednesday at 45: the card reads the 60', (c.loads[BENCH] ?? 0) >= 60 && !/45/.test(c.notes[BENCH]?.note ?? ''), c)
  rows = [...sess(mondayOf(2), [[60, 8], [60, 8], [60, 8]]), ...sess(wednesdayOf(2), [[65, 8], [65, 7], [65, 7]])]
  const h = await card(3, mondayOf(3))
  check('F6b. ...a HEAVIER one of his own at the plan\'s reps is evidence of more, and counts (65 kg)', (h.loads[BENCH] ?? 0) >= 65, h)
}

console.log('\nF8. A lift\'s first session opens at no more than the testing week\'s price')
{
  rows = []
  const c = await card(5, mondayOf(5))
  const price = prescribeLoad(getExerciseEntry(BENCH)!, male as never, { targetRpeLabel: 'RPE 7-8', isFirstBlock: true, isCalibrationWeek: true, sets: 3, repRangeLabel: '6-8' }).starting_weight_kg!
  check(`F8a. never logged, week 5, printed 62.5: the card opens at the testing week's ${price} kg, a find-your-weight session`, c.loads[BENCH] === price && price < 62.5 && c.notes[BENCH]?.findWeight === true && /find your weight/.test(c.notes[BENCH]?.note ?? ''), c)
  const told = { ...meso[4], days: [{ ...meso[4].days[0], exercises: [{ ...bench(3, 62.5), load_source: 'known_weight' }] }] }
  const t = await quiet(() => todaysCardWeights({ profileId: 'p1', today: mondayOf(5), liveWeek: 5, workout: told.days[0], liveWeekPlan: told.days, mesocycle: meso, planCreatedAt: '2026-09-07T08:00:00Z', currentWeek: told, profile: male, layoff: NO_LAYOFF } as never))
  check('F8b. a weight he TOLD the app stands', t.loads[BENCH] == null, t)
  // INPUT: a deload week whose printed weight sits ABOVE the testing price, so only the deload guard keeps it.
  const dl = { ...meso[3], days: [{ ...meso[3].days[0], exercises: [bench(2, 62.5)] }] }
  const deload = await quiet(() => todaysCardWeights({ profileId: 'p1', today: mondayOf(4), liveWeek: 4, workout: dl.days[0], liveWeekPlan: dl.days, mesocycle: meso, planCreatedAt: '2026-09-07T08:00:00Z', currentWeek: dl, profile: male, layoff: NO_LAYOFF } as never))
  // RE-ANCHORED 11 Dec 2026 (sim:users P4): a never-logged lift's deload card had shown the printed deload, heavier than the
  // week before's first-session card. It is now that price times the deload fraction: lighter than the testing price and
  // the printed deload, and said as a deload.
  check('F8c. in a deload week: lighter than the first-session price and the printed deload, said as a deload',
    deload.loads[BENCH] != null && deload.loads[BENCH] < price && deload.loads[BENCH] < 62.5 && /^Deload week/.test(deload.notes[BENCH]?.note ?? ''), deload)
}

console.log('\nF11. A session is judged against the sets ITS day prescribed')
{
  // INPUT: the bench on a 2-set Monday and a 3-set Thursday, printed at 70 kg so the plan's number is told apart. He did
  // Monday's two sets at the top of the range; Thursday's card must read them as a whole session, not a short one.
  const thursdayOf = (wk: number) => new Date(Date.parse(mondayOf(wk) + 'T12:00:00Z') + 3 * 86_400_000).toISOString().slice(0, 10)
  const two = [1, 2, 3].map(w => ({ ...week(w), days: [
    { day: 'Monday', focus: 'Push', exercises: [bench(2, 70)] }, { day: 'Thursday', focus: 'Push', exercises: [bench(3, 70)] }] }))
  const thu = (m: typeof two) => quiet(() => todaysCardWeights({ profileId: 'p1', today: thursdayOf(2), liveWeek: 2, workout: m[1].days[1], liveWeekPlan: m[1].days,
    mesocycle: m, planCreatedAt: '2026-09-07T08:00:00Z', currentWeek: m[1], profile: male, layoff: NO_LAYOFF } as never))
  rows = sess(mondayOf(2), [[60, 8], [60, 8]])
  const c = await thu(two)
  check('F11a. Monday 2 of 2 sets at 60 x 8: Thursday\'s 3-set card reads it as whole (from his 60, never the printed 70)', (c.loads[BENCH] ?? 0) >= 60 && (c.loads[BENCH] ?? 99) < 70, c)
  rows = sess(mondayOf(2), [[60, 8]])
  const short = await thu(two)
  // RE-ANCHORED 11 Dec 2026 (Builder B4, the audit's L8): a short session HOLDS at what he lifted, the lower of that and
  // the plan, and says so; it used to fall back to the printed number with no word.
  check('F11b. ...one set of Monday\'s two is still a short session: held at his 60, never the printed 70, and said', short.loads[BENCH] === 60 && /stopped after 1 of 2 sets/.test(short.notes[BENCH]?.note ?? ''), short)
}

console.log('\nF4. The set nudge never crosses the implement\'s ceiling')
{
  const ht = getExerciseEntry('Dumbbell Hip Thrust')!
  const ceiling = getLoadingCeilingKg(ht, categorize(ht))
  const n = setNudgeFor({ setNumber: 2, loggedWorkingSets: [{ set_number: 1, weight_kg: ceiling - 2, reps_completed: 25, is_bodyweight: false }] as never, prescribedReps: '8-10', entry: ht, profile: { ...male, max_dumbbell_kg: null } as never, enabled: true })
  check(`F4a. 25 reps at ${ceiling - 2} kg on 8-10: the next set goes up to the ${ceiling} kg ceiling and no further`, n != null && n.kg === ceiling, { n, ceiling })
  check('F4b. ...and the line says it stopped there', !!n && n.atCeiling === true && /as heavy as this goes/.test(setNudgeLine(n)), n && setNudgeLine(n))
  const atCeil = setNudgeFor({ setNumber: 2, loggedWorkingSets: [{ set_number: 1, weight_kg: ceiling, reps_completed: 25, is_bodyweight: false }] as never, prescribedReps: '8-10', entry: ht, profile: male as never, enabled: true })
  check('F4c. already at the ceiling: no nudge up', atCeil == null || atCeil.kg <= ceiling, atCeil)
}

console.log('\nF5. A floor-clamp swap to a timed hold is prescribed in seconds')
{
  // INPUT: the simulator's "kit list: bar + rack" person (#402): a novice woman of 53 kg with a bar, a rack, a bench and
  // a pull-up bar. Her trap bar carry is too heavy at the empty bar, so the floor clamp swaps it for the hold.
  let seen = 0, bad = 0
  const ex: string[] = []
  for (const [i, w] of [[1, 53], [2, 58], [3, 62], [4, 48]] as const) {
    const p = { id: `f5-${i}`, gender: 'female', age: 30, weight_kg: w, height_cm: 165, training_experience: i % 2 ? 'beginner' : 'novice', fitness_goal: 'functional', training_style: 'combat', equipment_access: 'home_gym', kit_statements: [{ mode: 'only', items: ['barbell', 'squat_rack', 'bench', 'pull_up_bar'] }], session_duration_preference: '20-30', training_days: ['Monday', 'Tuesday', 'Thursday', 'Friday'].map(day => ({ day, available: true })), injuries: [] }
    const plan = await quiet(() => { setRandomSource(seededRngFromKey(`f5-${i}`)); try { return generateMesocycle(p as never) } finally { resetRandomSource() } })
    for (const wk of plan) for (const d of wk.days) for (const e of d.exercises) {
      const en = getExerciseEntry(e.name)
      if (en?.prescription_type !== 'time' || en.movement_pattern !== 'carry') continue
      seen++
      if (/m$/.test(e.reps)) { bad++; if (ex.length < 3) ex.push(`${e.name} ${e.reps}`) }
    }
  }
  check(`F5a. ${seen} timed carry holds on bar-and-rack plans: every one in seconds, none in metres`, seen > 0 && bad === 0, { seen, bad, ex })
}


console.log('\nR. The lead\'s review of e6b989f')
{
  const { layoffStatus, easeWeightKg } = await import('../src/lib/layoff')
  const price = prescribeLoad(getExerciseEntry(BENCH)!, male as never, { targetRpeLabel: 'RPE 7-8', isFirstBlock: true, isCalibrationWeek: true, sets: 3, repRangeLabel: '6-8' }).starting_weight_kg!
  const at = async (wk: number, today: string, layoff: unknown, ex = bench(3, 62.5), over: Record<string, unknown> = {}) => {
    const w = { ...meso[wk - 1], days: [{ ...meso[wk - 1].days[0], exercises: [ex] }] }
    return quiet(() => todaysCardWeights({ profileId: 'p1', today, liveWeek: wk, workout: w.days[0], liveWeekPlan: w.days, mesocycle: meso, planCreatedAt: '2026-09-07T08:00:00Z', currentWeek: w, profile: male, layoff, ...over } as never))
  }
  // MUST 1: a break never opens a never-logged lift heavier than no break would.
  rows = []
  const today = mondayOf(6)
  const daysBack = (n: number) => new Date(Date.parse(today + 'T12:00:00Z') - n * 86_400_000).toISOString().slice(0, 10)
  for (const [label, days] of [['12 days (hold)', 12], ['25 days (eased)', 25], ['45 days (eased below the testing price)', 45]] as const) {
    const lay = layoffStatus(daysBack(days), today)
    const c = await at(6, today, lay)
    // (From three weeks away the row is said at RPE 6-7, 28 Dec 2026, come-back.ts, so its testing price is that effort's.)
    const priceBack = lay.factor < 1 ? prescribeLoad(getExerciseEntry(BENCH)!, male as never, { targetRpeLabel: 'RPE 6-7', isFirstBlock: true, isCalibrationWeek: true, sets: 2, repRangeLabel: '6-8' }).starting_weight_kg! : price
    const want = Math.min(priceBack, easeWeightKg(62.5, lay, getExerciseEntry(BENCH)))
    check(`R1. never logged, after a break of ${label}: the lower of the testing price and the eased number (${want}), said as a first session back`, lay.band !== 'none' && c.loads[BENCH] === want && /back from your break/.test(c.notes[BENCH]?.note ?? ''), { band: lay.band, c })
  }
  // MUST 2: a session short of the plan's reps on a day off the plan is evidence; never read past to an older good one.
  rows = [...sess(mondayOf(2), [[60, 8], [60, 8], [60, 8]]), ...sess(wednesdayOf(2), [[60, 3], [60, 0], [60, 0]])]
  const short = await at(3, mondayOf(3), NO_LAYOFF)
  check('R2. 60 x 8, 8, 8 on Monday, then 60 x 3, 0, 0 on a moved Wednesday: never above 60 (the failed session counts)', (short.loads[BENCH] ?? 62.5) <= 60, short)
  // S1: a related lift's log at or below the printed number is used, never the first-session price.
  const NG = { id: 'neutral-grip-dumbbell-press', name: 'Neutral-Grip Dumbbell Press' }
  rows = sess(mondayOf(4), [[16, 10], [16, 10], [16, 10]], NG)
  const rel = await at(5, mondayOf(5), NO_LAYOFF)
  check('R3. no bench log, a lighter related press logged: priced from it (under 62.5), said "from your", never a find-your-weight card', rel.loads[BENCH] != null && rel.loads[BENCH]! < 62.5 && /From your Neutral-Grip/.test(rel.notes[BENCH]?.note ?? '') && rel.notes[BENCH]?.findWeight !== true, rel)
  // S2: never logged decides, not the price: a printed number under the testing price is still a first session.
  rows = []
  const low = await at(5, mondayOf(5), NO_LAYOFF, bench(3, 30))
  check('R4. never logged, printed 30 (under the testing price): still a find-your-weight card, at 30', low.loads[BENCH] === 30 && low.notes[BENCH]?.findWeight === true, low)
  // S3: a weight he gave at setup is not overridden in week 1 by a log from before this plan.
  const w1 = { ...week(1), days: [{ day: 'Monday', focus: 'Push', exercises: [{ ...bench(3, 62.5), load_source: 'known_weight' }] }] }
  const wk1 = (r: Row[]) => { rows = r; return quiet(() => todaysCardWeights({ profileId: 'p1', today: wednesdayOf(1), liveWeek: 1, workout: w1.days[0], liveWeekPlan: w1.days, mesocycle: [w1, ...meso.slice(1)], planCreatedAt: '2026-09-07T08:00:00Z', currentWeek: w1, profile: male, layoff: NO_LAYOFF } as never)) }
  const old = await wk1(sess('2026-08-31', [[80, 8], [80, 8], [80, 8]]))
  const inPlan = await wk1(sess(mondayOf(1), [[62.5, 8], [62.5, 8], [62.5, 8]]))
  check('R5. week 1, no testing week, he told the app 62.5: an 80 kg log from before this plan does not override it', old.loads[BENCH] == null, old)
  check('R5b. ...while a session inside this plan is read (the control)', inPlan.loads[BENCH] != null, inPlan)
  // S8: the summary reads the belt with the card's inputs: "Too hard" twice running comes down.
  const { getAddedLoadProgression } = await import('../src/lib/progression-engine')
  const CH = { id: 'chin-ups', name: 'Chin-Ups' }
  const belted = (date: string) => sess(date, [[0, 8], [0, 8], [0, 8]], CH).map((r, i) => ({ ...r, is_bodyweight: true, added_load_kg: 10, rpe: i === 2 ? 9.5 : null }))
  rows = [...belted(mondayOf(2)), ...belted(mondayOf(3))]
  const twice = await quiet(() => getAddedLoadProgression('p1', 'Chin-Ups', wednesdayOf(3), 10, { allowance: { maxKg: 25, phrase: 'a dip belt' }, prescribedSets: 3, repRangeLow: 8 }))
  check('R6. the summary after two "Too hard" belt sessions says the belt comes down (+7.5), as the card does', twice?.addedKg === 7.5, twice)
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
