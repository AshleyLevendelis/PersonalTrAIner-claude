// test:session-blueprints. The week the blueprints give (src/lib/session-blueprints.ts, blueprint-week.ts;
// docs/plans/session-blueprints/blueprints.md), on the people in blueprint-people.json and on a grid of kit, injury, level,
// days, goal, window and block. Section 6 breaks the week once for every check and confirms that check fails.
import { readFileSync } from 'fs'
import { EXERCISE_DATABASE, getExerciseEntry, isContraindicatedFor } from '../src/lib/exercise-db'
import { getConstrainedPool, getFlaggedJoints, sessionSetCap } from '../src/lib/exercise-plan'
import { blueprintWeek, type BlueprintDay, type BlueprintRow, type BlueprintWeek } from '../src/lib/blueprint-week'
import { DAY_TYPES, DELTS, EFFORT, REPS, SETS, SLOTS, SPLITS, UNLOADED_REPS, WARMUPS, WINDOWS, type Goal, type Level, type SlotId } from '../src/lib/session-blueprints'
import { pregnancyExclusion, PREGNANCY_LATE_EXCLUDED } from '../src/lib/pregnancy-rules'
import type { SessionDuration, UserProfile } from '../src/lib/types'

let ran = 0, failed = 0
const check = (name: string, faults: string[] | boolean, detail = '') => {
  ran++
  const bad = Array.isArray(faults) ? faults : faults ? [] : [detail || 'no']
  if (bad.length === 0) console.log(`  ok: ${name}`)
  else { failed++; console.log(`  FAIL: ${name}: ${bad.length} e.g. ${bad.slice(0, 4).join(' | ')}`) }
}

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const PATTERN: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] }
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
const listed = (s: SlotId): string[] => { const x = SLOTS[s]; return [...Object.values(x.names).flat(), ...Object.values(x.lead ?? {}).flat(), ...(x.paired ?? []), ...(x.supported ?? []), ...(x.orElse ?? [])] }
check('every name on a slot is in the catalogue', (Object.keys(SLOTS) as SlotId[]).flatMap(s => listed(s).filter(n => !known.has(n)).map(n => `${s} ${n}`)))
check('every warm-up name is in the catalogue', Object.values(WARMUPS).flatMap(x => [...x.pulse, ...x.drills]).filter(n => !getExerciseEntry(n)))
const sheet = readFileSync('docs/plans/session-blueprints/blueprints.md', 'utf8')
check('the sheet names every exercise the data uses', [...new Set((Object.keys(SLOTS) as SlotId[]).flatMap(listed))].filter(n => !sheet.includes(`\`${n}\``)))
check('no front raise and no shrug on any list', (Object.keys(SLOTS) as SlotId[]).flatMap(listed).filter(n => /front raise|shrug/i.test(n)))
check('every day type is led by one tier 1 place (the easy days excepted), and no day holds three presses', Object.entries(DAY_TYPES).flatMap(([id, d]) => {
  const presses = d.places.filter(x => ['H-PRESS', 'INCLINE', 'V-PRESS'].includes(x.slot)).length
  return [...(!d.places.some(x => x.tier === 1) && !/Easy|Goal/.test(id) ? [`${id} no lead`] : []), ...(presses > 2 && !['Push 2'].includes(id) ? [`${id} ${presses} presses`] : [])]
}))

// ------------------------------------------------------------------------------------------------ the checks on a week
type Rule = (c: Case) => string[]
const onList: Rule = c => rowsOf(c.w).filter(r => !listed(r.slot).includes(r.name)).map(r => `${c.id} ${r.slot} ${r.name}`)
const stoodIn: Rule = c => rowsOf(c.w).filter(r => r.for && !(SLOTS[r.for].standIn ?? []).includes(r.slot)).map(r => `${c.id} ${r.for} became ${r.slot}`)
const dose: Rule = c => c.w.days.flatMap(d => d.rows.flatMap(r => {
  const digits = SETS[c.p.fitness_goal as Goal][learner(c) || ((c.p.age ?? 0) >= 60 && !full(c) && c.p.session_duration_preference === '20-30') ? 'beginner' : c.p.training_experience as Level][c.p.session_duration_preference].split('').map(Number)
  const place = DAY_TYPES[d.type].places.filter(x => x.slot === (r.for ?? r.slot))
  const allowed = new Set(place.flatMap(x => [x.sets === 'lead' ? digits[0] : x.sets ?? digits[x.tier - 1], ...(x.more ? [digits[x.tier - 1] + 1] : [])]))
  if (r.for && r.for !== r.slot) allowed.add(digits[2])
  if (r.slot === 'BALANCE') { allowed.clear(); allowed.add(2) }
  const bad: string[] = []
  if (!allowed.has(r.sets)) bad.push(`${c.id} ${r.name} ${r.sets} sets`)
  if (!r.reps.endsWith(' s') && r.slot !== 'POWER' && r.slot !== 'ROTATION') {
    const rows = Object.values(REPS).flatMap(x => (DELTS.has(r.slot) ? x.delts : r.tier === 1 ? [...x.t1, ...x.t2] : r.tier === 2 ? x.t2 : x.t3) as readonly string[])
    const [lo, hi] = r.reps.split('-').map(Number)
    if (![...rows, ...Object.values(UNLOADED_REPS)].includes(r.reps) && !((c.p.age ?? 0) >= 60 && lo === 6 && hi >= 8)) bad.push(`${c.id} ${r.name} ${r.reps}`)
    if (c.p.training_experience === 'beginner' && lo < 8) bad.push(`${c.id} beginner ${r.name} ${r.reps}`)
    if (c.p.fitness_goal === 'hypertrophy' && lo < 5) bad.push(`${c.id} under five ${r.name}`)
    if (!Object.values(EFFORT).flat().includes(r.effort) && !['3', '4'].includes(r.effort)) bad.push(`${c.id} effort ${r.effort}`)
  } else if (r.reps.endsWith(' s') && /^\d/.test(r.effort)) bad.push(`${c.id} a hold in reps left ${r.name}`)
  if (SLOTS[r.slot].legs && r.rest < 90) bad.push(`${c.id} ${r.name} rest ${r.rest}`)
  if (r.tier === 1 && !learner(c) && r.rest < 150) bad.push(`${c.id} lead ${r.name} rest ${r.rest}`)
  return bad
}))
const LAST: SlotId[] = ['TRUNK', 'ANTI-ROTATION', 'CARRY', 'BALANCE']
const order: Rule = c => c.w.days.flatMap(d => {
  const at = (r: BlueprintRow) => DAY_TYPES[d.type].places.findIndex(x => x.slot === (r.for ?? r.slot) && (r.for || x.tier === r.tier))
  const main = d.rows.filter((r, i) => !(LAST.includes(r.slot) && !r.pair) && r.slot !== 'BALANCE' && d.rows[i + 1]?.slot !== 'BALANCE' && !(r.slot === 'BICEPS' || r.slot === 'TRICEPS'))
  const bad = main.slice(1).filter((r, i) => at(r) < at(main[i])).map(r => `${c.id} ${d.day} ${r.slot} out of order`)
  const carry = d.rows.findIndex(r => r.slot === 'CARRY')
  if (carry >= 0 && d.rows.slice(carry + 1).some(r => r.slot !== 'BALANCE')) bad.push(`${c.id} ${d.day} work after the carry`)
  const lead = d.rows.findIndex(r => r.tier === 1)
  if (lead > 0 && !d.rows.slice(0, lead).every(r => r.slot === 'POWER' || r.slot === 'ROTATION')) bad.push(`${c.id} ${d.day} the lead is not first`)
  d.rows.forEach((r, i) => { if (r.pair?.endsWith('1') && d.rows[i + 1]?.pair !== r.pair[0] + '2') bad.push(`${c.id} ${d.day} pair ${r.pair[0]} is split`) })
  if (new Set(d.rows.map(r => r.name)).size !== d.rows.length) bad.push(`${c.id} ${d.day} a name twice`)
  return bad
})
const minutes: Rule = c => c.w.days.flatMap(d => {
  const win = WINDOWS[c.p.session_duration_preference], m = d.minutes
  const sum = Math.round(m.warmup + m.buildUps + m.work + m.rests + m.setup + m.cardio)
  const bad = Math.abs(sum - m.total) > 1 ? [`${c.id} ${d.day} adds to ${sum}, says ${m.total}`] : []
  // Essentials are never cut, so a day of essentials alone may pass the aim: never the time itself.
  if (m.total > win.aim && d.rows.some(r => !r.essential)) bad.push(`${c.id} ${d.day} ${m.total} over ${win.aim} with a place to drop`)
  if (m.total > win.aim + 2 && (!d.timeNote || m.total > win.aim + 6)) bad.push(`${c.id} ${d.day} ${m.total} min of ${win.aim}`)
  if (m.total < win.min && !d.timeNote) bad.push(`${c.id} ${d.day} ${m.total} under ${win.min}, unsaid`)
  return bad
})
const caps: Rule = c => { const cap = sessionSetCap(c.p, c.p.training_experience); return cap == null ? [] : c.w.days.filter(d => d.rows.some(r => !r.essential) && d.rows.reduce((n, r) => n + (r.slot === 'BALANCE' ? 0 : r.sets), 0) > cap).map(d => `${c.id} ${d.day} over ${cap} sets`) }
const stops: Rule = c => {
  const late = !!c.p.plan_week?.late || (!!c.p.health_conditions?.includes('pregnancy') && !c.p.due_date)
  const pool = new Set(getConstrainedPool({ ...c.p, plan_week: { block: c.block - 1, late } }, [], { skipStyle: true, block: c.block - 1 }).map(e => e.name)), joints = getFlaggedJoints(c.p.injuries ?? [])
  return rowsOf(c.w).filter(r => { const e = getExerciseEntry(r.name)!; return !pool.has(r.name) || (isContraindicatedFor(e, joints) && !(e.indicated_joints ?? []).some(j => joints.has(j))) }).map(r => `${c.id} ${r.name}`)
}
const gaps: Rule = c => c.w.days.flatMap(d => DAY_TYPES[d.type].places.filter(x => x.must && !x.only && x.tier > 1 && !d.rows.some(r => (r.for ?? r.slot) === x.slot) && !c.w.leftOut.some(l => l.day === d.day && l.slot === x.slot)).map(x => `${c.id} ${d.day} ${x.slot} gone, unsaid`))

// blueprints.md (c)
const has = (c: Case, ...s: SlotId[]) => rowsOf(c.w).some(r => s.includes(r.slot))
const m = (c: Case, k: string) => c.w.sets[k] ?? 0
const direct = (c: Case, s: SlotId) => rowsOf(c.w).filter(r => r.slot === s).reduce((n, r) => n + r.sets, 0)
const sport = (c: Case) => !!c.p.concurrent_activities?.length
const MUST: Record<string, Rule> = {
  '1. a hinge and a knee curl': c => [...(!has(c, 'HINGE') && !gap(c, 'HINGE') && !(c.w.days.some(d => d.rows.some(r => r.slot === 'THRUST'))) ? [`${c.id} hinge`] : []), ...(!has(c, 'CURL') && !gap(c, 'CURL') ? [`${c.id} curl`] : [])],
  '1. hamstrings at least two thirds of quads': c => (m(c, 'hamstrings') < (m(c, 'quads') * 2) / 3 - 0.01 && !gap(c, 'HINGE', 'CURL', 'THRUST') ? [`${c.id} ${m(c, 'hamstrings')}:${m(c, 'quads')}`] : []),
  '2. a row and a vertical pull, neither over two thirds of the back work': c => {
    const row = direct(c, 'ROW'), pull = direct(c, 'V-PULL') + direct(c, 'LAT-ISO'), share = row / Math.max(1, row + pull)
    return (row && pull) || gap(c, 'ROW', 'V-PULL') ? (share > 0.72 || share < 0.33) && !gap(c, 'ROW', 'V-PULL') && !sport(c) ? [`${c.id} rows ${Math.round(share * 100)}%`] : [] : [`${c.id} row ${row} pull ${pull}`]
  },
  '3. back at least equal to chest and at most three direct sets above it (a striker excepted)': c => (m(c, 'back') < m(c, 'chest') && !gap(c, 'ROW', 'V-PULL') || (m(c, 'back') > m(c, 'chest') + 3 && !sport(c) && !gap(c, 'H-PRESS', 'INCLINE', 'CHEST-ISO')) ? [`${c.id} back ${m(c, 'back')} chest ${m(c, 'chest')}`] : []),
  '4. rear delts directly from novice': c => (c.p.training_experience === 'beginner' || has(c, 'REAR DELT') || gap(c, 'REAR DELT') ? [] : [`${c.id}`]),
  '5. muscle gain from novice: arms on two days, calves and side delts': c => {
    if (c.p.fitness_goal !== 'hypertrophy' || learner(c) || floorOnly(c)) return []
    const days = (s: SlotId) => c.w.days.filter(d => d.rows.some(r => r.slot === s)).length
    return (['BICEPS', 'TRICEPS', 'CALF'] as SlotId[]).filter(s => days(s) < 2 && !gap(c, s) && !(s !== 'CALF' && days(s) === 1 && direct(c, s) >= 5)).concat(days('SIDE DELT') ? [] : gap(c, 'SIDE DELT') ? [] : ['SIDE DELT' as SlotId]).map(s => `${c.id} ${s} ${days(s)} days`)
  },
  '5b. functional: one leg, a twist resisted and a carry': c => (c.p.fitness_goal !== 'functional' ? [] : ([['SINGLE-LEG'], ['ANTI-ROTATION', 'ONE-ARM PRESS', 'TRUNK'], ['CARRY']] as SlotId[][]).filter(s => !has(c, ...s) && !gap(c, ...s) && !(s[0] === 'SINGLE-LEG' && c.p.session_duration_preference === '20-30')).map(s => `${c.id} ${s[0]}`)),
  '6. at most two presses a day and two press angles a week': c => [...c.w.days.filter(d => d.rows.filter(r => ['H-PRESS', 'INCLINE', 'V-PRESS', 'ONE-ARM PRESS'].includes(r.slot)).length > 2).map(d => `${c.id} ${d.day}`), ...(new Set(rowsOf(c.w).filter(r => ['H-PRESS', 'INCLINE', 'V-PRESS', 'ONE-ARM PRESS'].includes(r.slot)).map(r => r.slot)).size < 2 && !gap(c, 'INCLINE', 'V-PRESS', 'H-PRESS', 'ONE-ARM PRESS') ? [`${c.id} one angle`] : [])],
  '7. trunk never over chest, and eight sets at most with the carry': c => { const t = direct(c, 'TRUNK') + direct(c, 'ANTI-ROTATION') + direct(c, 'ROTATION'); return (t > m(c, 'chest') && !gap(c, 'H-PRESS', 'INCLINE', 'CHEST-ISO', 'CARRY')) || t + direct(c, 'CARRY') > 9 ? [`${c.id} trunk ${t} carry ${direct(c, 'CARRY')} chest ${m(c, 'chest')}`] : [] },
  '8. chest, back, quads and hamstrings on two days from three days a week': c => (c.w.days.length < 3 || c.p.workout_split_preference === 'ppl' ? [] : ['chest', 'back', 'quads', 'hamstrings'].filter(k => c.w.days.filter(d => d.rows.some(r => SLOTS[r.slot].trains.whole === k || SLOTS[r.slot].trains.half?.includes(k))).length < 2 && !gap(c, 'HINGE', 'CURL', 'SQUAT', 'SINGLE-LEG', 'QUAD-2', 'QUAD-ISO', 'H-PRESS', 'INCLINE', 'CHEST-ISO', 'V-PULL', 'ROW') && !sport(c)).map(k => `${c.id} ${k}`)),
  '9. the same squat never leads two days (a learner\'s fourth day excepted)': c => { const l = c.w.days.flatMap(d => d.rows.filter(r => r.tier === 1 && r.slot === 'SQUAT').map(r => r.name)); return new Set(l).size < l.length && !learner(c) ? [`${c.id}`] : [] },
  '10. every week says its cardio or why there is none, and a step target': c => (c.w.steps >= 1000 && (c.w.cardio.length > 0 || (c.p.fitness_goal === 'hypertrophy' && c.p.conditioning_preference === 'avoid') || c.p.training_days.filter(d => d.available).length >= 6) ? [] : [`${c.id}`]),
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
check('a sore lower back: no loaded hinge, a hip thrust and a leg curl in its place', back.covered && !rowsOf(back).some(r => r.slot === 'HINGE') && back.days.some(d => d.rows.some(r => r.for === 'HINGE' && r.slot === 'THRUST') && d.rows.some(r => r.for === 'HINGE' && r.slot === 'CURL')))
const health = blueprintWeek(person({ health_conditions: ['high_blood_pressure'], conditioning_preference: 'love', fitness_goal: 'conditioning', training_experience: 'advanced' }), 1)
check('a health tick: three left on the big lifts, no intervals', health.covered && rowsOf(health).filter(r => r.tier < 3 && /^\d/.test(r.effort)).every(r => parseInt(r.effort) >= 3) && !health.cardio.some(x => /rounds/.test(x.text)))
const home = blueprintWeek(person({ equipment_access: 'home_gym', training_days: on(4) }), 1)
check('a home gym nobody asked about names no bar', home.covered && !rowsOf(home).some(r => /barbell|trap bar|pull-ups|hip thrust$/i.test(r.name) && r.name !== 'Dumbbell Hip Thrust'))

console.log('\n4. Weeks the sheet does not write stay on the old engine, and say so')
const why = (over: Partial<UserProfile>) => { const w = blueprintWeek(person(over)); return w.covered ? '' : w.why }
check('a runner', /running/.test(why({ running_goal: '10k' })))
check('the walking pathway', /pathway/.test(why({ training_experience: 'beginner', activity_level: 'sedentary', fitness_goal: 'fat_loss', start_preference: 'move_more' as UserProfile['start_preference'] })))
check('one day and seven days', /1 days/.test(why({ training_days: on(1) })) && /7 days/.test(why({ training_days: on(7) })))
check('a body-part split on the profile', /split/.test(why({ workout_split_preference: 'bro_split' })))
const ppl = blueprintWeek(person({ workout_split_preference: 'ppl' }))
check('push, pull and legs on the profile is respected', ppl.covered && ppl.days.map(d => d.type).join() === 'Push,Pull,Lower A')

console.log('\n5. The same person, the same week')
check('twice the same', people.every(p => JSON.stringify(blueprintWeek(p, 1)) === JSON.stringify(blueprintWeek(JSON.parse(JSON.stringify(p)), 1))))
const mains = (w: BlueprintWeek) => w.days.map(d => d.rows.find(r => r.tier === 1)?.name ?? '-').sort().join()
const blocksOf = (p: UserProfile) => [1, 2, 3, 4].map(b => blueprintWeek(p, b)).filter((w): w is BlueprintWeek => w.covered)
check('main lifts stay for the plan; accessories move on from novice', people.filter(p => p.training_experience !== 'beginner').flatMap(p => { const b = blocksOf(p); return [...(new Set(b.map(mains)).size > 1 ? [`${p.display_name} mains ${b.map(mains).join(' / ')}`] : []), ...((p.age ?? 0) < 60 && JSON.stringify(rowsOf(b[0]).map(r => r.name)) === JSON.stringify(rowsOf(b[1]).map(r => r.name)) ? [`${p.display_name} nothing moved`] : [])] }))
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
  '1. hamstrings at least two thirds of quads': () => { const c = first(priya); c.w.sets.hamstrings = 3; return c },
  '2. a row and a vertical pull, neither over two thirds of the back work': () => drop(first(priya), 'V-PULL'),
  '3. back at least equal to chest and at most three direct sets above it (a striker excepted)': () => { const c = first(tom); c.w.sets.back = 30; return c },
  '4. rear delts directly from novice': () => drop(first(priya), 'REAR DELT'),
  '5. muscle gain from novice: arms on two days, calves and side delts': () => drop(first(priya), 'BICEPS'),
  '5b. functional: one leg, a twist resisted and a carry': () => drop(first(dev), 'CARRY'),
  '6. at most two presses a day and two press angles a week': () => { const c = first(tom); day(c).rows[1].slot = 'V-PRESS'; day(c).rows[2].slot = 'INCLINE'; return c },
  '7. trunk never over chest, and eight sets at most with the carry': () => { const c = first(tom); day(c).rows[2].slot = 'TRUNK'; day(c).rows[2].sets = 9; return c },
  '8. chest, back, quads and hamstrings on two days from three days a week': () => { const c = first(tom); c.w.days[3].rows = []; c.w.days[1].rows = c.w.days[1].rows.filter(r => r.slot === 'SQUAT'); c.w.leftOut = []; return c },
  '9. the same squat never leads two days (a learner\'s fourth day excepted)': () => { const c = first(priya); Object.assign(day(c, 1).rows[0], { slot: 'SQUAT', name: 'Barbell Squats' }); return c },
  '10. every week says its cardio or why there is none, and a step target': () => { const c = first(priya); c.w.cardio = []; return c },
  '11. from 60, balance every session': () => drop(first(x => x.id === 'Alan block 1'), 'BALANCE'),
}
for (const [name, rule] of RULES) { const key = name.replace('must-have ', ''); const c = BREAK[key]?.(); check(`broken: ${key}`, !!c && rule(c).length > 0) }
{ const c = clone(pregnant[0]); day(c).rows[0].name = 'Box Jumps'; check('broken: a pregnancy move', pregnancyRule(c).length > 0) }
{ const c = clone(bannedCase!); day(c).rows[0].name = 'Barbell Squats'; check('broken: a banned move', bannedRule(c).length > 0) }

console.log(`\n${ran} checks ran, ${ran - failed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
