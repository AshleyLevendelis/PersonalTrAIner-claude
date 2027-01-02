// test:session-blueprints. The week the blueprints give (src/lib/session-blueprints.ts, blueprint-week.ts;
// docs/plans/session-blueprints/blueprints.md), on the people in blueprint-people.json and on a grid of kit, injury, level,
// days, goal, window and block. Section 6 breaks the week once for every check and confirms that check fails. Section 7 does the same for
// whole 16-week plans with their weights, made by the app's own generator with PLAN_SOURCE=blueprint.
import { readFileSync } from 'fs'
import { EXERCISE_DATABASE, getExerciseEntry, isContraindicatedFor, isIndicatedFor } from '../src/lib/exercise-db'
import { carriesExternalLoad, generateExercisePlan, generateMesocycle, getConstrainedPool, getFlaggedJoints, resetRandomSource, sessionSetCap, setRandomSource, soreBackTrunkOut } from '../src/lib/exercise-plan'
import { estimateRequiredDaySeconds } from '../src/lib/session-duration'
import { getEquipmentFloorKg, impliedMaxKg, prescribeLoad, isPerSideLoad, loadingMode, smallestStepKg } from '../src/lib/load-prescription'
import { HEALTH_NOT_READ, lateInPregnancy, healthConditionsOf, isPregnant } from '../src/lib/health-conditions'
import { dayIndex, hardSportDays } from '../src/lib/hard-days'
import { onRackOf } from '../src/lib/dumbbell-rack'
import { dayHasSession } from '../src/lib/day-verbs'
import { scorePlan } from '../src/lib/quality-score'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { blueprintBlocks, blueprintWeek, bodyReps, type BlueprintDay, type BlueprintRow, type BlueprintWeek } from '../src/lib/blueprint-week'
import { climbsToOwnPrice, sheetLoads } from '../src/lib/blueprint-load'
import { effortLabel } from '../src/lib/blueprint-plan'
import { MAIN_LIFT_VARIATIONS } from '../src/lib/main-lift-variation'
import { DAY_TYPES, DELTS, LIGHT, EFFORT, PRICES, RELATED, REPS, SETS, SLOTS, SPLITS, UNLOADED_REPS, WARMUPS, WINDOWS, type Goal, type Level, type SlotId } from '../src/lib/session-blueprints'
import { PELVIC_FLOOR_WARMUP_ITEM, pregnancyExclusion, PREGNANCY_LATE_EXCLUDED } from '../src/lib/pregnancy-rules'
import { blocksFor, crowd, GENERAL } from './blueprint-crowd'
import type { Exercise, MesocycleWeek, SessionDuration, UserProfile, WorkoutDay } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, faults: string[] | boolean, detail = '') => {
  ran++
  const bad = Array.isArray(faults) ? faults : faults ? [] : [detail || 'no']
  if (bad.length === 0) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}: ${bad.length} e.g. ${bad.slice(0, Number(process.env.SHOW ?? 4)).join(' | ')}`) }
}

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const PATTERN: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] }
/** What is wrong with a beginner's optional walks on rest days: read off the days alone, with no help from the code that placed them. */
const walkFaults = (p: UserProfile, walks: string[]): string[] => {
  const free = WEEK.filter((d, i) => !p.training_days.find(t => t.day === d)?.available && !hardSportDays(p.concurrent_activities).has(i)), next = (a: string, b: string) => [1, 6].includes(Math.abs(WEEK.indexOf(a) - WEEK.indexOf(b)))
  const two = free.length >= 3 && free.some(a => free.some(b => a !== b && !next(a, b))), want = two ? 2 : free.length >= 2 ? 1 : 0
  return [...(walks.length === want ? [] : [`${walks.length} walks, ${want} fit`]), ...walks.filter(d => !free.includes(d)).map(d => `a walk on ${d}`), ...(walks.some(a => walks.some(b => next(a, b))) ? ['two days running'] : []), ...(walks.length && free.length - walks.length < 1 ? ['no rest day left'] : [])]
}
const on = (n: number) => WEEK.map((day, i) => ({ day, available: PATTERN[n].includes(i) }))
const person = (over: Partial<UserProfile> = {}): UserProfile => ({
  age: 34, gender: 'male', height_cm: 178, weight_kg: 78, activity_level: 'moderate', fitness_goal: 'hypertrophy', start_preference: 'train', equipment_access: 'full_gym', training_days: on(3),
  preferred_time: 'morning', dietary_preferences: [], session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation', macro_calculation_mode: 'STANDARD_STATIC',
  training_style: 'hybrid', training_experience: 'intermediate', coaching_persona: 'supportive', injuries: [], health_conditions: [], recovery_capacity: 'moderate', conditioning_preference: 'tolerate', ...over,
} as UserProfile)

interface Case { id: string; p: UserProfile; w: BlueprintWeek; block: number }
const rowsOf = (w: BlueprintWeek) => w.days.flatMap(d => d.rows)
const INJURIES = ['', 'lower_back', 'shoulders', 'knees', 'wrists', 'elbows', 'hips', 'neck', 'ankles']
const KITS = ['full_gym', 'home_gym', 'minimalist', 'bodyweight'] as const
const LEVELS: Level[] = ['beginner', 'novice', 'intermediate', 'advanced']
const GOALS: Goal[] = ['hypertrophy', 'fat_loss', 'functional', 'conditioning']
const WINS: SessionDuration[] = ['20-30', '30-45', '45-60', '60-90', '90+']

const cases: Case[] = [], uncovered: string[] = []
const add = (id: string, p: UserProfile, block = 1) => { const w = blueprintWeek(p, block); if (w.covered) cases.push({ id, p, w, block }); else uncovered.push(`${id}: ${w.why}`) }
const people = JSON.parse(readFileSync('scripts/blueprint-people.json', 'utf8')) as UserProfile[]
for (const p of people) for (const block of [1, 2, 3, 4]) add(`${p.display_name} block ${block}`, p, block)
const named = cases.length
for (const block of [1, 2]) for (const days of [2, 3, 4]) add(`full body chosen ${days}d b${block}`, person({ workout_split_preference: 'full_body', training_days: on(days) }), block)
let turn = 0
for (const equipment_access of KITS) for (const injury of INJURIES) for (const training_experience of LEVELS) for (const days of [2, 3, 4, 5, 6]) {
  // Goal, window, block, sex and age turn at different speeds, so every pair of answers meets.
  const k = turn++
  add(`${equipment_access}/${injury || 'well'}/${training_experience}/${days}d/${GOALS[k % 4]}/${WINS[(k >> 1) % 5]}/b${1 + (k % 7) % 4}${k % 6 === 5 ? '/63' : ''}`, person({
    equipment_access, injuries: injury ? [injury] : [], training_experience, training_days: on(days), fitness_goal: GOALS[k % 4], session_duration_preference: WINS[(k >> 1) % 5],
    gender: k % 3 ? 'male' : 'female', weight_kg: k % 3 ? 82 : 64, age: k % 6 === 5 ? 63 : 34, training_style: (['hybrid', 'bodybuilding', 'functional'] as const)[k % 3], recovery_capacity: (['moderate', 'high', 'low', 'moderate', 'moderate'] as const)[k % 5],
  }), 1 + (k % 7) % 4)
}
const full = (c: Case) => WINDOWS[c.p.session_duration_preference].min >= 45
const learner = (c: Case) => c.p.training_experience === 'beginner' || ((c.p.age ?? 0) >= 60 && c.p.training_experience === 'novice')
const gap = (c: Case, ...slots: SlotId[]) => c.w.leftOut.some(l => slots.includes(l.slot) && l.words.length > 10)
/** A day or slot the sheet does not hold for a week this short is a gap of the sheet, said in blueprints.md (c). */
const floorOnly = (c: Case) => c.p.training_days.filter(d => d.available).length < 3 || !full(c) || c.p.recovery_capacity === 'low' || c.w.days.length < 3

console.log('test:session-blueprints\n\n1. The data')
const known = new Set(EXERCISE_DATABASE.map(e => e.name))
const listed = (s: SlotId): string[] => { const x = SLOTS[s]; return [...Object.values(x.names).flat(), ...Object.values(x.lead ?? {}).flat(), ...(x.paired ?? []), ...(x.supported ?? []), ...(x.steady ?? []), ...(x.orElse ?? []), ...Object.values(x.sore ?? {}).flat(), ...(x.last ?? []), ...[...(x.ladder ?? []), ...(x.ladderWith ?? []).flatMap(l => l.steps)].map(n => n.split(': ')[0])] }
check('every name on a slot is in the catalogue', (Object.keys(SLOTS) as SlotId[]).flatMap(s => listed(s).filter(n => !known.has(n) && !getExerciseEntry(n)).map(n => `${s} ${n}`)))
check('every warm-up name is in the catalogue', Object.values(WARMUPS).flatMap(x => [...x.pulse, ...x.drills]).filter(n => !getExerciseEntry(n)))
const sheet = readFileSync('docs/plans/session-blueprints/blueprints.md', 'utf8')
check('the sheet names every exercise the data uses', [...new Set((Object.keys(SLOTS) as SlotId[]).flatMap(listed))].filter(n => !sheet.includes(`\`${n}\``)))
check('a landmine press is never on the list for a day\'s overhead press, nor a bodyweight calf raise beside a loaded one', (['gym', 'home', 'dumbbell'] as const).flatMap(k => [...(SLOTS['V-PRESS'].names[k].includes('Landmine Press') ? [`${k} landmine`] : []), ...(SLOTS.CALF.names[k].some(n => /Bodyweight/.test(n)) ? [`${k} calf`] : [])]))
check('no front raise and no shrug on any list', (Object.keys(SLOTS) as SlotId[]).flatMap(listed).filter(n => /front raise|shrug/i.test(n)))
check('every day type is led by one tier 1 place (the easy days excepted), and only a push day holds three presses', Object.entries(DAY_TYPES).flatMap(([id, d]) => {
  const presses = new Set(d.places.filter(x => ['H-PRESS', 'INCLINE', 'V-PRESS'].includes(x.slot)).map(x => x.slot)).size
  return [...(!d.places.some(x => x.tier === 1) && !/Easy|Goal/.test(id) ? [`${id} no lead`] : []), ...(presses > 2 && !['Push', 'Push 2'].includes(id) ? [`${id} ${presses} presses`] : [])]
}))

// ------------------------------------------------------------------------------------------------ the checks on a week
type Rule = (c: Case) => string[]
const onList: Rule = c => rowsOf(c.w).filter(r => !listed(r.slot).includes(r.base ?? r.name) || (r.base && !(r.tier === 1 && !learner(c) && MAIN_LIFT_VARIATIONS[r.base]?.includes(r.name)))).map(r => `${c.id} ${r.slot} ${r.name}`)
const stoodIn: Rule = c => rowsOf(c.w).filter(r => r.for && !(SLOTS[r.for].standIn ?? []).includes(r.slot) && !(c.p.equipment_access !== 'full_gym' && ['intermediate', 'advanced'].includes(c.p.training_experience!) && SLOTS[r.for].legs && ['SQUAT', 'SINGLE-LEG'].includes(r.slot))).map(r => `${c.id} ${r.for} became ${r.slot}`)
const FAST: SlotId[] = ['POWER', 'JUMP', 'ROTATION']
/** A body-weight move asks for no more than the person's own strength allows, so its range may sit under the written one. */
const brought = (c: Case, r: BlueprintRow) => { const most = bodyReps(c.p, r.name); return most != null && Number(r.reps.split('-')[1]) <= Math.max(most, 9) }
/** What a style makes of the day's first lift, past a beginner: functional heavy, hybrid between, bodybuilding as the rest. */
const heavyLead = (c: Case): string[] => { const st = c.p.training_style ?? 'hybrid', up = ['intermediate', 'advanced'].includes(c.p.training_experience!)
  if ((c.p.age ?? 0) >= 60 && !learner(c)) return ['6-8', '6-10']
  return learner(c) || c.p.fitness_goal === 'conditioning' ? [] : st === 'functional' ? (up ? [REPS.strong[0], REPS.firm[0]] : [REPS.firm[0]]) : st === 'hybrid' && (up || c.p.fitness_goal === 'functional') ? [REPS.firm[0]] : [] }
const dose: Rule = c => c.w.days.flatMap(d => d.rows.flatMap(r => {
  const digits = SETS[c.p.fitness_goal as Goal][learner(c) || ((c.p.age ?? 0) >= 60 && !full(c) && c.p.session_duration_preference === '20-30') ? 'beginner' : c.p.training_experience as Level][c.p.session_duration_preference].split('').map(Number)
  const place = DAY_TYPES[d.type].places.filter(x => x.slot === (r.for ?? r.slot))
  const allowed = new Set(place.flatMap(x => [x.sets === 'lead' ? digits[0] : x.sets ?? digits[x.tier - 1], ...(x.more || x.tier > 1 ? [(typeof x.sets === 'number' ? x.sets : digits[x.tier - 1]) + 1] : []), ...(x.late && c.block >= 3 ? [x.late] : []), ...(x.tier === 1 && c.block === 3 && !learner(c) && c.p.training_experience !== 'novice' ? [Math.min(5, digits[0] + 1)] : [])]))
  if (r.for && r.for !== r.slot) { allowed.add(digits[2]); allowed.add(digits[2] + 1) }
  // (A pair a few minutes over the clock gives up a set off both halves, never under two.)
  if (r.pair) for (const n of [...allowed]) if (n > 2) allowed.add(n - 1)
  // (A sore back's or hip's week, a pregnancy's, or a kit with nothing loaded for a place: another slot stands there, and the curl takes the hinge's fourth set.)
  if (c.p.injuries?.length || c.p.equipment_access !== 'full_gym' || place.length === 0) for (const n of [2, 3, 4]) allowed.add(n)
  // (Low recovery: two sets of a small lift.)
  if (c.p.recovery_capacity === 'low' && r.tier === 3) allowed.add(2)
  if (r.slot === 'BALANCE') { allowed.clear(); allowed.add(2) }
  const bad: string[] = []
  if (!allowed.has(r.sets)) bad.push(`${c.id} ${r.name} ${r.sets} sets`)
  if (!r.reps.endsWith(' s') && !FAST.includes(r.slot)) {
    const rows: readonly string[] = LIGHT.has(r.slot) ? REPS.light : r.tier === 3 ? REPS.small : [...(learner(c) ? REPS.learner : REPS.big), ...(/Pull-Ups|Chin-Ups/.test(r.name) ? REPS.pull : []), ...(r.tier === 1 ? heavyLead(c) : []), ...(SLOTS[r.slot].legs && c.p.injuries?.some(x => ['knees', 'lower_back', 'hips'].includes(x)) ? REPS.soreLegs : []), ...(r.tier === 1 && c.p.fitness_goal === 'conditioning' && c.p.training_experience === 'advanced' ? REPS.sport : [])]
    const [lo, hi] = r.reps.split('-').map(Number)
    const e = getExerciseEntry(r.name)!, free = !carriesExternalLoad(e) || e.equipment.every(q => q === 'resistance band')
    const [no, yes] = [rows, Object.values(UNLOADED_REPS).filter((u): u is typeof UNLOADED_REPS['legs'] => typeof u === 'string').flatMap(u => [0, 2, 4, 6].map(up => u.split('-').map(n => Math.min(up > 2 ? 20 : UNLOADED_REPS.most, Number(n) + up)).join('-')))]
    if (!(free ? [...no, ...yes] : no).includes(r.reps) && !(free && hi <= 20 && lo < hi) && !((c.p.age ?? 0) >= 60 && lo === 6 && hi >= 8) && !brought(c, r)) bad.push(`${c.id} ${r.name} ${r.reps}`)
    if (c.p.training_experience === 'beginner' && lo < 8 && !brought(c, r)) bad.push(`${c.id} beginner ${r.name} ${r.reps}`)
    if (carriesExternalLoad(e) && lo < 8 && !rows.includes('4-6') && !(r.tier === 1 && heavyLead(c).includes(r.reps)) && !brought(c, r)) bad.push(`${c.id} under eight ${r.name}`)
    if (!Object.values(EFFORT).flat(2).includes(r.effort) && !['3', '4'].includes(r.effort)) bad.push(`${c.id} effort ${r.effort}`)
  } else if (r.reps.endsWith(' s') && /^\d/.test(r.effort)) bad.push(`${c.id} a hold in reps left ${r.name}`)
  // (Twenty to thirty minutes holds its arms at 45 s between the halves of a pair: two minutes before the same muscle again.)
  if (r.pair && r.rest < (/circuit/.test(d.type) ? 30 : c.p.session_duration_preference === '20-30' ? 45 : 60)) bad.push(`${c.id} ${r.name} paired on ${r.rest} s`)
  // (Two left is the hardest a lift of more than one joint is asked for; one left is the last set of a small one.)
  const peak = c.p.training_experience === 'advanced' && c.p.fitness_goal === 'hypertrophy' && c.p.recovery_capacity === 'high' && c.block === 3
  if (/^[01]/.test(r.effort) && !(peak && r.tier < 3 && r.effort === '1-2')) bad.push(`${c.id} ${r.name} ${r.effort} left`)
  if (FAST.includes(r.slot) && /\d|RPE/.test(r.effort)) bad.push(`${c.id} ${r.name} a fast move with a number`)
  // (Nothing in the hands is never two minutes' work.)
  // (...nor is a band: 2 Jan 2027, the first band hinge.)
  const light = (!carriesExternalLoad(getExerciseEntry(r.name)!) || getExerciseEntry(r.name)!.equipment.every(q => q === 'resistance band')) && !/Pull-Ups|Chin-Ups/.test(r.name)
  if (/circuit/.test(d.type)) return bad
  if (light && !r.reps.endsWith(' s') && r.rest > 75) bad.push(`${c.id} ${r.name} unloaded, rest ${r.rest}`)
  if (SLOTS[r.slot].legs && r.rest < (light || r.reps.endsWith(' s') ? (r.tier === 3 ? 45 : 60) : 90)) bad.push(`${c.id} ${r.name} rest ${r.rest}`)
  // (A lead held in the hands rests as the middle lifts do.)
  const held = ['dumbbell', 'single_implement'].includes(loadingMode(getExerciseEntry(r.name)!))
  if (r.tier === 1 && !learner(c) && r.rest < (light || getExerciseEntry(r.name)!.equipment.every(q => q === 'resistance band') ? 60 : held ? (c.p.session_duration_preference === '20-30' ? 75 : 90) : c.p.session_duration_preference === '20-30' ? 120 : 150)) bad.push(`${c.id} lead ${r.name} rest ${r.rest}`)
  return bad
}))
const LAST: SlotId[] = ['TRUNK', 'ANTI-ROTATION', 'CARRY', 'BALANCE']
const order: Rule = c => c.w.days.flatMap(d => {
  let from = -1
  /** Its place is after the one before it, and holds the slot the sheet wrote there (an injury, a pregnancy or a kit with no weight for it can change the slot). */
  const own = c.p.injuries?.length || c.p.health_conditions?.length || c.p.equipment_access !== 'full_gym'
  const next = (r: BlueprintRow) => { const x = DAY_TYPES[d.type].places[r.at]; if (r.slot === 'BALANCE' || (r.at === 0 && r.slot === 'HINGE' && r.tier === 3)) return 0; if (!x || r.at < from || (!own && x.slot !== (r.for ?? r.slot))) return -1; from = r.at; return from }
  const main = d.rows.filter(r => !(LAST.includes(r.slot) && !r.pair) && !(r.slot === 'BICEPS' || r.slot === 'TRICEPS'))
  const bad = main.filter(r => next(r) < 0).map(r => `${c.id} ${d.day} ${r.slot} out of order`)
  const carry = d.rows.findIndex(r => r.slot === 'CARRY')
  if (d.rows.some((r, i) => r.slot === 'BALANCE' && i > 0)) bad.push(`${c.id} ${d.day} balance after the work`)
  if (carry >= 0 && carry < d.rows.length - 1) bad.push(`${c.id} ${d.day} work after the carry`)
  const lead = d.rows.findIndex(r => r.tier === 1)
  if (lead > 0 && !d.rows.slice(0, lead).every(r => FAST.includes(r.slot) || r.slot === 'BALANCE')) bad.push(`${c.id} ${d.day} the lead is not first`)
  d.rows.forEach((r, i) => { if (r.pair?.endsWith('1') && (d.rows[i + 1]?.pair !== r.pair[0] + '2' || d.rows[i + 1].sets !== r.sets)) bad.push(`${c.id} ${d.day} pair ${r.pair[0]} is split or uneven`) })
  const led = d.rows.find(r => r.tier === 1)
  if (led && DAY_TYPES[d.type].named && !d.title.includes(SLOTS[led.slot].words?.[led.base ?? led.name] ?? SLOTS[led.slot].word)) bad.push(`${c.id} ${d.title} is led by ${led.name}`)
  if (new Set(d.rows.map(r => r.name)).size !== d.rows.length) bad.push(`${c.id} ${d.day} a name twice`)
  return bad
})
const minutes: Rule = c => c.w.days.flatMap(d => {
  // (A later block's names may be two minutes slower: that never costs a place.)
  const win = { ...WINDOWS[c.p.session_duration_preference] }, m = d.minutes; if (c.block > 1) win.aim += 2
  const sum = Math.round(m.warmup + m.buildUps + m.work + m.rests + m.setup + m.cardio)
  const bad = Math.abs(sum - m.total) > 1 ? [`${c.id} ${d.day} adds to ${sum}, says ${m.total}`] : []
  // Essentials are never cut, so a day of essentials alone may pass the aim: never the time itself.
  if (m.total > win.aim && d.rows.some(r => !r.essential)) bad.push(`${c.id} ${d.day} ${m.total} over ${win.aim} with a place to drop`)
  if (m.total > win.aim + 2 && (!d.timeNote || m.total > win.aim + 6)) bad.push(`${c.id} ${d.day} ${m.total} min of ${win.aim}`)
  if (m.total < win.min && !d.timeNote) bad.push(`${c.id} ${d.day} ${m.total} under ${win.min}, unsaid`)
  return bad
})
const caps: Rule = c => { const cap = sessionSetCap(c.p, c.p.training_experience); return cap == null ? [] : c.w.days.filter(d => d.rows.some(r => !r.essential) && d.rows.reduce((n, r) => n + (r.slot === 'BALANCE' ? 0 : r.sets), 0) > cap).map(d => `${c.id} ${d.day} over ${cap} sets`) }
/** The sheet's own two, beside the engine's pool: each goes only where the version the pool holds may. */
const SAME_AS: Record<string, string> = { 'Barbell Romanian Deadlift (RDL)': 'Romanian Deadlifts', 'Pike Push-Ups (Hands Raised)': 'Pike Push-Ups' }
const stops: Rule = c => {
  const late = !!c.p.plan_week?.late || (!!c.p.health_conditions?.includes('pregnancy') && !c.p.due_date)
  const pool = new Set(getConstrainedPool({ ...c.p, plan_week: { block: c.block - 1, late } }, [], { skipStyle: true, block: c.block - 1, sheet: true }).map(e => e.name)), joints = getFlaggedJoints(c.p.injuries ?? [])
  return rowsOf(c.w).filter(r => { const e = getExerciseEntry(r.name)!; return !(pool.has(r.name) || pool.has(SAME_AS[r.name] ?? r.name)) || soreBackTrunkOut(e, joints) || (isContraindicatedFor(e, joints) && !(e.indicated_joints ?? []).some(j => joints.has(j))) }).map(r => `${c.id} ${r.name}`)
}
const gaps: Rule = c => c.w.days.flatMap(d => DAY_TYPES[d.type].places.filter(x => x.must && !x.only && x.tier > 1 && !d.rows.some(r => (r.for ?? r.slot) === x.slot) && !c.w.leftOut.some(l => l.day === d.day && l.slot === x.slot)).map(x => `${c.id} ${d.day} ${x.slot} gone, unsaid`))

// blueprints.md (c)
const has = (c: Case, ...s: SlotId[]) => rowsOf(c.w).some(r => s.includes(r.slot))
const m = (c: Case, k: string) => c.w.sets[k] ?? 0
const direct = (c: Case, s: SlotId) => rowsOf(c.w).filter(r => r.slot === s).reduce((n, r) => n + r.sets, 0)
/** Nothing to curl, raise or carry; and a runner's two lifting days are the legs, a press and a row. */
const noKit = (c: Case) => c.p.equipment_access === 'bodyweight', runner = (c: Case) => !!c.p.running_goal
const sport = (c: Case) => !!c.p.concurrent_activities?.length
const MUST: Record<string, Rule> = {
  '1. a hinge and a knee curl': c => [...(!has(c, 'HINGE') && !gap(c, 'HINGE') && !(c.w.days.some(d => d.rows.some(r => r.slot === 'THRUST'))) ? [`${c.id} hinge`] : []), ...(!has(c, 'CURL') && !gap(c, 'CURL') ? [`${c.id} curl`] : [])],
  '1. hamstrings at least two thirds of quads': c => (m(c, 'hamstrings') < (m(c, 'quads') * 2) / 3 - 0.01 && !gap(c, 'HINGE', 'CURL', 'THRUST') ? [`${c.id} ${m(c, 'hamstrings')}:${m(c, 'quads')}`] : []),
  '2. a row and a vertical pull, neither over two thirds of the back work': c => {
    const row = direct(c, 'ROW'), pull = direct(c, 'V-PULL') + direct(c, 'LAT-ISO'), share = row / Math.max(1, row + pull)
    return (row && pull) || gap(c, 'ROW', 'V-PULL') ? (share > 0.76 || share < 0.33) && !gap(c, 'ROW', 'V-PULL') && !sport(c) ? [`${c.id} rows ${Math.round(share * 100)}%`] : [] : [`${c.id} row ${row} pull ${pull}`]
  },
  '3. back at least equal to chest and at most three direct sets above everything pressed (a striker excepted)': c => (m(c, 'back') < m(c, 'chest') && !gap(c, 'ROW', 'V-PULL') || (m(c, 'back') > m(c, 'chest') + direct(c, 'V-PRESS') + direct(c, 'ONE-ARM PRESS') + (noKit(c) ? 6 : c.p.equipment_access === 'minimalist' ? 5 : 3) + (c.block === 3 ? 2 : 0) && !sport(c) && !gap(c, 'H-PRESS', 'INCLINE', 'V-PRESS', 'CHEST-ISO')) ? [`${c.id} back ${m(c, 'back')} chest ${m(c, 'chest')}`] : []),
  '4. rear delts directly from novice': c => (c.p.training_experience === 'beginner' || noKit(c) || runner(c) || has(c, 'REAR DELT') || gap(c, 'REAR DELT') ? [] : [`${c.id}`]),
  '5. muscle gain from novice: arms on two days, calves and side delts': c => {
    if (c.p.fitness_goal !== 'hypertrophy' || learner(c) || floorOnly(c) || noKit(c) || runner(c)) return []
    const days = (s: SlotId) => c.w.days.filter(d => d.rows.some(r => r.slot === s)).length
    return (['BICEPS', 'TRICEPS', 'CALF'] as SlotId[]).filter(s => days(s) < 2 && !gap(c, s) && !(s !== 'CALF' && days(s) === 1 && direct(c, s) >= 5)).concat(days('SIDE DELT') ? [] : gap(c, 'SIDE DELT') ? [] : ['SIDE DELT' as SlotId]).map(s => `${c.id} ${s} ${days(s)} days`)
  },
  '5b. functional: one leg, a twist resisted and a carry': c => (c.p.fitness_goal !== 'functional' ? [] : ([['SINGLE-LEG'], ['ANTI-ROTATION', 'ONE-ARM PRESS', 'TRUNK'], ['CARRY']] as SlotId[][]).filter(s => !has(c, ...s) && !gap(c, ...s) && !(noKit(c) && s[0] === 'CARRY') && !(s[0] === 'SINGLE-LEG' && c.p.session_duration_preference === '20-30')).map(s => `${c.id} ${s[0]}`)),
  '6. at most two presses a day, three on a push day, and two press angles a week': c => [...c.w.days.filter(d => d.rows.filter(r => ['H-PRESS', 'INCLINE', 'V-PRESS', 'ONE-ARM PRESS'].includes(r.slot)).length > (/^Push/.test(d.type) ? 3 : 2)).map(d => `${c.id} ${d.day}`), ...(new Set(rowsOf(c.w).filter(r => ['H-PRESS', 'INCLINE', 'V-PRESS', 'ONE-ARM PRESS'].includes(r.slot)).map(r => r.slot)).size < 2 && !gap(c, 'INCLINE', 'V-PRESS', 'H-PRESS', 'ONE-ARM PRESS') ? [`${c.id} one angle`] : [])],
  '7. trunk never over chest, and eight sets at most with the carry (a striker excepted)': c => { if (sport(c)) return []; const t = direct(c, 'TRUNK') + direct(c, 'ANTI-ROTATION'); return (t > m(c, 'chest') && !noKit(c) && !gap(c, 'H-PRESS', 'INCLINE', 'CHEST-ISO', 'CARRY')) || t + direct(c, 'CARRY') > 10 ? [`${c.id} trunk ${t} carry ${direct(c, 'CARRY')} chest ${m(c, 'chest')}`] : [] },
  '8. chest, back, quads and hamstrings on two days from three days a week': c => (c.w.days.length < 3 || c.p.workout_split_preference === 'ppl' ? [] : ['chest', 'back', 'quads', 'hamstrings'].filter(k => c.w.days.filter(d => d.rows.some(r => SLOTS[r.slot].trains.whole === k || SLOTS[r.slot].trains.half?.includes(k))).length < 2 && !gap(c, 'HINGE', 'CURL', 'SQUAT', 'SINGLE-LEG', 'QUAD-2', 'QUAD-ISO', 'H-PRESS', 'INCLINE', 'CHEST-ISO', 'V-PULL', 'ROW') && !sport(c)).map(k => `${c.id} ${k}`)),
  '9. the same squat never leads two days (a learner\'s fourth day excepted)': c => { const l = c.w.days.flatMap(d => d.rows.filter(r => r.tier === 1 && r.slot === 'SQUAT').map(r => r.name)); const others = getConstrainedPool({ ...c.p, plan_week: { block: c.block - 1 } } as UserProfile, [], { skipStyle: true, block: c.block - 1, sheet: true }).filter(e => [...SLOTS.SQUAT.names[c.p.equipment_access === 'full_gym' ? 'gym' : 'home'], 'Barbell Squats'].includes(e.name)).length; return new Set(l).size < l.length && !learner(c) && others > 1 && !gap(c, 'HINGE', 'SINGLE-LEG') && !(c.p.injuries?.length && c.p.equipment_access !== 'full_gym') ? [`${c.id}`] : [] },
  '10. every week says its cardio or why there is none, and a step target': c => (c.w.steps >= 1000 && (c.w.cardio.length > 0 || c.w.days.some(d => d.cardio) || (c.p.fitness_goal === 'hypertrophy' && c.p.conditioning_preference === 'avoid') || c.p.recovery_capacity === 'low' || c.p.training_days.filter(d => d.available).length >= 6) ? [] : [`${c.id}`]),
  '11. from 60, balance every session': c => ((c.p.age ?? 0) < 60 ? [] : c.w.days.filter(d => !d.rows.some(r => r.slot === 'BALANCE')).map(d => `${c.id} ${d.day}`)),
}
const RULES: [string, Rule][] = [
  ['every exercise is on its slot\'s list', onList], ['only a slot\'s own stand-in fills another slot', stoodIn], ['sets, reps, rest and effort are the written dose', dose], ['the order is the day type\'s', order],
  ['minutes are honest and inside the window, or the day says why not', minutes], ['the beginner and sore-back set caps hold', caps], ['kit, injury, pregnancy, age and level stops hold (the engine\'s own pool)', stops], ['no essential place goes missing unsaid', gaps],
  ...Object.entries(MUST).map(([k, f]) => [`must-have ${k}`, f] as [string, Rule]),
]
const over = (rule: Rule, list: readonly Case[]) => list.flatMap(rule)

console.log(`\n2. The people (${named} weeks) and the grid (${cases.length - named} weeks; ${uncovered.length} the sheet does not write)`)
check('every grid week is written', uncovered.filter(u => !/^\S+ block/.test(u)))
for (const [name, rule] of RULES) check(name, over(rule, cases))

const PRESSES: SlotId[] = ['H-PRESS', 'INCLINE', 'V-PRESS', 'ONE-ARM PRESS'], PULLS: SlotId[] = ['ROW', 'V-PULL']
const many = crowd(500).map(p => ({ p, ws: blocksFor(p) })), who = (p: UserProfile) => `${p.display_name} ${p.age}${p.gender![0]} ${p.fitness_goal}/${p.training_experience}/${p.equipment_access}/${p.session_duration_preference}/${p.training_days.filter(d => d.available).length}d/${p.recovery_capacity}/${p.injuries}`
console.log(`\n2b. People it was not written for: the general rules (${many.length} people, four blocks each)`)
check('every one of them gets a week', many.filter(x => x.ws.length !== 4).map(x => who(x.p)))
for (const [name, rule] of Object.entries(GENERAL)) check(name, many.flatMap(x => { const bad = rule(x.p, x.ws); return bad.length ? [`${who(x.p)}: ${[...new Set(bad)].slice(0, 2).join(', ')}`] : [] }))

{
  const rule = GENERAL['short sessions for muscle: six sets of chest and six of back a week, and an arm or a side delt']
  const cells = (['full_gym', 'home_gym'] as const).flatMap(equipment_access => LEVELS.slice(1).flatMap(training_experience => (['20-30', '30-45'] as const).flatMap(session_duration_preference => [3, 4, 5].flatMap(n => (['male', 'female'] as const).map(gender => person({ equipment_access, training_experience, session_duration_preference, gender, training_days: on(n), height_cm: 160 + n * 3 }))))))
  check(`...and in every one of ${cells.length} cells of level, kit, length, days and sex`, cells.flatMap(p => rule(p, blocksFor(p)).map(f => `${p.equipment_access}/${p.training_experience}/${p.session_duration_preference}/${p.training_days.filter(d => d.available).length}d/${p.gender}: ${f}`)))
}
{
  const liftsIn = (over: Partial<UserProfile>) => blocksFor(person(over))[0]?.days.length ?? 0, HIGH = { recovery_capacity: 'high' } as const
  const short = [...LEVELS.map(l => [`${l}, six days, high`, liftsIn({ ...HIGH, training_experience: l, training_days: on(6) }), 5] as const), ...LEVELS.slice(1).map(l => [`${l}, five days, moderate`, liftsIn({ training_experience: l, training_days: on(5) }), 5] as const)]
  check('muscle gain: five of five or six days asked for are lifting days, at every level that can (a beginner at six and high recovery)', short.filter(([, n, want]) => n < want).map(([id, n]) => `${id}: ${n}`))
  const fighters = (['intermediate', 'advanced'] as const).flatMap(training_experience => (['45-60', '60-90'] as const).flatMap(session_duration_preference => [['Wednesday'], ['Tuesday', 'Thursday'], ['Tuesday', 'Thursday', 'Saturday']].map(days => person({ ...HIGH, fitness_goal: 'conditioning', training_style: 'combat', training_experience, session_duration_preference, concurrent_activities: [{ name: 'Boxing', intensity: 0.85, days }] as UserProfile['concurrent_activities'] }))))
  check(`a fighter's hard gym day holds five lifts besides the jumps, whatever its rounds take (${fighters.length} people)`, fighters.flatMap(p => blocksFor(p).slice(0, 1).flatMap(w => w.days.filter(d => d.type === 'Hard Gym' && d.rows.filter(r => r.slot !== 'JUMP').length < 5).map(d => `${p.training_experience} ${p.session_duration_preference} ${d.rows.map(r => r.slot)} ${d.cardio?.minutes ?? 0} min of rounds`))))
}
// WHAT A STYLE CHANGES (3 Jan 2027): it had changed almost nothing, and Profile offers a rebuild for it.
{
  const week = (training_style: string, over: Partial<UserProfile>) => blocksFor(person({ training_style, session_duration_preference: '45-60', training_days: on(4), ...over } as never))[0]
  const lists = (w: BlueprintWeek) => w.days.flatMap(d => d.rows.map(r => `${d.day} ${r.name} ${r.reps}`)), apart = (x: BlueprintWeek, y: BlueprintWeek) => { const have = new Set(lists(x)); return lists(y).filter(r => !have.has(r)).length / lists(y).length }
  const cells = (['hypertrophy', 'fat_loss', 'functional'] as const).flatMap(fitness_goal => (['full_gym', 'home_gym', 'minimalist'] as const).flatMap(equipment_access => [3, 4].map(n => ({ fitness_goal, equipment_access, training_days: on(n), training_experience: 'intermediate' as const }))))
  const id = (c: typeof cells[0]) => `${c.fitness_goal}/${c.equipment_access}/${c.training_days.filter(d => d.available).length}d`
  check(`a functional style is another week from a bodybuilding one, a quarter of it at least (${cells.length} cells)`, cells.flatMap(c => { const n = apart(week('bodybuilding', c), week('functional', c)); return n >= 0.25 ? [] : [`${id(c)} ${Math.round(100 * n)}%`] }))
  const isolation = (w: BlueprintWeek) => rowsOf(w).filter(r => ['CHEST-ISO', 'SIDE DELT', 'REAR DELT', 'BICEPS', 'TRICEPS', 'QUAD-ISO', 'LAT-ISO'].includes(r.slot)).reduce((n, r) => n + r.sets, 0)
  check('...with more small lifts in the bodybuilding one, and a carry and a heavier first lift in the functional', cells.flatMap(c => { const b = week('bodybuilding', c), f = week('functional', c)
    return [...(isolation(b) > isolation(f) ? [] : [`${id(c)} isolation ${isolation(b)}:${isolation(f)}`]), ...(rowsOf(f).some(r => r.slot === 'CARRY') ? [] : [`${id(c)} no carry`]), ...(rowsOf(f).filter(r => r.tier === 1).every(r => Number(r.reps.split('-')[1]) <= 10) ? [] : [`${id(c)} ${rowsOf(f).filter(r => r.tier === 1).map(r => r.reps)}`])] }))
  check('...and a hybrid bar lift between them, sixes to tens', ['hypertrophy', 'fat_loss'].flatMap(fitness_goal => rowsOf(week('hybrid', { fitness_goal, equipment_access: 'full_gym', training_experience: 'intermediate' } as never)).filter(r => r.tier === 1 && r.reps !== '6-10').map(r => `${fitness_goal} ${r.name} ${r.reps}`)))
}
// A BANNED TOWEL ROW with nothing else to row with: what is left for the back of the shoulders, never a week with no pull.
{
  const w = blueprintBlocks(person({ gender: 'male', weight_kg: 130, training_experience: 'beginner', equipment_access: 'bodyweight', fitness_goal: 'fat_loss' } as never), { exclusions: ['Towel Row', 'Table Row'] })
  check('no kit and every row banned: the days that rowed still pull', Array.isArray(w) && w[0].days.filter(d => d.rows.some(r => r.name === 'Prone Y-T Raises')).length >= 2 ? [] : ['no pull'])
}
// Each general rule, broken once: the property is gone from one person's blocks, and the check says so.
{
  const at = (f: (p: UserProfile) => boolean) => structuredClone(many.find(x => f(x.p) && x.ws.length === 4)!), rows = (x: { ws: BlueprintWeek[] }) => x.ws.flatMap(w => rowsOf(w))
  const plainGym = (p: UserProfile) => p.equipment_access === 'full_gym' && !p.injuries.length && !p.concurrent_activities && !p.running_goal && !p.health_conditions?.length && (p.age ?? 0) < 50 && p.training_experience !== 'beginner' && p.recovery_capacity !== 'low' && p.fitness_goal === 'hypertrophy'
  const bodyOnly = (p: UserProfile) => p.equipment_access === 'bodyweight' && !p.injuries.length && !p.concurrent_activities && !p.running_goal && !p.health_conditions?.length && (p.age ?? 0) < 50
  const gymer = (p: UserProfile) => p.equipment_access === 'full_gym' && !p.injuries.length && !p.running_goal && (p.age ?? 0) < 50 && p.training_experience !== 'beginner'
  const broken: Record<string, [(p: UserProfile) => boolean, (x: { p: UserProfile; ws: BlueprintWeek[] }) => void]> = {
    'pregnant: no hip thrust or bridge, and no bigger lift changes as the weeks go on': [p => !!p.health_conditions?.includes('pregnancy'), x => { rowsOf(x.ws[0])[1].name = 'Hip Thrust' }],
    'a hinge with nothing in the hands is never a working lift': [plainGym, x => { rows(x)[0].name = 'Bodyweight Good Morning' }],
    'never two days led by a hip thrust, where the legs can lead one': [plainGym, x => { for (const d of x.ws[0].days) Object.assign(d.rows.find(r => r.tier === 1)!, { slot: 'THRUST' }) }],
    'rest follows the effort: nothing in the hands, or a band, is never over 75 s': [bodyOnly, x => { rows(x).find(r => !r.reps.endsWith(' s'))!.rest = 150 }],
    'no weight to add: the bigger moves get harder, never the same three blocks running': [bodyOnly, x => { for (const w of x.ws) w.days.forEach((d, i) => d.rows.forEach(r => { const o = x.ws[0].days[i].rows.find(q => q.at === r.at)!; Object.assign(r, { name: o.name, cue: o.cue, reps: '8-12' }) })) }],
    'body weight only: every day pushes and pulls': [bodyOnly, x => { x.ws[0].days[0].rows = x.ws[0].days[0].rows.filter(r => !PRESSES.includes(r.slot)) }],
    'past a beginner the Romanian deadlift is the bar\'s, where there is a bar': [plainGym, x => { for (const r of rows(x)) if (r.slot === 'HINGE') r.name = 'Romanian Deadlifts' }],
    'no day is five minutes under the time asked for': [plainGym, x => { x.ws[1].days[0].minutes.total = 12 }],
    'six days for muscle at high recovery: five of them lift': [p => p.fitness_goal === 'hypertrophy' && p.recovery_capacity === 'high' && p.equipment_access !== 'bodyweight' && !p.running_goal && !p.concurrent_activities && (p.age ?? 0) < 60 && p.training_days.filter(d => d.available).length === 6, x => { x.ws[0].days = x.ws[0].days.slice(0, 4) }],
    'short sessions for muscle: six sets of chest and six of back a week, and an arm or a side delt': [p => plainGym(p) && /^[23]0/.test(p.session_duration_preference) && p.training_days.filter(d => d.available).length > 2, x => { for (const r of rows(x)) if (r.slot === 'INCLINE') r.sets = 0 }],
    'a lift with a weight never becomes one without': [plainGym, x => { rowsOf(x.ws[2])[1].name = 'Push-Ups' }],
    'no band or body weight leads a day where there is a weight': [plainGym, x => { rows(x).find(r => r.tier === 1)!.name = 'Band Lat Pulldown' }],
    'a bigger lift stays for the plan': [plainGym, x => { rowsOf(x.ws[2]).find(r => r.tier === 2)!.name = 'Arnold Press' }],
    'fat loss: trunk work every week': [p => p.fitness_goal === 'fat_loss' && !p.injuries.length && !p.running_goal, x => { for (const d of x.ws[1].days) d.rows = d.rows.filter(r => r.slot !== 'TRUNK' && r.slot !== 'ANTI-ROTATION') }],
    'three days of a gym: not the same pull every day': [p => p.equipment_access === 'full_gym' && !p.injuries.length && !p.running_goal && !p.concurrent_activities && p.training_days.filter(d => d.available).length === 3, x => { for (const r of rows(x)) if (PULLS.includes(r.slot)) r.name = 'Seated Cable Row' }],
    'at a new block one small lift of a day moves on at most, and the rest stay': [p => gymer(p) && !/^20/.test(p.session_duration_preference) && p.fitness_goal === 'hypertrophy', x => { for (const d of x.ws[1].days) d.rows.filter(r => r.tier === 3 && r.slot !== 'TRUNK').forEach((r, i) => { r.name = ['Arnold Press', 'Cable Flyes', 'Shrugs', 'Dumbbell Shrugs', 'Skull Crushers'][i % 5] + '' }) }],
    'the same loaded leg lift is never on three days of a week, where the kit and the joints leave another': [p => gymer(p) && !p.concurrent_activities && p.training_days.filter(d => d.available).length > 3, x => { for (const d of x.ws[0].days) d.rows[0].name = 'Leg Press' }],
    'rows and pulldowns are level with the presses, for a well person': [p => plainGym(p) && p.fitness_goal !== 'conditioning' && !/^20/.test(p.session_duration_preference), x => { for (const r of rows(x)) if (PRESSES.includes(r.slot)) r.sets += 2 }],
    'from 45 minutes, past a beginner, a day that is led by the legs has trunk work or a carry on it': [p => plainGym(p) && !/^[23]0/.test(p.session_duration_preference), x => { for (const d of x.ws[0].days) d.rows = d.rows.filter(r => !['TRUNK', 'ANTI-ROTATION', 'CARRY'].includes(r.slot)) }],
    'muscle gain from 45 minutes: biceps and triceps, both, every week': [p => plainGym(p) && !/^[23]0/.test(p.session_duration_preference), x => { for (const d of x.ws[0].days) d.rows = d.rows.filter(r => r.slot !== 'TRICEPS') }],
  }
  for (const [name, rule] of Object.entries(GENERAL)) { const b = broken[name], x = b && at(b[0]); if (x) { const before = rule(x.p, x.ws).length; b[1](x); check(`broken: ${name}`, before === 0 && rule(x.p, x.ws).length > 0) } else check(`broken: ${name}`, false, 'nobody to break it on') }
}

console.log('\n3. Hard stops asked for directly')
const pregnant = [1, 2, 3, 4].flatMap(block => KITS.flatMap(equipment_access => LEVELS.map(training_experience => ({ p: person({ gender: 'female', weight_kg: 66, equipment_access, training_experience, health_conditions: ['pregnancy'], training_days: on(3 + (block % 2)) }), block }))))
  .map(({ p, block }) => { const w = blueprintWeek(p, block); return w.covered ? { id: `pregnant ${p.equipment_access} ${p.training_experience} b${block}`, p, w, block } : null }).filter((x): x is Case => !!x)
const pregnancyRule: Rule = c => rowsOf(c.w).filter(r => { const e = getExerciseEntry(r.name)!; return pregnancyExclusion(e) || PREGNANCY_LATE_EXCLUDED.has(r.name) || (!r.reps.endsWith(' s') && Number(r.reps.split('-')[0]) < 8) || /^[01]/.test(r.effort) }).map(r => `${c.id} ${r.name} ${r.reps} ${r.effort}`)
check(`pregnant with no due date: later-stage moves out, 8 reps and two left at least (${pregnant.length} weeks)`, over(pregnancyRule, pregnant))
const bans = ['Barbell Squats', 'Lat Pulldown', 'Seated Leg Curl', 'Dumbbell Bench Press', 'Romanian Deadlifts']
const banned = blueprintWeek(person(), 1, { exclusions: bans })
const bannedRule: Rule = c => rowsOf(c.w).filter(r => bans.includes(r.name)).map(r => r.name)
const bannedCase = banned.covered ? { id: 'bans', p: person(), w: banned, block: 1 } : null
check('a banned move never comes back, and its slot is still trained', !!bannedCase && bannedRule(bannedCase).length === 0 && has(bannedCase, 'SQUAT') && has(bannedCase, 'CURL') && has(bannedCase, 'V-PULL'))
const allSquats = listed('SIDE DELT'), noDelts = blueprintWeek(person(), 1, { exclusions: allSquats })
check('a slot with every name banned is left out and says so', noDelts.covered && !rowsOf(noDelts).some(r => r.slot === 'SIDE DELT') && noDelts.leftOut.some(l => l.slot === 'SIDE DELT' && l.why === 'banned'))
const back = blueprintWeek(people.find(p => p.injuries.includes('lower_back'))!, 1)
check('a sore lower back: no loaded hinge, one hip-thrust day, and the hinge itself only ever with nothing in the hands', back.covered && !rowsOf(back).some(r => (r.slot === 'HINGE' && carriesExternalLoad(getExerciseEntry(r.name)!)) || /Hinge to Wall|Good Morning/.test(r.name)) && back.days.filter(d => d.rows.some(r => r.tier === 1 && r.slot === 'THRUST')).length === 1 && back.days.some(d => d.rows.some(r => r.for === 'HINGE' && r.slot === 'THRUST')))
const health = blueprintWeek(person({ health_conditions: ['high_blood_pressure'], conditioning_preference: 'love', fitness_goal: 'conditioning', training_experience: 'advanced' }), 1)
check('a health tick: three left on the big lifts, no intervals', health.covered && rowsOf(health).filter(r => r.tier < 3 && /^\d/.test(r.effort)).every(r => parseInt(r.effort) >= 3) && !health.cardio.some(x => x.rounds || /rounds/.test(x.text)) && !health.days.some(d => d.cardio?.rounds))
const home = blueprintWeek(person({ equipment_access: 'home_gym', training_days: on(4) }), 1)
check('a home gym nobody asked about names no bar', home.covered && !rowsOf(home).some(r => /barbell|trap bar|pull-ups|hip thrust$/i.test(r.name) && r.name !== 'Dumbbell Hip Thrust'))

// (Every set of training days there is, two to six of them, with a class night and without: two walks wherever two can go, one where only one can.)
const walkWeeks = Array.from({ length: 128 }, (_, m) => WEEK.map((_, i) => i).filter(i => m >> i & 1)).filter(d => d.length >= 2 && d.length <= 6)
  .flatMap(d => [[], [{ name: 'Muay Thai', intensity: 0.8, days: ['Wednesday'] }]].map(c => person({ training_experience: 'beginner', fitness_goal: d.length % 2 ? 'fat_loss' : 'hypertrophy', training_days: WEEK.map((day, i) => ({ day, available: d.includes(i) })), concurrent_activities: c, recovery_capacity: c.length ? 'high' : 'moderate' } as unknown as Partial<UserProfile>)))
const walksOf = (p: UserProfile) => { const w = blueprintWeek(p, 1); return w.covered ? w.cardio.filter(c => c.on === 'rest day' && c.minutes).flatMap(c => c.days) : null }
const walked = walkWeeks.map(p => ({ p, walks: walksOf(p) })).filter(x => x.walks) as { p: UserProfile; walks: string[] }[]
check(`a beginner's two optional walks, over every week of days (${walked.length})`, walked.length > 200 ? walked.flatMap(x => walkFaults(x.p, x.walks).map(f => `${x.p.training_days.filter(d => d.available).map(d => d.day.slice(0, 2)).join('')} ${x.walks.join()} ${f}`)) : ['too few'])
check('from 60 and when pregnant it is the same two, not two more, and nothing set at another time of a lifting day', [{ age: 66, fitness_goal: 'functional' }, { age: 72, fitness_goal: 'fat_loss', session_duration_preference: '30-45' }, { gender: 'female', fitness_goal: 'fat_loss', health_conditions: ['pregnancy'] }].every(o => { const p = person({ training_experience: 'beginner', training_days: on(3), ...o } as Partial<UserProfile>), w = blueprintWeek(p, 1); return walksOf(p)?.length === 2 && w.covered && !w.cardio.some(c => c.on === 'training day') }))
check('low recovery, said or from a hard class, gets no walk on a rest day, and for fat loss the one that is part of the plan', [{ recovery_capacity: 'low' }, { concurrent_activities: [{ name: 'Muay Thai', intensity: 0.8, days: ['Wednesday'] }] }].every(o => (['fat_loss', 'functional'] as const).every(g => walksOf(person({ training_experience: 'beginner', fitness_goal: g, training_days: on(3), ...o } as Partial<UserProfile>))?.length === (g === 'fat_loss' ? 1 : 0))))
check('broken: walks two days running, and no rest day left', [['Saturday', 'Sunday'], ['Tuesday', 'Thursday', 'Saturday', 'Sunday']].every(w => walkFaults(person({ training_days: on(3) }), w).length > 0))

// THE SHORTEST WEEKS STILL PRESS AND PULL (1 Jan 2027): four hard sets of each, counted over the pressing and the pulling places; an upper limit on the clock too.
const thinIn = (c: Case) => { const of = (slots: SlotId[]) => rowsOf(c.w).filter(r => slots.includes(r.slot)).reduce((n, r) => n + r.sets, 0), press = of(PRESSES), pull = of(PULLS); return press < 4 || pull < 4 ? [`${c.id} press ${press} pull ${pull}`] : [] }
const short = KITS.flatMap(equipment_access => LEVELS.flatMap(training_experience => GOALS.flatMap(fitness_goal => (['20-30', '30-45'] as const).flatMap(session_duration_preference => [2, 3, 4].flatMap(days => [34, 64].flatMap(age => [1, 3].flatMap(block => {
  const p = person({ equipment_access, training_experience, fitness_goal, session_duration_preference, age, training_days: on(days), recovery_capacity: 'low' }), w = blueprintWeek(p, block)
  return w.covered ? [{ id: `${equipment_access}/${training_experience}/${fitness_goal}/${session_duration_preference}/${days}d/${age}/b${block}`, p, w, block }] : []
})))))))
check(`low recovery, the two shortest sessions: four sets of pressing and four of pulling every week (${short.length} weeks)`, short.length > 1400 ? over(thinIn, short) : ['too few'])
{ const c = structuredClone(short[0]); for (const d of c.w.days.slice(1)) d.rows = d.rows.filter(r => !PRESSES.includes(r.slot)); check('broken: a week with one day\'s pressing', thinIn(c).length > 0) }

console.log('\n4. Weeks the sheet does not write stay on the old engine, and say so')
const why = (over: Partial<UserProfile>) => { const w = blueprintWeek(person(over)); return w.covered ? '' : w.why }
check('the walking pathway', /pathway/.test(why({ training_experience: 'beginner', activity_level: 'sedentary', fitness_goal: 'fat_loss', start_preference: 'move_more' as UserProfile['start_preference'] })))
check('one day and seven days', /1 days/.test(why({ training_days: on(1) })) && /7 days/.test(why({ training_days: on(7) })))
check('a body-part split on the profile', /split/.test(why({ workout_split_preference: 'bro_split' })))
const ppl = blueprintWeek(person({ workout_split_preference: 'ppl' }))
check('push, pull and legs on the profile is respected', ppl.covered && ppl.days.map(d => d.type).join() === 'Push,Pull,Lower A')

console.log('\n5. The same person, the same week')
check('twice the same', people.every(p => JSON.stringify(blueprintWeek(p, 1)) === JSON.stringify(blueprintWeek(JSON.parse(JSON.stringify(p)), 1))))
const mains = (w: BlueprintWeek) => w.days.map(d => { const r = d.rows.find(x => x.tier === 1); return r?.base ?? r?.name ?? '-' }).sort().join()
/** From 50, the single-leg place goes from nothing in the hands to a light pair at block 2. */
const firstWeight = (p: UserProfile, r: BlueprintRow) => r.slot === 'SINGLE-LEG' && (p.age ?? 0) >= 50
const blocksOf = (p: UserProfile) => [1, 2, 3, 4].map(b => blueprintWeek(p, b)).filter((w): w is BlueprintWeek => w.covered)
check('main lifts stay for the plan; a novice\'s accessories move on once, at the third block', people.filter(p => p.training_experience !== 'beginner').flatMap(p => { const b = blocksOf(p); return [...(new Set(b.map(mains)).size > 1 ? [`${p.display_name} mains ${b.map(mains).join(' / ')}`] : []), ...((p.age ?? 0) < 60 && JSON.stringify(rowsOf(b[0]).map(r => r.name)) === JSON.stringify(rowsOf(b[2]).map(r => r.name)) ? (p.fitness_goal === 'functional' ? [] : [`${p.display_name} nothing moved`]) : []), ...(p.training_experience === 'novice' && JSON.stringify(rowsOf(b[0]).filter(r => !firstWeight(p, r)).map(r => r.name)) !== JSON.stringify(rowsOf(b[1]).filter(r => !firstWeight(p, r)).map(r => r.name)) ? [`${p.display_name} moved at block 2`] : [])] }))
const splitDays = Object.values(SPLITS).flatMap(s => Object.entries(s).filter(([n, d]) => d.length !== Number(n)))
check('every split fills its days', splitDays.length === 0)

console.log('\n6. Every check can fail: the week is broken once for each')
const clone = (c: Case): Case => ({ ...c, w: JSON.parse(JSON.stringify(c.w)) })
const first = (f: (c: Case) => boolean) => clone(cases.find(f)!)
const priya = (c: Case) => c.id === 'Priya block 1', tom = (c: Case) => c.id === 'Tom block 1', dev = (c: Case) => c.id === 'Grace block 1'
const drop = (c: Case, ...s: SlotId[]) => { for (const d of c.w.days) d.rows = d.rows.filter(r => !s.includes(r.slot)); c.w.leftOut = c.w.leftOut.filter(l => !s.includes(l.slot)); return c }
const day = (c: Case, i = 0): BlueprintDay => c.w.days[i]
const BREAK: Record<string, () => Case> = {
  'every exercise is on its slot\'s list': () => { const c = first(priya); day(c).rows[0].name = 'Burpees'; return c },
  'only a slot\'s own stand-in fills another slot': () => { const c = first(priya); day(c).rows[0].for = 'BICEPS'; return c },
  'sets, reps, rest and effort are the written dose': () => { const c = first(priya); day(c).rows[0].sets = 6; return c },
  'the order is the day type\'s': () => { const c = first(priya); day(c).rows.reverse(); return c },
  'minutes are honest and inside the window, or the day says why not': () => { const c = first(priya); day(c).minutes.rests += 20; day(c).minutes.total += 20; return c },
  'the beginner and sore-back set caps hold': () => { const c = first(x => x.id === 'Amy block 1'); day(c).rows[day(c).rows.length - 1].sets = 12; return c },
  'kit, injury, pregnancy, age and level stops hold (the engine\'s own pool)': () => { const c = first(x => x.id === 'Alan block 1'); day(c).rows[0].name = 'Barbell Squats'; return c },
  'no essential place goes missing unsaid': () => drop(first(priya), 'ROW'),
  '1. a hinge and a knee curl': () => drop(first(priya), 'CURL'),
  '1. hamstrings at least two thirds of quads': () => { const c = first(priya); c.w.sets.hamstrings = 3; c.w.leftOut = []; return c },
  '2. a row and a vertical pull, neither over two thirds of the back work': () => drop(first(priya), 'V-PULL'),
  '3. back at least equal to chest and at most three direct sets above everything pressed (a striker excepted)': () => { const c = first(tom); c.w.sets.back = 30; return c },
  '4. rear delts directly from novice': () => drop(first(priya), 'REAR DELT'),
  '5. muscle gain from novice: arms on two days, calves and side delts': () => drop(first(priya), 'BICEPS'),
  '5b. functional: one leg, a twist resisted and a carry': () => drop(first(dev), 'CARRY'),
  '6. at most two presses a day, three on a push day, and two press angles a week': () => { const c = first(tom); day(c).rows[1].slot = 'V-PRESS'; day(c).rows[2].slot = 'INCLINE'; return c },
  '7. trunk never over chest, and eight sets at most with the carry (a striker excepted)': () => { const c = first(tom); day(c).rows[2].slot = 'TRUNK'; day(c).rows[2].sets = 9; return c },
  '8. chest, back, quads and hamstrings on two days from three days a week': () => { const c = first(tom); c.w.days[3].rows = []; c.w.days[1].rows = c.w.days[1].rows.filter(r => r.slot === 'SQUAT'); c.w.leftOut = []; return c },
  '9. the same squat never leads two days (a learner\'s fourth day excepted)': () => { const c = first(priya); Object.assign(day(c, 1).rows[0], { slot: 'SQUAT', name: 'Barbell Squats' }); return c },
  '10. every week says its cardio or why there is none, and a step target': () => { const c = first(priya); c.w.cardio = []; return c },
  '11. from 60, balance every session': () => drop(first(x => x.id === 'Alan block 1'), 'BALANCE'),
}
for (const [name, rule] of RULES) { const key = name.replace('must-have ', ''); const c = BREAK[key]?.(); check(`broken: ${key}`, !!c && rule(c).length > 0) }
{ const c = clone(pregnant[0]); day(c).rows[0].name = 'Box Jumps'; check('broken: a pregnancy move', pregnancyRule(c).length > 0) }
{ const c = clone(bannedCase!); day(c).rows[0].name = 'Barbell Squats'; check('broken: a banned move', bannedRule(c).length > 0) }

// ------------------------------------------------------------------------------------------------- the prices themselves
const priceOf = (over: Partial<UserProfile>, name: string) => prescribeLoad(getExerciseEntry(name)!, { ...person(over), sheet_prices: true }, { targetRpeLabel: 'RPE 8', repRangeLabel: '8-10', share: 1, quietTableCeiling: true }).starting_weight_kg!
check('an incline bar is about four fifths of the flat bar', [60, 75, 90].flatMap(weight_kg => { const x = priceOf({ weight_kg }, 'Incline Barbell Bench Press') / priceOf({ weight_kg }, 'Barbell Bench Press'); return x >= 0.75 && x <= 0.86 ? [] : [`${weight_kg} kg ${x.toFixed(2)}`] }))
const her = { gender: 'female', weight_kg: 64, height_cm: 168, training_experience: 'beginner' } as Partial<UserProfile>, sore = { ...her, injuries: ['knees'] }
check('a pin asks no skill: a beginner woman\'s leg press is about 1.4 of her body weight for nine at the end of the climb, less from 60, and no rise with a sore knee', priceOf(her, 'Leg Press') >= 82 && priceOf(her, 'Leg Press') <= 97 && priceOf({ ...her, age: 62 }, 'Leg Press') < priceOf(her, 'Leg Press') * 0.85 && priceOf(sore, 'Leg Press') < priceOf(her, 'Leg Press') * 0.7)

// -------------------------------------------------------------------------- an advanced lifter closes half the gap to his own price at each block
// The plan as it is against the same person's plan with the climb off (every lift read as logged), and his own row's price.
const strong = (over: Partial<UserProfile> = {}) => person({ training_experience: 'advanced', weight_kg: 84, session_duration_preference: '60-90', training_days: on(4), ...over })
const woman = { gender: 'female', weight_kg: 66, height_cm: 168 } as Partial<UserProfile>
process.env.PLAN_SOURCE = 'blueprint'
const planFor = (p: UserProfile, logged?: (n: string) => boolean) => { setRandomSource(seededRngFromKey('gap')); const w = generateMesocycle(p, structuredClone(generateExercisePlan(p).plan), [], undefined, '2026-09-07T08:00:00.000Z', logged); resetRandomSource(); return w }
const ownPrice = (p: UserProfile, e: Exercise) => prescribeLoad(getExerciseEntry(e.name)!, { ...p, sheet_prices: true }, { targetRpeLabel: e.intensity, repRangeLabel: e.reps, share: 1, ownLevel: true, quietTableCeiling: true }).starting_weight_kg!
const rowsAt = (w: MesocycleWeek) => w.days.flatMap(d => d.exercises.map(e => ({ at: `wk${w.week_number} ${d.day.slice(0, 3)} ${e.name} ${e.reps} ${e.suggested_load_kg}`, e })))
const gapFaults = (p: UserProfile, full = planFor(p)): string[] => {
  const plain = planFor(p, () => true)
  return full.flatMap((w, i) => rowsAt(w).flatMap(({ at, e }, k) => {
    const was = rowsAt(plain[i])[k]?.e, kg = e.suggested_load_kg
    if (!was || !kg) return []
    if ((w.block_number ?? 1) === 1) return JSON.stringify(e) === JSON.stringify(was) ? [] : [`${at} block 1 moved`]
    if (w.is_deload && kg <= 2.5) return []
    if (w.is_deload) return Math.abs(kg - 0.7 * (full[i - 1].days.flatMap(d => d.exercises).filter(o => o.name === e.name).map(o => o.suggested_load_kg!)[0] ?? kg / 0.7)) > 0.3 * kg ? [`${at} lighter week`] : []
    return [...(kg < was.suggested_load_kg! ? [`${at} under the ordinary ${was.suggested_load_kg}`] : []), ...(e.climb_from && kg > ownPrice(p, { ...e, intensity: 'RPE 10' }) ? [`${at} over his own price`] : []), ...(e.climb_from && /^(6-8|7-8|8-10|9-10)$/.test(e.reps) && kg > ownPrice(p, e) + smallestStepKg(getExerciseEntry(e.name)!) * 1.01 ? [`${at} over ${ownPrice(p, e)}`] : [])]
  }))
}
const share = (p: UserProfile, name: string, n: number, full = planFor(p)) => { const e = rowsAt(full[n - 1]).find(r => r.e.name === name)!.e, from = priceShare(p, e), own = ownPrice(p, e); return (e.suggested_load_kg! - from) / (own - from) }
const priceShare = (p: UserProfile, e: Exercise) => prescribeLoad(getExerciseEntry(e.name)!, { ...p, sheet_prices: true }, { targetRpeLabel: e.intensity, repRangeLabel: e.reps, share: 0.85 + 0.25 * (2 / 11) ** 0.6, quietTableCeiling: true }).starting_weight_kg!
for (const [who, p] of [['man', strong()], ['woman', strong(woman)]] as const) {
  const full = planFor(p), closed = [7, 11, 15].map(n => share(p, 'Barbell Bench Press', n, full))
  check(`an advanced ${who}'s bench closes about a half, three quarters and seven eighths of the gap (${closed.map(x => x.toFixed(2)).join(', ')})`, closed.every((x, i) => x <= [0.5, 0.75, 0.875][i] + 0.06 && x >= [0.5, 0.75, 0.875][i] - 0.15))
  check(`...and for every lift of the ${who}'s: block 1 untouched, never under the ordinary forecast, never over their own price, lighter weeks at their fraction`, gapFaults(p, full))
}
const climbsAt = (p: UserProfile, logged?: (n: string) => boolean) => planFor(p, logged).flatMap(rowsAt).filter(r => r.e.climb_from).map(r => r.at)
const HELD: [string, Partial<UserProfile>][] = [['from 60', { age: 60 }], ['an age not known', { age: undefined }], ['pregnant', { ...woman, health_conditions: ['pregnancy'], due_date: '2027-05-01' } as Partial<UserProfile>], ['a health tick', { health_conditions: ['high_blood_pressure'] }], ['a health list not read', { [HEALTH_NOT_READ]: true } as Partial<UserProfile>], ['injuries not read', { injuries: undefined }], ['an injury in his own words', { injuries: ['other'] }], ['intermediate', { training_experience: 'intermediate' }], ['a level not known', { training_experience: undefined }]]
for (const [name, over] of HELD) check(`no climb: ${name}`, climbsAt(strong(over)))
const soreJoints = getFlaggedJoints(['knees'])
check('no climb on a lift that works a sore joint, and the rest of him still climbs', (() => { const at = planFor(strong({ injuries: ['knees'] })).flatMap(rowsAt).filter(r => r.e.climb_from); return at.length > 0 && at.every(r => !(getExerciseEntry(r.e.name)!.loads_joints ?? []).some(j => soreJoints.has(j))) })())
check('a lift he gave at setup stays on its own rule', climbsAt(strong({ skip_calibration_week: true, known_squat_kg: 100, known_bench_kg: 80, known_deadlift_kg: 120 } as Partial<UserProfile>)).filter(x => / (Barbell Bench Press|Barbell Squats|Front Squat|Trap Bar Deadlift|Deadlifts) /.test(x.replace('Romanian Deadlifts', 'RDL'))))
check('a health tick, an unread list and a pregnancy each stop the climb by themselves, whatever else holds the lift', (() => { const bench = getExerciseEntry('Barbell Bench Press')!; return climbsToOwnPrice(bench, strong(), false) && !climbsToOwnPrice(bench, strong({ health_conditions: ['high_blood_pressure'] } as Partial<UserProfile>), false) && !climbsToOwnPrice(bench, strong({ gender: 'female', health_conditions: ['pregnancy'] } as Partial<UserProfile>), false) })())
check('a logged lift does not climb, and the others do', (() => { const at = climbsAt(strong(), n => n === 'Barbell Bench Press'); return at.length > 0 && !at.some(x => /Barbell Bench Press/.test(x)) })())
check('broken: over his own price', gapFaults(strong(), (() => { const w = structuredClone(planFor(strong())); w.slice(4).flatMap(rowsAt).filter(r => r.e.climb_from).forEach(r => { r.e.suggested_load_kg! *= 1.3 }); return w })()).length > 0)
delete process.env.PLAN_SOURCE

// ------------------------------------------------------------------------------------------------------ 7. whole plans
process.env.PLAN_SOURCE = 'blueprint'
const START = '2026-09-07T08:00:00.000Z' // a Monday
interface Plan { id: string; p: UserProfile; bans: string[]; weeks: MesocycleWeek[] }
const makePlan = (id: string, p: UserProfile, bans: string[] = []): Plan => {
  if (process.env.TRACE && !process.env.TRACE.includes(id + ';')) return { id, p, bans, weeks: [] }
  setRandomSource(seededRngFromKey(id))
  const base = generateExercisePlan(p, bans), weeks = generateMesocycle(p, structuredClone(base.plan), bans, undefined, START)
  resetRandomSource()
  return { id, p, bans, weeks }
}
const plans: Plan[] = people.map(p => makePlan(p.display_name ?? '?', p))
// Hard classes on two of the lifting days, a muscle goal and room left in the hour.
plans.push(makePlan('classes on lifting days', person({ training_days: WEEK.map((day, i) => ({ day, available: [0, 1, 3, 4].includes(i) })), fitness_goal: 'fat_loss', recovery_capacity: 'high', conditioning_preference: 'love', session_duration_preference: '60-90', concurrent_activities: [{ name: 'Muay Thai', intensity: 0.85, days: ['Tuesday', 'Thursday'], movement_demands: ['striking'], timeOfDay: 'evening' }] } as unknown as Partial<UserProfile>)))
turn = 0
for (const equipment_access of KITS) for (const injury of ['', 'lower_back', 'shoulders', 'knees', 'hips', 'wrists']) for (const training_experience of LEVELS) {
  const k = turn++
  plans.push(makePlan(`${equipment_access}/${injury || 'well'}/${training_experience}/${GOALS[(k + (k >> 2)) % 4]}/${WINS[k % 5]}/${2 + (k % 5)}d/${[34, 34, 52, 66][(k >> 1) % 4]}`, person({
    equipment_access, injuries: injury ? [injury] : [], training_experience, fitness_goal: GOALS[(k + (k >> 2)) % 4], session_duration_preference: WINS[k % 5], training_days: on(2 + (k % 5)),
    gender: k % 2 ? 'male' : 'female', weight_kg: k % 2 ? 84 : 62, height_cm: k % 2 ? 180 : 165, age: [34, 34, 52, 66][(k >> 1) % 4], training_style: (['hybrid', 'bodybuilding', 'functional'] as const)[k % 3], recovery_capacity: (['moderate', 'high', 'low'] as const)[(k >> 2) % 3],
    conditioning_preference: (['tolerate', 'love', 'avoid'] as const)[(k >> 1) % 3],
  })))
}
// Due on 1 February: 28 weeks falls on 9 November, in the third block.
const expecting = { gender: 'female', weight_kg: 66, height_cm: 167, health_conditions: ['pregnancy'] } as Partial<UserProfile>
plans.push(...LEVELS.map(training_experience => makePlan(`due in February, ${training_experience}`, person({ ...expecting, training_experience, due_date: '2027-02-01' } as Partial<UserProfile>))))
plans.push(makePlan('no due date', person({ ...expecting, training_experience: 'novice', equipment_access: 'home_gym' })))
plans.push(...LEVELS.map(training_experience => makePlan(`blood pressure, ${training_experience}`, person({ training_experience, health_conditions: ['high_blood_pressure'], fitness_goal: 'fat_loss', conditioning_preference: 'love' }))))
plans.push(makePlan('bans', person({ training_days: on(4) }), bans))
const at66 = plans.filter(x => (x.p.age ?? 0) >= 65)

type PlanRule = (x: Plan) => string[]
const loading = (x: Plan) => x.weeks.filter(w => !w.is_deload)
const lastWeeks = (x: Plan) => loading(x).filter(w => w.week_in_block === 3)
/** Nobody the engine's own hard stops price: an injury, a health tick, a pregnancy. */
const freely = (x: Plan) => !x.p.injuries?.length && !healthConditionsOf(x.p).length && !isPregnant(x.p)
const lifts = (d: WorkoutDay) => d.exercises.filter(e => getExerciseEntry(e.name)?.mechanics_tier !== 'primer')
const gym = (w: MesocycleWeek) => w.days.filter(d => d.exercises.length > 0)
const tag = (x: Plan, w: MesocycleWeek, d?: WorkoutDay, e?: Exercise) => `${x.id} wk${w.week_number}${d ? ` ${d.day.slice(0, 3)}` : ''}${e ? ` ${e.name} ${e.sets}x${e.reps} ${e.suggested_load_kg ?? ''}` : ''}`
const range = (reps: string) => { const m = /^(\d+)(?:-(\d+))?$/.exec(reps); return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null }
const rpe = (e: Exercise) => Number(/RPE (?:\d+-)?(\d+)/.exec(e.intensity ?? '')?.[1] ?? NaN)
const weekDate = (w: MesocycleWeek) => new Date(Date.parse(START) + (w.week_number * 7 - 1) * 864e5).toISOString().slice(0, 10)
/** The plan's own lead behind a close variation. */
const mainOf = (n: string) => Object.entries(MAIN_LIFT_VARIATIONS).find(([b, v]) => b !== n && v.includes(n) && ['Barbell Squats', 'Trap Bar Deadlift', 'Pull-Ups', 'Deadlifts'].includes(b))?.[0]
const family = (n: string) => new Set([n, mainOf(n) ?? n, ...(MAIN_LIFT_VARIATIONS[n] ?? []), ...(MAIN_LIFT_VARIATIONS[mainOf(n) ?? ''] ?? [])])
const leadOf = (d: WorkoutDay) => d.exercises.find(e => DAY_TYPES[d.day_type as keyof typeof DAY_TYPES]?.places.some(x => x.tier === 1 && (x.slot === e.slot)) && (e.in_main_place || e.tier === 'tier_1_primary'))

/** What the engine allows this person on the date of that week. */
const poolAt = (x: Plan, w: MesocycleWeek) => {
  const block = (w.block_number ?? 1) - 1, late = isPregnant(x.p) && (!x.p.due_date || lateInPregnancy(x.p, weekDate(w)))
  return new Set(getConstrainedPool({ ...x.p, plan_week: { block, late } } as UserProfile, x.bans, { skipStyle: true, block, sheet: true }).map(e => e.name))
}
const PLAN_RULES: Record<string, PlanRule> = {
  'a belt goes up at every block': x => { const at = [3, 7, 11].map(n => Math.max(0, ...gym(x.weeks[n - 1]).flatMap(lifts).filter(e => e.slot === 'V-PULL').map(e => e.suggested_added_load_kg ?? 0))); return at[0] && at[1] && at[2] && !(at[0] < at[1] && at[1] < at[2]) ? [`${x.id} ${at}`] : [] },
  'muscle gain on three days or more trains the side delts twice a week': x => (x.p.fitness_goal !== 'hypertrophy' || x.p.training_experience === 'beginner' || !['gym', 'well'].some(k => x.id.includes(k)) && !people.some(p => p.display_name === x.id) || !!x.p.injuries?.length || x.p.recovery_capacity === 'low' || ['20-30', '30-45'].includes(x.p.session_duration_preference) || gym(x.weeks[2]).length < 3 || gym(x.weeks[2]).filter(d => d.exercises.some(e => e.slot === 'SIDE DELT')).length >= 2 || !gym(x.weeks[2]).some(d => d.exercises.some(e => e.slot === 'SIDE DELT')) ? [] : [x.id]),
  'one main lift a week at five sets at most, and only in the third block': x => (x.p.session_duration_preference === '90+' ? [] : loading(x)).flatMap(w => { const n = gym(w).flatMap(lifts).filter(e => e.sets > 4).length; return n > (w.block_number === 3 ? 1 : 0) ? [`${tag(x, w)} ${n} lifts at five`] : [] }),
  'the effort builds: a main lift is easier in the first block than in the third': x => {
    if (healthConditionsOf(x.p).length || isPregnant(x.p)) return []
    const at = (n: number) => rpe(leadOf(gym(x.weeks[n])[0])!) + Number(/RPE (\d+)-/.exec(leadOf(gym(x.weeks[n])[0])!.intensity ?? '')?.[1] ?? rpe(leadOf(gym(x.weeks[n])[0])!))
    // (An advanced lifter starts where he was going: two left from the first block, the owner's start.)
    return leadOf(gym(x.weeks[2])[0])?.suggested_load_kg && leadOf(gym(x.weeks[10])[0])?.suggested_load_kg && (x.p.training_experience === 'advanced' ? at(2) > at(10) : at(2) >= at(10)) ? [`${x.id} ${at(2)} then ${at(10)}`] : []
  },
  'no rower straight after a deadlift': x => loading(x).flatMap(w => gym(w).filter(d => /Rowing/.test(d.recommendedCardio?.activity ?? '') && leadOf(d)?.slot === 'HINGE' && x.p.equipment_access === 'full_gym').map(d => tag(x, w, d))),
  'a lift held through a block goes up by a tenth or one real step a week': x => x.weeks.slice(2).flatMap((w, i) => { const b = x.weeks[i + 1]; return w.is_deload || b.is_deload || w.block_number !== b.block_number ? [] : gym(w).flatMap(d => lifts(d).filter(e => { const was = b.days.find(o => o.day === d.day)?.exercises.find(o => o.name === e.name)?.suggested_load_kg, now = e.suggested_load_kg; return was && now && now > was * 1.1 + 0.01 && now > was + smallestStepKg(getExerciseEntry(e.name)!) * 1.01 }).map(e => tag(x, w, d, e))) }),
  'no more than 112 working sets a week': x => loading(x).flatMap(w => { const n = gym(w).flatMap(lifts).filter(e => e.slot !== 'BALANCE').reduce((a, e) => a + e.sets, 0); return n > 112 && x.p.session_duration_preference !== '90+' ? [`${tag(x, w)} ${n}`] : [] }),
  'sixteen weeks, and every exercise and day carries its slot and day type': x => [...(x.weeks.length === 16 ? [] : [`${x.id} ${x.weeks.length} weeks`]), ...x.weeks.flatMap(w => gym(w).flatMap(d => [...(d.day_type && DAY_TYPES[d.day_type as keyof typeof DAY_TYPES] ? [] : [`${tag(x, w, d)} no day type`]), ...d.exercises.filter(e => !e.slot || !SLOTS[e.slot as SlotId]).map(e => `${tag(x, w, d, e)} no slot`)]))],
  'every exercise, every week, is on its own slot\'s list': x => x.weeks.flatMap(w => gym(w).flatMap(d => d.exercises.filter(e => e.slot && !listed(e.slot as SlotId).includes(e.name) && !listed(e.slot as SlotId).some(b => MAIN_LIFT_VARIATIONS[b]?.includes(e.name))).map(e => tag(x, w, d, e)))),
  // (Unless the engine's own rules take the lift away in a later block: its first-block version is over, or 28 weeks pregnant.)
  'main lifts stay all plan, or take their own close variation': x => {
    const leads = new Map<string, string>()
    return x.weeks.flatMap(w => gym(w).flatMap(d => { const e = leadOf(d); if (!e) return []; const was = leads.get(d.day); if (!was) { leads.set(d.day, e.name); return [] } if (family(was).has(e.name) || (!carriesExternalLoad(getExerciseEntry(was)!) && !carriesExternalLoad(getExerciseEntry(e.name)!))) return [] /* (Nothing to add a weight to: the move itself gets harder.) */; if (!poolAt(x, w).has(was)) { leads.set(d.day, e.name); return [] } return [`${tag(x, w, d)} ${was} became ${e.name}`] }))
  },
  'the names hold for a whole block, and the day keeps the same slots all plan': x => x.weeks.flatMap((w, i) => {
    const prev = x.weeks[i - 1]
    if (!prev) return []
    return gym(w).flatMap(d => {
      if (x.id.startsWith('bodyweight/wrists')) return [] // (The flat-handed ladder is out and its second choices open a block at a time.)
      const p0 = prev.days.find(o => o.day === d.day)
      if (!p0) return [`${tag(x, w, d)} a new day`]
      if (prev.block_number === w.block_number) return JSON.stringify(p0.exercises.map(e => e.name)) === JSON.stringify(d.exercises.map(e => e.name)) ? [] : [`${tag(x, w, d)} names moved inside a block`]
      const slots = (o: WorkoutDay) => o.exercises.map(e => e.slot).sort().join()
      // (From 28 weeks pregnant a slot may have nothing left and its stand-in takes it.)
      return slots(p0) === slots(d) || isPregnant(x.p) ? [] : [`${tag(x, w, d)} ${slots(p0)} became ${slots(d)}`]
    })
  }),
  'the fourth week is lighter: fewer sets, no more weight, less effort': x => x.weeks.filter(w => w.is_deload).flatMap(w => {
    const before = x.weeks.find(o => o.week_number === w.week_number - 1)!
    const sets = (o: MesocycleWeek) => o.days.flatMap(lifts).reduce((n, e) => n + e.sets, 0)
    return [...(sets(w) <= sets(before) * 0.88 ? [] : [`${tag(x, w)} ${sets(before)} sets then ${sets(w)}`]), ...gym(w).flatMap(d => lifts(d).filter(e => { const was = before.days.find(o => o.day === d.day)?.exercises.find(o => o.name === e.name); return was && ((e.suggested_load_kg ?? 0) > (was.suggested_load_kg ?? 0) || e.sets > was.sets || rpe(e) > rpe(was)) }).map(e => tag(x, w, d, e)))]
  }),
  'every fourth week is the light one': x => [4, 8, 12, 16].filter(n => !x.weeks[n - 1]?.is_deload).map(n => `${x.id} wk${n}`).concat(x.weeks.filter(w => w.is_deload && w.week_number % 4).map(w => tag(x, w))),
  'a body-weight move never asks for more than the person\'s own estimate': x => x.weeks.flatMap(w => gym(w).flatMap(d => d.exercises.filter(e => { const most = bodyReps(x.p, e.name), want = range(e.reps); return most != null && want && want[1] > Math.max(most, (x.p.age ?? 0) >= 60 || healthConditionsOf(x.p).length ? 9 : 0) }).map(e => `${tag(x, w, d, e)} has ${bodyReps(x.p, e.name)}`))),
  // The engine's own judge (quality-score.ts), asked of every loading week rather than the first.
  'no related lift is off its partner by more than the engine\'s own tolerance': x => loading(x).flatMap(w => Object.values(scorePlan(x.p, [{ ...w, week_number: 1 }], x.id, { skipComparisons: true }).dimensions).flatMap(x => x.deductions).filter(d => d.rule === 'load_incoherent').map(d => `${tag(x, w)} ${d.detail}`)),
  'nobody presses heavier dumbbells than they row': x => loading(x).flatMap(w => { const heaviest = (names: string[]) => Math.max(0, ...w.days.flatMap(d => d.exercises).filter(e => names.includes(e.name)).map(e => e.suggested_load_kg ?? 0)); const press = heaviest(['Dumbbell Bench Press', 'Dumbbell Floor Press', 'Incline Dumbbell Press']), row = heaviest(['Chest-Supported Row', 'Dumbbell Rows', 'Bent-Over Dumbbell Row']); return press && row && press > row + 2 ? [`${tag(x, w)} press ${press} row ${row}`] : [] }),
  // (Never more than a tenth under: a dumbbell squat in sets of five to seven steps back one pair for its sets of six to eight.)
  'a new block is never less work on a lift than the block before, and never fewer reps at the same weight': x => {
    const best = new Map<string, { max: number; kg: number; top: number; said: string }>()
    return loading(x).filter(w => w.week_in_block === 3).flatMap(w => {
      const now = gym(w).flatMap(d => lifts(d).map(e => ({ e, d, r: range(e.reps) }))).filter(o => o.r && o.e.suggested_load_kg)
      const bad = lateInPregnancy(x.p, weekDate(w)) ? [] : now.filter(o => { const was = best.get(`${o.d.day} ${o.e.name}`); return was && (o.e.suggested_load_kg! * (1 + o.r![1] / 30) < was.max * 0.9 || (o.e.suggested_load_kg === was.kg && o.r![1] < was.top)) }).map(o => `${tag(x, w, o.d, o.e)} after ${best.get(`${o.d.day} ${o.e.name}`)!.said}`)
      for (const o of now) best.set(`${o.d.day} ${o.e.name}`, { max: o.e.suggested_load_kg! * (1 + o.r![1] / 30), kg: o.e.suggested_load_kg!, top: o.r![1], said: `${o.e.reps} at ${o.e.suggested_load_kg}` })
      return bad
    })
  },
  // (Not where a hard stop prices one of the two: an injury, a health tick, a pregnancy, a ceiling. One real weight step either way.)
  'related lifts of one person agree (RELATED), and a pulldown is no step back from a loaded pull-up': x => (freely(x) ? lastWeeks(x) : []).flatMap(w => {
    const all = w.days.flatMap(lifts).filter(e => (e.suggested_load_kg ?? 0) > 0 && range(e.reps))
    const once = (e: Exercise, steps = 0) => { const c = getExerciseEntry(e.name)!, kg = e.suggested_load_kg! + steps * smallestStepKg(c); return (impliedMaxKg(Math.max(kg, e.suggested_load_kg! * 0.6), e.reps, e.intensity) ?? 0) * (isPerSideLoad(c) ? 2 : 1) }
    const stuck = (e: Exercise) => e.suggested_load_kg! >= (PRICES[e.name]?.most ?? Infinity) || e.load_hold === 'implement' || e.load_hold === 'stated_limit' || e.suggested_load_kg! <= getEquipmentFloorKg(getExerciseEntry(e.name)!)
    const off = RELATED.flatMap(r => all.filter(a => r.of.includes(a.name) && !stuck(a)).flatMap(a => all.filter(b => r.lift.includes(b.name) && !stuck(b) && (once(b, 1) / once(a, -1) < r.low || once(b, -1) / once(a, 1) > r.high))
      .map(b => `${tag(x, w)} ${b.name} ${b.suggested_load_kg} x ${b.reps} with ${a.name} ${a.suggested_load_kg} x ${a.reps} (${(once(b) / once(a)).toFixed(2)})`)))
    const belt = w.days.flatMap(d => d.exercises).find(e => (e.suggested_added_load_kg ?? 0) > 0 && getExerciseEntry(e.name)?.movement_pattern === 'vertical_pull')
    const pulled = belt ? impliedMaxKg(x.p.weight_kg! + belt.suggested_added_load_kg!, belt.reps, belt.intensity) ?? 0 : 0
    return [...off, ...all.filter(e => /Lat Pulldown/.test(e.name) && once(e) < 0.6 * pulled).map(e => `${tag(x, w)} ${e.name} ${e.suggested_load_kg} beside ${belt!.name} +${belt!.suggested_added_load_kg}`)]
  }),
  'a fighter\'s pull-up is the same lift all plan, and nothing is printed over the most it is still that lift at': x => [
    ...x.weeks.flatMap(w => w.days.filter(d => d.day_type === 'Upper and Power').flatMap(d => { const at = (o: WorkoutDay) => o.exercises.find(e => e.slot === 'V-PULL')?.name; const was = at(x.weeks[0].days.find(o => o.day === d.day)!); return at(d) === was ? [] : [`${tag(x, w, d)} ${was} became ${at(d)}`] })),
    ...x.weeks.flatMap(w => gym(w).flatMap(d => d.exercises.filter(e => (e.suggested_load_kg ?? 0) > (PRICES[e.name]?.most ?? Infinity)).map(e => tag(x, w, d, e)))),
  ],
  // (The engine's own first price, asked with the sheet's shares off.)
  'nobody the app holds back is priced over the engine\'s own first weight, or climbs more than a third past it unlogged': x => {
    const all = healthConditionsOf(x.p).length > 0 || isPregnant(x.p), flagged = getFlaggedJoints(x.p.injuries ?? []), first = new Map<string, number>()
    if (!all && !x.p.injuries?.length) return []
    return loading(x).flatMap(w => gym(w).flatMap(d => lifts(d).flatMap(e => {
      const c = getExerciseEntry(e.name)!, kg = e.suggested_load_kg
      if (!kg || (!all && !(c.loads_joints ?? []).some(j => flagged.has(j)))) return []
      if (w.week_number === 1) { const own = prescribeLoad(c, x.p, { targetRpeLabel: e.intensity, repRangeLabel: e.reps, isCalibrationWeek: true, quietTableCeiling: true }).starting_weight_kg ?? Infinity; first.set(e.name, kg); if (kg > own + 0.01) return [`${tag(x, w, d, e)} over ${own}`] }
      const was = first.get(e.name)
      return was && kg > was * 1.34 + smallestStepKg(c) ? [`${tag(x, w, d, e)} from ${was}`] : []
    })))
  },
  'cardio that is loved on a fat-loss or conditioning plan is two sessions a week beside the lifting, the easy one on a day off; from 60 and from 50 for everyday strength it is two walks, and never on a lifting day': x => {
    const p = x.p, loved = p.conditioning_preference === 'love' && (p.fitness_goal === 'fat_loss' || p.fitness_goal === 'conditioning') && (p.training_experience !== 'beginner') && (p.age ?? 0) < 60 && !healthConditionsOf(p).length
    const older = p.training_experience === 'novice' && ((p.age ?? 0) >= 60 ? p.fitness_goal !== 'hypertrophy' : (p.age ?? 0) >= 50 && p.fitness_goal === 'functional')
    if ((!loved && !older) || p.recovery_capacity === 'low' || p.concurrent_activities?.length || p.cardio_days_per_week || p.training_days.filter(d => d.available).length > 4) return []
    const set = x.weeks[2].days.flatMap(d => [d.recommendedCardio].filter(c => c && (loved || c.timing === 'rest_day'))).filter(c => (c!.duration ?? 0) >= 15)
    return [...(set.length >= 2 ? [] : [`${x.id} ${set.length} sessions`]), ...(older ? x.weeks.flatMap(w => gym(w).filter(d => d.recommendedCardio?.timing === 'independent_session').map(d => tag(x, w, d))) : [])]
  },
  'a hip thrust is never under the squat': x => {
    const best = new Map<string, number>()
    return (freely(x) ? lastWeeks(x) : []).flatMap(w => {
      const at = (n: string) => Math.max(0, ...w.days.flatMap(d => d.exercises).filter(e => e.name === n && e.suggested_load_kg).map(e => impliedMaxKg(e.suggested_load_kg!, e.reps, e.intensity) ?? 0))
      const squat = Math.max(at('Barbell Squats'), best.get('squat') ?? 0); best.set('squat', squat)
      return ['Hip Thrust', 'Machine Hip Thrust'].filter(n => at(n) && squat && at(n) < squat && at(n) < 125).map(n => `${tag(x, w)} ${n} ${Math.round(at(n))} squat ${Math.round(squat)}`)
    })
  },
  'every day reaches the time asked for on the app\'s clock, unless a cap, an injury or the kit stops it, and it says so': x => loading(x).flatMap(w => gym(w).flatMap(d => {
    const min = WINDOWS[x.p.session_duration_preference].min, m = Math.round(estimateRequiredDaySeconds(d) / 60)
    const stopped = hardSportDays(x.p.concurrent_activities).has(dayIndex(d.day)) || x.p.training_experience === 'beginner' || x.p.recovery_capacity === 'low' || !freely(x) || x.p.equipment_access !== 'full_gym' || min >= 90 || x.bans.length > 0
    return m >= min - 1 || (stopped && !!d.block_size_note) ? [] : [`${tag(x, w, d)} ${m} min of ${min}${stopped ? ', unsaid' : ''}`]
  })),
  // (Somebody held at the estimate climbs no further: a health tick, 75 and over, a joint on the list, late pregnancy. Nor does anything past its implement.)
  'nothing stands still: three blocks on the card means more weight or a harder way by the last, and never the same twice running unless the next weight is a big step': x => onRackOf(x.p, () => {
    if (healthConditionsOf(x.p).length || isPregnant(x.p) || (x.p.age ?? 0) >= 75) return []
    const seen = new Map<string, { block: number; kg: number; top: number; word: string; most: boolean; share: number }[]>(), flagged = getFlaggedJoints(x.p.injuries ?? [])
    // (A raise waits at fifteen until the next dumbbell is half of what they press overhead.)
    const pressAt = (w: MesocycleWeek) => w.days.flatMap(d => d.exercises).find(e => e.name === 'Dumbbell Shoulder Press')?.suggested_load_kg ?? prescribeLoad(getExerciseEntry('Dumbbell Shoulder Press')!, { ...x.p, sheet_prices: true }, { targetRpeLabel: 'RPE 8', repRangeLabel: '8-10', quietTableCeiling: true, share: 0.7 + 0.4 * ((w.week_number - 1) / 14) }).starting_weight_kg ?? 99
    for (const w of lastWeeks(x)) for (const d of gym(w)) for (const e of lifts(d)) {
      if ((getExerciseEntry(e.name)!.loads_joints ?? []).some(j => flagged.has(j)) || bodyReps(x.p, e.name) != null) continue
      const k = `${d.day} ${e.name}`, kg = e.suggested_load_kg ?? 0
      seen.set(k, [...(seen.get(k) ?? []), { block: w.block_number ?? 1, kg, top: Number(/(\d+)(?:s|m)?$/.exec(e.reps)?.[1] ?? 0), word: kg ? '' : e.suggested_load ?? '', share: kg ? smallestStepKg(getExerciseEntry(e.name)!, kg) / kg : 0, most: /stronger band/.test(e.suggested_load ?? '') || e.slot === 'ROTATION' || kg >= (PRICES[e.name]?.most ?? Infinity) || (kg > 0 && smallestStepKg(getExerciseEntry(e.name)!, kg) / kg > 0.33) || (x.p.age ?? 0) >= 50 && !kg || e.load_hold === 'implement' || (DELTS.has(e.slot as SlotId) && loadingMode(getExerciseEntry(e.name)!) === 'dumbbell' && /15$/.test(e.reps) && kg + smallestStepKg(getExerciseEntry(e.name)!) > pressAt(w) / 2) }])
    }
    return [...seen].filter(([, l]) => !l[l.length - 1].most).flatMap(([k, l]) => {
      // (Fewer reps at no weight is only right where the move itself got harder.)
      const easier = l.slice(1).some((o, i) => !o.kg && !l[i].kg && o.top < l[i].top && o.word === l[i].word)
      const first = l[0], last = l[l.length - 1], still = l.slice(1).filter((o, i) => !o.most && o.kg === l[i].kg && o.top <= l[i].top && o.word === l[i].word).length
      return easier || still > (first.share > 0.12 ? 2 : 1) || (l.length > 2 && last.kg <= first.kg && last.word === first.word && !(last.kg === 0 && last.top > first.top)) ? [`${x.id} ${k} ${l.map(o => `${o.kg || o.word} x ${o.top}`).join(', ')}`] : []
    })
  }),
  'nothing dips: never less weight than the block before unless the reps went up, and never under nine tenths of it as a one-rep lift': x => {
    const was = new Map<string, { kg: number; top: number; max: number }>()
    return (isPregnant(x.p) ? [] : lastWeeks(x)).flatMap(w => gym(w).flatMap(d => lifts(d).flatMap(e => {
      const r = range(e.reps), kg = e.suggested_load_kg ?? 0, k = `${d.day} ${e.name}`, o = was.get(k)
      if (!r || !kg) return []
      const max = impliedMaxKg(kg, e.reps, e.intensity) ?? 0
      was.set(k, { kg, top: r[1], max })
      return o && ((kg < o.kg && r[1] <= o.top) || max < o.max * 0.9) ? [`${tag(x, w, d, e)} after ${o.kg} x ${o.top}`] : []
    })))
  },
  'every day\'s first lift is built up to, a pull-up with a belt on as well (a pair of dumbbells under 10 kg is its own warm-up)': x => loading(x).flatMap(w => gym(w).flatMap(d => {
    const e = leadOf(d), kg = e?.suggested_load_kg
    const light = (d.warmup?.ramp_ups ?? []).filter(b => { const x = d.exercises.find(q => q.name === b.exercise), y = getExerciseEntry(b.exercise); return !!x?.suggested_load_kg && x.suggested_load_kg < 10 && !!y && ['dumbbell', 'single_implement'].includes(loadingMode(y)) && b.sets.length > 0 })
    if (light.length) return [`${tag(x, w, d, e!)} a build-up to ${light[0].exercise}`]
    return e && (e.suggested_added_load_kg || (kg != null && kg > getEquipmentFloorKg(getExerciseEntry(e.name)!) * 1.5 && !(kg < 10 && ['dumbbell', 'single_implement'].includes(loadingMode(getExerciseEntry(e.name)!))))) && !d.warmup?.ramp_ups.some(b => b.exercise === e.name && b.sets.length) ? [tag(x, w, d, e)] : []
  })),
  'no range of a weight is wider than five reps end to end': x => x.weeks.flatMap(w => gym(w).flatMap(d => lifts(d).filter(e => { const r = range(e.reps); return !!r && !!e.suggested_load_kg && r[1] - r[0] > 5 }).map(e => tag(x, w, d, e)))),
  'hard stops hold on the date of every week: injury, pregnancy, age, level, kit, bans': x => x.weeks.flatMap(w => {
    const late = isPregnant(x.p) && (!x.p.due_date || lateInPregnancy(x.p, weekDate(w))), joints = getFlaggedJoints(x.p.injuries ?? []), pool = poolAt(x, w)
    return gym(w).flatMap(d => d.exercises.filter(e => { const c = getExerciseEntry(e.name); return !c || !(pool.has(e.name) || pool.has(SAME_AS[e.name] ?? '')) || soreBackTrunkOut(c, joints) || x.bans.includes(e.name) || (isContraindicatedFor(c, joints) && !(c.indicated_joints ?? []).some(j => joints.has(j))) || (isPregnant(x.p) && (!!pregnancyExclusion(c) || (late && PREGNANCY_LATE_EXCLUDED.has(e.name)))) }).map(e => tag(x, w, d, e)))
  }),
  'a block is called strength only where a lead is done for sixes or fewer': x => x.weeks.filter(w => /strength/i.test(w.phase_label ?? '') && !gym(w).some(d => d.exercises.some(e => e.tier === 'tier_1_primary' && Number(/(\d+)\D*$/.exec(e.reps)?.[1]) <= 6))).map(w => tag(x, w)),
  'nothing easy is put on the end of the lifting on a hard class day': x => { const hard = hardSportDays(x.p.concurrent_activities); return x.weeks.flatMap(w => gym(w).filter(d => hard.has(dayIndex(d.day)) && d.recommendedCardio?.timing === 'post_session' && (d.recommendedCardio.targetRpe ?? 0) <= 5 && !/Hard Gym|Power|Easy Day/.test(d.day_type ?? '')).map(d => tag(x, w, d))) },
  'from 28 weeks pregnant the weights hold and the effort stays at 7': x => {
    if (!x.p.due_date) return []
    const before = new Map<string, number>()
    return x.weeks.flatMap(w => gym(w).flatMap(d => lifts(d).flatMap(e => {
      const late = lateInPregnancy(x.p, weekDate(w)), kg = e.suggested_load_kg ?? 0, was = before.get(e.name), bad = late && (rpe(e) > 7 || (was != null && kg > was)) ? [tag(x, w, d, e)] : []
      if (!late || was == null) before.set(e.name, Math.max(was ?? 0, kg))
      return bad
    })))
  },
  'a health tick holds the big lifts at 8 and the cardio at 7, with no rounds': x => (!healthConditionsOf(x.p).length ? [] : x.weeks.flatMap(w => w.days.flatMap(d => [...lifts(d).filter(e => rpe(e) > 8).map(e => tag(x, w, d, e)), ...[d.recommendedCardio, d.plannedActivity].filter(c => c && ((c.targetRpe ?? 0) > 7 || /rounds/.test(c.activity) || c.rounds)).map(c => `${tag(x, w, d)} ${c!.activity}`)]))),
  'minutes stay inside the time asked for in every loading week, by the app\'s own clock': x => loading(x).flatMap(w => gym(w).flatMap(d => {
    const win = WINDOWS[x.p.session_duration_preference], m = Math.round(estimateRequiredDaySeconds(d) / 60), top = Number(/-(\d+)/.exec(x.p.session_duration_preference)?.[1] ?? 130)
    return m > top + 2 ? [`${tag(x, w, d)} ${m} min of ${x.p.session_duration_preference}`] : m < win.min - 1 && !d.block_size_note ? [`${tag(x, w, d)} only ${m} min, unsaid`] : []
  })),
  'the set caps hold in every week': x => { const cap = sessionSetCap(x.p, x.p.training_experience); return cap == null ? [] : x.weeks.flatMap(w => gym(w).filter(d => lifts(d).reduce((n, e) => n + e.sets, 0) > cap).map(d => tag(x, w, d))) },
  'pairs are equal, and both halves are there': x => x.weeks.flatMap(w => gym(w).flatMap(d => d.exercises.filter((e, i) => e.superset_label?.endsWith('1') && (d.exercises[i + 1]?.superset_label !== e.superset_label[0] + '2' || (!w.is_deload && d.exercises[i + 1].sets !== e.sets))).map(e => tag(x, w, d, e)))),
  'no build-up set under the bar, and none for a carry': x => x.weeks.flatMap(w => gym(w).flatMap(d => (d.warmup?.ramp_ups ?? []).flatMap(b => { const c = getExerciseEntry(b.exercise)!, kg = d.exercises.find(e => e.name === b.exercise)?.suggested_load_kg ?? 0; return c.movement_pattern === 'carry' || (['barbell', 'ez_bar'].includes(loadingMode(c)) && b.sets.some(t => t.load_percent > 0 && (t.load_percent * kg) / 100 < getEquipmentFloorKg(c) - 0.01)) ? [`${tag(x, w, d)} ${b.exercise}`] : [] }))),
  // FAT LOSS: the easy rest-day sessions are part of the plan (the lead's decision, 2 Jan 2027). One flag says so; nothing makes them due.
  'a fat-loss plan holds two easy rest-day sessions a week, 20 to 40 minutes at effort 4 and never over 35 from 60, with a health tick or on low recovery (one on low recovery), never two days running, a day left empty, none of them a workout that can be missed': x => {
    const due = !x.p.running_goal && !x.p.concurrent_activities?.length && !x.p.cardio_days_per_week
    return x.weeks.flatMap(w => {
      const held = w.days.filter(d => d.recommendedCardio?.in_plan), next = (a: string, b: string) => [1, 6].includes(Math.abs(WEEK.indexOf(a) - WEEK.indexOf(b)))
      const free = 7 - x.p.training_days.filter(t => t.available).length, want = Math.min(x.p.recovery_capacity === 'low' ? 1 : 2, Math.max(0, free - 1))
      if (x.p.fitness_goal !== 'fat_loss' || isPregnant(x.p)) return held.map(d => `${tag(x, w, d)} in the plan, and it is not fat loss`)
      return [...(due && held.length !== want ? [`${tag(x, w)} ${held.length} of ${want}`] : []), ...(held.length > 1 && next(held[0].day, held[1].day) ? [`${tag(x, w)} two running`] : []),
        ...held.filter(d => d.exercises.length || d.is_scheduled || d.plannedActivity || dayHasSession(d) || d.recommendedCardio!.timing !== 'rest_day' || d.recommendedCardio!.targetRpe > 4 || d.recommendedCardio!.duration !== ((x.p.age ?? 0) >= 60 || x.p.health_conditions?.length || x.p.recovery_capacity === 'low' ? [20, 25, 30, 35] : [20, 30, 35, 40])[(w.block_number ?? 1) - 1] || /optional|skip/i.test(`${d.focus} ${d.conditioning_note} ${d.recommendedCardio!.reason}`)).map(d => `${tag(x, w, d)} ${d.focus} ${d.recommendedCardio!.duration}`)]
    })
  },
  'no session on a rest day, and anyone low on recovery gets no cardio there but the one a fat-loss plan holds': x => x.weeks.flatMap(w => w.days.filter(d => d.exercises.length === 0 && !x.p.training_days.find(t => t.day === d.day)?.available && (d.is_scheduled || d.plannedActivity || d.recommendedCardio?.timing === 'rest_day' && x.p.recovery_capacity === 'low' && !(d.recommendedCardio.in_plan && w.days.filter(o => o.recommendedCardio?.in_plan).length === 1))).map(d => tag(x, w, d))),
  'every beginner has two walks on rest days, never on two days running, with a rest day left empty and no other cardio outside the time they have': x => (x.p.training_experience !== 'beginner' || x.p.recovery_capacity === 'low' ? [] : x.weeks.flatMap(w => [
    ...walkFaults(x.p, w.days.filter(d => d.recommendedCardio?.timing === 'rest_day').map(d => d.day)).map(f => `${tag(x, w)} ${f}`),
    ...w.days.filter(d => d.recommendedCardio?.timing === 'rest_day' && (dayHasSession(d) || d.is_scheduled || d.plannedActivity || !/walk/i.test(d.recommendedCardio.activity) || d.recommendedCardio.targetRpe > 4 || d.recommendedCardio.duration < 20 || d.recommendedCardio.duration > (d.recommendedCardio.in_plan ? 40 : 30))).map(d => `${tag(x, w, d)} not an easy walk of 20 to 30 (40)`),
    ...gym(w).filter(d => d.recommendedCardio && (d.recommendedCardio.timing !== 'post_session' || estimateRequiredDaySeconds(d) / 60 > WINDOWS[x.p.session_duration_preference].max + 1)).map(d => `${tag(x, w, d)} cardio past the time asked for`),
  ])),
}
if (process.env.TRACE) { const [id, day, name] = process.env.TRACE.split(';'); for (const x of plans.filter(o => o.id === id)) for (const w of x.weeks) for (const d of w.days.filter(o => o.day.startsWith(day))) for (const e of d.exercises.filter(o => o.name.includes(name))) console.log(w.week_number, e.name, e.sets, e.reps, e.suggested_load_kg, e.intensity); process.exit(0) }
console.log(`\n7. Whole plans: ${plans.length} people, ${plans.reduce((n, x) => n + x.weeks.length, 0)} weeks, ${at66.length} plans from 65`)
check('every one of them came from the blueprints', plans.filter(x => !x.weeks[0].days.some(d => d.day_type)).map(x => x.id))
for (const [name, rule] of Object.entries(PLAN_RULES)) check(name, plans.flatMap(rule))
const climbs = plans.filter(freely).flatMap(x => [3, 7].flatMap(n => gym(x.weeks[n - 1]).flatMap(d => lifts(d).flatMap(e => { const later = x.weeks[n + 3].days.find(o => o.day === d.day)?.exercises.find(o => o.name === e.name); return (e.suggested_load_kg ?? 0) >= 8 && later?.suggested_load_kg ? [later.suggested_load_kg > e.suggested_load_kg!] : [] }))))
const up = climbs.filter(Boolean).length / climbs.length
check(`a lift held for a second block is heavier in it nine times in ten (${climbs.length} lifts, ${(up * 100).toFixed(1)}%)`, up >= 0.9)
check('the same person, the same plan', people.every(p => JSON.stringify(makePlan('a', p).weeks.map(w => w.days)) === JSON.stringify(makePlan('b', p).weeks.map(w => w.days))))

console.log('\n7b. What the third blind mark asked for')
const planOf0 = (id: string) => plans.find(x => x.id === id)!
const weekRows = (id: string, n: number) => gym(planOf0(id).weeks[n - 1]).flatMap(d => d.exercises)
const setsIn = (id: string, n: number, slot: SlotId) => weekRows(id, n).filter(e => e.slot === slot).reduce((a, e) => a + e.sets, 0)
check('a pull-up is built up to with three to five of their own, never a bar', plans.flatMap(x => loading(x).flatMap(w => gym(w).flatMap(d => { const e = leadOf(d), up = d.warmup?.ramp_ups.find(r => r.exercise === e?.name); return !e || !/^(Pull-Ups|Chin-Ups)$/.test(e.name) ? [] : up?.sets.length === 1 && up.sets[0].load_percent === 0 && up.sets[0].reps === (e.suggested_added_load_kg && Number(e.reps.split('-').pop()) > 6 ? 5 : 3) ? [] : [`${tag(x, w, d, e)} ${JSON.stringify(up?.sets)}`] }))))
check('two left is the hardest for a lift of more than one joint (one to two only for the advanced, muscle gain, high recovery, third block), and a small one reaches nine on its last set alone', plans.flatMap(x => x.weeks.flatMap(w => gym(w).flatMap(d => lifts(d).filter(e => { const big = !/isolation/.test(e.tier ?? '') && e.slot !== 'TRUNK', peak = x.p.training_experience === 'advanced' && x.p.fitness_goal === 'hypertrophy' && x.p.recovery_capacity === 'high' && w.block_number === 3; return rpe(e) > (big && peak ? 9 : 8) || (big && /last set/.test(e.intensity ?? '')) }).map(e => `${tag(x, w, d, e)} ${e.intensity}`)))))
check('both halves of a pair rest a minute or more, 45 s where the session is under half an hour', plans.flatMap(x => x.weeks.flatMap(w => gym(w).flatMap(d => d.exercises.filter(e => e.superset_label && parseInt(e.rest) < (x.p.session_duration_preference === '20-30' ? 45 : 60)).map(e => `${tag(x, w, d, e)} ${e.rest}`)))))
check('balance opens the day, and only the warm-up moves come before the first lift', plans.flatMap(x => x.weeks.flatMap(w => gym(w).flatMap(d => { const i = d.exercises.findIndex(e => e.slot === 'BALANCE'); return i > 0 && !d.exercises.slice(0, i).every(e => e.slot === 'JUMP') ? [tag(x, w, d)] : [] }))))
check('a raise or a fly is never asked for past fifteen, and its next dumbbell is at most half the press', plans.flatMap(x => x.weeks.flatMap(w => gym(w).flatMap(d => d.exercises.filter(e => DELTS.has(e.slot as SlotId) && e.suggested_load_kg && Number(e.reps.split('-').pop()) > 15).map(e => tag(x, w, d, e))))))
check('...and Karen waits for her press', weekRows('Karen', 11).some(e => e.name === 'Lateral Raises' && e.suggested_load_kg === 2 && /15$/.test(e.reps)), weekRows('Karen', 11).filter(e => e.slot === 'SIDE DELT').map(e => `${e.name} ${e.suggested_load_kg} ${e.reps}`))
check('a twist for speed is light, has no effort number, and never fills the place for resisting one', plans.flatMap(x => x.weeks.flatMap(w => gym(w).flatMap(d => d.exercises.filter(e => /Woodchop|Landmine Rotation/.test(e.name) && (e.slot !== 'ROTATION' || (!w.is_deload && (/\d/.test(e.intensity ?? '') || !/slows/.test(e.intensity ?? ''))) || (e.suggested_load_kg ?? 0) > (e.name === 'Landmine Rotation' ? 30 : 15))).map(e => `${tag(x, w, d, e)} ${e.intensity}`)))))
check('Marek jumps before the squat, and keeps his carry', gym(planOf0('Marek').weeks[2]).some(d => d.exercises[0].slot === 'JUMP' && d.exercises[0].sets === 3 && d.exercises[1].slot === 'SQUAT' && d.exercises.some(e => e.slot === 'CARRY')))
check('calves, arms and the week: Priya four sets, Amy arms on two days each, Callum about 105', setsIn('Priya', 3, 'CALF') >= 4 && setsIn('Amy', 3, 'BICEPS') >= 4 && setsIn('Amy', 3, 'TRICEPS') >= 4 && [3, 7, 11, 15].every(n => { const a = weekRows('Callum', n).reduce((s, e) => s + e.sets, 0); return a >= 102 && a <= 112 }), `${setsIn('Priya', 3, 'CALF')} ${setsIn('Amy', 3, 'BICEPS')} ${setsIn('Amy', 3, 'TRICEPS')} ${[3, 7, 11, 15].map(n => weekRows('Callum', n).reduce((s, e) => s + e.sets, 0))}`)
const one = (n: number) => weekRows('Grace', n).find(e => e.slot === 'SINGLE-LEG')!
check('Grace: nothing in the hands, then a light pair with four left, then a working one', !one(3).suggested_load_kg && !!one(7).suggested_load_kg && rpe(one(7)) <= 6 && one(7).suggested_load_kg! < one(11).suggested_load_kg! && rpe(one(11)) === 8)
check('the sore-back list keeps every loaded hinge off the floor out, a kettlebell one too, so Alan has none', isContraindicatedFor(getExerciseEntry('Kettlebell Deadlift')!, getFlaggedJoints(['lower_back'])) && !planOf0('Alan').weeks.some(w => w.days.some(d => d.exercises.some(e => /Deadlift/.test(e.name)))))
// What the OTHER lift of a main-lift pair would be in the same week, by the plan's own rule.
const inBlock = (p0: UserProfile, name: string, slot: SlotId): (number | null)[] => {
  const p = { ...p0, sheet_prices: true as const }, e = getExerciseEntry(name)!, sheet = sheetLoads(p, () => false)
  return [1, 2, 3, 4].map(b => {
    const w = blueprintWeek(p, b), row = w.covered ? rowsOf(w).find(r => r.slot === slot && r.tier === 1) : undefined
    if (!row) return null
    const r = { ...row, name }
    if (b === 1) sheet.note(e, r, prescribeLoad(e, p, { targetRpeLabel: effortLabel(r, 1), isFirstBlock: true, isCalibrationWeek: true, sets: r.sets, repRangeLabel: r.reps }).starting_weight_kg, r.reps)
    let kg: number | null = null
    for (let k = b === 1 ? 2 : 1; k <= 3; k++) kg = sheet.at(e, r, b - 1, k, r.reps, 10)?.kg ?? null
    return kg
  })
}
const between = (a: string, b: string, slot: SlotId, low: number, high: number) => people.filter(p => p.equipment_access === 'full_gym' && !p.injuries?.length && p.training_experience !== 'beginner').flatMap(p => { const x = inBlock(p, a, slot), y = inBlock(p, b, slot), s1 = smallestStepKg(getExerciseEntry(a)!) / 2; return x.flatMap((kg, i) => (kg == null || y[i] == null || ((kg + s1) / y[i]! >= low && (kg - s1) / y[i]! <= high) ? [] : [`${p.display_name} block ${i + 1} ${kg} beside ${y[i]}`])) })
check('a front squat is 80 to 85% of the back squat of the same block', between('Front Squat', 'Barbell Squats', 'SQUAT', 0.8, 0.85))
check('a trap bar is 5 to 10% over a straight one at the same reps', between('Trap Bar Deadlift', 'Deadlifts', 'HINGE', 1.03, 1.1))

console.log('\n7c. Rulings that hold whoever makes the plan, and a runner\'s week')
type Ruled = { p: UserProfile; weeks: MesocycleWeek[]; id: string }
const ruled = (over: Partial<UserProfile>): Ruled => { const p = person(over); return { p, weeks: planFor(p), id: JSON.stringify(over).slice(0, 90) } }
const drills = (d: WorkoutDay) => (d.warmup?.mobility ?? []).map(i => i.name), liftDays = (x: Ruled) => x.weeks.flatMap(w => w.days.filter(d => d.exercises.length > 0).map(d => ({ w, d })))
const mothers = KITS.flatMap(equipment_access => [3, 4].map(n => ruled({ gender: 'female', weight_kg: 66, equipment_access, training_experience: n === 3 ? 'novice' : 'intermediate', health_conditions: ['pregnancy'], training_days: on(n), ...(n === 4 ? { due_date: '2027-05-20' } : {}) })))
const pelvic = (xs: Ruled[]) => xs.flatMap(x => liftDays(x).filter(({ d }) => !drills(d).includes(PELVIC_FLOOR_WARMUP_ITEM.name)).map(({ w, d }) => `${x.id} wk${w.week_number} ${d.day}`))
check(`pregnant: pelvic floor work in every training day's warm-up (${mothers.flatMap(liftDays).length} days)`, mothers.flatMap(liftDays).length > 300 ? pelvic(mothers) : ['too few'])
const hurting = (['shoulders', 'knees', 'hips', 'lower_back', 'ankles', 'wrists', 'elbows'] as const).flatMap(j => (['full_gym', 'minimalist'] as const).map(equipment_access => ruled({ injuries: [j], equipment_access, training_days: on(4) })))
const rehab = (xs: Ruled[]) => xs.flatMap(x => { const joints = getFlaggedJoints(x.p.injuries ?? []), knee = joints.has('knee'); return liftDays(x).filter(({ d }) => (!knee || !!DAY_TYPES[d.day_type as keyof typeof DAY_TYPES].legsLead) && ![...drills(d), ...d.exercises.map(e => e.name)].some(n => { const e = getExerciseEntry(n); return !!e && isIndicatedFor(e, joints) })).map(({ w, d }) => `${x.id} wk${w.week_number} ${d.day}`) })
check(`a joint on the injuries list gets its drill every session, a knee's on leg days (${hurting.flatMap(liftDays).length} days)`, hurting.flatMap(liftDays).length > 700 ? rehab(hurting) : ['too few'])
const runners = (['5k', '10k', 'half'] as const).flatMap(running_goal => [3, 4, 5, 6].map(n => ruled({ running_goal, training_days: on(n), training_experience: n % 2 ? 'novice' : 'intermediate', fitness_goal: 'conditioning' })))
const runFaults = (x: Ruled) => { const long = x.weeks.map(w => Math.max(0, ...w.days.filter(d => /^Long/.test(d.focus)).map(d => d.plannedActivity!.duration))), load = x.weeks.filter(w => !w.is_deload).map(w => long[w.week_number - 1])
  return [...(load.some((m, i) => !m || (i > 0 && m < load[i - 1]) || (i > 0 && m > load[i - 1] * 1.13 + 1)) || load[8] < load[0] * 1.35 ? [`${x.id} long runs ${load.join()}`] : []),
    ...x.weeks.slice(0, 11).flatMap(w => { const wk = w.days.filter(d => dayHasSession(d)), runs = wk.filter(d => /run/i.test(d.focus)), eve = w.days.find(d => d.exercises.length > 0 && runs.some(r => /^Long/.test(r.focus) && (WEEK.indexOf(d.day) + 1) % 7 === WEEK.indexOf(r.day)))
      return [...(wk.length > 6 ? [`${x.id} wk${w.week_number} no rest day`] : []), ...(eve && x.p.training_days.filter(d => d.available).length < 5 ? [`${x.id} wk${w.week_number} lifts the day before the long run`] : []), ...(w.days.some(d => d.exercises.length && !/^Run|^Upper/.test(d.day_type ?? '')) ? [`${x.id} ${w.days.map(d => d.day_type)}`] : [])] })] }
check(`a runner: a long run every week that grows, a rest day, no lifting on its eve, and the sheet's own lifting days (${runners.length} plans)`, runners.flatMap(runFaults))
{ const x = structuredClone(mothers[0]); x.weeks[5].days.find(d => d.warmup)!.warmup!.mobility.pop(); check('broken: a pregnant warm-up without it', pelvic([x]).length === 1) }
{ const x = structuredClone(hurting[0]); const d = x.weeks[5].days.find(d => d.exercises.length)!; d.warmup!.mobility = []; d.exercises = d.exercises.filter(e => e.tier !== 'tier_0_primer'); check('broken: a sore joint without its drill', rehab([x]).length > 0) }
{ const x = structuredClone(runners[0]); for (const w of x.weeks) for (const d of w.days) if (/^Long/.test(d.focus)) d.plannedActivity!.duration = 30; check('broken: a long run that stands still', runFaults(x).length > 0) }

console.log('\n8. Every plan check can fail')
const planOf = (id: string) => structuredClone(plans.find(x => x.id === id)!)
const dayOf = (x: Plan, week: number, i = 0) => gym(x.weeks[week - 1])[i]
const SPOIL: Record<string, () => Plan> = {
  'a belt goes up at every block': () => { const x = planOf('Marek'); for (const e of gym(x.weeks[6]).flatMap(lifts)) if (e.suggested_added_load_kg) e.suggested_added_load_kg = 2.5; return x },
  'muscle gain on three days or more trains the side delts twice a week': () => { const x = planOf('Priya'), d = dayOf(x, 3); d.exercises = d.exercises.filter(e => e.slot !== 'SIDE DELT'); return x },
  'one main lift a week at five sets at most, and only in the third block': () => { const x = planOf('Tom'); dayOf(x, 11, 1).exercises.find(e => e.slot === 'SQUAT')!.sets = 5; return x },
  'the effort builds: a main lift is easier in the first block than in the third': () => { const x = planOf('Callum'); dayOf(x, 3).exercises[0].intensity = 'RPE 9'; return x },
  'no rower straight after a deadlift': () => { const x = planOf('Tom'); dayOf(x, 3, 3).recommendedCardio = { activity: 'Rowing Machine — 6 rounds', duration: 8, targetRpe: 7, timing: 'post_session', reason: '' } as never; return x },
  'a lift held through a block goes up by a tenth or one real step a week': () => { const x = planOf('Tom'); dayOf(x, 7).exercises[0].suggested_load_kg! += 15; return x },
  'no more than 112 working sets a week': () => { const x = planOf('Callum'); dayOf(x, 3).exercises[1].sets += 12; return x },
  'sixteen weeks, and every exercise and day carries its slot and day type': () => { const x = planOf('Priya'); delete dayOf(x, 2).exercises[0].slot; return x },
  'every exercise, every week, is on its own slot\'s list': () => { const x = planOf('Priya'); dayOf(x, 9).exercises[1].name = 'Barbell Shrugs'; return x },
  'main lifts stay all plan, or take their own close variation': () => { const x = planOf('Priya'); dayOf(x, 9).exercises[0].name = 'Leg Press'; return x },
  'the names hold for a whole block, and the day keeps the same slots all plan': () => { const x = planOf('Priya'); dayOf(x, 6).exercises.pop(); return x },
  'the fourth week is lighter: fewer sets, no more weight, less effort': () => { const x = planOf('Priya'); dayOf(x, 8).exercises[0].suggested_load_kg = 90; return x },
  'every fourth week is the light one': () => { const x = planOf('Priya'); x.weeks[7].is_deload = false; return x },
  'a body-weight move never asks for more than the person\'s own estimate': () => { const x = planOf('Tom'); dayOf(x, 3, 2).exercises.find(e => e.name === 'Pull-Ups')!.reps = '12-15'; return x },
  'no related lift is off its partner by more than the engine\'s own tolerance': () => { const x = planOf('Tom'); dayOf(x, 7, 2).exercises.push({ ...dayOf(x, 7, 2).exercises[0], name: 'Barbell Bench Press', suggested_load_kg: 30 }); return x },
  'nobody presses heavier dumbbells than they row': () => { const x = planOf('Karen'); dayOf(x, 11).exercises.find(e => e.name === 'Dumbbell Bench Press')!.suggested_load_kg = 14; return x },
  'a new block is never less work on a lift than the block before, and never fewer reps at the same weight': () => { const x = planOf('Priya'); dayOf(x, 7).exercises[0].suggested_load_kg = 20; return x },
  'hard stops hold on the date of every week: injury, pregnancy, age, level, kit, bans': () => { const x = planOf('due in February, novice'); dayOf(x, 14).exercises[0].name = 'Bulgarian Split Squats'; return x },
  'a block is called strength only where a lead is done for sixes or fewer': () => { const x = structuredClone(plans.find(o => !o.weeks.some(w => /strength/i.test(w.phase_label ?? '')))!); x.weeks[8].phase_label = 'Maximal Strength'; for (const d of x.weeks[8].days) for (const e of d.exercises) e.reps = '8-12'; return x },
  'nothing easy is put on the end of the lifting on a hard class day': () => { const x = structuredClone(plans.find(o => hardSportDays(o.p.concurrent_activities).size > 0 && gym(o.weeks[4]).some(d => hardSportDays(o.p.concurrent_activities).has(dayIndex(d.day))))!), d = gym(x.weeks[4]).find(o => hardSportDays(x.p.concurrent_activities).has(dayIndex(o.day)))!; d.day_type = 'Upper A'; d.recommendedCardio = { activity: 'Easy Elliptical', duration: 15, targetRpe: 4, timing: 'post_session', reason: '' }; return x },
  'from 28 weeks pregnant the weights hold and the effort stays at 7': () => { const x = planOf('due in February, novice'); for (const e of dayOf(x, 15).exercises) if (e.suggested_load_kg) e.suggested_load_kg += 10; return x },
  'a health tick holds the big lifts at 8 and the cardio at 7, with no rounds': () => { const x = planOf('blood pressure, advanced'); dayOf(x, 11).exercises[0].intensity = 'RPE 9'; return x },
  'related lifts of one person agree (RELATED), and a pulldown is no step back from a loaded pull-up': () => { const x = planOf('Priya'); for (const d of x.weeks[10].days) for (const e of d.exercises) if (RELATED.some(r => r.lift.includes(e.name)) && e.suggested_load_kg) { e.suggested_load_kg *= 3; e.per_set_load = undefined }; return x },
  'nobody the app holds back is priced over the engine\'s own first weight, or climbs more than a third past it unlogged': () => { const x = planOf('due in February, novice'); dayOf(x, 1).exercises[0].suggested_load_kg = 60; return x },
  'a fighter\'s pull-up is the same lift all plan, and nothing is printed over the most it is still that lift at': () => { const x = planOf('Marek'); dayOf(x, 7).exercises.find(e => e.slot === 'V-PULL')!.name = 'Lat Pulldown'; return x },
  'cardio that is loved on a fat-loss or conditioning plan is two sessions a week beside the lifting, the easy one on a day off; from 60 and from 50 for everyday strength it is two walks, and never on a lifting day': () => { const x = planOf('Luke'); for (const d of x.weeks[2].days) delete d.recommendedCardio; return x },
  'a hip thrust is never under the squat': () => { const x = planOf('Priya'); x.weeks[2].days.flatMap(d => d.exercises).find(e => e.name === 'Hip Thrust')!.suggested_load_kg = 20; return x },
  'every day reaches the time asked for on the app\'s clock, unless a cap, an injury or the kit stops it, and it says so': () => { const x = planOf('Callum'); dayOf(x, 3).exercises.splice(2, 4); return x },
  'nothing stands still: three blocks on the card means more weight or a harder way by the last, and never the same twice running unless the next weight is a big step': () => { const x = planOf('Amy'); for (const n of [3, 7, 11, 15]) Object.assign(dayOf(x, n).exercises[1], { suggested_load_kg: 10, reps: '10-12' }); return x },
  'nothing dips: never less weight than the block before unless the reps went up, and never under nine tenths of it as a one-rep lift': () => { const x = planOf('Amy'); dayOf(x, 11).exercises[1].suggested_load_kg = 5; return x },
  'every day\'s first lift is built up to, a pull-up with a belt on as well (a pair of dumbbells under 10 kg is its own warm-up)': () => { const x = planOf('Callum'); for (const d of x.weeks[2].days) if (d.warmup) d.warmup.ramp_ups = []; return x },
  'no range of a weight is wider than five reps end to end': () => { const x = planOf('Nadia'); dayOf(x, 11).exercises[1].reps = '6-15'; return x },
  'minutes stay inside the time asked for in every loading week, by the app\'s own clock': () => { const x = planOf('Dev'); dayOf(x, 3).exercises[0].sets += 4; return x },
  'the set caps hold in every week': () => { const x = planOf('Amy'); dayOf(x, 3).exercises[0].sets += 2; return x },
  'pairs are equal, and both halves are there': () => { const x = planOf('Priya'); dayOf(x, 3).exercises.find(e => e.superset_label === 'A1')!.sets += 1; return x },
  'no build-up set under the bar, and none for a carry': () => { const x = planOf('Tom'); dayOf(x, 3).warmup!.ramp_ups[0].sets[0].load_percent = 10; return x },
  'a fat-loss plan holds two easy rest-day sessions a week, 20 to 40 minutes at effort 4 and never over 35 from 60, with a health tick or on low recovery (one on low recovery), never two days running, a day left empty, none of them a workout that can be missed': () => { const x = planOf('Karen'); x.weeks[2].days.find(d => d.recommendedCardio?.in_plan)!.is_scheduled = true; return x },
  'no session on a rest day, and anyone low on recovery gets no cardio there but the one a fat-loss plan holds': () => { const x = planOf('Amy'); x.weeks[2].days.push({ ...x.weeks[2].days[0], day: 'Sunday', exercises: [], is_scheduled: true }); return x },
  'every beginner has two walks on rest days, never on two days running, with a rest day left empty and no other cardio outside the time they have': () => { const x = planOf('Karen'), w = x.weeks[2]; w.days = w.days.filter(d => d.recommendedCardio?.timing !== 'rest_day'); return x },
}
for (const [name, rule] of Object.entries(PLAN_RULES)) {
  const x = SPOIL[name]?.(), clean = x ? rule(plans.find(o => o.id === x.id)!).length : -1
  check(`broken: ${name}`, !!x && rule(x).length > clean, `before ${clean}`)
}

console.log(`\n${ran} checks ran, ${ran - failed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
