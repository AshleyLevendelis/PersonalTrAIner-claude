// ---------------------------------------------------------------------------
// test:hard-days — one quality cardio session when hard sport is light, and the weekly hard-day budget (Builder B5,
// 12 Dec 2026; the rulebook's Decision 8, C5, C6; docs/plans/b5-batch2.md A and B).
//   [1] the readers: hard sport days, a heavy leg day, the faults
//   [2] the budget pass on constructed weeks: what it eases, what it keeps, what is never its to touch
//   [3] the plan's cardio days: none hard with 2+ hard sport days, one a full day clear with 1, the usual mix with none
//   [4] generated plans: no hard session the app added sits on a hard sport day, next to another hard day, or past three
//   [5] the coach's conditioning week: its hard session is never the day after a class, nor a fourth hard day
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { hardSportDays, isHeavyLegDay, hardDayFaults, hardDaysOf, withinHardDayBudget, RUN_NAMES, HARD_DAYS_A_WEEK, dayIndex } from '../src/lib/hard-days'
import { cardioSplitFor } from '../src/lib/cardio-days'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { conditioningWeekFor, type WeekDayShape } from '../src/lib/conditioning-week'
import type { UserProfile, WorkoutDay } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const quiet = <T>(f: () => T): T => { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return f() } finally { console.log = l; console.warn = w } }
const W = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sport = (days: string[], intensity = 0.85, name = 'Muay Thai') => [{ name, days, intensity, movement_demands: ['striking'] }] as never
const lift = (day: string, main: string): WorkoutDay => ({ day, focus: 'Lift', exercises: [{ name: main, sets: 4, reps: '5-8', rest: '120s', tier: 'tier_1_primary' }] } as never)
const cardio = (day: string, rpe: number, activity = 'Cardio intervals'): WorkoutDay => ({ day, focus: activity, exercises: [], plannedActivity: { activity, duration: 25, targetRpe: rpe } } as never)
const kindOf = (d: WorkoutDay | undefined) => d?.plannedActivity?.targetRpe ?? d?.recommendedCardio?.targetRpe

console.log('\n[1] The readers')
check('1a. hard sport days: a hard class counts its weekdays; an easy class twice a week does not', [...hardSportDays(sport(['Tuesday', 'Thursday']))].join() === '1,3' && hardSportDays(sport(['Tuesday', 'Thursday'], 0.4)).size === 0)
check('1b. a heavy leg day is a lower-body compound main lift, never in a deload; a press day is not',
  isHeavyLegDay(lift('Monday', 'Barbell Squats')) && isHeavyLegDay(lift('Monday', 'Deadlifts')) && !isHeavyLegDay(lift('Monday', 'Barbell Squats'), true) && !isHeavyLegDay(lift('Monday', 'Barbell Bench Press')))
check('1c. the faults: four hard days is over; Monday and Tuesday back to back is named by Tuesday; Sunday into Monday counts',
  hardDayFaults(new Set([0, 2, 4, 6])).over && hardDayFaults(new Set([0, 1])).backToBack.join() === '1' && hardDayFaults(new Set([6, 0])).backToBack.join() === '0' && !hardDayFaults(new Set([0, 2, 4])).over)
const running = readFileSync('src/lib/running.ts', 'utf8')
check('1d. the run names read here are running.ts\'s own', RUN_NAMES.every(n => running.includes(`'${n}'`)) && /RUN_ACTIVITY = 'Run'/.test(running) && /WALK_RUN_ACTIVITY = 'Walk-run'/.test(running))

console.log('\n[2] The budget pass, on constructed weeks')
{
  const week = [lift('Monday', 'Barbell Bench Press'), cardio('Wednesday', 8), lift('Friday', 'Barbell Squats')]
  const out = withinHardDayBudget(week, sport(['Thursday']))
  check('2a. intervals the day before a hard class are eased to steady, with a line saying why', kindOf(out[1]) === 4 && /Kept easy this week/.test(out[1].plannedActivity?.reason ?? ''), out[1])
  const free = withinHardDayBudget(week, sport(['Sunday']))
  check('2b. ...the same intervals with the class on Sunday are kept (the case binds)', kindOf(free[1]) === 8, free[1])
  // Legs Monday AND Tuesday (his days, back to back): rowing after Tuesday's legs adds no hard day, so it stays.
  const onLegs = withinHardDayBudget([lift('Monday', 'Deadlifts'), { ...lift('Tuesday', 'Barbell Squats'), recommendedCardio: { activity: 'Rowing Intervals', duration: 10, targetRpe: 7, timing: 'post_session', reason: '' } } as never], [])
  check('2c. rowing intervals after heavy legs, on the same day, add no hard day and are kept (even with legs the day before)', kindOf(onLegs[1]) === 7, onLegs[1])
  const onClass = withinHardDayBudget([cardio('Tuesday', 8)], sport(['Tuesday']))
  check('2d. never on a hard sport day', kindOf(onClass[0]) === 4)
  const four = withinHardDayBudget([lift('Monday', 'Barbell Squats'), lift('Wednesday', 'Deadlifts'), cardio('Friday', 8)], sport(['Saturday'], 0.85).length ? sport(['Saturday']) : [])
  check('2e. a fourth hard day is eased... (Mon legs, Wed legs, Sat class, Fri intervals also next to Sat)', kindOf(four[2]) === 4, four[2])
  const fourApart = withinHardDayBudget([lift('Monday', 'Barbell Squats'), lift('Wednesday', 'Deadlifts'), cardio('Friday', 8)], sport(['Sunday'], 0.85).length ? [{ name: 'Muay Thai', days: ['Sunday'], intensity: 0.85, movement_demands: ['striking'] }, { name: 'Rugby', days: ['Saturday'], intensity: 0.85, movement_demands: [] }] as never : [])
  check('2e2. ...and with four hard days already (Mon, Wed, Sat, Sun) even an isolated Friday interval is eased', kindOf(fourApart[2]) === 4, fourApart[2])
  const run = withinHardDayBudget([cardio('Tuesday', 7, 'Run'), lift('Wednesday', 'Barbell Squats')], sport(['Monday']))
  check('2f. a run is running.ts\'s: never eased here, even next to hard days', kindOf(run[0]) === 7 && run[0].plannedActivity?.activity === 'Run')
  const two = withinHardDayBudget([cardio('Tuesday', 8), cardio('Wednesday', 8)], [])
  check('2g. two interval days in a row: the earlier is kept, the later eased', kindOf(two[0]) === 8 && kindOf(two[1]) === 4, two.map(kindOf))
  const filler = withinHardDayBudget([{ ...lift('Tuesday', 'Barbell Bench Press'), recommendedCardio: { activity: 'x', duration: 10, targetRpe: 8, timing: 'post_session', reason: '', is_filler: true } } as never], sport(['Monday']))
  check('2h. his lifting and an optional filler are never changed', filler[0] === undefined ? false : kindOf(filler[0]) === 8)
}

console.log('\n[3] The plan\'s cardio days')
const base = (extra: Partial<UserProfile>) => ({ training_days: W.map(day => ({ day, available: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].includes(day) })), cardio_days_per_week: 3, training_experience: 'intermediate', recovery_capacity: 'moderate', concurrent_activities: [], ...extra }) as never
const split = (extra: Partial<UserProfile>) => cardioSplitFor(base(extra))!
const none = split({})
const two = split({ concurrent_activities: sport(['Tuesday', 'Thursday']) })
const one = split({ concurrent_activities: sport(['Thursday']) })
const ints = (s: typeof none) => s.cardioDays.filter(c => c.kind === 'intervals').map(c => c.day)
check('3a. no hard sport: the usual mix (two interval days of three)', ints(none).length === 2, none)
check('3b. two hard sport days a week: every cardio day steady', ints(two).length === 0, two)
check('3c. one hard sport day: exactly one interval day, never on, the day before or the day after the class',
  ints(one).length === 1 && !['Wednesday', 'Thursday', 'Friday'].includes(ints(one)[0]), one)
// EVERY TRAINING WEEK (4-6 days) WITH ONE HARD CLASS ON ANY DAY, three cardio days asked: the split itself (before any
// budget pass could ease it) never puts its interval day on or next to the class, and still finds one in most weeks.
{
  const wrong: string[] = []
  let found = 0, cases = 0
  for (let mask = 0; mask < 128; mask++) {
    const avail = W.filter((_, i) => mask & (1 << i))
    if (avail.length < 4 || avail.length > 6) continue
    for (const cls of W) {
      cases++
      const s = cardioSplitFor({ ...base({ concurrent_activities: sport([cls]) }), training_days: W.map(day => ({ day, available: avail.includes(day) })) } as never)
      for (const c of s?.cardioDays ?? []) {
        if (c.kind !== 'intervals') continue
        found++
        const d = (W.indexOf(c.day) - W.indexOf(cls) + 7) % 7
        if (d === 0 || d === 1 || d === 6) wrong.push(`${avail.join('/')} class ${cls}: ${c.day}`)
      }
    }
  }
  check('3c2. over every 4-6 day week and class day, the interval day is never on, before or after the class', wrong.length === 0, wrong.slice(0, 5))
  check('3c3. ...and an interval day is still placed in most of them (the case binds)', found > cases / 2, { found, cases })
}
const crowded = cardioSplitFor({ ...base({ concurrent_activities: sport(['Tuesday']) }), training_days: W.map(day => ({ day, available: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'].includes(day) })), cardio_days_per_week: 2 } as never)!
check('3d. ...and where every cardio day would touch the class, it is steady instead', crowded.cardioDays.every(c => !(['Monday', 'Tuesday', 'Wednesday'].includes(c.day) && c.kind === 'intervals')), crowded)

console.log('\n[4] Generated plans')
{
  const PICK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  // B5e F4: level, recovery, kit and the sport's effort move across the grid (one each per plan, by its index), so the
  // branches they gate (a beginner's or low recovery's one interval day, home kit's cardio, an easy class that is no hard
  // day) are reached; they were all fixed at one value.
  let gi = 0
  const LEVELS = ['intermediate', 'beginner', 'advanced', 'novice'], RECOVERY = ['moderate', 'low', 'high'], KIT = ['full_gym', 'home_gym', 'minimal'], EFFORT = [0.85, 0.5, 0.95]
  const prof = (goal: string, n: number, sportDays: string[], cardioDays: number) => { const i = gi++; return ({
    id: 'p1', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: goal,
    equipment_access: KIT[i % 3], injuries: [], training_style: 'hybrid', training_experience: LEVELS[i % 4], session_duration_preference: '45-60',
    recovery_capacity: RECOVERY[Math.floor(i / 4) % 3], workout_split_preference: 'ai_recommendation', training_days: W.map(day => ({ day, available: PICK.slice(0, n).includes(day) })),
    dietary_preferences: [], concurrent_activities: sportDays.length ? sport(sportDays, EFFORT[Math.floor(i / 12) % 3]) : [], exercise_exclusions: [], conditioning_preference: 'love', cardio_days_per_week: cardioDays,
  }) as unknown as UserProfile }
  const bad: string[] = []
  const seen = new Set<string>()
  let weeks = 0, addedHardKept = 0
  for (const goal of ['fat_loss', 'conditioning', 'hypertrophy']) for (const n of [4, 5, 6]) for (const sd of [[], ['Thursday'], ['Tuesday', 'Saturday']]) for (const cd of [0, 2, 3]) {
    const p = prof(goal, n, sd, cd)
    seen.add(`L${p.training_experience}`); seen.add(`R${p.recovery_capacity}`); seen.add(`K${p.equipment_access}`)
    if (sd.length) seen.add(`E${(p.concurrent_activities as unknown as { intensity: number }[])[0].intensity}`)
    const meso = quiet(() => { setRandomSource(seededRngFromKey(`hard|${goal}|${n}|${sd}|${cd}`)); try { return generateMesocycle(p) } finally { resetRandomSource() } })
    for (const wk of meso.slice(0, 8)) {
      weeks++
      const sportSet = hardSportDays(p.concurrent_activities)
      const fixed = new Set(sportSet)
      for (const d of wk.days) if (isHeavyLegDay(d, wk.is_deload)) fixed.add(dayIndex(d.day))
      const added = wk.days.filter(d => !d.plannedActivity?.activity?.match(/^(Run|Walk-run)$/) && ((d.plannedActivity?.targetRpe ?? 0) >= 7 || (!d.recommendedCardio?.is_filler && (d.recommendedCardio?.targetRpe ?? 0) >= 7)))
      const all = hardDaysOf(wk.days, p.concurrent_activities, wk.is_deload)
      for (const d of added) {
        const i = dayIndex(d.day)
        addedHardKept++
        const tag = `${goal} ${n}d sport[${sd}] cardio${cd} wk${wk.week_number} ${d.day}`
        if (sportSet.has(i)) bad.push(`${tag}: on a class day`)
        else if (!fixed.has(i) && (all.has((i + 6) % 7) || all.has((i + 1) % 7))) bad.push(`${tag}: next to a hard day`)
        else if (!fixed.has(i) && all.size > HARD_DAYS_A_WEEK) bad.push(`${tag}: a fourth hard day`)
      }
    }
  }
  check('4a. in 81 plans x 8 weeks, no hard session the app added is on a class day, next to a hard day, or a fourth hard day', bad.length === 0 && weeks === 648, bad.slice(0, 6))
  check('4b. ...and the app still adds hard sessions where they fit (the case binds)', addedHardKept > 50, addedHardKept)
  check('4c. ...across every level, recovery, kit and sport effort the grid varies (each value reached)', gi === 81 && seen.size === LEVELS.length + RECOVERY.length + KIT.length + EFFORT.length, [...seen])
}

console.log('\n[5] The coach\'s conditioning week')
{
  // B5e F4: a hard cardio day ('H', a planned session at RPE 7+) and an easy one ('E') are week shapes too.
  const shape = (kinds: string): WeekDayShape[] => kinds.split(' ').map((k, i) => ({ day: W[i], kind: ({ U: 'upper', L: 'legs', R: 'rest', H: 'cardio', E: 'cardio' } as Record<string, WeekDayShape['kind']>)[k], hard: k === 'L' || k === 'H' }))
  const p = { concurrent_activities: sport(['Tuesday']), training_experience: 'intermediate', recovery_capacity: 'moderate', health_conditions: [], equipment_access: 'full_gym' } as never
  // EVERY WEEK SHAPE around a Tuesday class (each other day upper, legs or rest): the hard session is never the day after
  // the class, never next to a legs day, never a fourth hard day; and some shapes still get one (the case binds).
  const kinds = ['U', 'L', 'R', 'H', 'E'], wrong: string[] = []
  let withHard = 0, withHardBesideCardio = 0
  for (let m = 0; m < 5 ** 6; m++) {
    const k = Array.from({ length: 6 }, (_, j) => kinds[Math.floor(m / 5 ** j) % 5])
    const s = [k[0], 'R', ...k.slice(1)].join(' ')
    const sh = shape(s)
    const hard = conditioningWeekFor(p, sh).sessions.find(x => x.kind === 'hard')
    if (!hard) continue
    withHard++
    const i = W.indexOf(hard.day), hardAt = (j: number) => j === 1 || !!sh[(j + 7) % 7].hard
    if (hardAt(i - 1) || hardAt(i + 1) || [0, 1, 2, 3, 4, 5, 6].filter(hardAt).length >= 3) wrong.push(`${s}: ${hard.day}`)
    if (k.includes('E') || k.includes('H')) withHardBesideCardio++
  }
  check('5a. over all 15,625 week shapes (upper, legs, rest, hard and easy cardio): the hard session is never next to the class, a legs day or a hard cardio day, nor a fourth hard day', wrong.length === 0, wrong.slice(0, 5))
  check('5a2. ...and a hard session is still offered in many shapes, cardio weeks among them (the case binds)', withHard >= 40 && withHardBesideCardio >= 40, { withHard, withHardBesideCardio })
  const full = conditioningWeekFor(p, shape('L R L R L R R'))
  check('5b. a week already holding three hard days (legs Mon, Wed, Fri) plus the class gets no hard session', !full.sessions.some(s => s.kind === 'hard'), full.sessions)
}

console.log('\n[6] One definition everywhere (B5e, the lead\'s review F6)')
{
  const { weekShapeFrom } = await import('../src/lib/conditioning-week')
  const { isHardPlanDay, plansWithinHardDayBudget } = await import('../src/lib/hard-days')
  const { withinHardDayBudget: _w } = await import('../src/lib/hard-days')
  void _w
  const upperAbs: WorkoutDay = { day: 'Monday', focus: 'Upper Body', exercises: [{ name: 'Barbell Bench Press', sets: 4, reps: '6-8', rest: '120s', tier: 'tier_1_primary' }, { name: 'Hanging Leg Raises', sets: 3, reps: '10-12', rest: '60s' }] } as never
  const hardCardioDay = cardio('Friday', 8, 'Bike intervals')
  const conditioningAfter: WorkoutDay = { ...lift('Wednesday', 'Barbell Bench Press'), recommendedCardio: { activity: 'Rowing Intervals', duration: 12, targetRpe: 8, timing: 'post_session', reason: '' } } as never
  const shape = weekShapeFrom({ days: [upperAbs, conditioningAfter, hardCardioDay, lift('Saturday', 'Barbell Squats')] } as never)
  const at = (d: string) => shape.find(x => x.day === d)
  check('6a. an upper day with Hanging Leg Raises is not a legs day and not hard (no word match)', at('Monday')?.kind === 'upper' && at('Monday')?.hard === false, at('Monday'))
  check('6b. a cardio day at RPE 8 and post-lift conditioning at RPE 8 are hard days', at('Friday')?.hard === true && at('Wednesday')?.hard === true, [at('Friday'), at('Wednesday')])
  const deload = weekShapeFrom({ is_deload: true, days: [lift('Saturday', 'Barbell Squats')] } as never)
  check('6c. heavy legs in a deload is not a hard day; the same day in a loading week is', deload.find(x => x.day === 'Saturday')?.hard === false && at('Saturday')?.hard === true)
  check('6d. the shape\'s hard flag is the plan\'s own reader (isHardPlanDay) on every row', [upperAbs, conditioningAfter, hardCardioDay].every(d => isHardPlanDay(d) === at(d.day)?.hard))
  // The coach's week reads it: a class on Tuesday and a hard bike day on Friday leave no hard session on Thursday or Saturday.
  const p = { concurrent_activities: sport(['Tuesday']), training_experience: 'intermediate', recovery_capacity: 'moderate', health_conditions: [], equipment_access: 'full_gym' } as never
  // Over every shape of the other days (upper lifting or rest), a Tuesday class and upper lifting on Monday with rowing
  // intervals after it: at RPE 8 Monday is a hard day, so the coach's hard session is never on Sunday (the day before);
  // at RPE 4 some shapes put it there (the case binds: the old word reader called Monday "upper", never hard).
  const others = ['Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  let nextToHard = 0, nextToEasy = 0
  for (let m = 0; m < 32; m++) {
    const lifts = others.filter((_, j) => m & (1 << j)).map(d => lift(d, 'Barbell Bench Press'))
    const monday = (rpe: number) => ({ ...lift('Monday', 'Barbell Bench Press'), recommendedCardio: { activity: 'Rowing Intervals', duration: 12, targetRpe: rpe, timing: 'post_session', reason: '' } })
    const hardOn = (rpe: number) => conditioningWeekFor(p, weekShapeFrom({ days: [monday(rpe), ...lifts] } as never)).sessions.find(x => x.kind === 'hard')?.day
    if (hardOn(8) === 'Sunday') nextToHard++
    if (hardOn(4) === 'Sunday') nextToEasy++
  }
  check('6e. the coach\'s hard session is never the day before hard conditioning (Monday rowing at RPE 8), over 32 week shapes', nextToHard === 0, nextToHard)
  check('6f. ...and with Monday rowing easy, some shapes put it on Sunday (the case binds)', nextToEasy > 0, nextToEasy)
  // THE ROADS AFTER GENERATION. A session HE placed is his: counted, never eased. The app's suggestion he accepted may be.
  const placed = (day: string, rpe: number, app: boolean): WorkoutDay => ({ ...cardio(day, rpe), plannedActivity: { activity: 'Conditioning rounds', duration: 30, targetRpe: rpe, placed_by_person: true, ...(app ? { app_suggested: true } : {}) } } as never)
  const his = withinHardDayBudget([lift('Monday', 'Barbell Squats'), placed('Tuesday', 8, false)], [])
  const appS = withinHardDayBudget([lift('Monday', 'Barbell Squats'), placed('Tuesday', 8, true)], [])
  check('6g. next to heavy legs: his own placed session is kept, the app\'s suggestion he accepted is eased', kindOf(his[1]) === 8 && kindOf(appS[1]) === 4, [kindOf(his[1]), kindOf(appS[1])])
  const hisWithApp = withinHardDayBudget([placed('Tuesday', 8, false), cardio('Wednesday', 8)], [])
  check('6h. his placed hard day counts: the app\'s interval the day after it is eased', kindOf(hisWithApp[0]) === 8 && kindOf(hisWithApp[1]) === 4, hisWithApp.map(kindOf))
  const locked = withinHardDayBudget([lift('Monday', 'Barbell Squats'), cardio('Tuesday', 8)], [], false, d => d !== 'Tuesday')
  check('6i. a day the road may not change is never rewritten (it counts as fixed instead)', kindOf(locked[1]) === 8)
  const weeks = [{ week_number: 1, days: [lift('Monday', 'Barbell Squats'), cardio('Tuesday', 8)] }, { week_number: 2, days: [lift('Monday', 'Barbell Squats'), cardio('Tuesday', 8)] }, { week_number: 3, is_deload: true, days: [lift('Monday', 'Barbell Squats'), cardio('Tuesday', 8)] }]
  const out = plansWithinHardDayBudget(weeks, [], new Set([2, 3]))
  check('6j. over a plan: only the weeks named (week 1 is not, and keeps its interval beside heavy legs)',
    out[0] === weeks[0] && kindOf(out[1].days[1]) === 4 && kindOf(out[2].days[1]) === 4, out.map(w => kindOf(w.days[1])))
  // (An interval alone, next to nothing: only the week's own flag can decide it.)
  const alone = plansWithinHardDayBudget([{ week_number: 2, days: [cardio('Thursday', 8)] }, { week_number: 3, is_deload: true, days: [cardio('Thursday', 8)] }], [], null)
  check('6j2. ...each read with its OWN deload flag: the same lone interval stays hard in the loading week and is eased in the lighter one', kindOf(alone[0].days[0]) === 8 && kindOf(alone[1].days[0]) === 4, alone.map(w => kindOf(w.days[0])))
  // Every road that places hard work after generation runs the budget (source; the behaviour is 6g-6j and [7]).
  const strip = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, '$1')
  check('6k. the coach\'s "Add these to my plan" marks its sessions as the app\'s, and the cardio road runs the budget after placing',
    /also: rest\.map\(asPayload\), appSuggested: true \}/.test(strip('src/components/ChatAssistant.tsx')) && /next = plansWithinHardDayBudget\(next, profile\.concurrent_activities, touched,/.test(strip('src/lib/pending-action-executor.ts')))
  check('6l. a session edit\'s settle and a rebuild\'s splice run it too',
    /withinHardDayBudget\(settled\.days, profile\.concurrent_activities, !!settled\.is_deload, open\)/.test(strip('src/lib/settle-week.ts')) && /withinHardDayBudget\(settled\.days, weekProfile\.concurrent_activities, !!settled\.is_deload, mayChange\)/.test(strip('src/lib/plan-adaptations.ts')))
  check('6m. the conditioning week reads hard days through hard-days.ts, never a regex on the day\'s words',
    /isHardPlanDay\(row/.test(strip('src/lib/conditioning-week.ts')) && /hardSportDays\(profile\.concurrent_activities\)/.test(strip('src/lib/conditioning-week.ts')) && !/\\b\(leg\|legs/.test(strip('src/lib/conditioning-week.ts')))
}

console.log('\n[7] The cardio road and the settle, through the real functions (F6)')
{
  const { setSupabaseClient } = await import('../src/lib/supabase')
  setSupabaseClient({ from: () => ({ upsert: () => Promise.resolve({ error: null }), delete: () => ({ eq: () => ({ eq: () => Promise.resolve({ error: null }) }) }) }) } as never)
  const { executeCardioSession } = await import('../src/lib/pending-action-executor')
  const { settleWeek } = await import('../src/lib/settle-week')
  // Week 1 as the coach saw it (Wednesday free next to nothing hard); week 2 has heavy legs on Thursday.
  const meso = [1, 2].map(n => ({ week_number: n, block_number: 1, label: `W${n}`, days: [lift('Monday', 'Barbell Bench Press'), ...(n === 2 ? [lift('Thursday', 'Barbell Squats')] : [])] })) as never
  const prof = { id: '00000000-0000-4000-8000-000000000001', concurrent_activities: [] } as never
  const pay = (app: boolean) => ({ weekNumber: 1, scope: 'permanent' as const, dayName: 'Wednesday', activity: 'Conditioning rounds', minutes: 30, targetRpe: 8, rounds: { rounds: 5, workSeconds: 180, restSeconds: 60 }, ...(app ? { appSuggested: true } : {}) })
  const app = await executeCardioSession(prof, meso, pay(true))
  const his = await executeCardioSession(prof, meso, pay(false))
  const wed = (r: typeof app, wk: number) => r.mesocycle.find(w => w.week_number === wk)?.days.find(d => d.day === 'Wednesday')?.plannedActivity
  check('7a. the app\'s conditioning week placed: kept hard in week 1, eased in week 2 where it sits before heavy legs', wed(app, 1)?.targetRpe === 8 && wed(app, 2)?.targetRpe === 4 && /Kept easy/.test(wed(app, 2)?.reason ?? ''), [wed(app, 1), wed(app, 2)])
  check('7b. ...the same session he asked for himself is his: hard in both weeks', wed(his, 1)?.targetRpe === 8 && wed(his, 2)?.targetRpe === 8)
  // A swap that makes Tuesday heavy legs next to the app's Wednesday intervals: the settle eases the app's session.
  const week = { week_number: 1, days: [{ ...lift('Tuesday', 'Barbell Bench Press') }, cardio('Wednesday', 8)] } as never as import('../src/lib/types').MesocycleWeek
  const swapped = { ...week, days: [lift('Tuesday', 'Barbell Squats'), week.days[1]] }
  const who = { concurrent_activities: [], training_experience: 'intermediate', equipment_access: 'full_gym', injuries: [] } as never
  const open = { mayChange: () => true }
  const settled = quiet(() => settleWeek(swapped, 'Tuesday', who, open))
  const untouched = quiet(() => settleWeek(week, 'Tuesday', who, open))
  const wedOf = (w: import('../src/lib/types').MesocycleWeek) => kindOf(w.days.find(d => d.day === 'Wednesday'))
  check('7c. an edit that makes heavy legs next to the app\'s intervals: the settle eases them; the edit that does not leaves them',
    wedOf(settled.week) === 4 && wedOf(untouched.week) === 8)

  console.log('\n[8] B5f: the edit tail eases only what it may, never on an edit that moves no other day, and says so')
  // His 7 Nov "an addition moves no other day": weekBalance false (an add, a reorder, a today-only swap) runs no budget.
  const added = quiet(() => settleWeek(swapped, 'Tuesday', who, { weekBalance: false, mayChange: () => true }))
  check('8a. an edit that moves no other day (weekBalance false) never eases the app\'s neighbouring intervals (7c binds)', wedOf(added.week) === 8 && added.balance.eased.length === 0, wedOf(added.week))
  const noGuard = quiet(() => settleWeek(swapped, 'Tuesday', who))
  check('8b. a caller that names no open days eases nothing (fails safe: a trained day or the session he is in is never rewritten)', wedOf(noGuard.week) === 8, wedOf(noGuard.week))
  const trained = quiet(() => settleWeek(swapped, 'Tuesday', who, { mayChange: d => d !== 'Wednesday' }))
  check('8c. a day the caller says is trained or in progress is never rewritten', wedOf(trained.week) === 8, wedOf(trained.week))
  check('8d. what it eased is returned with the settle (day and the session it was)', settled.balance.eased.length === 1 && settled.balance.eased[0].day === 'Wednesday' && settled.balance.eased[0].activity === 'Cardio intervals', settled.balance.eased)
  const { describeEditImpact } = await import('../src/lib/session-balance-cost')
  const said = describeEditImpact(swapped, settled.week, 'Tuesday').balancing ?? ''
  const notSaid = describeEditImpact(swapped, noGuard.week, 'Tuesday').balancing ?? ''
  check('8e. the card says it before the tap ("keep Wednesday\'s cardio intervals easy"); nothing eased, nothing said',
    /keep Wednesday's cardio intervals easy/.test(said) && !/easy/.test(notSaid), [said, notSaid])
  const ownEdit = describeEditImpact({ ...swapped, days: [swapped.days[0], cardio('Wednesday', 8)] }, { ...swapped, days: [swapped.days[0], cardio('Wednesday', 4)] }, 'Wednesday').balancing ?? ''
  check('8f. the edited day\'s own change is never repeated back as a side effect', !/easy/.test(ownEdit), ownEdit)
  // Fix 2: a session HE places eases nothing in any week; the app's suggestion is fitted. Week 2 holds the app's
  // conditioning on Thursday, next to the Wednesday he places.
  const meso2 = [1, 2].map(n => ({ week_number: n, block_number: 1, label: `W${n}`, days: [lift('Monday', 'Barbell Bench Press'), ...(n === 2 ? [cardio('Thursday', 8)] : [])] })) as never
  const hisOwn = await executeCardioSession(prof, meso2, pay(false))
  const appOwn = await executeCardioSession(prof, meso2, pay(true))
  const thu = (r: typeof hisOwn) => r.mesocycle.find(w => w.week_number === 2)?.days.find(d => d.day === 'Thursday')?.plannedActivity?.targetRpe
  check('8g. his own session placed: the app\'s conditioning in a later week is left as it was; the app\'s suggestion eases it (the case binds)',
    thu(hisOwn) === 8 && thu(appOwn) === 4, [thu(hisOwn), thu(appOwn)])
  const strip8 = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/.*$/gm, '$1')
  check('8h. the ban road opens only the days its guard leaves open; the adaptation and rebuild roads only the days they change',
    /mayChange: open(, exclusions)? \}/.test(strip8('src/lib/mesocycle-edit.ts')) && /!!isProtected && !isProtected\(week\.week_number, d\)/.test(strip8('src/lib/mesocycle-edit.ts'))
    && /mayChange: name => changedDays\.includes\(name\)/.test(strip8('src/lib/plan-adaptations.ts')) && /mayChange: name => settle\.includes\(name\)/.test(strip8('src/lib/plan-adaptations.ts')) && /settleWeek\(week, dayName, profile, \{ mayChange \}\)/.test(strip8('src/lib/plan-adaptations.ts')))
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
