// ---------------------------------------------------------------------------
// WHAT THE THIRD REVIEW OF PLANS-TO-NINE WAVE 1 FOUND, one rule at a time (25 Dec 2026; the lead's CSCS decisions). The totals are
// test:nobody-worse's and an old plan's rebuild is test:old-plan-rebuild's; this holds the rules on people each one binds on.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
class Mem { private m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null } setItem(k: string, v: string) { this.m.set(k, v) } removeItem(k: string) { this.m.delete(k) } clear() { this.m.clear() } key(i: number) { return [...this.m.keys()][i] ?? null } get length() { return this.m.size } }
;(globalThis as { localStorage?: unknown }).localStorage = new Mem()
import { generateExercisePlan, generateMesocycle, getConstrainedPool, heldBackNow, setRandomSource, resetRandomSource, hasBetterLoadingPeer } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { parseWorkoutEntries } from '../src/lib/set-parse'
import { executeLogWorkout } from '../src/lib/nl-logging-executor'
import { provenFrom, BARE_NAME_ID } from '../src/lib/training-base'
import { saveSet } from '../src/lib/set-log-store'
import { planSessionKindToday, confirmSessionKindToday, undoSessionKindToday, buildSessionKindTodayProposal } from '../src/lib/session-kind'
import { getReplacementCandidates } from '../src/lib/mesocycle-edit'
import { addExerciseToSession } from '../src/lib/session-edit'
import { rebuildFromCurrentWeek } from '../src/lib/plan-invalidation'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { PREGNANCY_LATE_EXCLUDED } from '../src/lib/pregnancy-rules'
import { PUSH_LADDER } from '../src/lib/first-block'
import { decideChatMove } from '../src/lib/move-logged-sets-chat'
import { daysOf, PEOPLE } from './nobody-worse/people'
import type { MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` ... ${JSON.stringify(detail).slice(0, 700)}` : ''}`) } }
const AT = '2026-09-07T08:00:00.000Z', SEEDS = ['a', 'b', 'c', 'd']
const person = (o: any = {}): UserProfile => ({ ...PEOPLE.find(p => p.id === 'nokit3')!.profile, id: 'third', equipment_access: 'full_gym', ...o })
const who = (id: string): UserProfile => PEOPLE.find(p => p.id === id)!.profile
const quiet = <T>(fn: () => T): T => { const c = { ...console }; console.warn = console.log = console.debug = console.error = () => {}; try { return fn() } finally { Object.assign(console, c) } }
const quietly = async <T>(fn: () => Promise<T>): Promise<T> => { const c = { ...console }; console.warn = console.log = console.debug = () => {}; try { return await fn() } finally { Object.assign(console, c) } }
const both = (p: UserProfile, seed: string) => quiet(() => { setRandomSource(seededRngFromKey(seed)); try { const base = structuredClone(generateExercisePlan(p, []).plan); return { base, plan: generateMesocycle(p, structuredClone(base), [], undefined, AT) } } finally { resetRandomSource() } })
const build = (p: UserProfile, seed: string) => both(p, seed).plan
const work = (d: WorkoutDay) => d.exercises.map(e => ({ e, x: getExerciseEntry(e.name)! })).filter(({ x }) => x && x.mechanics_tier !== 'primer' && x.mechanics_tier !== 'cardio')
const only = (...items: string[]) => ({ kit_statements: [{ mode: 'only', items }] }) as any

void (async () => {
  console.log('\n1. A stand-in is one she can do, on the kit she has')
  {
    const swapped: string[] = [], presses: string[] = [], rows: string[] = [], squats: string[] = []
    for (const id of ['r178', 'bar-f55', 'bar-f62', 'bar-m66']) for (const s of SEEDS) {
      const { base, plan } = both(who(id), s)
      for (const d of plan[0].days) for (const { e, x } of work(d)) {
        if (!base.find(b => b.day === d.day)!.exercises.some(o => o.name === e.name) && !/Push-Ups|Landmine Row|T-Bar Rows/.test(e.name) && heldBackNow(x, { ...who(id), plan_week: { block: 0, late: false } })) swapped.push(`${id} ${e.name}`)
        if (x.movement_pattern === 'vertical_push') presses.push(e.name)
        if (x.movement_pattern === 'horizontal_pull' && base.find(b => b.day === d.day)!.exercises.some(o => /Landmine Row|T-Bar Rows/.test(o.name))) rows.push(e.name)
        if (x.movement_pattern === 'knee_dominant') squats.push(e.name)
      }
    }
    check('with a bar and nothing else, no move is swapped for one that is held back too', swapped.length === 0, [...new Set(swapped)])
    check('...the landmine press stays, never a strict press with the same bar', presses.includes('Landmine Press') && !presses.includes('Overhead Press'), [...new Set(presses)])
    check('...and the bar rows and squats stay: no towel row, no air squat in their place', rows.length > 0 && !rows.includes('Towel Row') && squats.includes('Barbell Squats') && !squats.includes('Air Squat'), [[...new Set(rows)], [...new Set(squats)]])
    {
      // The split whose only row is the bar's: a landmine or T-bar row in every block, never a towel (26 Dec 2026).
      const names = SEEDS.map(s => build(who('bar-f67-bb'), s).filter(w => !w.is_deload).flatMap(w => w.days.flatMap(d => work(d).filter(({ x }) => x.movement_pattern === 'horizontal_pull').map(({ e }) => e.name))))
      check('a woman with a bar and one row a week keeps a weight on it in all four blocks', names.every(l => l.length >= 12 && l.every(n => /Landmine Row|T-Bar Rows|Barbell Rows/.test(n))), [...new Set(names.flat())])
      const legs = SEEDS.map(s => build(who('r53'), s).filter(w => !w.is_deload).map(w => ['hip_hinge', 'legs', 'horizontal_push'].map(p => w.days.reduce((n, d) => n + work(d).filter(({ x }) => (p === 'legs' ? /knee_dominant|single_leg/.test(x.movement_pattern) : x.movement_pattern === p)).reduce((a, { e }) => a + e.sets, 0), 0))))
      check('sore wrists: the push-ups on the fists leave three sets or more of hinging and of squatting', legs.every(l => l.every(([h, k, u]) => h >= 3 && k >= 3 && u >= 4)), legs.flat().filter(([h, k, u]) => h < 3 || k < 3 || u < 4).slice(0, 4))
    }
    const packs: string[] = [], pressed: string[] = []
    for (const access of ['full_gym', 'home_gym'] as const) for (const goal of ['hypertrophy', 'functional'] as const) for (const s of SEEDS) for (const days of [3, 4]) {
      const p = person({ equipment_access: access, fitness_goal: goal, training_days: daysOf(days) }), { base, plan } = both(p, s), pool = getConstrainedPool(p, [])
      for (const d of plan[0].days) for (const { e, x } of work(d)) if (!base.find(b => b.day === d.day)!.exercises.some(o => o.name === e.name)) {
        pressed.push(e.name); if (hasBetterLoadingPeer(x, pool)) packs.push(e.name)
      }
    }
    check(`a beginner with a gym is never handed a rucksack or a band where a gym tool does the job (${pressed.length} stand-ins)`, packs.length === 0 && pressed.length > 20, [...new Set(packs)])
    const twice: string[] = []; let held = 0
    for (const s of ['0', '3', '4', '7', '10', '11']) for (const id of ['r16', 'r135']) {
      const { base, plan } = both(who(id), s), week = plan[0].days.flatMap(d => work(d).filter(({ x }) => x.movement_pattern === 'single_leg').map(({ e }) => ({ n: e.name, own: base.find(b => b.day === d.day)!.exercises.some(o => o.name === e.name) })))
      held += week.filter(x => !x.own).length
      for (const x of week.filter(y => !y.own)) if (week.filter(y => y.n === x.n).length > 1) twice.push(`${id} ${s} ${x.n}`)
    }
    check(`a week's held-back lunges become different one-leg moves (${held} of them)`, held >= 8 && twice.length === 0, twice)
  }

  {
    const p = person({ gender: 'female', age: 57, weight_kg: 113, height_cm: 177, training_experience: 'intermediate', recovery_capacity: 'low', fitness_goal: 'conditioning', training_style: 'hybrid', health_conditions: ['diabetes'], equipment_access: 'minimalist', training_days: daysOf(2), ...only('kettlebell') })
    const overhead = SEEDS.flatMap(s => build(p, s)).filter(w => !w.is_deload).flatMap(w => w.days.flatMap(d => work(d).filter(({ x }) => x.movement_pattern === 'vertical_push').map(({ e }) => e.name)))
    check(`the overhead press a health tick's easy day gains uses his kettlebell, not pike push-ups (${overhead.length})`, overhead.length > 20 && !overhead.some(n => /Pike/.test(n)), [...new Set(overhead)])
  }

  console.log('\n2. Four lifting days beside two cardio days')
  for (const [name, o] of [['seven days', { training_days: daysOf(7) }], ['six days', { training_days: daysOf(6) }], ['six days, combat', { training_days: daysOf(6), training_style: 'combat' }]] as const) {
    const read = ['1', '2', '3', '4', '5', '6'].map(s => { const lifts = build(person({ training_experience: 'intermediate', conditioning_preference: 'love', cardio_days_per_week: 2, fitness_goal: 'fat_loss', ...o }), s)[1].days.filter(d => work(d).length > 3)
      const has = (ps: string[]) => lifts.filter(d => work(d).some(({ x }) => ps.includes(x.movement_pattern))).length
      return { lifts: lifts.length, legs: has(['knee_dominant', 'single_leg']), hinge: has(['hip_hinge']), sets: lifts.flatMap(d => work(d)).filter(({ x }) => x.movement_pattern === 'hip_hinge').reduce((n, { e }) => n + e.sets, 0) } })
    check(`${name}: four lifting days, squats and hinges each on two of them, five hinge sets at least`, read.every(r => r.lifts === 4 && r.legs >= 2 && r.hinge >= 2 && r.sets >= 5), read)
  }
  {
    const own = build(person({ training_experience: 'intermediate', conditioning_preference: 'love', cardio_days_per_week: 2, workout_split_preference: 'upper_lower', training_days: daysOf(6) }), 'split')
    const full = build(person({ training_experience: 'intermediate', conditioning_preference: 'love', cardio_days_per_week: 2, workout_split_preference: 'full_body', training_days: daysOf(6) }), 'split')
    const mains = full[1].days.filter(d => d.exercises.length > 0 && /Full Body/.test(d.focus)).map(d => work(d)[0]?.x.movement_pattern)
    check('full-body days he chose keep their own main lifts, one of them a hinge', mains.length === 4 && mains.includes('hip_hinge'), mains)
    check('a split he chose stays his', !own[1].days.some(d => /Full Body/.test(d.focus)), own[1].days.map(d => d.focus))
  }

  console.log('\n3. "I want cardio today"')
  {
    const ask = (p: UserProfile, m: MesocycleWeek[], o: any = {}) => quietly(() => planSessionKindToday({ mesocycle: m, profile: p, weekNumber: 2, dayName: m[1].days.find(d => d.exercises.length)!.day, kind: 'cardio', moves: [], exclusions: [], planCreatedAt: AT, loggedSets: 0, ...o }))
    for (const [name, o] of [['high blood pressure, no kit', { equipment_access: 'bodyweight', health_conditions: ['high_blood_pressure'], training_experience: 'intermediate' }], ['pregnant, no kit', { equipment_access: 'bodyweight', gender: 'female', weight_kg: 66, health_conditions: ['pregnancy'], due_date: '2027-05-20' }], ['30 weeks pregnant, home gym', { equipment_access: 'home_gym', gender: 'female', weight_kg: 66, health_conditions: ['pregnancy'], due_date: '2026-11-16', training_experience: 'novice' }]] as const) {
      const p = person(o), m = build(p, 'cardio'), r = await ask(p, m)
      const day = r.ok ? r.offer.week.days.find(d => d.day === r.offer.dayName)! : null, said = r.ok ? buildSessionKindTodayProposal(r.offer, 'today') : null
      check(`${name}: an easy walk of 20 to 30 minutes, no exercise and no jump in it, and the card says so`, !!day && day.exercises.length === 0 && /walk/i.test(day.plannedActivity?.activity ?? '') && day.plannedActivity!.duration >= 20 && day.plannedActivity!.duration <= 30 && (day.plannedActivity!.targetRpe ?? 9) <= 4
        && said!.items.some(i => /walk/i.test(i.name) && /march/i.test(i.dose)) && said!.notes.some(n => n === `About ${day.plannedActivity!.duration} minutes.`), r.ok ? said : r.refusal)
      const done = r.ok ? confirmSessionKindToday(m, r.offer, p) : null, back = r.ok && done?.ok ? undoSessionKindToday(done.mesocycle, 2, r.offer.dayName, 0) : null
      check(`...${name}: Undo puts the planned session back exactly`, !!back && back.ok && JSON.stringify(back.mesocycle) === JSON.stringify(m))
      const started = await ask(p, m, { loggedSets: 3 }), live = m[1].days.find(d => d.exercises.length)!
      const after = started.ok ? started.offer.week.days.find(d => d.day === live.day)! : null
      check(`...${name}: on a started session the walk goes on the end and every set stays`, !!after && JSON.stringify(after.exercises) === JSON.stringify(live.exercises) && /walk/i.test(after.recommendedCardio?.activity ?? ''), started.ok ? after?.recommendedCardio : started.refusal)
    }
    {
      const p = person({ equipment_access: 'bodyweight', health_conditions: ['high_blood_pressure'] }), m = structuredClone(build(p, 'cardio')), d = m[1].days.find(x => x.exercises.length)!
      d.recommendedCardio = { activity: 'Steady cardio', duration: 25, targetRpe: 4, timing: 'post_session', reason: '' }
      const r = await ask(p, m, { loggedSets: 3 })
      check('a started session that already ends with 25 minutes of cardio points to those', !r.ok && /already ends with 25 minutes/.test(r.refusal), r.ok ? r.offer.steady : r.refusal)
      const named = await ask(p, build(p, 'cardio'), { moves: ['shadow boxing'] })
      const beside = await ask(p, build(p, 'cardio'), { moves: ['side plank'] })
      check('...also beside the walk, where it is not cardio itself', beside.ok && !!beside.offer.steady && JSON.stringify(beside.offer.session.map(e => e.name)) === JSON.stringify(['Side Plank']), beside.ok ? [beside.offer.steady, beside.offer.session.map(e => e.name)] : beside.refusal)
      check('a move he names stays in, whatever the rest is', named.ok && named.offer.session.some(e => e.name === 'Shadow Boxing'), named.ok ? named.offer.session.map(e => e.name) : named.refusal)
    }
    const p = person({ health_conditions: ['high_blood_pressure'] }), r = await ask(p, build(p, 'cardio'))
    check('with a machine to use, the session is the machine as before', r.ok && r.offer.session.length >= 2 && !r.offer.steady, r.ok ? r.offer.session.map(e => e.name) : r.refusal)
  }

  console.log('\n4. "Push ups 3x12" in the chat')
  {
    const said = (plan: string[], phrase: string, words = `did ${phrase} 3x12`) => { const g = parseWorkoutEntries({ entries: [{ rawText: words, exercisePhrase: phrase, setsPhrase: '3x12' }], todaysPlanExerciseNames: plan, userSaid: words }).groups[0]; return { name: g.exerciseName, asks: g.ambiguousCandidates?.map(c => c.name), bare: !!g.bareName } }
    const easier = ['Wall Push-Ups', 'Incline Push-Ups', 'Knee Push-Ups', 'Push-Ups (Fists)', 'Incline Push-Ups (Fists)']
    const wrong = easier.flatMap(v => ['push ups', 'press ups', 'Push-Ups', 'pushups'].filter(w => said([v, 'Towel Row'], w).name !== v).map(w => `${w} on ${v}`))
    check('a bare "push ups" or "press ups" is the version on his plan', wrong.length === 0, wrong)
    const floor = ['full push ups', 'floor push-ups', 'standard press ups', 'push ups on the floor'].filter(w => said(['Wall Push-Ups'], w).name !== 'Push-Ups')
    check('"full", "floor" and "standard" push-ups are the floor one', floor.length === 0, floor)
    check('...also where the coach passes on only "push ups" from his "full push ups"', said(['Wall Push-Ups'], 'push ups', 'did full push ups 3x12').name === 'Push-Ups' && !said(['Wall Push-Ups'], 'push ups', 'did full push ups 3x12').bare)
    check('two easier versions on one day are asked about, the floor one offered with them', JSON.stringify(said(['Wall Push-Ups', 'Knee Push-Ups'], 'push ups').asks) === JSON.stringify(['Wall Push-Ups', 'Knee Push-Ups', 'Push-Ups']))
    check('his plan\'s own floor push-up is that, and proves itself', said(['Push-Ups', 'Knee Push-Ups'], 'push ups').name === 'Push-Ups' && !said(['Push-Ups'], 'push ups').bare)
    check('a named version is that version: "wall press ups", "wide push ups"', said(['Knee Push-Ups'], 'wall press ups').name === 'Wall Push-Ups' && said(['Wall Push-Ups'], 'wide push ups').name === 'Wide Push-Ups')
    check('"move my push ups to knee push ups" finds the version that was logged', (r => r.kind === 'move' && r.fromName === 'Wall Push-Ups')(decideChatMove({ fromPhrase: 'push ups', toPhrase: 'knee push ups', userSaid: 'move my push ups to knee push ups', loggedNames: ['Wall Push-Ups', 'Towel Row'] })))
    // On a day with no push-up on the plan the bare word is the floor one, and never proof of it.
    const logged = (words: string) => { const { groups } = parseWorkoutEntries({ entries: [{ rawText: words, exercisePhrase: 'push ups', setsPhrase: '3x12' }], todaysPlanExerciseNames: [], userSaid: words }), inputs: any[] = []
      executeLogWorkout(groups, { profileId: 'p1', date: '2026-09-08', weekNumber: 1, dayName: 'Tuesday', setsFor: () => [], logSet: (i: any) => { inputs.push(i); return { ...i, set_number: i.setNumber } as any }, declareOffPlan: () => {}, todaysPlanSetCounts: new Map(), todaysPlanLoads: new Map() } as any); return inputs }
    const ids = (words: string) => { localStorage.clear(); for (const i of logged(words)) quiet(() => saveSet({ ...i, userId: 'p1' })); return [...Array(localStorage.length)].flatMap((_, i) => { try { const v = JSON.parse(localStorage.getItem(localStorage.key(i)!)!); return Array.isArray(v) ? v.map((o: any) => (o.set ?? o)?.clientId).filter(Boolean) : [] } catch { return [] } }) as string[] }
    const bare = ids('did push ups 3x12'), full = ids('did full push ups 3x12'), rows = (l: string[]) => l.map(clientId => ({ name: 'Push-Ups', day: '2026-09-08', clientId }))
    check('three sets told as "push ups" are saved, marked, and prove nothing', bare.length === 3 && bare.every(i => i.startsWith(BARE_NAME_ID)) && provenFrom(rows(bare)).length === 0, bare)
    check('...three told as "full push ups" prove the floor push-up', full.length === 3 && provenFrom(rows(full)).includes('Push-Ups'), full)
    check('...and the mark is read back from the log', /select\('exercise_name, completed_at, client_id'\)/.test(readFileSync(join(ROOT, 'src/lib/plan-edit-context.ts'), 'utf8')) && /clientId: r\.client_id/.test(readFileSync(join(ROOT, 'src/lib/plan-edit-context.ts'), 'utf8')))
  }

  console.log('\n5. An exercise he added')
  {
    const p = person({ id: 'added', training_experience: 'intermediate', training_days: daysOf(4) }), m = build(p, 'added1')
    const context: any = { isProtected: () => false, banGuard: () => () => false, constraints: NO_ACTIVE_ADAPTATIONS, constrainedUntil: null, calendar: { planCreatedAt: AT, today: '2026-10-05', moves: [] }, adaptations: [], closedDates: new Set(), trainingBaseWeeks: 0, readFailed: false }
    const add = (n: string) => quiet(() => addExerciseToSession({ mesocycle: m, profile: p, weekNumber: 5, dayName: 'Friday', entry: getExerciseEntry(n)!, scope: 'permanent', planCreatedAt: AT, exclusions: [] } as any)).mesocycle
    const after = async (mine: MesocycleWeek[], n: string, change: any, opts: any) => { const r = await quietly(() => rebuildFromCurrentWeek({ ...p, ...change }, opts.bans ?? [], mine, 5, context, { seedKey: 'q', before: p, ...opts })); if (!r.ok) return ['failed']
      return [5, 6, 7, 8].map(w => { const at = r.mesocycle[w - 1].days.filter(d => d.day === 'Friday' || d.exercises.some(e => e.name === n && e.added_by_person)).flatMap(d => d.exercises.filter(e => e.name === n).map(e => `${d.day}${e.added_by_person ? '*' : ''}`)); return at.join('+') }) }
    const friday = ['Friday*', 'Friday*', 'Friday*', 'Friday*']
    for (const [name, move, change, opts] of [['a longer session', 'Cable Flyes', { session_duration_preference: '60-90' }, { loadCarries: true }], ['a longer session', 'Box Jumps', { session_duration_preference: '60-90' }, { loadCarries: true }], ['a new goal, his lifts not kept', 'Cable Flyes', { fitness_goal: 'fat_loss' }, { keep: false }], ['a health tick (it advises)', 'Box Jumps', { health_conditions: ['diabetes'] }, {}]] as const) {
      const got = await after(add(move), move, change, opts)
      check(`${name}: his ${move} are back on Friday, marked as his, every week of the block`, JSON.stringify(got) === JSON.stringify(friday), got)
    }
    // The rebuilt day may already hold the move he added: it is his, once, and marked.
    const longer = { session_duration_preference: '60-90' }, fresh = await quietly(() => rebuildFromCurrentWeek({ ...p, ...longer } as any, [], m, 5, context, { seedKey: 'q', before: p, keep: false } as any))
    const own = new Set(m[4].days.flatMap(d => d.exercises.map(e => e.name)))
    const already = fresh.ok ? fresh.mesocycle[4].days.find(d => d.day === 'Friday')!.exercises.find(e => !own.has(e.name) && getExerciseEntry(e.name)?.mechanics_tier === 'tier3_isolation')?.name ?? 'none' : 'failed'
    const once = getExerciseEntry(already) ? await after(add(already), already, longer, { keep: false }) : []
    check(`a move he added that the new day holds anyway (${already}) is there once, marked as his`, JSON.stringify(once) === JSON.stringify(friday), once)
    check('an injury still takes it off', (await after(add('Cable Flyes'), 'Cable Flyes', { injuries: ['shoulders'] }, {})).every(x => x === ''))
    check('...and so does his never-again list', (await after(add('Cable Flyes'), 'Cable Flyes', { session_duration_preference: '60-90' }, { loadCarries: true, bans: ['Cable Flyes'] })).every(x => x === ''))
  }

  console.log('\n6. Swap, late pregnancy, 65 and over, the heaviest beginners, a short day')
  {
    const nokit = person({ equipment_access: 'bodyweight', gender: 'female', weight_kg: 66, height_cm: 168, health_conditions: ['pregnancy'] }), first = (n: string, p: UserProfile) => getReplacementCandidates(n, { ...p, plan_week: { block: 0, late: !!p.health_conditions?.length } }, []).map(c => c.exercise.name)
    check('the last push offers the version a ban would find', first('Incline Push-Ups', nokit)[0] === 'Incline Push-Ups (Fists)' && first('Incline Push-Ups (Fists)', person({ equipment_access: 'bodyweight', injuries: ['wrists'] }))[0] === 'Cushion Chest Squeeze', [first('Incline Push-Ups', nokit).slice(0, 3), first('Incline Push-Ups (Fists)', person({ equipment_access: 'bodyweight', injuries: ['wrists'] })).slice(0, 3)])
    check('...and an ordinary swap list holds neither', !first('Barbell Bench Press', person()).some(n => /Fists|Chest Squeeze/.test(n)))
    const late = SEEDS.flatMap(s => build(nokit, s)).flatMap(w => w.days.flatMap(d => work(d).map(({ e }) => e.name)))
    check('from 28 weeks the bodyweight reverse lunge and step-up are out, as their weighted twins are', ['Reverse Lunge (Bodyweight)', 'Step-Ups (Bodyweight)', 'Dumbbell Reverse Lunge', 'Step-Ups'].every(n => PREGNANCY_LATE_EXCLUDED.has(n) && !late.includes(n)))
    check('...and with no kit a supported leg move is left', late.includes('Low Box Step-Up') && late.includes('Box Squat (Bodyweight)'), [...new Set(late)])
    check('...the coach\'s copy of the list is the same file', readFileSync(join(ROOT, 'src/lib/pregnancy-rules.ts'), 'utf8').match(/PREGNANCY_LATE_EXCLUDED[\s\S]*?\]\)/)![0] === readFileSync(join(ROOT, 'supabase/functions/_shared/pregnancy-rules.ts'), 'utf8').match(/PREGNANCY_LATE_EXCLUDED[\s\S]*?\]\)/)![0])
    const slams = (age: number) => SEEDS.flatMap(s => build(person({ age, training_experience: 'intermediate', training_days: daysOf(5) }), s)).flatMap(w => w.days.flatMap(d => d.exercises)).filter(e => e.name === 'Medicine Ball Slams').length
    check('no medicine ball slam is picked as a warm-up from 65, and at 64 it still is', slams(65) === 0 && slams(64) > 0, [slams(65), slams(64)])
    const dips: string[] = [], pushes: number[] = []
    for (const id of ['heavy125-bb5', 'heavy140-bb5', 'd216', 'd252']) for (const s of SEEDS) for (const w of build(who(id), s)) { dips.push(...w.days.flatMap(d => d.exercises.filter(e => e.name === 'Chair Dips').map(() => id))); if (!w.is_deload) pushes.push(...w.days.filter(d => /Chest|Push/.test(d.focus)).map(d => new Set(d.exercises.filter(e => (PUSH_LADDER as readonly string[]).includes(e.name)).map(e => e.name)).size)) }
    check('no chair dips for a beginner with a BMI of 35 or more; his pressing day holds two push-up versions', dips.length === 0 && pushes.length > 0 && pushes.filter(n => n >= 2).length > pushes.length * 0.7, [[...new Set(dips)], pushes.filter(n => n >= 2).length, pushes.length])
    check('...a lighter beginner with no kit keeps them', SEEDS.some(s => build(person({ equipment_access: 'bodyweight', training_style: 'bodybuilding', training_days: daysOf(5) }), s).some(w => w.days.some(d => d.exercises.some(e => e.name === 'Chair Dips')))))
    const walks = SEEDS.flatMap(s => build(who('r82'), s)).filter(w => !w.is_deload).flatMap(w => w.days.map(d => d.recommendedCardio)).filter(c => !!c)
    // (28 Dec 2026: this person moves little, so the walk is due, no longer an extra; someone who moves more keeps it as the extra it was.)
    check(`20 to 30 minutes, moving little: the whole walk is there every loading day, and it is asked for (${walks.length})`, walks.length > 20 && walks.every(c => c!.duration >= 30 && !c!.is_filler && !/Optional/.test(c!.reason)), walks.filter(c => c!.duration < 30 || c!.is_filler).slice(0, 3))
    const moves = SEEDS.flatMap(s => build({ ...who('r82'), activity_level: 'active' } as UserProfile, s)).filter(w => !w.is_deload).flatMap(w => w.days.map(d => d.recommendedCardio)).filter(c => !!c)
    check(`...and someone active keeps the whole walk as an optional extra that says so (${moves.length})`, moves.length > 20 && moves.every(c => c!.duration >= 30 && c!.is_filler === true && /Optional/.test(c!.reason)), moves.filter(c => !c!.is_filler).slice(0, 3))
  }
  console.log(`\nthird-review: ${ran} checks ran, ${failures} failed`)
  process.exit(failures > 0 ? 1 : 0)
})()
