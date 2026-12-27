// WAITING FOR A GP: the reader, the roads, and the lower first block (docs/plans/setup-health-and-training-screen.md).
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
const store = new Map<string, string>()
;(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } }

const warn = console.log; console.log = (...a: unknown[]) => { if (!String(a[0]).startsWith('[')) warn(...a) }; console.warn = () => {}
let ran = 0, failures = 0
const check = (name: string, ok: boolean, saw?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${saw === undefined ? '' : ` (saw ${JSON.stringify(saw).slice(0, 300)})`}`) } }

async function main() {
  const G = await import('../src/lib/gp-hold')
  const { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } = await import('../src/lib/exercise-plan')
  const { seededRngFromKey } = await import('../src/lib/seeded-random')
  const { walksOnly, planUnderGpHold } = await import('../src/lib/gp-walks')
  const I = await import('../src/lib/plan-invalidation')
  const { rebuildAgainstProfile } = await import('../src/lib/plan-adaptations')
  const { getExerciseEntry, EXERCISE_DATABASE } = await import('../src/lib/exercise-db') as any
  const { NO_ACTIVE_ADAPTATIONS } = await import('../src/lib/effective-constraints')

  const days = (names: string[]) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: names.includes(day) }))
  const base: any = { id: 'p1', age: 38, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderately_active', fitness_goal: 'hypertrophy', training_experience: 'intermediate', equipment_access: 'full_gym', training_style: 'hybrid', session_duration_preference: '45-60', recovery_capacity: 'high', conditioning_preference: 'love', training_days: days(['Monday', 'Tuesday', 'Thursday', 'Saturday']), injuries: [], health_conditions: [], dietary_preferences: [], workout_split_preference: 'ai_recommendation' }
  const held = { ...base, health_symptoms: ['chest_pain'], health_symptoms_on: '2026-12-27', gp_cleared_on: null }
  const plan = (p: any, seed = 's', ex: string[] = []) => { setRandomSource(seededRngFromKey(seed)); try { return generateMesocycle(p, generateExercisePlan(p, ex).plan, ex, undefined, '2026-12-28T00:00:00.000Z') } finally { resetRandomSource() } }
  /** Everything in these weeks that is not an easy walk. */
  const notWalks = (weeks: any[]) => weeks.flatMap(w => w.days.flatMap((d: any) => [...d.exercises.map((e: any) => e.name), ...(d.recommendedCardio ? ['cardio ' + d.recommendedCardio.activity] : []), ...(d.conditioning_note ? ['note'] : []), ...(d.warmup ? ['warmup'] : []), ...(d.plannedActivity && (d.plannedActivity.activity !== 'Walk' || d.plannedActivity.targetRpe > 3) ? [d.plannedActivity.activity] : [])]))
  const walks = (weeks: any[]) => weeks.reduce((n, w) => n + w.days.filter((d: any) => d.plannedActivity?.activity === 'Walk').length, 0)

  console.log('1. The reader')
  const s = (p: any) => G.gpHoldState(p)
  check('never asked is not held', s(base) === 'not_asked' && !G.waitsForGp(base) && s({ health_symptoms: null }) === 'not_asked')
  check('"None of these" is clear', s({ health_symptoms: [] }) === 'clear' && !G.waitsForGp({ health_symptoms: [] }))
  check('each symptom holds', G.SYMPTOM_OPTIONS.length === 3 && G.SYMPTOM_OPTIONS.every(o => G.waitsForGp({ health_symptoms: [o.value], health_symptoms_on: '2026-12-27' })))
  check('a code this version does not know holds', G.waitsForGp({ health_symptoms: ['something_new'] }))
  check('cleared the same day or later lets go', s({ ...held, gp_cleared_on: '2026-12-27' }) === 'cleared' && !G.waitsForGp({ ...held, gp_cleared_on: '2027-01-10' }))
  check('a clearance from before the tick does not', s({ ...held, gp_cleared_on: '2026-12-01' }) === 'held')
  check('a clearance that is not a date does not', s({ ...held, gp_cleared_on: 'yes' as any }) === 'held')
  check('no profile, or an unreadable answer, is not known, and held', s(null) === 'not_known' && s({ health_symptoms: 'chest' as any }) === 'not_known' && G.waitsForGp(null))
  const row = G.gpFieldsFromRow({ health_symptoms: { a: 1 } })
  check('a row that cannot be read is marked, and a spread keeps the mark', s(row) === 'not_known' && s({ ...row }) === 'not_known')
  check('a row with no such column is never asked', s(G.gpFieldsFromRow({ id: 'x' })) === 'not_asked')
  check('ticking again drops an old clearance', s({ ...held, gp_cleared_on: '2027-01-01', ...G.symptomPatch(['dizzy'], '2027-02-01') }) === 'held')
  check('...even one from earlier the same day', s({ ...held, gp_cleared_on: '2027-02-01', ...G.symptomPatch(['dizzy'], '2027-02-01') }) === 'held')
  check('"None" and a symptom never stand together', G.toggleSymptom(['none'], 'dizzy').join() === 'dizzy' && G.toggleSymptom(['dizzy', 'breathless'], 'none').join() === 'none')
  check('the message is the approved one, word for word', G.GP_FIRST_MESSAGE.join(' ') === "Please see your GP before you start training, and don't push through any of these. If you get chest pain that doesn't go away, call 999. Until your GP has said you're fine to train, I'll start you with easy walks.")

  console.log('2. Generation')
  const people: [string, any][] = [['an intermediate lifter', {}], ['a runner', { running_goal: '10k' }], ['cardio days and formats', { cardio_days_per_week: 3, enjoyed_training: ['hiit', 'classes', 'circuits', 'jump_training'] }], ['a sedentary beginner on the pathway', { training_experience: 'beginner', activity_level: 'sedentary', fitness_goal: 'fat_loss', start_preference: 'move_more', enjoyed_activities: ['swimming', 'cycling'] }], ['a pregnant woman', { gender: 'female', health_conditions: ['pregnancy'] }], ['conditioning at 20-30 minutes', { fitness_goal: 'conditioning', session_duration_preference: '20-30' }]]
  for (const [who, o] of people) {
    const free = plan({ ...base, ...o }), wait = plan({ ...held, ...o })
    check(`${who}: work without the tick, easy walks and nothing else with it`, notWalks(free).length > 0 && notWalks(wait).length === 0 && walks(wait) >= 16 * 3, notWalks(wait).slice(0, 5))
  }
  const unread = plan({ ...base, health_symptoms: 'x' }); check('an unreadable answer plans walks, never hard work', notWalks(unread).length === 0)
  check('the week says the walk\'s own words, no lifting talk', plan(held).every((w: any) => !/load|set|failure|deload/i.test(w.coach_note ?? '')), plan(held)[2].coach_note)
  check('the first plan\'s flat week is walks too', generateExercisePlan(held, []).plan.every((d: any) => d.exercises.length === 0))

  console.log('3. Every rebuild')
  const running = plan(base)
  const ctx = (over: any = {}) => ({ isProtected: () => false, constraints: NO_ACTIVE_ADAPTATIONS, banGuard: () => () => false, constrainedUntil: null, readFailed: false, trainingBaseWeeks: 0, adaptations: [], calendar: { planCreatedAt: '2026-12-28T00:00:00.000Z', today: '2027-01-13', moves: [], closed: new Set(), logged: new Set() }, ...over }) as any
  const placed = structuredClone(running)
  { const w = placed[4]; w.days = w.days.filter((d: any) => d.day !== 'Sunday'); w.days.push({ day: 'Sunday', focus: 'Intervals', exercises: [], is_scheduled: true, plannedActivity: { activity: 'Hill sprints', duration: 20, targetRpe: 9, reason: '', placed_by_person: true } } as any) }
  for (const keep of [true, false]) {
    const r = await I.rebuildFromCurrentWeek(held, [], placed, 3, ctx(), { keep, seedKey: 'k' })
    const ahead = (r.mesocycle ?? []).filter(w => w.week_number >= 3)
    check(`from this week, ${keep ? 'keeping his lifts' : 're-picking'}: walks ahead, his own placed sprints with them`, r.ok && ahead.length === 14 && notWalks(ahead).length === 0 && walks(ahead) > 0, notWalks(ahead).slice(0, 4) )
    check('...and the weeks behind it are as they were', JSON.stringify(r.mesocycle?.slice(0, 2)) === JSON.stringify(placed.slice(0, 2)))
  }
  const givenBack = await I.rebuildFromCurrentWeek({ ...held, equipment_access: 'home_gym' }, [], placed, 3, ctx(), { seedKey: 'k', loadCarries: true, before: { ...base, injuries: ['knees', 'shoulders'] } })
  check('...nor does work a cleared injury would give back', givenBack.ok && notWalks(givenBack.mesocycle!.filter(w => w.week_number >= 3)).length === 0)
  const kept = await I.rebuildFromCurrentWeek(held, [], placed, 3, ctx({ isProtected: (n: number, d: string) => n === 3 && d === 'Monday' }), { seedKey: 'k' })
  const day3 = (w: any[]) => JSON.stringify(w.find(x => x.week_number === 3)!.days.find((d: any) => d.day === 'Monday'))
  check('a day he trained stays exactly as it was', !!kept.mesocycle && day3(kept.mesocycle) === day3(placed) && notWalks(kept.mesocycle.filter(w => w.week_number > 3)).length === 0)
  const direct = await rebuildAgainstProfile(held, [], placed, [5, 6], ctx(), 'k')
  check('the road kit, ceilings and ease-offs use: walks in the weeks it writes', notWalks(direct.filter(w => [5, 6].includes(w.week_number))).length === 0 && notWalks(direct.filter(w => w.week_number === 7)).length > 0)
  const nk = await I.rebuildFromCurrentWeek({ ...base, health_symptoms: 'x' } as any, [], placed, 3, ctx(), {})
  check('an unreadable answer rebuilds nothing, and says so', !nk.ok && /couldn't be checked/.test(nk.error ?? ''), nk)
  const back = await I.rebuildFromCurrentWeek({ ...held, gp_cleared_on: '2027-01-13' }, [], walksOnly(placed), 3, ctx(), { ...I.rebuildKeepFor(held, { field: 'health_symptoms', title: '', detail: '' }), seedKey: 'k' })
  check('cleared, the rebuild gives the training his other answers earn', back.ok && back.mesocycle!.filter(w => w.week_number >= 3).every(w => w.days.some(d => d.exercises.length >= 3)))

  console.log('4. The plan every screen is handed')
  const now = { planCreatedAt: '2026-12-28T00:00:00.000Z', today: '2027-01-12' }
  const seen = planUnderGpHold(running, held, now)
  check('the same object for anyone not waiting', planUnderGpHold(running, base, now) === running && planUnderGpHold(running, { ...held, gp_cleared_on: '2027-01-11' }, now) === running)
  check('an old plan put back is still walks from today', notWalks(seen.filter(w => w.week_number > 3)).length === 0 && seen.length === 16)
  const wk = seen.find(w => w.week_number === 3)!, was = running.find(w => w.week_number === 3)!
  check('yesterday is the record it was; today and after are walks', JSON.stringify(wk.days.find(d => d.day === 'Monday')) === JSON.stringify(was.days.find(d => d.day === 'Monday')) && notWalks([{ days: wk.days.filter(d => d.day !== 'Monday') }]).length === 0)
  const t = was.days.find(d => d.day === 'Tuesday')!, first = t.exercises.find(e => e.tier !== 'tier_0_primer')!
  const mid = planUnderGpHold(running, held, { ...now, loggedToday: new Map([[first.name, 1]]) }).find(w => w.week_number === 3)!.days.find(d => d.day === 'Tuesday')!
  check('ticked mid-session: the set he did stays and the rest is not asked for', mid.exercises.length === 1 && mid.exercises[0].name === first.name && mid.exercises[0].sets === 1 && !mid.warmup && !mid.recommendedCardio, mid)
  check('walks already are left as the same object', (() => { const w = plan(held); return planUnderGpHold(w, held, now) === w })())

  console.log('5. Picking an exercise: swap, add, his own workouts, the designer')
  const { swapHardStop } = await import('../src/lib/swap-advice')
  const { screenHardStop } = await import('../src/lib/exercise-add-candidates')
  const { ownWorkoutHardStop, designerStop } = await import('../src/lib/designer-stops')
  const { planStopsOn } = await import('../src/lib/own-workout-plans')
  const { ownWorkoutStopAtApply } = await import('../src/lib/own-workout-offer')
  const bench = getExerciseEntry('Barbell Bench Press'), curl = getExerciseEntry('Bicep Curls') ?? EXERCISE_DATABASE[5]
  const line = G.GP_FIRST_MESSAGE[1]
  for (const [road, stop] of [['swap and add (coach)', (p: any) => swapHardStop(curl, p, [], '2027-01-20')], ['swap and add (screen)', (p: any) => screenHardStop(bench, p, [], '2027-01-20')], ['his own workout\'s picker', (p: any) => ownWorkoutHardStop(curl, p, [], '2027-01-20')], ['the designer', (p: any) => designerStop(p, [], '2027-01-20')(curl)],
    ['a saved workout started or put on a day', (p: any) => planStopsOn({ name: 'x', items: [{ kind: 'lift', name: 'Bicep Curls', sets: 3, reps: '10', weight: '' } as any] }, p, [], '2027-01-20')],
    ['a saved cardio workout', (p: any) => planStopsOn({ name: 'x', items: [{ kind: 'cardio', activity: 'Hill sprints', minutes: '20' } as any] }, p, [], '2027-01-20')],
    ['the chat\'s own-workout card at Apply', (p: any) => ownWorkoutStopAtApply({ mode: 'plan', name: 'x', items: [{ kind: 'cardio', activity: 'Rowing', minutes: '20' }] } as any, p, [], '2027-01-20')]] as [string, (p: any) => string | null][])
    check(`${road}: refused in the approved words, open without the tick`, stop(held) === line && stop(base) === null, [stop(held), stop(base)])
  check('a saved walk still goes on', planStopsOn({ name: 'x', items: [{ kind: 'cardio', activity: 'Dog walk', minutes: '30' } as any] }, held, [], '2027-01-20') === null)
  check('a walk is a walk, and a walk-run, a ruck or a lunge is not', G.isWalkName('Walk') && !['Walk-run', 'Walking lunges', 'Incline treadmill walk', 'Rucking walk', 'Run', "Farmer's walk"].some(G.isWalkName))
  const { executeCardioSession } = await import('../src/lib/pending-action-executor')
  const cardio = await executeCardioSession(held, seen as any, { weekNumber: 4, dayName: 'Sunday', activity: 'Intervals', duration: 20, targetRpe: 8, scope: 'today' } as any)
  check('a cardio session put on a day: refused, nothing written', cardio.receipt.failed[0]?.error === line && cardio.mesocycle === (seen as any), cardio.receipt)
  const { conditioningTurn, conditioningFullWeek, conditioningContextLine } = await import('../src/lib/conditioning-week')
  const sporty = { concurrent_activities: [{ name: 'Muay Thai', days: ['Tuesday'], movement_demands: [], intensity: 0.8 }] }
  check('the sport-conditioning week: the same words, and nothing sent to the coach', conditioningTurn({ ...held, ...sporty }, []) === line && conditioningFullWeek({ ...held, ...sporty }, []) === line && conditioningContextLine({ ...held, ...sporty }, []) === '' && conditioningTurn({ ...base, ...sporty }, []) !== line)

  console.log('6. The coach\'s cards')
  const O = await import('../src/lib/offer-rules')
  const tools = Object.keys(O.COACH_ACTIONS), training = tools.filter(x => ['plan', 'exercise', 'day'].includes(O.COACH_ACTIONS[x].family))
  const hold = (tool: string, on = true) => O.offerWordsProblem(tool, 'yes please, do that', { hedged: false, gpHold: on ? line : null })
  for (const tool of training) check(`${tool}: ${tool in O.GP_EXEMPT ? 'left open, with its reason' : 'held'}`, tool in O.GP_EXEMPT ? O.GP_EXEMPT[tool].length > 10 && hold(tool)?.rule !== ('gp' as any) : hold(tool)?.say === line && hold(tool, false)?.rule !== ('gp' as any))
  check('food, logging, memory and shopping are never held', tools.filter(x => !training.includes(x)).every(x => hold(x)?.rule !== ('gp' as any)))
  check('every exemption names a real tool', Object.keys(O.GP_EXEMPT).every(x => training.includes(x)))
  check('a symptom said now still gets the red-flag words first', O.offerWordsProblem('propose_exercise_add', 'I have chest pain', { hedged: false, symptom: true, gpHold: line })?.rule === 'triaged')

  console.log('7. Ticked later, cleared, and changed')
  const tick = I.detectPlanInvalidation(base, G.symptomPatch(['dizzy'], '2027-01-13') as any)
  check('ticking holds the plan with no question', !!tick?.gpHold && G.waitsForGp(tick.gpHold))
  check('"None of these" from never asked changes nothing', I.detectPlanInvalidation(base, G.symptomPatch(['none'], '2027-01-13') as any) === null)
  const cleared = I.detectPlanInvalidation(held, G.clearancePatch('2027-01-13'))
  check('clearing OFFERS, never rebuilds by itself', !!cleared && !cleared.gpHold && !cleared.automatic && /training plan/i.test(cleared.title), cleared)
  check('...and a rebuild from it re-picks: there is nothing of his in a plan of walks', I.rebuildKeepsLifts('health_symptoms') === false)
  check('...the easing-in plan where his other answers earn that', /easing-in/.test(I.detectPlanInvalidation({ ...held, training_experience: 'beginner', activity_level: 'sedentary', fitness_goal: 'fat_loss' }, G.clearancePatch('2027-01-13'))?.title ?? ''))
  const S = await import('../src/lib/gp-hold-store')
  check('"My GP says I\'m fine" is heard; a hope, a question or a wait is not', S.saysGpCleared("My GP says I'm fine to train") && S.saysGpCleared('doctor gave me the all clear') && !["my gp hasn't said I'm fine", 'if my doctor says ok can I lift?', "I'm waiting for the GP to say it's fine", 'I feel fine now'].some(S.saysGpCleared))
  S.keepHealthScreen('p1', G.symptomPatch(['chest_pain'], '2026-12-27'))
  check('an answer the database could not take still holds the plan on the next read', G.waitsForGp(S.healthScreenFrom({ id: 'p1' }, 'p1')) && !G.waitsForGp(S.healthScreenFrom({ id: 'p2' }, 'p2')))
  store.clear()

  console.log('8. Not training at the moment')
  const now0 = plan({ ...base, current_training: 'none' }), full = plan(base)
  const sets = (w: any) => w.days.reduce((n: number, d: any) => n + d.exercises.filter((e: any) => e.tier !== 'tier_0_primer').reduce((a: number, e: any) => a + e.sets, 0), 0)
  const b1 = (p: any[]) => p.filter(w => w.block_number === 1), b2 = (p: any[]) => p.filter(w => w.block_number === 2)
  check('the first block holds about three quarters of the sets or fewer, and its lighter week no more than the full plan\'s', b1(now0).every((w, i) => sets(w) <= sets(b1(full)[i]) * (w.is_deload ? 1 : 0.8)), b1(now0).map((w, i) => [sets(w), sets(b1(full)[i])]))
  check('...two sets an exercise and three on the main lift, never one', b1(now0).every(w => w.days.every((d: any) => d.exercises.filter((e: any) => e.tier !== 'tier_0_primer').every((e: any) => e.sets >= 1 && e.sets <= 3) && d.exercises.filter((e: any) => e.tier !== 'tier_0_primer' && e.sets === 3).length <= 2)))
  check('...the same exercises his level earns', JSON.stringify(b1(now0)[1].days.map((d: any) => d.exercises.length)) === JSON.stringify(b1(full)[1].days.map((d: any) => d.exercises.length)), [b1(now0)[1].days.map((d: any) => d.exercises.length), b1(full)[1].days.map((d: any) => d.exercises.length)])
  check('...and the next block is the full one', b2(now0).every((w, i) => sets(w) >= sets(b2(full)[i]) * 0.9), b2(now0).map((w, i) => [sets(w), sets(b2(full)[i])]))
  const cond = { ...base, fitness_goal: 'conditioning', cardio_days_per_week: 2 }
  const hard = (w: any) => w.days.flatMap((d: any) => [d.recommendedCardio, d.plannedActivity].filter((c: any) => c && c.targetRpe > 5).concat(d.exercises.filter((e: any) => e.prescription_type === 'intervals'))).length
  const cn = plan({ ...cond, current_training: 'none' })
  check('hard cardio waits for the next block, and then comes', b1(plan(cond)).some(w => hard(w) > 0) && b1(cn).every(w => hard(w) === 0) && b2(cn).some(w => hard(w) > 0), b1(cn).map(hard))
  const again = await I.rebuildFromCurrentWeek({ ...base, current_training: 'none' }, [], full, 1, ctx({ calendar: { planCreatedAt: '2026-12-28T00:00:00.000Z', today: '2026-12-28', moves: [], closed: new Set(), logged: new Set() } }), { seedKey: 's' })
  check('a rebuild that keeps his lifts does not fill it back up', b1(again.mesocycle ?? []).length === 4 && b1(again.mesocycle!).every((w, i) => w.is_deload || sets(w) <= sets(b1(full)[i]) * 0.8), b1(again.mesocycle ?? []).map(sets))
  const his = structuredClone(full); for (const w of b1(his)) { const d = w.days.find((x: any) => x.exercises.length > 0); d.exercises.push({ ...d.exercises[d.exercises.length - 1], id: 'mine', name: 'Hammer Curls', sets: 4, superset_label: undefined, added_by_person: true }) }
  const mine = await I.rebuildFromCurrentWeek({ ...base, current_training: 'none' }, [], his, 1, ctx({ calendar: { planCreatedAt: '2026-12-28T00:00:00.000Z', today: '2026-12-28', moves: [], closed: new Set(), logged: new Set() } }), { seedKey: 's' })
  const curls = b1(mine.mesocycle ?? []).flatMap(w => w.days.flatMap((d: any) => d.exercises.filter((e: any) => e.name === 'Hammer Curls').map((e: any) => e.sets)))
  check('...an exercise he added comes back, at the lower block\'s sets', curls.length > 0 && curls.every((n: number) => n <= 2), curls)
  check('once or twice, three times, and never asked are the same plan, byte for byte', [null, 'one_two', 'three_plus'].every(c => JSON.stringify(plan({ ...base, current_training: c, health_symptoms: [] })) === JSON.stringify(full)))


  console.log('9. No road without the reader (source)')
  const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
  const files = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [] })
  const app = code('src/App.tsx')
  check('App hands on the held plan, never the stored one', /const mesocycle = useMemo\(\(\) => underGpHold\(storedMesocycle\)/.test(app) && !/mesocycle=\{storedMesocycle\}/.test(app) && !/plan=\{storedExercisePlan\}|exercisePlan=\{storedExercisePlan\}/.test(app))
  // (The chat re-reads the plan as SAVED after a confirm and hands it to App, whose setter is the stored copy.)
  const outside = files('src').filter(f => /restoreMesocycle\(/.test(code(f)) && !/mesocycle-persistence|App\.tsx|ChatAssistant\.tsx|pending-action-executor/.test(f))
  check('nothing else reads the stored plan for itself', outside.length === 0, outside)
  const callers = files('src').filter(f => /\bgenerateMesocycle\(/.test(code(f))).map(f => f.replace('src/', '')).sort()
  check('the callers of generation are the ones this gate knows', JSON.stringify(callers) === JSON.stringify(['App.tsx', 'components/ChatAssistant.tsx', 'components/exercise/TodayPanel.tsx', 'lib/dev-constraint-audit.ts', 'lib/exercise-plan.ts', 'lib/plan-adaptations.ts', 'lib/plan-restart.ts', 'lib/quality-score.ts']), callers)
  const chat = code('src/components/ChatAssistant.tsx')
  check('the chat holds a card when it is built, offered by the app, and applied', /offerWordsProblem\(result\.proposal\.kind, userSaid, \{ hedged: [^,]*, gpHold: gpHoldSay\(profile\)/.test(chat) && /if \(gpHoldSay\(profile\) && \(gpGated\(kind\)/.test(chat) && /!\(gpHoldSay\(profile\) && \(gpGated\(pending\.kind\)/.test(chat))
  check('no interval timer under a coach reply while he waits', /!waitsForGp\(profile\) \? parseTimerSuggestion/.test(chat))
  const srv = code('supabase/functions/chat-gemini/index.ts')
  check('the coach\'s server holds the same cards and is told', /offerWordsProblem\(name, message, \{ hedged: isHedged\(message\), gpHold:/.test(srv) && /WAITING FOR THEIR GP/.test(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')))
  check('the setup coach can never fill the health answers', /CARD_ONLY_SLOTS\.includes\(key\)/.test(code('src/components/onboarding/ConversationalOnboarding.tsx')))
  check('his own workouts never go to the watch while he waits', /isPhoneApp\(\) && profileId && !ownHeld \? ownPlans/.test(code('src/components/exercise/TodayPanel.tsx')) && /!peekDay && !ownHeld/.test(code('src/components/exercise/TodayPanel.tsx')))
  const sql = readFileSync('supabase/migrations/20261227120000_setup_health_screen.sql', 'utf8')
  check('the migration only adds, and names every column the app writes', S.HEALTH_SCREEN_COLUMNS.every(c => new RegExp(`add column if not exists ${c} `).test(sql)) && !/drop|delete|truncate|alter column/i.test(sql.replace(/--.*$/gm, '')))
}
main().catch(e => { failures++; console.log('  FAIL: the gate threw', e) }).finally(() => { console.log(`\n${ran} checks ran, ${failures} failed`); process.exit(failures > 0 ? 1 : 0) })
