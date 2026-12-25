// ---------------------------------------------------------------------------
// DAY ONE PICKS THE VERSION, IT NEVER TAKES THE WORK (25 Dec 2026, plans-to-nine wave 1, the second fix round; the lead's
// decisions 1 to 5, 9, 12 and 13). test:nobody-worse holds every person's totals; this holds the rules one at a time, on
// invented people each rule binds on: the bar that comes back and stays, the held squat that climbs, the squeeze that is the
// last resort, what a log proves, and which version a spoken name means.
// ---------------------------------------------------------------------------
import { generateExercisePlan, generateMesocycle, getConstrainedPool, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { loadingMode, isPerSideLoad } from '../src/lib/load-prescription'
import { resolveExerciseName } from '../src/lib/set-parse'
import { provenFrom, PROVEN_REPS } from '../src/lib/training-base'
import { ladderReps, LAST_PUSH } from '../src/lib/first-block'
import { daysOf, PEOPLE } from './nobody-worse/people'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` ... ${JSON.stringify(detail).slice(0, 700)}` : ''}`) }
}
const AT = '2026-09-07T08:00:00.000Z'
const person = (o: any = {}): UserProfile => ({
  id: 'versions', age: 34, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'light', preferred_time: 'morning', start_preference: 'train', workout_split_preference: 'ai_recommendation',
  dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', created_at: AT,
  fitness_goal: 'hypertrophy', training_experience: 'beginner', equipment_access: 'full_gym', training_style: 'hybrid', injuries: [], health_conditions: [], session_duration_preference: '45-60', training_days: daysOf(3), ...o,
}) as UserProfile
const build = (p: UserProfile, seed: string): MesocycleWeek[] => {
  const w = console.warn, l = console.log, g = console.debug
  console.warn = () => {}; console.log = () => {}; console.debug = () => {}
  setRandomSource(seededRngFromKey(seed))
  try { return generateMesocycle(p, generateExercisePlan(p, []).plan, [], undefined, AT) } finally { resetRandomSource(); console.warn = w; console.log = l; console.debug = g }
}
const SEEDS = ['a', 'b', 'c', 'd']
const entry = (e: Exercise) => getExerciseEntry(e.name)
/** The heaviest work of one pattern in a block's loading weeks: the weight in both hands, and whether it is on a bar. */
const best = (plan: MesocycleWeek[], block: number, pattern: string) => {
  let out = { name: '', kg: 0, bar: false }
  for (const w of plan) if (w.block_number === block && !w.is_deload) for (const d of w.days) for (const e of d.exercises) {
    const x = entry(e)
    if (!x || x.movement_pattern !== pattern || !/_compound$/.test(x.mechanics_tier) || !e.suggested_load_kg) continue
    const kg = e.suggested_load_kg * (isPerSideLoad(x) ? 2 : 1)
    if (kg > out.kg) out = { name: e.name, kg, bar: loadingMode(x) === 'barbell' }
  }
  return out
}
const BLOCKS = [1, 2, 3, 4]
const woman = (kg: number, o: any = {}) => person({ gender: 'female', age: 26, weight_kg: kg, height_cm: kg < 47 ? 152 : 155, equipment_access: 'home_gym', ...o })

console.log('\n1. The bar comes back and stays')
{
  const back: string[] = [], hinge: string[] = [], opened: string[] = []
  for (const [id, p] of [['47 kg', woman(47)], ['48 kg, fat loss, 20-30 minutes', woman(48, { height_cm: 171, age: 38, fitness_goal: 'fat_loss', session_duration_preference: '20-30', training_days: daysOf(4) })],
    ['48 kg, conditioning, full gym', woman(48, { height_cm: 163, age: 38, fitness_goal: 'conditioning', equipment_access: 'full_gym', training_days: daysOf(5) })], ['52 kg', woman(52)]] as const) for (const s of SEEDS) {
    const plan = build(p, s), squat = BLOCKS.map(b => best(plan, b, 'knee_dominant'))
    const first = squat.findIndex(x => x.bar)
    if (first < 0) opened.push(`${id} ${s}: ${squat.map(x => `${x.name} ${x.kg}`)}`)
    else if (squat.slice(first).some(x => !x.bar)) back.push(`${id} ${s}: ${squat.map(x => `${x.name} ${x.kg}`)}`)
  }
  for (const kg of [36, 40, 45, 47]) for (const s of SEEDS) {
    const h = BLOCKS.map(b => best(build(woman(kg), s), b, 'hip_hinge'))
    if (h.slice(1).some(x => !x.bar || x.kg < 20)) hinge.push(`${kg} ${s}: ${h.map(x => `${x.name} ${x.kg}`)}`)
  }
  check('a light beginner whose squat reached the bar never goes back to a dumbbell (four women, four draws)', back.length === 0, back)
  check('...and each of them does reach it', opened.length === 0, opened)
  check('beginners of 36 to 47 kg hinge with a 20 kg bar or more from the second block on', hinge.length === 0, hinge)
  // (Asked of the pool: a 48 kg conditioning trainee's blocks of high reps, and a hip thrust, are where her estimate stays under the bar.)
  const lean = woman(48, { height_cm: 163, fitness_goal: 'conditioning' })
  const may = (block: number, name: string, o: any = {}) => getConstrainedPool({ ...lean, ...o, plan_week: { block, late: false } } as UserProfile).some(e => e.name === name)
  const BARS = ['Deadlifts', 'Trap Bar Deadlift', 'Hip Thrust']
  check('...every bar hinge, in every block after the first, high reps or low', BARS.every(n => [1, 2, 3].every(b => may(b, n))) && BARS.some(n => !may(0, n)), BARS.map(n => [0, 1, 2, 3].map(b => may(b, n))))
  check('...except one that loads a joint on her injuries list', !may(1, 'Hip Thrust', { injuries: ['hips'] }))
  const press: string[] = []
  for (const s of SEEDS) {
    const plan = build(person({ age: 58, weight_kg: 58, height_cm: 188, training_days: daysOf(4), session_duration_preference: '30-45' }), s), p4 = best(plan, 4, 'horizontal_push')
    if (!p4.bar || p4.kg < 20) press.push(`${s}: ${p4.name} ${p4.kg}`)
  }
  check('a 58 kg beginner man is on a bar for his main bench by the last block', press.length === 0, press)
}

console.log('\n2. No main lift prints one small weight for sixteen weeks')
{
  const flat: string[] = [], jumps: string[] = []
  // (d4 and d77 are two of the people test:nobody-worse holds, at its own draws: a 4 kg row and a 5 kg pulldown had led their
  // day for all four blocks.)
  const drawnOne = (id: string) => PEOPLE.find(x => x.id === id)!.profile
  for (const [id, p] of [['40 kg', woman(40)], ['45 kg', woman(45)], ['d4', drawnOne('d4')], ['d77', drawnOne('d77')]] as const) for (const s of SEEDS) {
    const plan = build(p, id[0] === 'd' ? `nw|${id}|${s}` : s), byDay = new Map<string, Map<number, { name: string; kg: number }>>()
    for (const w of plan) if (!w.is_deload) for (const d of w.days) {
      const lead = d.exercises.find(e => { const x = entry(e); return !!x && /_compound$/.test(x.mechanics_tier) && x.movement_pattern !== 'carry' && !!e.suggested_load_kg })
      if (!lead) continue
      const at = byDay.get(d.day) ?? new Map<number, { name: string; kg: number }>(), was = at.get(w.block_number)
      if (!was || lead.suggested_load_kg! > was.kg) at.set(w.block_number, { name: lead.name, kg: lead.suggested_load_kg! })
      byDay.set(d.day, at)
    }
    for (const [day, at] of byDay) {
      const l = BLOCKS.map(b => at.get(b))
      if (l.every(x => x && x.name === l[0]!.name && x.kg === l[0]!.kg && x.kg <= 12)) flat.push(`${id} ${s} ${day} ${l[0]!.name} ${l[0]!.kg}`)
    }
    const goblet = BLOCKS.map(b => best(plan, b, 'knee_dominant'))
    if (id[0] !== 'd') { if (!(goblet[3].kg >= goblet[0].kg + 4)) flat.push(`${id} ${s} squat ${goblet.map(x => x.kg)}`); if (goblet.some((x, i) => i > 0 && !x.bar && x.kg - goblet[i - 1].kg > 4)) jumps.push(`${id} ${s} ${goblet.map(x => x.kg)}`) }
  }
  check('every day\'s main lift moves, and a held squat the bar never replaces climbs 4 kg or more', flat.length === 0, flat)
  check('...by one step a block, never a leap', jumps.length === 0, jumps)
}

console.log('\n3. The still squeeze is the last resort')
{
  const days = (plan: MesocycleWeek[], name: string) => plan.map(w => w.days.filter(d => d.exercises.some(e => e.name === name)).length)
  const elbow = person({ weight_kg: 118, equipment_access: 'bodyweight', injuries: ['elbows'], training_days: daysOf(4) })
  const early = SEEDS.map(s => build(elbow, s)[1].days.flatMap(d => d.exercises.map(e => e.name)))
  check('a sore elbow and no kit: an incline push-up from the first block', early.every(l => l.includes('Incline Push-Ups')), early[0])
  const most: number[] = [], beside: string[] = []
  for (const [id, p] of [['shoulder, no kit', person({ equipment_access: 'bodyweight', injuries: ['shoulders'], training_days: daysOf(6) })], ['knee and shoulder, no kit', person({ equipment_access: 'bodyweight', injuries: ['knees', 'shoulders'], training_days: daysOf(5) })],
    ['elbow, no kit', elbow], ['wrist, no kit', person({ equipment_access: 'bodyweight', injuries: ['wrists'], training_days: daysOf(4) })]] as const) for (const s of SEEDS) {
    const plan = build(p, s), n = Math.max(...days(plan, LAST_PUSH))
    most.push(n)
    const press = getConstrainedPool({ ...p, plan_week: { block: 1, late: false } } as UserProfile).filter(e => e.movement_pattern === 'horizontal_push' && e.mechanics_tier !== 'primer' && e.name !== LAST_PUSH)
    if (n > 0 && press.length > 0) beside.push(`${id}: ${press.slice(0, 3).map(e => e.name)}`)
  }
  check(`two days a week at most, and somebody does need it (${Math.max(...most)})`, Math.max(...most) === 2, most)
  check('never where he may do any other press', beside.length === 0, beside)
}

console.log('\n4. A sore knee at 130 kg')
{
  const lowered: string[] = [], later: number[] = []
  for (const s of SEEDS) {
    const plan = build(person({ weight_kg: 130, height_cm: 180, equipment_access: 'bodyweight', injuries: ['knees'] }), s)
    const has = (w: MesocycleWeek) => w.days.some(d => d.exercises.some(e => e.name === 'Step-Down (Eccentric)'))
    if (plan.some(w => w.block_number === 1 && has(w))) lowered.push(s)
    later.push(plan.filter(w => w.block_number > 1 && has(w)).length)
  }
  check('the lowering step-down waits for the second block', lowered.length === 0, lowered)
  check('...and is there after it', later.some(n => n > 0), later)
}

console.log('\n5. What a log proves')
{
  const set = (name: string, day: string) => ({ name, day })
  check('two sets of the move in one session prove it', provenFrom([set('Push-Ups', '2026-09-07'), set('Push-Ups', '2026-09-07')]).join() === 'Push-Ups' && PROVEN_REPS === 6)
  check('one set does not, nor one on each of two days', provenFrom([set('Push-Ups', '2026-09-07')]).length === 0 && provenFrom([set('Push-Ups', '2026-09-07'), set('Push-Ups', '2026-09-09')]).length === 0)
  check('a version proves only itself', provenFrom([set('Push-Ups', 'x'), set('Push-Ups (Fists)', 'x')]).length === 0)
  const heavy = (proven: string[]) => person({ weight_kg: 130, height_cm: 180, equipment_access: 'bodyweight', proven_moves: proven })
  const names = (p: UserProfile) => new Set(build(p, 'a').filter(w => w.block_number === 1).flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name))))
  check('a hard version he logged opens no other hard version', !names(heavy(['Pike Push-Ups'])).has('Push-Ups') && !names(heavy([])).has('Push-Ups'))
  const reps = [0, 1, 2, 3].flatMap(b => [1, 2, 3].map(w => ladderReps(person({ proven_moves: ['Push-Ups'] }), 'Push-Ups', b, w))).filter((r): r is string => !!r).map(r => parseInt(r))
  check('a floor push-up he proved starts at eight and the calendar stops at twelve', reps.length >= 9 && Math.min(...reps) === 8 && Math.max(...reps) === 12, reps)
}

console.log('\n6. A spoken name is the version on his plan')
{
  const said = (phrase: string, plan: string[]) => { const r = resolveExerciseName(phrase, plan); return r.resolution === 'resolved' ? r.exerciseName : r.resolution }
  const PAIRS: [string, string][] = [['pike push ups', 'Pike Push-Ups (Hands Raised)'], ['wall push-ups', 'Wall Push-Ups (Fists)'], ['incline push ups', 'Incline Push-Ups (Fists)'], ['push-ups', 'Push-Ups (Fists)'], ['step ups', 'Step-Ups (Bodyweight)'], ['reverse lunge', 'Reverse Lunge (Bodyweight)']]
  const wrong = PAIRS.filter(([phrase, mine]) => said(phrase, [mine, 'Towel Row']) !== mine).map(([a, b]) => `${a}: ${said(a, [b, 'Towel Row'])}`)
  check(`${PAIRS.length} names whose bracketed version is on his plan are that version`, wrong.length === 0, wrong)
  check('with the plain one on his plan it is the plain one', said('pike push ups', ['Pike Push-Ups', 'Towel Row']) === 'Pike Push-Ups' && said('push-ups', ['Push-Ups', 'Push-Ups (Fists)']) === 'Push-Ups')
  check('...and with neither, the plain one, as before', said('pike push ups', ['Towel Row']) === 'Pike Push-Ups')
}
console.log(`\nday-one-versions: ${ran} checks ran, ${failures} failed`)
process.exit(failures > 0 ? 1 : 0)
