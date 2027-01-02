// test:card-holds. The weight he is asked to lift today never goes up because a week went by (the owner, 1 Jan 2027: "Hold until the exercise has been
// ticked off"; src/lib/card-hold.ts). The real card function over real plans, old and from the session sheet, walked week by week on a log written here.
import { readFileSync } from 'fs'
import { generateExercisePlan, generateMesocycle, resetRandomSource, setRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry, getExerciseId } from '../src/lib/exercise-db'
import { NO_SETS_LINE, NOT_SINCE_LINE, heldUntilDone } from '../src/lib/card-hold'
import { getDoubleProgressionRecommendation } from '../src/lib/progression-engine'
import { impliedMaxKg, smallestStepKg } from '../src/lib/load-prescription'
import { liveLoadFactsFromCard } from '../src/lib/coach-load-source'
import { addDays } from '../src/lib/session-move'
import { layoffStatus } from '../src/lib/layoff'
import { liveRowExercise, todaysCardWeights, type CardWeightsReads } from '../src/lib/todays-card-weights'
import type { Exercise, ExerciseSetLog, MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, faults: string[] | boolean) => {
  ran++
  const bad = Array.isArray(faults) ? faults : faults ? [] : ['no']
  if (!bad.length) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}: ${bad.length} e.g. ${bad.slice(0, Number(process.env.SHOW ?? 4)).join(' | ')}`) }
}
const START = '2026-09-07T08:00:00.000Z', DAY0 = '2026-09-07', NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const people = JSON.parse(readFileSync('scripts/blueprint-people.json', 'utf8')) as UserProfile[]
const who = (name: string, over: Partial<UserProfile> = {}): UserProfile => ({ ...people.find(p => p.display_name === name)!, id: `p-${name}`, ...over })
const planFor = (p: UserProfile, source: 'old' | 'sheet', key = p.display_name ?? '?'): MesocycleWeek[] => {
  if (source === 'sheet') process.env.PLAN_SOURCE = 'blueprint'; else process.env.PLAN_SOURCE = 'scored'
  setRandomSource(seededRngFromKey(key))
  const weeks = generateMesocycle(p, structuredClone(generateExercisePlan(p, []).plan), [], undefined, START)
  resetRandomSource(); delete process.env.PLAN_SOURCE
  return weeks
}
const dateOf = (week: number, day: string) => addDays(DAY0, (week - 1) * 7 + NAMES.indexOf(day))
let n = 0
const set = (name: string, date: string, i: number, kg: number | null, reps: number, more: Partial<ExerciseSetLog> = {}): ExerciseSetLog => ({ id: `s${n++}`, profile_id: 'p', date, exercise_name: name, exercise_id: getExerciseId(name), set_number: i, weight_kg: kg, reps_completed: reps, rpe: null, session_id: `x-${date}`, logged_at: `${date}T18:0${i}:00Z`, ...more } as unknown as ExerciseSetLog)
const readsOf = (log: readonly ExerciseSetLog[], fail = false): CardWeightsReads => {
  const last = async (id: string, before: string) => { const mine = log.filter(r => r.exercise_id === id && r.date < before), d = mine.reduce((m, r) => (r.date > m ? r.date : m), ''); return mine.filter(r => r.date === d) }
  return {
    lastSessionSets: async (_u, id, before, o = {}) => { if (fail) { if (o.throwOnFail) throw new Error('no signal'); o.onFail?.(); return [] } return last(id, before) },
    sessionReader: (_u, id) => b => last(id, b), trainingRows: async () => [...log],
    recommendation: (u, name, date, high, ctx = {}) => getDoubleProgressionRecommendation(u, name, date, high, { ...ctx, readSets: b => last(getExerciseId(name), b) }),
  }
}
interface Row { week: number; day: string; ex: Exercise; row: Exercise; note?: string; held?: boolean }
/** Today's card for one day of the plan, off the log up to that morning. */
async function card(p: UserProfile, weeks: MesocycleWeek[], week: number, d: WorkoutDay, log: readonly ExerciseSetLog[], fail = false): Promise<Row[]> {
  const today = dateOf(week, d.day), w = weeks[week - 1], past = log.filter(r => r.date < today).map(r => r.date).sort()
  const layoff = layoffStatus(past.length ? past[past.length - 1] : null, today)
  const c = await todaysCardWeights({ profileId: p.id, today, liveWeek: week, workout: d, liveWeekPlan: w.days, mesocycle: weeks, planCreatedAt: START, currentWeek: w, profile: p, layoff }, readsOf(log, fail))
  return d.exercises.map(ex => ({ week, day: d.day, ex, row: liveRowExercise(ex, { progressedLoads: c.loads, progressedAddedLoads: c.added, layoff, profile: p, notes: c.notes }).rowEx, note: c.notes[ex.name]?.note, held: c.notes[ex.name]?.held }))
}
type Does = (week: number, ex: Exercise) => boolean
/** The whole plan, lived: what the card asks is what is ticked, at the top of the range with no effort answer, for the lifts `does` says. */
async function live(p: UserProfile, weeks: MesocycleWeek[], does: Does, to = 16, read: (rows: Row[]) => Row[] = r => r): Promise<Row[]> {
  const log: ExerciseSetLog[] = [], out: Row[] = []
  for (const w of weeks.slice(0, to)) for (const d of w.days.filter(x => x.exercises.length)) {
    const rows = read(await card(p, weeks, w.week_number, d, log))
    out.push(...rows)
    for (const r of rows) if (does(w.week_number, r.ex)) for (let i = 1; i <= r.row.sets; i++) log.push(set(r.ex.name, dateOf(w.week_number, d.day), i, r.row.per_set_load?.find(s => s.set_number === i)?.load_kg ?? r.row.suggested_load_kg ?? null, Number(String(r.row.reps).match(/\d+/g)?.pop() ?? 10), { added_load_kg: r.row.suggested_added_load_kg ?? null } as Partial<ExerciseSetLog>))
  }
  return out
}
const loading = (weeks: MesocycleWeek[], r: Row) => !weeks[r.week - 1].is_deload && !weeks[r.week - 1].isCalibrationWeek
const primer = (e: Exercise) => getExerciseEntry(e.name)?.mechanics_tier === 'primer'
/** The rises nobody earned: a row heavier than the first time the plan asked for that lift on that day, past one plate for the change of reps. */
const risen = (weeks: MesocycleWeek[], rows: Row[], not: (name: string) => boolean = () => true): string[] => rows.filter(r => loading(weeks, r) && !primer(r.ex) && not(r.ex.name)).flatMap(r => {
  const first = rows.find(f => f.ex.name === r.ex.name && f.day === r.day && loading(weeks, f))!, entry = getExerciseEntry(r.ex.name)!, at = `wk${r.week} ${r.day.slice(0, 3)} ${r.ex.name}`
  const out: string[] = []
  if ((r.row.suggested_added_load_kg ?? 0) > (first.row.suggested_added_load_kg ?? 0)) out.push(`${at} belt ${first.row.suggested_added_load_kg ?? 0} > ${r.row.suggested_added_load_kg}`)
  if ((r.row.suggested_assistance_kg ?? 0) < (first.row.suggested_assistance_kg ?? 0)) out.push(`${at} help ${first.row.suggested_assistance_kg} > ${r.row.suggested_assistance_kg}`)
  const a = first.row.suggested_load_kg, b = r.row.suggested_load_kg
  if (a == null || b == null || b <= a) return out
  const sameBlock = weeks[first.week - 1].block_number === weeks[r.week - 1].block_number, was = impliedMaxKg(a + smallestStepKg(entry), first.ex.reps, first.ex.intensity), now = impliedMaxKg(b, r.ex.reps, r.ex.intensity)
  return sameBlock || was == null || now == null || now > was * 1.01 ? [...out, `${at} ${a} x ${first.ex.reps} > ${b} x ${r.ex.reps}`] : out
})
const forecastRises = (weeks: MesocycleWeek[]) => weeks.slice(2).some((w, i) => w.days.some(d => d.exercises.some(e => (e.suggested_load_kg ?? 0) > (weeks[1].days.find(x => x.day === d.day)?.exercises.find(x => x.name === e.name)?.suggested_load_kg ?? Infinity)))) 

const warn = console.warn; console.warn = () => {}
async function main() {
  for (const source of ['old', 'sheet'] as const) {
    console.log(`\n${source === 'old' ? 'Today\'s engine' : 'Plans from the session sheet'}`)
    for (const [name, over] of [['Callum', {}], ['Luke', {}], ['Amy', {}], ['Karen', {}], ['Tom', {}], ['Marek', {}]] as [string, Partial<UserProfile>][]) {
      const p = who(name, over), weeks = planFor(p, source), rows = await live(p, weeks, () => false)
      check(`${name}, nothing ever ticked: no weight, belt or help moves against him from week 2 to 16 (${rows.length} rows; the forecast does climb)`, forecastRises(weeks) ? risen(weeks, rows) : ['the forecast never rises'])
      check(`...and the held row says so, on the card and in "why this weight"`, rows.filter(r => r.held).length > 10 && rows.filter(r => r.held).every(r => r.note!.startsWith(NO_SETS_LINE) && r.row.load_guidance === r.note) && !rows.some(r => r.held !== true && loading(weeks, r) && /goes up (one|by one)/.test(r.row.load_guidance ?? '') && r.row.suggested_load_kg != null && !primer(r.ex) && rows.some(f => f.ex.name === r.ex.name && f.week < r.week && loading(weeks, f))))
      check(`...a lighter week is still lighter`, rows.filter(r => weeks[r.week - 1].is_deload && r.row.suggested_load_kg != null && !primer(r.ex)).flatMap(r => { const before = rows.find(f => f.week === r.week - 1 && f.day === r.day && f.ex.name === r.ex.name)?.row.suggested_load_kg; return before != null && r.row.suggested_load_kg! > before ? [`wk${r.week} ${r.ex.name} ${before} > ${r.row.suggested_load_kg}`] : [] }))
    }
    const p = who('Callum'), weeks = planFor(p, source)
    const all = await live(p, weeks, () => true), lead = (rs: Row[], name: string, wk: number) => rs.find(r => r.week === wk && r.ex.name === name)?.row.suggested_load_kg ?? 0
    const main = weeks[2].days.flatMap(d => d.exercises).find(e => e.in_main_place || e.tier === 'tier_1_primary')!.name, later = [...new Set(weeks.slice(8, 11).flatMap(w => w.days.flatMap(d => d.exercises)).map(e => e.name))].includes(main) ? 11 : 7
    check(`every set ticked with nothing typed climbs as usual (${main} ${lead(all, main, 2)} to ${lead(all, main, later)}), and never says it is held`, lead(all, main, later) > lead(all, main, 2) * 1.05 && !all.some(r => r.held))
    const rowing = (name: string) => /\brows?\b|pulldown|pull-up|chin-up/i.test(name), some = await live(p, weeks, (_w, e) => !rowing(e.name))
    // (A lift never done may open above its own first week on the evidence of his other lifts, by one session's move at most; never by the date.)
    const over = some.filter(r => rowing(r.ex.name) && loading(weeks, r) && r.row.suggested_load_kg != null).flatMap(r => { const h = heldUntilDone(r.ex, weeks, weeks[r.week - 1])!.kg!; return r.row.suggested_load_kg! > h * 1.1 + smallestStepKg(getExerciseEntry(r.ex.name)!) / 2 ? [`wk${r.week} ${r.ex.name} ${r.row.suggested_load_kg} over ${h}`] : [] })
    check('he ticks everything but his rows and pulldowns: those hold, the rest climb', [...over, ...(lead(some, main, later) > lead(some, main, 2) * 1.05 ? [] : ['nothing climbed'])])
    const stopped = await live(p, weeks, w => w <= 2, 6), before = stopped.filter(r => r.week === 2)
    check('trained two weeks, then nothing for three: nothing he lifted goes past one step, and after ten days nothing rises at all', stopped.filter(r => r.week > 3 && !weeks[r.week - 1].is_deload && !primer(r.ex)).flatMap(r => { const was = Math.max(...before.filter(b => b.ex.name === r.ex.name).map(b => b.row.suggested_load_kg ?? 0)); return was > 0 && (r.row.suggested_load_kg ?? 0) > was ? [`wk${r.week} ${r.ex.name} ${was} > ${r.row.suggested_load_kg}`] : [] }))
    const blind = await card(p, weeks, 7, weeks[6].days.find(d => d.exercises.length)!, [], true)
    check('a log that could not be read is never called "no sets logged"', !blind.some(r => r.held))
  }

  console.log('\nThe roads with no log rule of their own')
  const p = who('Marek'), weeks = planFor(p, 'sheet'), day = (w: number) => weeks[w - 1].days.find(d => d.exercises.length)!
  const put = (w: number, e: Partial<Exercise> & { name: string }) => { const d = day(w); d.exercises = [{ ...d.exercises[0], per_set_load: undefined, suggested_added_load_kg: undefined, suggested_load_kg: undefined, slot: undefined, id: getExerciseId(e.name), weight_set_by_user: undefined, calibration_ramp: undefined, load_source: 'bodyweight_estimate', ...e } as Exercise] }
  const shown = async (w: number, log: ExerciseSetLog[] = []) => (await card(p, weeks, w, day(w), log))[0]
  for (const [w, kg, m] of [[2, 20, 30], [3, 22, 32], [5, 24, 34], [6, 26, 36], [7, 28, 38]]) put(w, { name: "Farmer's Walk", reps: `${m}m`, prescription_type: 'distance_load', suggested_load_kg: kg })
  check('a carry never done holds its weight, whatever the distance', (await shown(7)).row.suggested_load_kg === 20 && (await shown(7)).note === NO_SETS_LINE)
  check('...and the coach is told it is a start, never his own history', await (async () => { const d = day(7), c = await todaysCardWeights({ profileId: p.id, today: dateOf(7, d.day), liveWeek: 7, workout: d, liveWeekPlan: weeks[6].days, mesocycle: weeks, planCreatedAt: START, currentWeek: weeks[6], profile: p, layoff: layoffStatus(null, dateOf(7, d.day)) }, readsOf([])); return !liveLoadFactsFromCard(c, false).fromLog!.has("Farmer's Walk") })())
  const d5 = dateOf(5, day(5).day), carried = [1, 2, 3].map(i => set("Farmer's Walk", d5, i, 24, 34))
  check('a carry done in week 5 takes week 6\'s weight, and waits there', (await shown(6, carried)).row.suggested_load_kg === 26 && !(await shown(6, carried)).held && (await shown(7, carried)).row.suggested_load_kg! <= 26 && (await shown(7, carried)).note === NOT_SINCE_LINE)
  for (const [w, kg] of [[2, null], [3, null], [5, 2.5], [6, 2.5], [7, 5]] as [number, number | null][]) put(w, { name: 'Pull-Ups', reps: '6-8', prescription_type: 'reps', suggested_added_load_kg: kg ?? undefined })
  check('a belt he has not earned is not hung on him by the date', !((await shown(7)).row.suggested_added_load_kg))
  for (const [w, kg] of [[2, 80], [3, 82.5], [5, 85], [6, 87.5], [7, 90]]) put(w, { name: 'Barbell Bench Press', reps: '6-8', intensity: 'RPE 8', prescription_type: 'reps', suggested_load_kg: kg, load_source: 'known_weight' })
  check('a weight he gave at setup holds too', (await shown(7)).row.suggested_load_kg === 80 && (await shown(7)).note === NO_SETS_LINE)
  put(7, { name: 'Barbell Bench Press', reps: '6-8', intensity: 'RPE 8', prescription_type: 'reps', suggested_load_kg: 90, load_source: 'known_weight', weight_set_by_user: true })
  check('a weight he set himself is his', (await shown(7)).row.suggested_load_kg === 90)
  for (const w of [5, 6]) put(w, { name: 'Barbell Bench Press', reps: '3-5', intensity: 'RPE 8', prescription_type: 'reps', suggested_load_kg: 100, load_source: 'known_weight' })
  put(7, { name: 'Barbell Bench Press', reps: '3-5', intensity: 'RPE 8', prescription_type: 'reps', suggested_load_kg: 105, load_source: 'known_weight' })
  const fewer = (await shown(7)).row.suggested_load_kg!
  check(`the same strength said for fewer reps in a new block is not a rise (80 x 6-8 is ${fewer} x 3-5)`, fewer > 80 && fewer < 92 && impliedMaxKg(fewer, '3-5', 'RPE 8')! <= impliedMaxKg(80, '6-8', 'RPE 8')! + 0.01)
  const light = structuredClone(weeks[7]); light.days = light.days.map(d => ({ ...d, exercises: d.exercises.length ? [{ ...day(7).exercises[0], suggested_load_kg: 90 }] : [] }))
  check('a lighter week is a share of the weight it holds, not of the forecast', light.is_deload && heldUntilDone(light.days.find(d => d.exercises.length)!.exercises[0], weeks, light)!.kg! < fewer)
  const late = structuredClone(weeks.slice(0, 7)); for (const w of late) for (const d of w.days) for (const e of d.exercises) if (w.week_number < 7) e.name = 'Goblet Squat'
  const lone = late[6].days.find(d => d.exercises.length)!.exercises[0]; lone.climb_from = { kg: 85, reps: '3-5' }
  check('a lift new to the block starts without the climb nobody has lifted for', heldUntilDone(lone, late, late[6])!.kg === 85)
  check('broken: the forecast read as the card', risen(weeks, [2, 5].map(w => ({ week: w, day: day(w).day, ex: day(w).exercises[0], row: day(w).exercises[0] }))).length > 0)
  check('never over the printed number, and silent in the testing week', heldUntilDone({ ...day(7).exercises[0], suggested_load_kg: 40 }, weeks, weeks[6])!.kg === 40 && heldUntilDone(day(7).exercises[0], weeks, { ...weeks[0], isCalibrationWeek: true }) === null)
  console.warn = warn
  console.log(`\n${ran} checks ran, ${ran - failed} passed, ${failed} failed`)
  process.exit(failed ? 1 : 0)
}
void main()
