// ---------------------------------------------------------------------------
// RESUMING CONTINUES FROM WHERE HE STOPPED (the lead's CSCS ruling, 11 Dec 2026). The plan's clock ran on while it
// was paused: paused on day 1 and resumed on day 12, he landed in week 2 with the testing week never done. On resume
// the plan's start moves on by the paused days, in whole weeks rounded up, so the week he was in comes next; a pause
// under three days moves nothing; the pause is kept so its days read paused, not missed, after he resumes.
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import fs from 'fs'
import { classifyDay } from '../src/hooks/useTrainingWeek'
import { isPausedOn, readPauseWindows, resumeShiftDays, shiftPlanStart, PAUSE_SHIFT_MIN_DAYS } from '../src/lib/plan-pause'
import { getActiveMesocycleWeek } from '../src/lib/calculations'
import { addDays } from '../src/lib/session-move'
import { getLocalDateString } from '../src/lib/dev-clock'
import type { WorkoutDay } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

const WEEKS = 16
const weekOf = (start: string, date: string) => getActiveMesocycleWeek(start, new Date(`${date}T12:00:00`), WEEKS)
const weekdayOf = (date: string) => new Date(`${date}T12:00:00`).getDay()
// The plan began on Monday 2 Nov 2026, 09:00 local.
const START = new Date(2026, 10, 2, 9, 0, 0).toISOString()
const DAY1 = '2026-11-02'

console.log('\n1. How far the plan moves on')
{
  check('a pause under three days moves nothing', resumeShiftDays(DAY1, addDays(DAY1, 2)) === 0 && PAUSE_SHIFT_MIN_DAYS === 3)
  check('three days moves a whole week', resumeShiftDays(DAY1, addDays(DAY1, 3)) === 7)
  check('eleven days moves two weeks (rounded up, never down)', resumeShiftDays(DAY1, addDays(DAY1, 11)) === 14)
  check('exactly two weeks moves two weeks', resumeShiftDays(DAY1, addDays(DAY1, 14)) === 14)
  check('fifteen days moves three weeks', resumeShiftDays(DAY1, addDays(DAY1, 15)) === 21)
  check('no pause, nothing moves', resumeShiftDays(null, addDays(DAY1, 30)) === 0)
  const shifted = shiftPlanStart(START, 14)
  const a = new Date(START), b = new Date(shifted)
  check('the moved start keeps its weekday and its time of day', a.getDay() === b.getDay() && a.getHours() === b.getHours() && getLocalDateString(b) === addDays(DAY1, 14), { shifted })
}

console.log('\n2. Paused on day 1, resumed on day 12: the testing week comes next, whole')
{
  const resume = addDays(DAY1, 11)
  check('the fixture binds: unmoved, the resume day is in week 2', weekOf(START, resume) === 2)
  const moved = shiftPlanStart(START, resumeShiftDays(DAY1, resume))
  check('moved on, the resume day is still in week 1', weekOf(moved, resume) === 1)
  // Every day of the plan's week 1 after the resume: seven days, each weekday once (no session served twice).
  const week1 = Array.from({ length: 21 }, (_, i) => addDays(resume, i)).filter(d => d >= getLocalDateString(new Date(moved)) && weekOf(moved, d) === 1)
  const weekdays = new Set(week1.map(weekdayOf))
  check('week 1 then runs seven whole days, each weekday once', week1.length === 7 && weekdays.size === 7, week1)
  check('...and week 2 starts the Monday after', weekOf(moved, addDays(week1[6], 1)) === 2 && weekdayOf(addDays(week1[6], 1)) === 1)
}

console.log('\n3. Paused mid-plan: the week he was in comes next, no weekday twice in a week')
{
  // Paused on Tuesday of week 3 (day 15), resumed eleven days later, a Saturday.
  const since = addDays(DAY1, 15), resume = addDays(DAY1, 26)
  check('the fixture binds: unmoved, the resume day is in week 4', weekOf(START, resume) === 4)
  const moved = shiftPlanStart(START, resumeShiftDays(since, resume))
  const w = weekOf(moved, resume)
  check('moved on, the resume day is in week 3 or the end of week 2, never past the week he was in', w === 2 || w === 3, w)
  // Every week from the resume on: each weekday at most once.
  const ahead = Array.from({ length: 28 }, (_, i) => addDays(resume, i))
  const byWeek = new Map<number, number[]>()
  for (const d of ahead) { const k = weekOf(moved, d); byWeek.set(k, [...(byWeek.get(k) ?? []), weekdayOf(d)]) }
  const twice = [...byWeek.entries()].filter(([, days]) => new Set(days).size !== days.length)
  check('no plan week after the resume holds one weekday twice', twice.length === 0, twice)
  check('...and the dates before the pause keep the weekday each had (a whole-week move)', weekdayOf(getLocalDateString(new Date(moved))) === weekdayOf(DAY1))
}

console.log('\n4. A pause he has resumed from still reads paused')
{
  const past = readPauseWindows([{ from: '2026-11-17', to: '2026-11-28' }, { from: 'junk', to: '2026-11-01' }, null, { from: '2026-11-10', to: '2026-11-05' }])
  check('the stored pauses are read; anything not two dates in order is dropped', past.length === 1 && past[0].from === '2026-11-17', past)
  check('a day inside it is paused; the day he resumed is not', isPausedOn('2026-11-20', null, past) && !isPausedOn('2026-11-28', null, past) && !isPausedOn('2026-11-16', null, past))
  const plan = [{ day: 'Friday', focus: 'Legs', exercises: [{ name: 'Goblet Squat', sets: 3, reps: '8', rest: '90s' }] }] as unknown as WorkoutDay[]
  const day = (date: string, pauses: typeof past) => classifyDay('Friday', date, '2026-12-04', plan, undefined, '2026-11-02', [], null, pauses)
  check('a session day inside a past pause reads paused, not missed', day('2026-11-20', past) === 'paused' && day('2026-11-20', []) === 'missed')
  check('...and one outside it is still missed', day('2026-11-13', past) === 'missed')
}

console.log('\n5. The resume moves the plan before it ends the pause, and keeps the pause')
{
  const app = strip(fs.readFileSync('src/App.tsx', 'utf8'))
  const at = app.indexOf('const handlePlanPause')
  const body = app.slice(at, app.indexOf('setPlanPauseHandler(', at))
  const shiftAt = body.indexOf('resumeShiftDays(')
  const saveAt = body.indexOf('saveMesocycle(profile.id, mesocycle, shiftedStart)')
  const pauseAt = body.indexOf('savePlanPause(profile.id, since, pastPauses)')
  check('the resume works out the move, saves the moved plan, then ends the pause with the pause kept', at > 0 && shiftAt > 0 && saveAt > shiftAt && pauseAt > saveAt, { shiftAt, saveAt, pauseAt })
  check('a pause that fails to end puts the plan\'s start back, on both failures', (body.match(/saveMesocycle\(profile\.id, mesocycle, planStart\)/g) ?? []).length === 2)
  check('the screens follow the moved start', /setMesocycleCreatedAt\(shiftedStart\)/.test(body))
  const store = strip(fs.readFileSync('src/lib/profile-store.ts', 'utf8'))
  check('the resume writes the pauses in the same row update as the end of the pause', /update\(\{ plan_paused_since: since, plan_pauses: pastPauses \}\)/.test(store))
  check('the stored pauses are read on load and mirrored for every strip', /plan_pauses: readPauseWindows\(profileRow\.plan_pauses\)/.test(app) && /setPlanPauseWindows\(profile\.id, profile\.plan_pauses\)/.test(app))
  const week = strip(fs.readFileSync('src/hooks/useTrainingWeek.ts', 'utf8'))
  check('every week the strips build is told the past pauses', (week.match(/pastPauses: planPauseWindows\(profileId\)/g) ?? []).length === 3)
  check('...and each of its days is judged with them', /classifyDay\(dayName, dateStr, today, dayPlan, dashboardDay, planStartStr, moves, pausedSince, pastPauses\)/.test(week))
  // Home's header names the week through activeSession.liveWeek, which settles AFTER the moved start lands: its read
  // must re-run on it (a race the browser saw once, as "Week 2" on Home beside "Week 1" on Exercise).
  const dash = strip(fs.readFileSync('src/components/Dashboard.tsx', 'utf8'))
  const reads = dash.slice(dash.indexOf('liveWeek: activeSession.liveWeek'))
  const deps = reads.slice(reads.indexOf('}, ['), reads.indexOf(']', reads.indexOf('}, [')))
  check('Home re-reads its week when the live week changes, not only when the start does', reads.length > 0 && /activeSession\.liveWeek/.test(deps) && /planCreatedAt/.test(deps), deps)
  check('the migration adds the column', fs.existsSync('supabase/migrations/20261211190000_add_plan_pauses.sql'))
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('Resuming picks up the week he was in, and a pause he came back from reads paused.\n')
