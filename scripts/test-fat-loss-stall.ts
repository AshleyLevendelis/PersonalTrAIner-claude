// ---------------------------------------------------------------------------
// Gate: the fat-loss stall tree (11 Dec 2026, the coaching rulebook's rank 10: N2, N18, C10, Part 4.5).
//
// Runs src/lib/fat-loss-trend.ts on constructed weigh-in series, food logs and step counts, the borderline ones
// included, and holds:
//   1. the stall is read from two 7-day averages two weeks apart, each from 3+ days of readings;
//   2. the borderline: 0.25% a week is NOT a stall, a hair under it is;
//   3. the log first (5 of 7 days each week, at most one weekend day missing), with nothing to apply;
//   4. then ONE small change, a trim or steps, never both applied; never below the floors;
//   5. a maintenance break only after a small change and 8+ weeks; never twice in a row;
//   6. one change at a time: nothing is read for 20 days after a change or a break;
//   7. too fast (over 1% a week) adds 150 back, once the first fortnight is past;
//   8. never cardio, never "you must not be logging";
//   9. SILENT: not fat loss, pregnant, under 18, BMI under 20, paused, a red flag's quiet, eating under the floor;
//  10. applying writes exactly one change, and the screen and the coach read one function (source checks).
// One exit, at the bottom. Every check runs every time.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { readFatLossTrend, applyFatLossOption, fatLossLine, fatLossContext, fatLossDoneLine, silenceReason, type FatLossInputs, type FatLossReading } from '../src/lib/fat-loss-trend'
import { getStaticDailyMacros, fatLossTarget, staticTDEEFor, resolveBodyMetrics } from '../src/lib/macro-calculator'
import { addDays } from '../src/lib/session-move'
import type { UserProfile } from '../src/lib/types'
import type { EatenDay } from '../src/lib/meal-store'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const raw = (p: string) => { try { return readFileSync(join(ROOT, p), 'utf8') } catch { return '' } }
let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}

const TODAY = '2026-12-11' // a Friday
const profile = (o: Partial<UserProfile> = {}): UserProfile => ({
  age: 35, gender: 'male', height_cm: 178, weight_kg: 90, activity_level: 'moderate', fitness_goal: 'fat_loss',
  preferred_time: 'morning', bmr: 0, tdee: 0, equipment_access: 'full_gym', injuries: [], training_style: 'hybrid',
  training_experience: 'intermediate', session_duration_preference: '45-60', workout_split_preference: 'upper_lower',
  training_days: [], weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate',
  conditioning_preference: 'tolerate', created_at: '2026-09-01T09:00:00Z', ...o,
} as UserProfile)

/** A reading every day for 21 days: `recent` kg over the last seven, `earlier` over the seven ending two weeks ago. */
function series(earlier: number, recent: number, opts: { recentDays?: number; earlierDays?: number } = {}): { date: string; kg: number }[] {
  const out: { date: string; kg: number }[] = []
  for (let k = 0; k < (opts.recentDays ?? 7); k++) out.push({ date: addDays(TODAY, -k), kg: recent })
  for (let k = 14; k < 14 + (opts.earlierDays ?? 7); k++) out.push({ date: addDays(TODAY, -k), kg: earlier })
  for (let k = 7; k < 14; k++) out.push({ date: addDays(TODAY, -k), kg: (earlier + recent) / 2 })
  return out
}
/** 14 finished days of food, each `kcal`, leaving out the dates in `skip`. */
function food(kcal: number, skip: string[] = []): Record<string, EatenDay> {
  const out: Record<string, EatenDay> = {}
  for (let k = 1; k <= 14; k++) { const d = addDays(TODAY, -k); out[d] = skip.includes(d) ? { kcal: 0, protein: 0, carbs: 0, fat: 0, meals: 0 } : { kcal, protein: 180, carbs: 220, fat: 70, meals: 3 } }
  return out
}
const stepsAt = (n: number, days = 14) => Array.from({ length: days }, (_, k) => ({ date: addDays(TODAY, -1 - k), steps: n }))
const target = (p: UserProfile) => getStaticDailyMacros(p)!.calories
const input = (o: Partial<FatLossInputs> & { p?: UserProfile } = {}): FatLossInputs => {
  const p = o.p ?? profile()
  return { profile: p, today: TODAY, weighIns: series(90, 90), eaten: food(target(p)), steps: stepsAt(7000), stepTarget: 8000, weightKg: p.weight_kg, ...o }
}
const read = (o: Parameters<typeof input>[0] = {}) => readFatLossTrend(input(o))

// The weekend days in the 14 finished days before Friday 11 Dec: Sat 28 Nov, Sun 29 Nov, Sat 5 Dec, Sun 6 Dec.
const WEEKENDS = ['2026-11-28', '2026-11-29', '2026-12-05', '2026-12-06']

console.log('\n1. A flat trend over two weeks is a stall, read from two 7-day averages')
{
  const r = read()
  check('flat at 90 kg for three weeks, a full log: the small-change step', r?.step === 'small_change', r)
  check('...its averages are 90 and 90, rate 0', r?.earlierAvgKg === 90 && r?.recentAvgKg === 90 && r?.ratePerWeek === 0, r)
  check('...a loss of 0.5% a week (90 -> 89.1 over two weeks) is on track: nothing said', read({ weighIns: series(90, 89.1) }) === null)
  check('...a GAIN over two weeks is a stall too', read({ weighIns: series(90, 90.8) })?.step === 'small_change')
  check('readings on only 2 days in the last week: no reading', read({ weighIns: series(90, 90, { recentDays: 2 }) }) === null)
  check('...on 3 days: a reading', read({ weighIns: series(90, 90, { recentDays: 3 }) })?.step === 'small_change')
  check('readings on only 2 days of the earlier week: no reading', read({ weighIns: series(90, 90, { earlierDays: 2 }) }) === null)
  check('no readings older than a week: no reading', read({ weighIns: series(90, 90).filter(w => w.date >= addDays(TODAY, -6)) }) === null)
}

console.log('\n2. The borderline: 0.25% a week is not a stall, a hair under it is')
{
  // 100 kg, so the arithmetic is exact: 0.25% a week over two weeks is 0.5 kg.
  const p100 = profile({ weight_kg: 100 })
  const at = (recent: number) => read({ p: p100, weighIns: series(100, recent), eaten: food(target(p100)) })
  check('100 -> 99.5 (exactly 0.25% a week): not a stall', at(99.5) === null, at(99.5))
  check('100 -> 99.55 (0.225% a week): a stall', at(99.55)?.step === 'small_change', at(99.55))
  check('100 -> 99 (exactly 0.5%): on track', at(99) === null)
  check('90 -> 89.6 (0.22% a week): a stall', read({ weighIns: series(90, 89.6) })?.step === 'small_change')
}

console.log('\n3. The log first, and nothing to apply until it is whole')
{
  const skip3 = [addDays(TODAY, -1), addDays(TODAY, -2), addDays(TODAY, -3)]
  const r = read({ eaten: food(2400, skip3) })
  check('3 days missing in the last week (4 of 7): the log step', r?.step === 'logging' && r.options.length === 0, r)
  check('...2 days missing (5 of 7): not the log step', read({ eaten: food(2400, skip3.slice(0, 2)) })?.step === 'small_change')
  check('two weekend days missing (12 of 14 logged): the log step', read({ eaten: food(2400, WEEKENDS.slice(0, 2)) })?.step === 'logging')
  check('one weekend day missing: not the log step', read({ eaten: food(2400, WEEKENDS.slice(0, 1)) })?.step === 'small_change')
  // Four part-logged days (900, under half the target) in the last week, the rest whole: the mean stays above his floor,
  // so the reading is given, and those days do not count as logged.
  const partial = food(2400)
  for (let k = 1; k <= 4; k++) partial[addDays(TODAY, -k)] = { kcal: 900, protein: 60, carbs: 90, fat: 30, meals: 1 }
  const thin = read({ eaten: partial })
  check('days logged at under half the target count as not logged (the week line\'s rule): the log step', thin?.step === 'logging' && thin.logging.weekB === 3, thin?.logging)
  check('a food read that failed gives no reading at all, never a trim', read({ eaten: null }) === null)
  const line = fatLossLine(r!)
  check('the log line says the count and asks for a full week, weekends and meals out included', /11 of the last 14 days/.test(line) && /weekends/.test(line) && /meals out/.test(line), line)
}

console.log('\n4. ONE small change: a trim or steps, his pick, never below the floors')
{
  const r = read() ?? { options: [] } as unknown as FatLossReading
  check('both are offered, the trim first', r.options.map(o => o.kind).join(',') === 'trim,steps', r.options)
  check('the trim is 150 kcal a day', r.options[0]?.kcal === 150)
  check('steps are 1,500 above his own 14-day average of 7,000: 8,500', r.options[1]?.stepTarget === 8500, r.options[1])
  const noAvg = read({ steps: stepsAt(7000, 5), stepTarget: 8000 })
  check('with under 7 days of steps, 1,500 above his target (8,000 -> 9,500)', !!noAvg && noAvg.stepsBaseline === null && noAvg.options.find(o => o.kind === 'steps')?.stepTarget === 9500, noAvg.options)
  const under = read({ steps: stepsAt(5000), stepTarget: 10000 })
  check('an average far under his target sets no LOWER target (no steps option)', !!under && !under.options.some(o => o.kind === 'steps'), under.options)
  // A small sedentary man held at 1,800 (macro-calculator.ts): no room for a trim, so steps only.
  const small = profile({ weight_kg: 70, height_cm: 175, age: 40, activity_level: 'sedentary' })
  const rs = read({ p: small })
  check('a man already at 1,800 gets no trim, only steps', !!rs && !rs.options.some(o => o.kind === 'trim') && rs.options.some(o => o.kind === 'steps'), rs?.options)
  const p = profile({ weight_kg: 80, activity_level: 'light' })
  const plain = read({ p, weighIns: series(80, 80), eaten: food(target(p)) }) ?? { options: [], targetKcal: 0 } as unknown as FatLossReading
  check('the trim never takes the target under 1,800 for a man', plain.targetKcal > 0 && plain.options.every(o => o.kind !== 'trim' || (o.targetAfter ?? 0) >= 1800), plain)
  // Room of 120 under the floor: a trim already in force leaves 120, so the trim offered is 120, not 150.
  // Room is measured on the calculator's own fat-loss target (before the macro split re-derives what he sees).
  const pm = resolveBodyMetrics(p)!
  const room = fatLossTarget(staticTDEEFor(p, pm), pm).target - 1800
  const near = profile({ weight_kg: 80, activity_level: 'light', created_at: addDays(TODAY, -42) + 'T09:00:00Z', calorie_adjustment: { trimKcal: room - 120, changes: 1, last: { kind: 'trim', on: addDays(TODAY, -30) } } })
  const r120 = read({ p: near, weighIns: series(80, 80), eaten: food(target(near)) })
  check('with 120 kcal of room left above the floor, the trim offered is 120', r120?.options.find(o => o.kind === 'trim')?.kcal === 120, { room, r120: r120?.options, target: r120?.targetKcal })
  const near90 = profile({ weight_kg: 80, activity_level: 'light', created_at: addDays(TODAY, -42) + 'T09:00:00Z', calorie_adjustment: { trimKcal: room - 90, changes: 1, last: { kind: 'trim', on: addDays(TODAY, -30) } } })
  const r90 = read({ p: near90, weighIns: series(80, 80), eaten: food(target(near90)) })
  check('with 90 kcal of room (under 100), no trim is offered, steps are', r90?.step === 'small_change' && !r90.options.some(o => o.kind === 'trim'), r90?.options)
  const all = read({ steps: [], stepTarget: 50000 })
  check('with no room for steps (target at the top of the range) and a trim, the trim alone', all?.options.map(o => o.kind).join(',') === 'trim', all?.options)
}

console.log('\n5. A maintenance break comes after a small change, with 8+ weeks of dieting, never twice running')
{
  const trimmedLongAgo = { trimKcal: 150, changes: 1, last: { kind: 'trim' as const, on: addDays(TODAY, -25) } }
  check('no change made yet, 14 weeks in: a small change first', read({ p: profile() })?.step === 'small_change')
  const r = read({ p: profile({ calorie_adjustment: trimmedLongAgo }) })
  check('one trim 25 days ago, 14 weeks in, still flat: the break', r?.step === 'maintenance_break' && r.options[0].kind === 'break', r)
  check('...two weeks, from today to 13 days on', r?.options[0].breakFrom === TODAY && r?.options[0].breakUntil === addDays(TODAY, 13), r?.options)
  check('one trim, but only 6 weeks in: another small change, not a break', read({ p: profile({ created_at: addDays(TODAY, -42) + 'T09:00:00Z', calorie_adjustment: trimmedLongAgo }) })?.step === 'small_change')
  const afterBreak = { trimKcal: 150, changes: 2, breakFrom: addDays(TODAY, -40), breakUntil: addDays(TODAY, -27), last: { kind: 'break' as const, on: addDays(TODAY, -40) } }
  check('the last change was a break: a small change next, never a second break', read({ p: profile({ calorie_adjustment: afterBreak }) })?.step === 'small_change')
}

console.log('\n6. One change at a time: nothing is read for 20 days after a change or a break')
{
  const at = (days: number) => profile({ calorie_adjustment: { trimKcal: 150, changes: 1, last: { kind: 'trim', on: addDays(TODAY, -days) } } })
  check('a trim 10 days ago: nothing', read({ p: at(10) }) === null)
  check('a trim 14 days ago: still nothing (never a second change inside two weeks)', read({ p: at(14) }) === null)
  check('a trim 19 days ago: nothing', read({ p: at(19) }) === null)
  check('a trim 20 days ago: read again', read({ p: at(20) }) !== null)
  const breaking = profile({ calorie_adjustment: { trimKcal: 0, changes: 1, breakFrom: addDays(TODAY, -3), breakUntil: addDays(TODAY, 10), last: { kind: 'break', on: addDays(TODAY, -3) } } })
  check('during a break: nothing', read({ p: breaking }) === null)
  const bareBreak = profile({ calorie_adjustment: { trimKcal: 0, breakFrom: addDays(TODAY, -3), breakUntil: addDays(TODAY, 10) } })
  check('during a break stored with no record of the change: still nothing', read({ p: bareBreak }) === null)
  const ended = profile({ calorie_adjustment: { trimKcal: 0, changes: 1, breakFrom: addDays(TODAY, -40), breakUntil: addDays(TODAY, -6), last: { kind: 'break', on: addDays(TODAY, -40) } } })
  check('a break that ended 5 days ago: nothing yet', read({ p: ended }) === null)
  // Applied through the real write, the reading the same day is silent.
  const opt = read()?.options[0] ?? { kind: 'trim' as const, kcal: 150 }
  const w = applyFatLossOption(opt, null, null, TODAY)
  check('the day a trim is applied, the next reading is silent', read({ p: profile({ calorie_adjustment: w.adjustment }) }) === null, w)
}

console.log('\n7. Too fast: over 1% a week adds 150 back, once the first fortnight is past')
{
  const r = read({ weighIns: series(90, 87.9) })
  check('90 -> 87.9 (1.17% a week), 14 weeks in: add 150 back', r?.step === 'too_fast' && r.options[0].kind === 'add_back' && r.options[0].kcal === 150, r)
  check('...not gated on the log (adding food never is)', read({ weighIns: series(90, 87.9), eaten: food(2400, WEEKENDS) })?.step === 'too_fast')
  check('90 -> 88.2 (exactly 1%): nothing', read({ weighIns: series(90, 88.2) }) === null)
  check('three weeks after starting (water first): nothing', read({ weighIns: series(90, 87.9), p: profile({ created_at: addDays(TODAY, -21) + 'T09:00:00Z' }) }) === null)
  check('no start date known: nothing', read({ weighIns: series(90, 87.9), p: profile({ created_at: undefined }) }) === null)
}

console.log('\n8. Never cardio, never blame')
{
  const readings: FatLossReading[] = [read()!, read({ eaten: food(2400, WEEKENDS) })!, read({ weighIns: series(90, 87.9) })!,
    read({ p: profile({ calorie_adjustment: { trimKcal: 150, changes: 1, last: { kind: 'trim', on: addDays(TODAY, -25) } } }) })!]
  check('four readings, one of each step', readings.every(Boolean) && new Set(readings.map(r => r.step)).size === 4, readings.map(r => r?.step))
  const words = readings.filter(Boolean).flatMap(r => [fatLossLine(r), fatLossContext(r), ...r.options.map(o => fatLossDoneLine(o, r.targetKcal, o.targetAfter ?? r.targetKcal))]).join('\n')
  check('no line says cardio, a run, HIIT, intervals or "do more"', !/cardio|\brun\b|running|hiit|interval|do more/i.test(words), words.match(/cardio|\brun\b|running|hiit|interval|do more/i))
  check('no line says he must not be logging properly', !/must not be logging|not logging properly|be honest/i.test(words))
  check('every option kind in the tree is one of the four the rulebook names', readings.every(r => !!r && r.options.every(o => ['trim', 'steps', 'break', 'add_back'].includes(o.kind))))
}

console.log('\n9. SILENT, with no reading and no number')
{
  const silent = (label: string, o: Parameters<typeof input>[0], reason: string) => {
    const i = input(o)
    check(`${label}: no reading`, readFatLossTrend(i) === null && silenceReason(i) === reason, { reason: silenceReason(i), reading: readFatLossTrend(i) })
  }
  check('(the same inputs, unsilenced, DO give a reading)', read() !== null)
  silent('a muscle-gain goal', { p: profile({ fitness_goal: 'hypertrophy' }) }, 'not a fat-loss goal')
  silent('pregnant', { p: profile({ gender: 'female', health_conditions: ['pregnancy'] }) }, 'not a fat-loss goal')
  silent('17 years old', { p: profile({ age: 17 }) }, 'under 18')
  // BMI 19.9: 63 kg at 178 cm.
  silent('BMI 19.9', { p: profile({ weight_kg: 63 }), weighIns: series(63, 63) }, 'already lean')
  check('...BMI 20.2 (64 kg) is read', read({ p: profile({ weight_kg: 64 }), weighIns: series(64, 64), eaten: food(target(profile({ weight_kg: 64 }))) }) !== null)
  silent('a paused plan', { p: profile({ plan_paused_since: '2026-12-01' }) }, 'plan paused')
  silent('a red flag\'s quiet', { quiet: true }, 'quiet')
  silent('logging well under his floor (1,200 a day for a man)', { eaten: food(1200) }, 'eating under the floor')
}

console.log('\n10. Applying writes one change; both surfaces read one function')
{
  const [trim, walk] = read()?.options ?? []
  const t = applyFatLossOption(trim ?? { kind: 'trim', kcal: 150 }, { trimKcal: 100, changes: 1 }, null, TODAY)
  check('a trim adds to the trim in force and counts one change', t.adjustment.trimKcal === 250 && t.adjustment.changes === 2 && t.adjustment.last?.kind === 'trim' && t.adjustment.last.on === TODAY && t.stepTarget === undefined, t)
  const s = applyFatLossOption(walk ?? { kind: 'steps', stepTarget: 0 }, null, 9000, TODAY)
  check('steps set the step target, keep the trim, and remember the target they replaced', s.stepTarget === 8500 && s.adjustment.trimKcal === 0 && s.adjustment.last?.previousStepTarget === 9000, s)
  const b = applyFatLossOption({ kind: 'add_back', kcal: 150 }, { trimKcal: 0 }, null, TODAY)
  check('adding back is a negative trim', b.adjustment.trimKcal === -150, b)

  const app = raw('src/App.tsx').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const store = raw('src/lib/fat-loss-store.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const hook = raw('src/hooks/useFatLossTrend.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  check('App reads the trend once, through the shared hook and loader (useFatLossTrend(, loadFatLossTrend(, readFatLossTrend(', /useFatLossTrend\(/.test(app) && /loadFatLossTrend\(/.test(hook) && /return readFatLossTrend\(/.test(store))
  check('App applies and undoes through the one shared controller (makeFatLossController(), handed to both', /makeFatLossController\(/.test(hook) && /fatLossState\.controller/.test(app) && (app.match(/fatLoss=\{fatLossController\}/g) ?? []).length === 2)
  check('App hands the same reading to Nutrition and to the coach', /fatLossTrend=\{/.test(app) && /<ChatAssistant[\s\S]*fatLossTrend=\{/.test(app), null)
  const chat = raw('src/components/ChatAssistant.tsx')
  check('the coach is sent the reading in its own field, from fatLossContext(', /fat_loss_context:/.test(chat) && /fatLossContext\(/.test(chat))
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1) }
console.log('\nAll fat-loss stall checks passed.\n')
