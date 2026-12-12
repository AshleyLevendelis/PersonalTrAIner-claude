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
  const prof = (goal: string, n: number, sportDays: string[], cardioDays: number) => ({
    id: 'p1', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: goal,
    equipment_access: 'full_gym', injuries: [], training_style: 'hybrid', training_experience: 'intermediate', session_duration_preference: '45-60',
    recovery_capacity: 'moderate', workout_split_preference: 'ai_recommendation', training_days: W.map(day => ({ day, available: PICK.slice(0, n).includes(day) })),
    dietary_preferences: [], concurrent_activities: sportDays.length ? sport(sportDays) : [], exercise_exclusions: [], conditioning_preference: 'love', cardio_days_per_week: cardioDays,
  }) as unknown as UserProfile
  const bad: string[] = []
  let weeks = 0, addedHardKept = 0
  for (const goal of ['fat_loss', 'conditioning', 'hypertrophy']) for (const n of [4, 5, 6]) for (const sd of [[], ['Thursday'], ['Tuesday', 'Saturday']]) for (const cd of [0, 2, 3]) {
    const p = prof(goal, n, sd, cd)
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
}

console.log('\n[5] The coach\'s conditioning week')
{
  const shape = (kinds: string): WeekDayShape[] => kinds.split(' ').map((k, i) => ({ day: W[i], kind: ({ U: 'upper', L: 'legs', R: 'rest' } as Record<string, WeekDayShape['kind']>)[k] }))
  const p = { concurrent_activities: sport(['Tuesday']), training_experience: 'intermediate', recovery_capacity: 'moderate', health_conditions: [], equipment_access: 'full_gym' } as never
  // EVERY WEEK SHAPE around a Tuesday class (each other day upper, legs or rest): the hard session is never the day after
  // the class, never next to a legs day, never a fourth hard day; and some shapes still get one (the case binds).
  const kinds = ['U', 'L', 'R'], wrong: string[] = []
  let withHard = 0
  for (let m = 0; m < 3 ** 6; m++) {
    const k = Array.from({ length: 6 }, (_, j) => kinds[Math.floor(m / 3 ** j) % 3])
    const s = [k[0], 'R', ...k.slice(1)].join(' ')
    const sh = shape(s)
    const hard = conditioningWeekFor(p, sh).sessions.find(x => x.kind === 'hard')
    if (!hard) continue
    withHard++
    const i = W.indexOf(hard.day), hardAt = (j: number) => j === 1 || sh[(j + 7) % 7].kind === 'legs'
    if (hardAt(i - 1) || hardAt(i + 1) || [0, 1, 2, 3, 4, 5, 6].filter(hardAt).length >= 3) wrong.push(`${s}: ${hard.day}`)
  }
  check('5a. over all 729 week shapes: the hard session is never next to the class or a legs day, nor a fourth hard day', wrong.length === 0, wrong.slice(0, 5))
  check('5a2. ...and a hard session is still offered in many shapes (the case binds)', withHard >= 40, withHard) // measured 50 of 729 on 12 Dec 2026
  const full = conditioningWeekFor(p, shape('L R L R L R R'))
  check('5b. a week already holding three hard days (legs Mon, Wed, Fri) plus the class gets no hard session', !full.sessions.some(s => s.kind === 'hard'), full.sessions)
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
