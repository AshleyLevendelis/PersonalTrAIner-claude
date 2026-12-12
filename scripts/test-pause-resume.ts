// ---------------------------------------------------------------------------
// A PAUSE NEVER MOVES THE PLAN'S START; EVERY READER ASKS ONE POSITION FUNCTION (the lead's ruling P, 11 Dec 2026;
// plan-position.ts). The start-shift it replaces rewound into earlier weeks (a deload or the testing week twice), had
// no upper bound, broke block date ranges and history, and ignored moves and missed marks. Now:
//   1. the credit: the paused span in whole weeks, rounded DOWN (never more than he was away; 0 under a week)
//   2. he resumes in the week he paused in when the weekday allows, else the next; NEVER before the day he paused
//      (property, every start and length), so nothing he did repeats, no deload or testing week twice
//   3. date -> position and position -> date agree, after any pauses (getActiveMesocycleWeek, planDayDate,
//      planWeeksOnDate, planRowsOnDate), across a clock change and from a near-midnight start
//   4. dates are untouched: a move, a missed mark and a day inside a past pause read as before
//   5. a testing week left part-done is owed, one per free day, never two in a day, not before a hard sport day; a
//      loading week and a deload owe nothing
//   6. wiring: the start is never written on a pause; App registers the pauses; the owed sessions are moved before the
//      pause ends and put back if it cannot; before the migration nothing changes; her due-date pause offers the restart
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import fs from 'fs'
import { classifyDay } from '../src/hooks/useTrainingWeek'
import { isPausedOn, readPauseWindows } from '../src/lib/plan-pause'
import { pauseCreditDays, setPlanPausePeriods, planElapsedDays, planOwedOnResume, type PausePeriod } from '../src/lib/plan-position'
import { getActiveMesocycleWeek } from '../src/lib/calculations'
import { planDayDate, planWeeksOnDate, planRowsOnDate } from '../src/lib/plan-guard'
import { addDays } from '../src/lib/session-move'
import type { MesocycleWeek, WorkoutDay } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

const WEEKS = 16
const START = new Date(2026, 10, 2, 9, 0, 0).toISOString() // Monday 2 Nov 2026, 09:00 local
const DAY1 = '2026-11-02'
const weekOf = (date: string, start = START) => getActiveMesocycleWeek(start, new Date(`${date}T12:00:00`), WEEKS)
const weekdayOf = (date: string) => new Date(`${date}T12:00:00`).getDay()
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const day = (name: string, session: boolean): WorkoutDay => ({ day: name, focus: session ? `${name} session` : 'Rest', exercises: session ? [{ name: 'Goblet Squat', sets: 3, reps: '8', rest: '90s' }] : [] } as unknown as WorkoutDay)
const plan: MesocycleWeek[] = Array.from({ length: WEEKS }, (_, i) => ({
  week_number: i + 1, block_number: Math.floor(i / 4) + 1, week_in_block: (i % 4) + 1, is_deload: i % 4 === 3, isCalibrationWeek: i === 0,
  days: DAYS.map(d => day(d, ['Monday', 'Wednesday', 'Friday'].includes(d))),
} as unknown as MesocycleWeek))

console.log('1. The credit')
{
  check('under a week, nothing (covers "under 3 days changes nothing")', [0, 1, 2, 3, 6].every(n => pauseCreditDays({ from: DAY1, to: addDays(DAY1, n) }) === 0))
  check('ten days gives one week, fourteen two, twenty gives two', pauseCreditDays({ from: DAY1, to: addDays(DAY1, 10) }) === 7 && pauseCreditDays({ from: DAY1, to: addDays(DAY1, 14) }) === 14 && pauseCreditDays({ from: DAY1, to: addDays(DAY1, 20) }) === 14)
  const over = Array.from({ length: 120 }, (_, n) => n).filter(n => pauseCreditDays({ from: DAY1, to: addDays(DAY1, n) }) > n)
  check('never more than he was away, at any length (capped at the paused span)', over.length === 0, over)
}

console.log('\n2. Where he resumes')
{
  setPlanPausePeriods(START, [])
  // Paused on Wednesday of week 3 (18 Nov), back ten days later on a Saturday.
  const from = '2026-11-18', to = addDays(from, 10)
  check('the fixture binds: with no pause known, the Saturday is in week 4', weekOf(to) === 4)
  setPlanPausePeriods(START, [{ from, to }])
  check('paused Wednesday of week 3, back on Saturday: still week 3 (the week he was in)', weekOf(to) === 3 && weekOf(from) === 3)
  // Paused late in the week (Saturday of week 3), back on a Tuesday ten days later: the next week's Tuesday.
  const from2 = '2026-11-21', to2 = addDays(from2, 10)
  setPlanPausePeriods(START, [{ from: from2, to: to2 }])
  check('paused late in a week, back early in one: the next week\'s weekday, never back into the paused week', weekOf(to2) === 4)
  // THE PROPERTY: every pause start in the first ten weeks, every length up to 60 days. The position he resumes at is
  // never before the one he paused at (nothing repeats), and never more than a week past it.
  const bad: string[] = []
  for (let s = 0; s < 70; s++) for (let n = 0; n <= 60; n++) {
    const f = addDays(DAY1, s), t = addDays(f, n)
    const periods: PausePeriod[] = n > 0 ? [{ from: f, to: t }] : []
    const at = planElapsedDays(START, f, periods), back = planElapsedDays(START, t, periods)
    if (back < at || back - at > 6) bad.push(`${f}+${n}: ${at}->${back}`)
  }
  check('resumes never before the day he paused, and at most six plan days past it (every start, every length)', bad.length === 0, bad.slice(0, 5))
  // ...so a deload or a testing week never runs twice: the weeks met after the resume never go down.
  setPlanPausePeriods(START, [{ from: '2026-11-25', to: '2026-12-20' }])
  const seen = Array.from({ length: 60 }, (_, i) => addDays('2026-11-20', i)).filter(d => !isPausedOn(d, null, [{ from: '2026-11-25', to: '2026-12-20' }])).map(d => weekOf(d))
  check('the weeks met in date order never go down (no week twice)', seen.every((w, i) => i === 0 || w >= seen[i - 1]), seen)
  setPlanPausePeriods(START, [])
}

console.log('\n3. Date to position and back agree, after pauses')
{
  const periods: PausePeriod[] = [{ from: '2026-11-18', to: '2026-11-28' }, { from: '2026-12-15', to: '2027-01-05' }]
  setPlanPausePeriods(START, periods)
  const wrong: string[] = []
  for (let w = 1; w <= WEEKS; w++) for (const d of DAYS) {
    const date = planDayDate(START, w, d)
    if (!date) { wrong.push(`${w} ${d}: none`); continue }
    if (DAYS[(weekdayOf(date) + 6) % 7] !== d) wrong.push(`${w} ${d}: ${date} is not a ${d}`)
    if (!isPausedOn(date, null, periods) && weekOf(date) !== w) wrong.push(`${w} ${d}: ${date} reads week ${weekOf(date)}`)
    if (!isPausedOn(date, null, periods) && !planWeeksOnDate(START, date, WEEKS).includes(w)) wrong.push(`${w} ${d}: planWeeksOnDate`)
  }
  check('every plan day\'s date reads back as its own week, on its own weekday (two pauses)', wrong.length === 0, wrong.slice(0, 5))
  check('a date after a pause is later by the credit (week 4 Monday moves on a week)', planDayDate(START, 4, 'Monday') === addDays('2026-11-23', 7), planDayDate(START, 4, 'Monday'))
  check('a date before any pause does not move', planDayDate(START, 2, 'Monday') === '2026-11-09')
  // A CLOCK CHANGE (UK clocks went back 25 Oct; US 1 Nov; Australia forward 4 Oct): whole local days, whatever the zone.
  const tzStart = new Date(2026, 9, 19, 9, 0, 0).toISOString() // Monday 19 Oct 2026
  setPlanPausePeriods(tzStart, [{ from: '2026-10-22', to: '2026-11-02' }])
  check('across a clock change the resume day reads its week (week 1, paused Thursday, back Monday 11 days on)', getActiveMesocycleWeek(tzStart, new Date('2026-11-02T12:00:00'), WEEKS) === 2 && planDayDate(tzStart, 2, 'Monday') === '2026-11-02')
  // A PLAN MADE AT 23:50 on a Monday: the start is that Monday, and the pause is counted from it the same.
  const late = new Date(2026, 10, 2, 23, 50, 0).toISOString()
  setPlanPausePeriods(late, [{ from: '2026-11-18', to: '2026-11-28' }])
  check('a near-midnight start reads the same weeks as a morning one', weekOf('2026-11-28', late) === 3 && planDayDate(late, 4, 'Monday') === '2026-11-30')
  setPlanPausePeriods(START, [])
}

console.log('\n4. Dates are untouched: moves, missed marks, days inside a past pause')
{
  const periods: PausePeriod[] = [{ from: '2026-11-18', to: '2026-11-28' }]
  setPlanPausePeriods(START, periods)
  // Wednesday 2 Dec (a plan week 4 Wednesday after the credit); a session moved from it to Thursday 3 Dec.
  const moves = [{ fromDate: '2026-12-02', toDate: '2026-12-03' }]
  const rows = planRowsOnDate(plan, { planCreatedAt: START, today: '2026-11-30', moves }, '2026-12-03')
  check('a moved session after a pause is found on its new day, in its own plan week', rows.length === 1 && rows[0].weekNumber === weekOf('2026-12-02') && rows[0].dayName === 'Wednesday', { rows, own: weekOf('2026-12-02') })
  const past = readPauseWindows([{ from: '2026-11-18', to: '2026-11-28' }, { from: 'junk', to: '2026-11-01' }, null])
  const fri = [{ day: 'Friday', focus: 'Legs', exercises: [{ name: 'Goblet Squat', sets: 3, reps: '8', rest: '90s' }] }] as unknown as WorkoutDay[]
  const kind = (date: string, pauses: typeof past) => classifyDay('Friday', date, '2026-12-04', fri, undefined, DAY1, [], null, pauses)
  check('a session day inside a past pause reads paused, not missed', kind('2026-11-20', past) === 'paused' && kind('2026-11-20', []) === 'missed')
  check('...and one before it is still missed, as it was', kind('2026-11-13', past) === 'missed')
  setPlanPausePeriods(START, [])
}

console.log('\n5. A testing week left part-done is owed')
{
  const base = {
    pausedFrom: '2026-11-04', today: '2026-11-16',
    pausedWeek: { isTesting: true, isDeload: false, days: [
      { date: '2026-11-02', dayName: 'Monday', hasSession: true }, { date: '2026-11-04', dayName: 'Wednesday', hasSession: true },
      { date: '2026-11-06', dayName: 'Friday', hasSession: true }, { date: '2026-11-07', dayName: 'Saturday', hasSession: false },
    ] },
    landingWeekDates: ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22'],
    sessionOn: (d: string) => ['2026-11-16', '2026-11-18', '2026-11-20'].includes(d),
    done: (d: string) => d === '2026-11-02',
    hardSportOn: (d: string) => d === '2026-11-20',
    movedInto: new Set<string>(),
  }
  const owed = planOwedOnResume(base)
  check('the two testing sessions from the pause on are owed; the one done before it is not', owed.length === 2 && owed.every(o => o.fromDate >= base.pausedFrom), owed)
  check('...each on a free day of the week he resumes in, never two on a day', new Set(owed.map(o => o.toDate)).size === owed.length && owed.every(o => !base.sessionOn(o.toDate) && base.landingWeekDates.includes(o.toDate)), owed)
  check('...never the day before a hard session of his sport when another day is free', owed.every(o => o.toDate !== '2026-11-19'), owed)
  check('a session MISSED before the pause is not owed (only what the pause took)', !planOwedOnResume({ ...base, done: () => false }).some(o => o.fromDate < base.pausedFrom))
  check('a loading week owes nothing (no catch-up: the easing handles it)', planOwedOnResume({ ...base, pausedWeek: { ...base.pausedWeek, isTesting: false } }).length === 0)
  check('a deload owes nothing', planOwedOnResume({ ...base, pausedWeek: { ...base.pausedWeek, isDeload: true } }).length === 0)
  check('a day already holding a moved session is not free', !planOwedOnResume({ ...base, movedInto: new Set(['2026-11-17']) }).some(o => o.toDate === '2026-11-17'))
  check('with only one free day, one is owed, never two that day', planOwedOnResume({ ...base, landingWeekDates: ['2026-11-16', '2026-11-17'] }).length === 1)
  check('a day before today is never a destination', !planOwedOnResume({ ...base, today: '2026-11-18' }).some(o => o.toDate < '2026-11-18'))
}

console.log('\n6. Wiring')
{
  const calc = strip(fs.readFileSync('src/lib/calculations.ts', 'utf8'))
  check('the week of a date subtracts the pauses\' credit (one function, every reader)', /pauseCreditBy\(planCreatedAt, /.test(calc.slice(calc.indexOf('export function getActiveMesocycleWeek'))))
  const guard = strip(fs.readFileSync('src/lib/plan-guard.ts', 'utf8'))
  check('the date of a plan day adds it back, and so does which weeks a date serves', /planDateOfOffset\(/.test(guard.slice(guard.indexOf('export function planDayDate'))) && /pauseCreditBy\(/.test(guard.slice(guard.indexOf('export function planWeeksOnDate'))))
  const app = strip(fs.readFileSync('src/App.tsx', 'utf8'))
  const body = app.slice(app.indexOf('const handlePlanPause'), app.indexOf('setPlanPauseHandler(', app.indexOf('const handlePlanPause')))
  check('a pause never writes the plan\'s start', !/saveMesocycle\(/.test(body) && !/setMesocycleCreatedAt\(/.test(body) && !/shiftPlanStart|resumeShiftDays/.test(app))
  check('App registers his pauses against the plan\'s start', /setPlanPausePeriods\(mesocycleCreatedAt \?\? profile\.created_at, readPauseWindows\(profile\.plan_pauses\)\)/.test(app))
  const moveAt = body.indexOf('setSessionMove(id, o.fromDate, o.toDate)')
  const saveAt = body.indexOf('savePlanPause(profile.id, since, pastPauses)')
  check('the owed sessions are moved before the pause ends', moveAt > 0 && saveAt > moveAt, { moveAt, saveAt })
  check('...and put back if it cannot end (not switched on yet, or a failure), the put-back\'s own failure said', /putBackOwed\(\)/.test(body.slice(saveAt)) && /PAUSE_WORDS\.owedNotPutBack/.test(app))
  check('before the migration it says so and changes nothing here', /if \(outcome === 'not-yet'[^)]*\) \{[^}]*putBackOwed\(\)[^}]*return said \?\? PAUSE_WORDS\.notLive/.test(body))
  check('the plan must be loaded before a resume works anything out', /if \(!pause && \(!planStart \|\| mesocycle\.length === 0\)\) return PAUSE_WORDS\.notLoaded/.test(body))
  check('her due-date pause offers the postnatal restart, never the pregnancy-era plan back', /restart: true/.test(body) && !/setPlanInvalidation\(invalidation\)/.test(body))
  const pause = strip(fs.readFileSync('src/lib/plan-pause.ts', 'utf8'))
  check('the start shift is gone', !/shiftPlanStart|resumeShiftDays|shiftFailed/.test(pause))
  check('the migration adds the column', fs.existsSync('supabase/migrations/20261211190000_add_plan_pauses.sql'))
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('He resumes where he paused, nothing repeats, and every reader agrees.\n')
