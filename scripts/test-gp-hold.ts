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
  const base: any = { id: 'p1', age: 38, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy', training_experience: 'intermediate', equipment_access: 'full_gym', training_style: 'hybrid', session_duration_preference: '45-60', recovery_capacity: 'high', conditioning_preference: 'love', training_days: days(['Monday', 'Tuesday', 'Thursday', 'Saturday']), injuries: [], health_conditions: [], dietary_preferences: [], workout_split_preference: 'ai_recommendation' }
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

  const AT = (d: string, h = 9) => `${d}T${String(h).padStart(2, '0')}:00:00.000Z`
  check('ticking another sign while waiting keeps the day the wait began', G.symptomPatch(['chest_pain', 'dizzy'], '2027-01-20', AT('2027-01-20'), held).health_symptoms_on === '2026-12-27' && G.symptomPatch(['dizzy'], '2027-01-20', AT('2027-01-20'), { ...held, gp_cleared_on: '2027-01-10' }).health_symptoms_on === '2027-01-20')
  check('a clearance is dated today, or the tick\'s own day where that is later, and then it clears', G.clearancePatch('2027-01-04', { ...held, health_symptoms_on: '2027-01-05' }).gp_cleared_on === '2027-01-05' && G.clearancePatch('2027-01-10', held).gp_cleared_on === '2027-01-10' && s({ ...held, health_symptoms_on: '2027-01-05', ...G.clearancePatch('2027-01-04', { ...held, health_symptoms_on: '2027-01-05' }) }) === 'cleared')
  const undone = G.clearanceUndoPatch({ ...held, gp_cleared_on: '2027-01-10' }, AT('2027-01-11'))
  check('taking it back holds again, for the same signs, since the same day', s(undone) === 'held' && undone.health_symptoms_on === '2026-12-27' && undone.health_symptoms_at === AT('2027-01-11'))
  check('three weeks or more, or since setup, is a long wait; under that it is not', G.heldLong(held, '2027-01-17', '2026-11-01') && !G.heldLong(held, '2027-01-16', '2026-11-01') && G.heldLong(held, '2026-12-29', '2026-12-27') && !G.heldLong(held, '2026-12-29', '2026-12-26'))
  check('answering again takes the could-not-read mark off, and nothing else does', !(s(G.withHealthAnswers(row as any, { health_symptoms: [] })) === 'not_known') && s(G.withHealthAnswers(row as any, { current_training: 'none' })) === 'not_known')
  check('the signs are named in the chips\' own words', G.signNames(held).join() === 'Chest pain or tightness')
  const typed = ['I get chest pain sometimes', 'my chest feels tight, tight chest really', 'I went dizzy last week', "I get out of breath on the stairs", 'I fainted once', "no chest pain but I do get dizzy"]
  const not = ['Not at the moment', 'no chest pain or dizziness', "I don't get dizzy", 'three times a week', 'football on Tuesdays', 'chest day is my favourite']
  check('a sign typed on the health screen is heard, and "no chest pain" is not one', typed.every(G.namesASign) && !not.some(G.namesASign), [typed.filter(t => !G.namesASign(t)), not.filter(G.namesASign)])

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
  // The live week with a lifting day behind it: no lifting words left on it, and every week ahead says walks.
  const LIFTY = /load|weight|set|hypertrophy|strength|adaptation|deload|muscle|failure|calibrat/i
  check('a week with one day turned to a walk loses its lifting words, testing and lighter-week marks', wk.days.some(d => d.exercises.length > 0) && [wk.coach_note, wk.label, wk.phase_label, wk.phase_focus].every(x => !LIFTY.test(x ?? '')) && !wk.isCalibrationWeek && !wk.is_deload && LIFTY.test(`${was.coach_note} ${was.phase_label}`), [wk.coach_note, wk.label])
  const { weekRole } = await import('../src/lib/week-role'), { weekNoteText } = await import('../src/lib/week-note')
  check('...on the week strip and the program too', seen.filter(w => w.week_number >= 3).every(w => weekRole(w).label === 'Easy walks' && !LIFTY.test(weekNoteText(w))), seen.map(w => weekRole(w).label))
  check('a week wholly behind him keeps its words', JSON.stringify(seen[0]) === JSON.stringify(running[0]))
  const { trainingStillStored, isHeldWeek } = await import('../src/lib/gp-walks')
  check('a stored plan with training still ahead is known as a save that is owed; walks are not', trainingStillStored(running, now.planCreatedAt, now.today) && !trainingStillStored(seen, now.planCreatedAt, now.today) && !trainingStillStored(running, now.planCreatedAt, '2028-01-01'))
  const rebuilt = back.mesocycle!.filter(w => w.week_number >= 3)
  check('building training back gives each week its own phase words again', rebuilt.every(w => !isHeldWeek(w) && w.phase_label === running.find(r => r.week_number === w.week_number)!.phase_label) && rebuilt.some(w => w.is_deload), rebuilt.map(w => w.phase_label).slice(0, 4))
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
  check('a walk is a walk, and a walk-run, a ruck or a lunge is not', G.isWalkName('Walk') && !['Walk-run', 'Walking lunges', 'Incline treadmill walk', 'Rucking walk', 'Run', "Farmer's walk", 'Walk then HIIT class', 'Walk with sprints', 'Yoke walk', 'Power walk'].some(G.isWalkName))
  check('...and one at a hard effort is not an easy walk', G.isEasyWalk('Walk', 3) && G.isEasyWalk('dog walk', 'easy') && !G.isEasyWalk('Walk', 7) && !G.isEasyWalk('Walk', 'hard'))
  const { executeCardioSession } = await import('../src/lib/pending-action-executor')
  const cardio = await executeCardioSession(held, seen as any, { weekNumber: 4, dayName: 'Sunday', activity: 'Intervals', duration: 20, targetRpe: 8, scope: 'today' } as any)
  check('a cardio session put on a day: refused, nothing written', cardio.receipt.failed[0]?.error === line && cardio.mesocycle === (seen as any), cardio.receipt)
  const { conditioningTurn, conditioningFullWeek, conditioningContextLine } = await import('../src/lib/conditioning-week')
  const sporty = { concurrent_activities: [{ name: 'Muay Thai', days: ['Tuesday'], movement_demands: [], intensity: 0.8 }] }
  check('the sport-conditioning week: the same words, and nothing sent to the coach', conditioningTurn({ ...held, ...sporty }, []) === line && conditioningFullWeek({ ...held, ...sporty }, []) === line && conditioningContextLine({ ...held, ...sporty }, []) === '' && conditioningTurn({ ...base, ...sporty }, []) !== line)

  console.log('5b. The doors: the lowest functions that start, open or save one')
  const N = await import('../src/lib/gp-hold-now'), OW = await import('../src/lib/own-workout'), OP = await import('../src/lib/own-workout-plans')
  const { getAppNow, getLocalDateString } = await import('../src/lib/dev-clock')
  const today = getLocalDateString(getAppNow('h1')), iso = getAppNow('h1').toISOString()
  check('nobody noted yet is not known, and that is held', N.waitsForGpById('nobody') && N.gpHoldSayById('nobody') === G.GP_WORDS.notKnown && N.waitsForGpById(undefined) && !N.notedAsHeld('nobody'))
  N.noteGpHold({ ...held, id: 'h1' }); N.noteGpHold({ ...base, id: 'f1' })
  check('noted: held is held, never asked is not', N.waitsForGpById('h1') && N.notedAsHeld('h1') && !N.waitsForGpById('f1'))
  const lifts: any = { id: 'w1', name: 'Heavy legs', items: [{ kind: 'lift', key: 'a', name: 'Barbell Squats', exerciseId: 'barbell-squats', sets: 5, reps: '5', weight: '100', restSeconds: 120 }], onDates: [today], updatedAt: iso }
  const walkPlan: any = { id: 'w2', name: 'Dog walk', items: [{ kind: 'cardio', key: 'b', activity: 'Dog walk', minutes: '30' }], onDates: [], updatedAt: iso }
  const live = (p: any) => OP.workoutFromPlan(p, today, 'live', iso, () => [])
  check('a live workout of his is never kept open while he waits; a walk is; and anybody else\'s is', !OW.saveOwnWorkout('h1', live(lifts)) && OW.loadOwnWorkouts('h1').length === 0 && OW.saveOwnWorkout('h1', live(walkPlan)) && OW.saveOwnWorkout('f1', live(lifts)))
  store.clear()
  N.noteGpHold({ ...base, id: 'h1' }); const running1 = live(lifts); running1.items[0] = { ...(running1.items[0] as any), sets: (running1.items[0] as any).sets.map((x: any, i: number) => ({ ...x, done: i === 0 })) }
  const empty = live({ ...lifts, id: 'w3' }); OW.saveOwnWorkout('h1', running1); OW.saveOwnWorkout('h1', empty)
  N.noteGpHold({ ...held, id: 'h1' }); OW.closeOwnWorkoutsWhileHeld('h1')
  const after5 = OW.loadOwnWorkouts('h1').find(w => w.id === running1.id)!
  check('one running when he ticks keeps its sets and is finished where it stands', !!after5.finishedAtIso && (after5.items[0] as any).sets.filter((x: any) => x.done).length === 1, after5)
  const late = { ...after5, finishedAtIso: null, items: after5.items.map((i: any) => ({ ...i, sets: i.sets.map((x: any, k: number) => ({ ...x, done: k <= 1 })) })) }
  OW.saveOwnWorkout('h1', late as any)
  check('...a set his watch sends afterwards is saved, and it stays finished', (() => { const w = OW.loadOwnWorkouts('h1').find(x => x.id === running1.id)!; return !!w.finishedAtIso && (w.items[0] as any).sets.filter((x: any) => x.done).length === 2 })())
  OP.saveOwnPlan('h1', { ...lifts, onDates: [] }, iso); OP.setPlanOnDate('h1', 'w1', '2027-03-01', true, iso)
  OP.saveOwnPlan('h1', walkPlan, iso); OP.setPlanOnDate('h1', 'w2', '2027-03-01', true, iso)
  check('a saved workout is not put on a day while he waits; a saved walk is', OP.ownPlansOn('h1', '2027-03-01').map(p => p.id).join() === 'w2')
  const { startRecording, currentRecording, discardRecording, endRecording, resumeRecording } = await import('../src/lib/activity-recording')
  await startRecording('Run', new Date(), 'h1'); const ran0 = currentRecording(); await startRecording('Walk', new Date(), 'h1'); const walked = currentRecording(); discardRecording()
  check('a run is not recorded from Exercise, a walk is', ran0 === null && walked?.activity === 'Walk')
  await startRecording('Run', new Date(), 'f1'); endRecording(); resumeRecording('h1'); const still = !!currentRecording()?.endedAt; discardRecording()
  check('...and one ended by the tick does not go on', still)
  const K = await import('../src/lib/session-kind')
  const day3w = running[2].days.find(d => d.exercises.length)!.day
  const kind = (p: any) => K.planSessionKindToday({ mesocycle: running, profile: p, weekNumber: 3, dayName: day3w, kind: 'functional', moves: [], exclusions: [], loggedSets: 0, planCreatedAt: '2026-12-28T00:00:00.000Z' })
  const offerK = await kind(base), noK = await kind(held), nkK = await kind({ ...base, health_symptoms: 'x' })
  check('"a different kind of session today" is refused in the approved words, and built for anybody else', offerK.ok && !noK.ok && (noK as any).refusal === line && !nkK.ok, [offerK.ok, noK])
  check('...and one offered before the tick writes nothing at the tap', offerK.ok && (K.confirmSessionKindToday(running, offerK.offer, held) as any).refusal === line && K.confirmSessionKindToday(running, offerK.offer, base).ok)
  const { buildTrainingWeekDays } = await import('../src/hooks/useTrainingWeek')
  const wkOf = (id: string, date: string) => buildTrainingWeekDays({ monday: new Date('2027-01-11T12:00:00'), today: '2027-01-12', plan: seen[2].days, mesocycle: seen as any, planCreatedAt: '2026-12-28T00:00:00.000Z', moves: [], loading: false, profileId: id, dashboard: [{ date, session: { swapped_for_activity: 'Heavy legs' }, workingLogs: [], cardioLogs: [] } as any] }).find(d => d.date === date)!
  check('a day he had swapped for a workout of his own shows the walk while he waits; a day gone by, and anybody else\'s, stays swapped', wkOf('h1', '2027-01-12').state === 'due' && wkOf('h1', '2027-01-12').session?.plannedActivity?.activity === 'Walk' && wkOf('h1', '2027-01-11').state === 'swapped' && wkOf('f1', '2027-01-12').state === 'swapped', [wkOf('h1', '2027-01-12').state, wkOf('f1', '2027-01-12').state])
  store.clear()

  console.log('6. The coach\'s cards')
  const O = await import('../src/lib/offer-rules')
  const tools = Object.keys(O.COACH_ACTIONS), training = tools.filter(x => ['plan', 'exercise', 'day'].includes(O.COACH_ACTIONS[x].family))
  const hold = (tool: string, on = true) => O.offerWordsProblem(tool, 'yes please, do that', { hedged: false, gpHold: on ? line : null })
  for (const tool of training) check(`${tool}: ${tool in O.GP_EXEMPT ? 'left open, with its reason' : 'held'}`, tool in O.GP_EXEMPT ? O.GP_EXEMPT[tool].length > 10 && hold(tool)?.rule !== ('gp' as any) : hold(tool)?.say === line && hold(tool, false)?.rule !== ('gp' as any))
  check('food, logging, memory and shopping are never held', tools.filter(x => !training.includes(x)).every(x => hold(x)?.rule !== ('gp' as any)))
  check('every exemption names a real tool', Object.keys(O.GP_EXEMPT).every(x => training.includes(x)))
  check('a symptom said now still gets the red-flag words first', O.offerWordsProblem('propose_exercise_add', 'I have chest pain', { hedged: false, symptom: true, gpHold: line })?.rule === 'triaged')

  console.log('7. Ticked later, cleared, and changed')
  const tick = I.detectPlanInvalidation(base, G.symptomPatch(['dizzy'], '2027-01-13', AT('2027-01-13')) as any)
  check('ticking holds the plan with no question', !!tick?.gpHold && G.waitsForGp(tick.gpHold))
  check('"None of these" from never asked changes nothing', I.detectPlanInvalidation(base, G.symptomPatch(['none'], '2027-01-13', AT('2027-01-13')) as any) === null)
  const cleared = I.detectPlanInvalidation(held, G.clearancePatch('2027-01-13', held))
  check('clearing OFFERS, never rebuilds by itself', !!cleared && !cleared.gpHold && !cleared.automatic && /training plan/i.test(cleared.title), cleared)
  check('...and a rebuild from it re-picks: there is nothing of his in a plan of walks', I.rebuildKeepsLifts('health_symptoms') === false)
  check('...the easing-in plan where his other answers earn that', /easing-in/.test(I.detectPlanInvalidation({ ...held, training_experience: 'beginner', activity_level: 'sedentary', fitness_goal: 'fat_loss' }, G.clearancePatch('2027-01-13', held))?.title ?? ''))
  check('cleared inside three weeks: from this week, in place; after a long wait, or held since setup: from week 1 again', !cleared!.restart && I.detectPlanInvalidation(held, G.clearancePatch('2027-01-20', held))!.restart === true && I.detectPlanInvalidation({ ...held, created_at: '2026-12-27T10:00:00Z' }, G.clearancePatch('2027-01-13', held))!.restart === true)
  const { buildRestartedPlan } = await import('../src/lib/plan-restart')
  const again1 = buildRestartedPlan({ ...held, gp_cleared_on: '2027-03-01', training_experience: 'advanced', current_training: 'none' }, [])
  check('...which is a testing week at the lower first block\'s sets, never the strength block he had reached', !!again1[0].isCalibrationWeek && again1[0].phase_label === 'Anatomical Adaptation' && again1[0].days.every((d: any) => d.exercises.filter((e: any) => e.tier !== 'tier_0_primer').every((e: any) => e.sets <= 3)))
  const S = await import('../src/lib/gp-hold-store')
  check('"My GP says I\'m fine" is heard; a hope, a question or a wait is not', S.saysGpCleared("My GP says I'm fine to train") && S.saysGpCleared('doctor gave me the all clear') && !["my gp hasn't said I'm fine", 'if my doctor says ok can I lift?', "I'm waiting for the GP to say it's fine", 'I feel fine now'].some(S.saysGpCleared))
  S.keepHealthScreen('p1', G.symptomPatch(['chest_pain'], '2026-12-27', AT('2026-12-27')))
  check('an answer the database could not take still holds the plan on the next read', G.waitsForGp(S.healthScreenFrom({ id: 'p1' }, 'p1')) && !G.waitsForGp(S.healthScreenFrom({ id: 'p2' }, 'p2')))
  store.clear()

  console.log('7b. Two phones, one account')
  const T1 = { health_symptoms: ['chest_pain'], health_symptoms_on: '2027-01-05', health_symptoms_at: AT('2027-01-05'), gp_cleared_on: null }
  const none = (d: string, h = 9) => G.symptomPatch([], d, AT(d, h)), tickAt = (d: string, h = 9) => G.symptomPatch(['dizzy'], d, AT(d, h))
  const on = (row: any, patch: any, before: any = {}) => { store.clear(); S.keepHealthScreen('p1', patch, before); const now = S.healthScreenFrom(row, 'p1'); store.clear(); return now }
  check('an old unsent "None of these" never hides a newer tick', G.waitsForGp(on({ ...T1 }, none('2026-12-27'))))
  check('...a newer one does take its place', s(on({ ...T1 }, none('2027-01-06'))) === 'clear')
  check('...and one given over that very tick stands, whatever the two clocks say', s(on({ ...T1 }, none('2027-01-05', 6), T1)) === 'clear')
  check('an unsent tick is not hidden by an older "None", and is by a newer one', G.waitsForGp(on({ ...none('2026-12-01') }, tickAt('2026-12-27'))) && s(on({ ...none('2027-01-01') }, tickAt('2026-12-27'))) === 'clear')
  check('the same moment keeps the hold, both ways round', G.waitsForGp(on({ ...T1 }, none('2027-01-05'))) && G.waitsForGp(on({ ...none('2026-12-27') }, tickAt('2026-12-27'))))
  check('a moment that cannot be read keeps the hold, both ways round', G.waitsForGp(on({ ...T1, health_symptoms_at: 'soon' }, none('2027-02-01'))) && G.waitsForGp(on({ ...T1 }, { ...none('2027-02-01'), health_symptoms_at: null })) && G.waitsForGp(on({ ...none('2027-02-01'), health_symptoms_at: null }, tickAt('2026-12-27'))))
  check('an unreadable answer is not cleared by an old "None", and is by one given over it', s(on({ health_symptoms: 'x' }, none('2027-01-01'))) === 'not_known' && s(on({ health_symptoms: 'x' }, none('2027-01-01'), row)) === 'clear')
  const morning = { ...tickAt('2027-01-04') }
  check('a kept clearance clears the tick it answers', s(on({ ...morning }, G.clearancePatch('2027-01-05', morning), morning)) === 'cleared')
  check('...and never a newer one, even the same day, nor other signs', G.waitsForGp(on({ ...T1 }, G.clearancePatch('2027-01-05', morning), morning)) && G.waitsForGp(on({ ...tickAt('2027-01-04', 15) }, G.clearancePatch('2027-01-05', morning), morning)) && G.waitsForGp(on({ ...morning, health_symptoms: ['chest_pain'] }, G.clearancePatch('2027-01-05', morning), morning)))
  store.clear(); S.keepHealthScreen('p1', tickAt('2027-01-01')); S.keepHealthScreen('p1', { current_training: 'none', current_training_at: AT('2027-01-02') })
  const both = S.healthScreenFrom({ id: 'p1' }, 'p1')
  check('a second answer kept beside the first loses neither', G.waitsForGp(both) && both.current_training === 'none')
  const real = (globalThis as any).localStorage; store.clear()
  ;(globalThis as any).localStorage = { ...real, setItem: () => { throw new Error('full') } }
  const wroteIt = S.keepHealthScreen('p9', tickAt('2027-01-01'))
  check('a phone that cannot keep it never says it did, and holds while the app is open', wroteIt === false && S.healthSaveSay('open_only') === G.GP_WORDS.notKept && !/kept/.test(S.healthSaveSay('open_only')!) && G.waitsForGp(S.healthScreenFrom({ id: 'p9' }, 'p9')))
  ;(globalThis as any).localStorage = real

  // The send, against a table that filters as it is asked, with another phone writing between the read and the write.
  const { setSupabaseClient } = await import('../src/lib/supabase')
  let table: any = {}, between: (() => void) | null = null, writes = 0, down = false
  setSupabaseClient({ from: () => {
    const q: any = { mode: 'read', f: [] as [string, any][], patch: null }
    const run = () => {
      if (down) return { data: null, error: { message: 'TypeError: Failed to fetch', name: 'TypeError' } }
      const hit = q.f.every(([c, v]: [string, any]) => (table[c] ?? null) === v)
      if (q.mode === 'update') { writes++; if (hit) table = { ...table, ...q.patch }; return { data: null, error: null } }
      const data = hit ? { ...table } : null; const b = between; between = null; b?.(); return { data, error: null }
    }
    const api: any = { select: () => api, update: (p: any) => { q.mode = 'update'; q.patch = p; return api }, eq: (c: string, v: any) => { q.f.push([c, v]); return api }, is: (c: string, v: any) => { q.f.push([c, v]); return api }, maybeSingle: async () => run(), then: (ok: any, no: any) => Promise.resolve(run()).then(ok, no) }
    return api
  } } as any)
  table = { id: 'p1', ...T1 }; store.clear(); S.keepHealthScreen('p1', none('2026-12-27'))
  let now2 = await S.sendPendingHealthScreen('p1')
  check('sent at start, an old "None" writes nothing over the tick, is dropped, and the tick is what stands here', writes === 0 && table.health_symptoms.join() === 'chest_pain' && G.waitsForGp(now2) && store.size === 0, [writes, table])
  table = { id: 'p1', ...none('2026-12-01') }; between = () => { table = { id: 'p1', ...T1 } }
  const raced = await S.saveHealthScreen('p1', none('2027-01-02'), none('2026-12-01'))
  check('a tick made on another phone between the read and the write is not written over', table.health_symptoms.join() === 'chest_pain' && G.waitsForGp(raced.now), [table, raced])
  table = { id: 'p1', ...none('2026-12-01') }; between = () => { table = { id: 'p1', ...none('2026-12-02') } }
  await S.saveHealthScreen('p1', tickAt('2027-01-02'), none('2026-12-01'))
  check('...and an older one that slips in between does not lose his: it is read again and sent again', table.health_symptoms.join() === 'dizzy' && store.size === 0, table)
  table = { id: 'p1', ...none('2026-12-01') }
  const ok1 = await S.saveHealthScreen('p1', tickAt('2027-01-02'), none('2026-12-01'))
  check('an ordinary answer is saved, with its moment', ok1.how === 'saved' && table.health_symptoms.join() === 'dizzy' && table.health_symptoms_at === AT('2027-01-02'), table)
  const okC = await S.saveHealthScreen('p1', G.clearancePatch('2027-01-03', table), { ...table })
  check('...and its clearance beside it', okC.how === 'saved' && table.gp_cleared_on === '2027-01-03' && table.health_symptoms.join() === 'dizzy' && s(okC.now) === 'cleared', table)
  table = { id: 'p1', ...T1 }; await S.saveHealthScreen('p1', none('2027-01-02'), { ...table })
  check('an answer given on a phone whose clock runs slow is still dated after the one it replaced', table.health_symptoms.length === 0 && Date.parse(table.health_symptoms_at) > Date.parse(T1.health_symptoms_at as string), [table, T1])
  const longWalk = walksOnly([{ week_number: 1, block_number: 1, days: [{ day: 'Monday', focus: 'Walk', is_scheduled: true, exercises: [], plannedActivity: { activity: 'Walk', duration: 60, targetRpe: 3, reason: '' } }] }] as any)[0].days[0]
  check('a walk already in his plan becomes the short walk of its block, marked as one he is on while he waits', longWalk.waiting_for_gp === true && longWalk.plannedActivity!.duration! < 60, longWalk)
  down = true; const off = await S.saveHealthScreen('p1', tickAt('2027-01-09'), { ...table }); await S.saveHealthScreen('p1', { current_training: 'none', current_training_at: AT('2027-01-10') }, { ...table }); down = false
  const roomy = (globalThis as any).localStorage
  ;(globalThis as any).localStorage = { ...roomy, setItem: () => { throw new Error('full') } }; down = true
  const lost = await S.saveHealthScreen('p7', tickAt('2027-01-09'), none('2027-01-01')); down = false; (globalThis as any).localStorage = roomy
  check('no signal and a full phone: it says it was not kept anywhere, and holds all the same', lost.how === 'open_only' && G.waitsForGp(S.healthScreenFrom({ id: 'p7' }, 'p7')), lost)
  await S.sendPendingHealthScreen('p1')
  check('with no signal it is kept, a second save beside it, and both go when the signal is back', off.how === 'kept' && table.health_symptoms_at === AT('2027-01-09') && table.gp_cleared_on === null && table.current_training === 'none' && store.size === 0, table)

  const { refusalTurn } = await import('../src/lib/refusal-turn')
  const asked = (kind: string, p: any) => refusalTurn({ kind, said: 'How long should my sessions be?', answer: null, refusal: 'How long would you like?', profile: p })
  check('asked how long, how often or which style, the app recommends no training of its own to somebody waiting', ['propose_session_length', 'propose_schedule_change', 'propose_style_change', 'propose_cardio_session'].every(k => asked(k, { ...base, ...T1 }) === 'How long would you like?' && asked(k, base) !== 'How long would you like?')
    && asked('propose_water_target', { ...base, ...T1 }) === asked('propose_water_target', base), asked('propose_water_target', { ...base, ...T1 }))

  console.log('8. Not training at the moment')
  const now0 = plan({ ...base, current_training: 'none' }), full = plan(base)
  const sets = (w: any) => w.days.reduce((n: number, d: any) => n + d.exercises.filter((e: any) => e.tier !== 'tier_0_primer').reduce((a: number, e: any) => a + e.sets, 0), 0)
  const b1 = (p: any[]) => p.filter(w => w.block_number === 1), b2 = (p: any[]) => p.filter(w => w.block_number === 2)
  const { beginnerWorkingSets } = await import('../src/lib/exercise-plan')
  const working = (w: any) => w.days.reduce((n: number, d: any) => n + beginnerWorkingSets(d), 0)
  const rows = (w: any) => w.days.flatMap((d: any) => d.exercises.filter((e: any) => e.tier !== 'tier_0_primer'))
  check('the first block holds about three quarters of the sets or fewer', b1(now0).filter(w => !w.is_deload).every((w, i) => sets(w) <= sets(b1(full)[i]) * 0.8), b1(now0).map((w, i) => [sets(w), sets(b1(full)[i])]))
  check('...two sets an exercise and three on the main lift, never one, in its loading weeks', b1(now0).filter(w => !w.is_deload).every(w => w.days.every((d: any) => { const r = d.exercises.filter((e: any) => e.tier !== 'tier_0_primer'); return r.every((e: any) => e.sets >= 2 && e.sets <= 3) && r.filter((e: any) => e.sets === 3).length <= 2 })))
  check('...the same exercises his level earns', JSON.stringify(b1(now0)[1].days.map((d: any) => d.exercises.length)) === JSON.stringify(b1(full)[1].days.map((d: any) => d.exercises.length)), [b1(now0)[1].days.map((d: any) => d.exercises.length), b1(full)[1].days.map((d: any) => d.exercises.length)])
  // THE STEPS, for people whose full plans differ most: the lighter week is about two thirds, and the next block climbs back by a
  // quarter a week at most, to exactly the plan he would have had.
  const others: [string, any][] = [['four days, intermediate', {}], ['four days, advanced', { training_experience: 'advanced' }], ['three days, a beginner of 62', { training_experience: 'beginner', age: 62, training_days: days(['Monday', 'Wednesday', 'Friday']) }], ['five days of combat, 60-90', { training_experience: 'advanced', training_style: 'combat', fitness_goal: 'conditioning', session_duration_preference: '60-90', training_days: days(['Monday', 'Tuesday', 'Thursday', 'Friday', 'Saturday']) }], ['six days', { training_days: days(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']) }], ['low recovery', { recovery_capacity: 'low' }], ['two short days', { session_duration_preference: '20-30', training_days: days(['Monday', 'Thursday']) }]]
  for (const [who, o] of others) {
    const n = plan({ ...base, ...o, current_training: 'none' }), f = plan({ ...base, ...o }), at = n.map(working), was = f.map(working)
    check(`${who}: the lower block's lighter week is about two thirds of its loading weeks`, Math.abs(at[3] - at[2] * 2 / 3) <= Math.max(2, at[2] * 0.03), at.slice(0, 4))
    check(`${who}: the next block climbs by a quarter a week at most, until it is full`, [4, 5, 6].every(i => at[i] <= Math.max(at[2], (i === 4 ? at[2] : at[i - 1])) * 1.25 || at[i] === was[i] && at[i] <= at[2] * 1.25 ** (i - 3)) && at[6] === was[6], [at.slice(2, 8), was.slice(4, 8)])
    check(`${who}: from the block after, it is the plan he would have had, set for set`, JSON.stringify(n.slice(8).map(w => rows(w).map((e: any) => [e.name, e.sets]))) === JSON.stringify(f.slice(8).map(w => rows(w).map((e: any) => [e.name, e.sets]))))
    check(`${who}: never more sets of anything than the full plan`, n.every((w, i) => rows(w).every((e: any, k: number) => e.sets <= rows(f[i])[k]?.sets)))
  }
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
  check('three times or more, and never asked, are the same plan, byte for byte', [null, 'three_plus'].every(c => JSON.stringify(plan({ ...base, current_training: c, health_symptoms: [] })) === JSON.stringify(full)))
  console.log('8b. Once or twice a week')
  const twice = plan({ ...base, current_training: 'one_two' })
  const mains = (w: any) => w.days.map((d: any) => Math.max(0, ...d.exercises.filter((e: any) => e.tier !== 'tier_0_primer').map((e: any) => e.sets)))
  check('four chosen days: weeks 1 and 2 hold accessories at two sets, the main lift whole', [0, 1].every(i => rows(twice[i]).filter((e: any) => e.sets > 2).length <= twice[i].days.filter((d: any) => d.exercises.length).length && JSON.stringify(mains(twice[i])) === JSON.stringify(mains(full[i])) && working(twice[i]) < working(full[i])), [working(twice[0]), working(full[0]), mains(twice[0]), mains(full[0])])
  check('...and it is full from week 3', twice.slice(2).every((w, i) => w.is_deload || JSON.stringify(rows(w).map((e: any) => [e.name, e.sets])) === JSON.stringify(rows(full[i + 2]).map((e: any) => [e.name, e.sets]))))
  const three = { ...base, training_days: days(['Monday', 'Wednesday', 'Friday']) }
  check('three chosen days or fewer: deliberately no change', JSON.stringify(plan({ ...three, current_training: 'one_two' })) === JSON.stringify(plan(three)))
  const re2 = await I.rebuildFromCurrentWeek({ ...base, current_training: 'none' }, [], full.map((w, i) => (i < 4 ? now0[i] : w)), 5, ctx({ calendar: { planCreatedAt: '2026-12-28T00:00:00.000Z', today: '2027-01-25', moves: [], closed: new Set(), logged: new Set() } }), { seedKey: 's' })
  check('a rebuild in the second block climbs back by the same steps', (re2.mesocycle ?? []).length === 16 && working(re2.mesocycle![4]) <= working(now0[2]) * 1.25 && working(re2.mesocycle![6]) > working(re2.mesocycle![4]), (re2.mesocycle ?? []).slice(0, 8).map(working))

  console.log('9. No road without the reader (source)')
  // EVERY FUNCTION THAT WRITES A SESSION, OPENS A LIVE ONE, STARTS A TIMER OR REPLACES A DAY, read off the code (gp-roads.ts). One
  // that does not ask the reader in its own body must be named here, with how it is held; anything new fails until it is.
  const { allRoads, roadsIn } = await import('./gp-roads')
  const ASKS = /waitsForGp|gpHoldSay|planStopsOn|prescribedStop|asHeld|gpHeld|planUnderGpHold|waitsForGpById/
  const DOOR = 'goes through a door that asks for itself', SHOWN = 'writes the stored plan, which every screen is handed as walks (planUnderGpHold)', RECORD = 'a record of what he did', RESOLVED = 'a mark on a day; what the day then shows comes from sessionForDate, which is walks from today on (test:gp-hold-roads 1)', HIS = 'a timer he sets up himself'
  const LIST: Record<string, string> = {
    'App.tsx#save': SHOWN,
    'App.tsx#handleOnboardingComplete': SHOWN,
    'App.tsx#persistLegacyExercisePlan': SHOWN,
    'App.tsx#handleRestartPlan': SHOWN,
    'App.tsx#handleCeilingsCorrected': SHOWN,
    'App.tsx#write': SHOWN,
    'App.tsx#undoDueDateRebuild': SHOWN,
    'components/ChatAssistant.tsx#startSuggestedTimer': DOOR,
    'components/ChatAssistant.tsx#startRequestedTimer': HIS,
    'components/Dashboard.tsx#Dashboard': DOOR,
    'components/RecordActivityCard.tsx#RecordActivityCard': DOOR,
    'components/ToolsTab.tsx#startLastRound': HIS,
    'components/exercise/OwnCircuitBlock.tsx#start': DOOR,
    'components/exercise/OwnPlanEditor.tsx#save': DOOR,
    'components/exercise/OwnWorkoutDay.tsx#begin': DOOR,
    'components/exercise/OwnWorkoutDay.tsx#takeOff': DOOR,
    'components/exercise/OwnWorkoutDay.tsx#reopen': DOOR,
    'components/exercise/OwnWorkoutDay.tsx#startCardio': DOOR,
    'components/exercise/OwnWorkoutDay.tsx#step': DOOR,
    'components/exercise/OwnWorkoutDay.tsx#take': DOOR,
    'components/exercise/OwnWorkoutSheet.tsx#update': DOOR,
    'components/exercise/PlannedRoundsStart.tsx#PlannedRoundsStart': DOOR,
    'components/exercise/PlannedRoundsStart.tsx#PlannedTimedStart': DOOR,
    'components/exercise/TodayPanel.tsx#kindConfirm': DOOR,
    'components/exercise/TodayPanel.tsx#start': DOOR,
    'components/exercise/WatchLink.tsx#WatchLink': DOOR,
    'components/timers/RoundCard.tsx#onPrimary': HIS,
    'components/timers/RoundCard.tsx#RoundCard': HIS,
    'components/timers/RoundField.tsx#onPrimary': HIS,
    'components/timers/RoundTimerSheet.tsx#start': HIS,
    'components/timers/TimersPanel.tsx#CountdownPanel': HIS,
    'hooks/useActiveSession.tsx#closeSynced': DOOR,
    'hooks/useActiveSession.tsx#patchRecord': DOOR,
    'hooks/useActiveSession.tsx#resolveStaleSession': DOOR,
    'hooks/useActiveSession.tsx#startSession': DOOR,
    'hooks/useActiveSession.tsx#startSessionAt': DOOR,
    'hooks/useTimers.tsx#persist': HIS,
    'hooks/useTimers.tsx#reset': HIS,
    'lib/block-consistency.ts#checkForConsistencyHold': SHOWN,
    'lib/block-review.ts#checkForBlockReview': SHOWN,
    'lib/calibration-anchor.ts#sweepCalibrationWeek': SHOWN,
    'lib/calibration-anchor.ts#sweepBlockRamp': SHOWN,
    'lib/calibration-anchor.ts#applyCalibrationAnchors': SHOWN,
    'lib/ceiling-reconcile.ts#reconcileToStatedCeilings': SHOWN,
    'lib/circuit-day.ts#closeWorkout': DOOR,
    'lib/circuit-day.ts#reopenWorkout': DOOR,
    'lib/daily-tracking.ts#markSessionCompleted': RECORD,
    'lib/daily-tracking.ts#setDeliberateRest': RESOLVED,
    'lib/daily-tracking.ts#setSessionMove': RESOLVED,
    // The mark on a day a session is moved onto; planDayChange refuses a day held for a GP before it is ever reached.
    'lib/daily-tracking.ts#setDayMark': RESOLVED,
    'lib/daily-tracking.ts#setMarkedMissed': RESOLVED,
    'lib/daily-tracking.ts#setSwappedForActivity': RESOLVED,
    'lib/health-heart.ts#syncHeartFromHealth': RECORD,
    'lib/health-heart.ts#fillHeartFromStrap': RECORD,
    'lib/kit-change.ts#recordKitStatement': SHOWN,
    'lib/load-suggestions.ts#confirmLoadSuggestion': SHOWN,
    'lib/mesocycle-persistence.ts#saveMesocycle': SHOWN,
    'lib/mesocycle-persistence.ts#saveScopedEdit': SHOWN,
    'lib/mesocycle-persistence.ts#saveMesocycleWeek': SHOWN,
    'lib/mesocycle-persistence.ts#saveWeekKeepingOffline': SHOWN,
    'lib/mesocycle-persistence.ts#sendKeptPlanWeeks': SHOWN,
    'lib/own-correct.ts#putSets': DOOR,
    'lib/own-workout-offer.ts#applyOwnWorkout': DOOR,
    'lib/own-workout-plans.ts#deleteOwnPlan': DOOR,
    'lib/own-workout-plans.ts#pushPlan': DOOR,
    'lib/own-workout.ts#tickOwnRecord': DOOR,
    'lib/own-workout.ts#releaseOwnSets': DOOR,
    'lib/pending-action-executor.ts#executeExerciseBan': SHOWN,
    'lib/pending-action-executor.ts#undoSessionEdit': SHOWN,
    'lib/pending-action-executor.ts#undoExerciseSwap': SHOWN,
    'lib/pending-action-executor.ts#undoWeekRangeChange': SHOWN,
    'lib/pending-action-executor.ts#executeLastingInjury': SHOWN,
    'lib/pending-action-executor.ts#saveEaseOffWeeks': SHOWN,
    'lib/pending-action-executor.ts#executeVolumeChange': SHOWN,
    'lib/pending-action-executor.ts#executeSessionShorten': SHOWN,
    'lib/pending-action-executor.ts#executeSessionRebuild': SHOWN,
    'lib/pending-action-executor.ts#executeSessionKindToday': DOOR,
    'lib/pending-action-executor.ts#undoSessionKindTodayWrite': SHOWN,
    'lib/pending-action-executor.ts#executeScheduleChange': SHOWN,
    'lib/pending-action-executor.ts#executeStyleChange': SHOWN,
    'lib/pending-action-executor.ts#executeGoalChange': SHOWN,
    'lib/pending-action-executor.ts#executeRunningGoal': SHOWN,
    'lib/pending-action-executor.ts#executeEnjoyedTraining': SHOWN,
    'lib/pending-action-executor.ts#executeCardioDays': SHOWN,
    'lib/pending-action-executor.ts#executeSessionLength': SHOWN,
    'lib/pending-action-executor.ts#executeConcurrentActivity': SHOWN,
    'lib/pending-action-executor.ts#executeSecondSportVolume': SHOWN,
    'lib/pending-action-executor.ts#reopenPastSession': RECORD,
    'lib/pending-action-executor.ts#setPastSet': RECORD,
    'lib/plan-adaptations-store.ts#recordEaseOffOrPutBack': SHOWN,
    'lib/plan-adaptations-store.ts#revertAdaptation': SHOWN,
    'lib/reforecast.ts#saveAllOrNothing': SHOWN,
    'lib/screen-ban.ts#undoWith': SHOWN,
    'lib/screen-ban.ts#banOnScreen': SHOWN,
    'lib/session-calories.ts#send': RECORD,
    'lib/session-delete.ts#restoreLoggedSession': DOOR,
    'lib/session-feel.ts#recordSessionFeel': RECORD,
    'lib/session-feel.ts#recordSessionEffort': RECORD,
    'lib/set-log-store.ts#resolveSessionRow': RECORD,
    'lib/set-log-store.ts#attempt': RECORD,
    'lib/set-log-store.ts#upsertSetRow': RECORD,
    'lib/set-log-store.ts#writeHistoricalSession': RECORD,
    'lib/watch-bridge.ts#applyWatchEvents': RECORD,
    'lib/watch-bridge.ts#logWatchCardio': RECORD,
    'lib/watch-late.ts#saveDay': DOOR,
    'lib/watch-late.ts#feltOn': RECORD,
    'lib/watch-late.ts#undoLateDay': RECORD,
    'lib/watch-timer-control.ts#applyWatchTimerCommand': DOOR,
    'lib/weight-basis-offer.ts#confirmWeightBasisOffer': SHOWN,
  }
  const roads = [...allRoads(), ...allRoads('supabase/functions')], keyOf = (r: { file: string; fn: string }) => `${r.file.replace(/^src\//, '')}#${r.fn}`
  const unheld = (rs: typeof roads) => rs.filter(r => !ASKS.test(r.body) && !(keyOf(r) in LIST)).map(r => `${keyOf(r)} [${r.via.join(', ')}]`)
  check(`all ${roads.length} of them ask the reader, or are named with how they are held`, roads.length > 90 && unheld(roads).length === 0, unheld(roads))
  check('...nothing named has gone', Object.keys(LIST).every(k => roads.some(r => keyOf(r) === k)), Object.keys(LIST).filter(k => !roads.some(r => keyOf(r) === k)))
  const dummy = `export function quickLegs(id: string) { saveOwnWorkout(id, legs) }\nexport const pressGo = () => timers.startRound(cfg, 'plan')\nexport async function putDay(p: string) { await supabase.from('mesocycle_weeks').upsert({ p }) }\n`
  check('a new one that does not ask is caught: a start, a round, a day written straight to the table', unheld(roadsIn('src/lib/new-thing.ts', dummy)).length === 3, unheld(roadsIn('src/lib/new-thing.ts', dummy)))
  check('...and passes once it asks, but not for a comment that says so', unheld(roadsIn('src/lib/new-thing.ts', `export function quickLegs(id: string) { if (waitsForGpById(id)) return; saveOwnWorkout(id, legs) }`)).length === 0 && unheld(roadsIn('src/lib/new-thing.ts', `export function quickLegs(id: string) { /* waitsForGpById */ saveOwnWorkout(id, legs) }`)).length === 1)
  const asksIn = (f: string, fn: RegExp) => { const c = readFileSync(f, 'utf8'); const i = c.search(fn); return i >= 0 && ASKS.test(c.slice(i, i + 700)) }
  check('the doors ask: a session, a round, its resume, a countdown, a live workout and its sheet', asksIn('src/hooks/useActiveSession.tsx', /const startSession = useCallback/) && asksIn('src/hooks/useTimers.tsx', /const startRound = useCallback/) && asksIn('src/hooks/useTimers.tsx', /const resumeRound = useCallback/) && asksIn('src/hooks/useTimers.tsx', /const startCountdown = useCallback/) && asksIn('src/lib/own-workout.ts', /export function saveOwnWorkout/) && /if \(waiting\) \{/.test(readFileSync('src/components/exercise/OwnWorkoutSheet.tsx', 'utf8')))
  const { prescribedStop, noteGpHold: note } = await import('../src/lib/gp-hold-now')
  const round = { rounds: 4, workSeconds: 180, restSeconds: 60 } as any
  const stopped = (id: string) => [prescribedStop(id, { ...round, prescribed: true }, null), prescribedStop(id, null, { activity: 'Easy jog' }), prescribedStop(id, round, null), prescribedStop(id, null, { activity: 'Walk' })].join()
  note({ id: 'rounds-held', ...T1 } as any); note({ id: 'rounds-free', health_symptoms: null } as any)
  check('a round or a countdown given to him does not run while he waits; his own round and a planned walk do', stopped('rounds-held') === 'true,true,false,false' && stopped('rounds-free') === 'false,false,false,false' && stopped('rounds-nobody-noted') === 'true,true,false,false', [stopped('rounds-held'), stopped('rounds-free')])
  const kinds = [...allRoads()].filter(r => r.via.includes('startRound')).map(r => r.body.match(/startRound\((?:[^()]|\([^()]*\))*\)/g) ?? []).flat()
  check('every round says who set it up, and only his own tools say "his"', kinds.length >= 8 && kinds.every(k => /['"](?:his|plan)['"]\s*\)$/.test(k)) && roads.filter(r => /startRound\([^;]*'his'|startRound\([^;]*"his"/.test(r.body) && r.via.includes('startRound')).every(r => /RoundCard|RoundTimerSheet|ToolsTab|startRequestedTimer|applyWatchTimerCommand|#ChatAssistant/.test(keyOf(r))), kinds)

  // WHAT HE TICKED STAYS OUT OF A TESTER'S LOG, PICTURE AND ISSUE. Which sheets are health sheets is read off what each one draws.
  const profileSrc = readFileSync('src/components/ProfileScreen.tsx', 'utf8')
  const bodies = profileSrc.slice(profileSrc.indexOf('const sheetBody = ')).split(/\n {6}case '/).slice(1).map(x => [x.slice(0, x.indexOf("'")), x.replace(/\{\/\*[\s\S]*?\*\/\}/g, '')] as const)
  const HEALTH = /SymptomsSection|TrainingNowSection|AllergiesEditor|InjuryPicker|HealthConditions?\w*|health_conditions:|saveHealthAnswers|injuries:/
  const healthy = bodies.filter(([, x]) => HEALTH.test(x)).map(([k]) => k), listed = /HEALTH_SHEETS = new Set<string>\(\[([^\]]*)\]/.exec(profileSrc)?.[1] ?? ''
  check('every sheet that draws a health answer is private', bodies.length > 20 && healthy.length >= 4 && healthy.every(k => listed.includes(`'${k}'`)), [healthy, listed])
  check('...its row on Profile too', healthy.every(k => new RegExp(`<SheetRow health [^\\n]*setSheet\\('${k}'\\)`).test(profileSrc)) && /data-no-log=\{HEALTH_SHEETS\.has\(sheet\)/.test(profileSrc))
  const cardSrc = readFileSync('src/components/GpHold.tsx', 'utf8')
  check('the hold card and setup\'s card are private from their outermost box', (cardSrc.match(/data-testid="gp-(?:not-known|hold|after)" data-tester-private data-no-log/g) ?? []).length === 3 && /data-slot-card="healthSymptoms" data-tester-private data-no-log/.test(readFileSync('src/components/onboarding/HealthScreenCard.tsx', 'utf8')))
  const { issueEventLine } = await import('../supabase/functions/_shared/report-issue')
  const labels = [...G.SYMPTOM_CARD_OPTIONS.slice(0, 3).map(o => o.label), ...G.CURRENT_TRAINING_OPTIONS.map(o => o.label), G.GP_WORDS.clearTap, `Health check ${G.SYMPTOM_OPTIONS[0].label}`]
  check('an old recorded tap on any of them is not named in an issue, and an ordinary one is', labels.every(l => !issueEventLine({ kind: 'tap', detail: { label: l } }).includes(l)) && issueEventLine({ kind: 'tap', detail: { label: 'Finish session' } }).includes('Finish session'), labels.map(l => issueEventLine({ kind: 'tap', detail: { label: l } })))
  check('a line on screen inside a private box is not logged', /a\.closest\('\[data-no-log\]'\)/.test(readFileSync('src/lib/tester-log.ts', 'utf8')))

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
  check('the chat holds a card when it is built, offered by the app, and applied', /offerWordsProblem\(result\.proposal\.kind, userSaid, \{ hedged: [^,]*, gpHold: gpPlanSay\(profile\)/.test(chat) && /if \(gpPlanSay\(profile\) && \(gpGated\(kind\)/.test(chat) && /!\(gpPlanSay\(profile\) && \(gpGated\(pending\.kind\)/.test(chat))
  check('no interval timer under a coach reply while he waits', /!waitsForGp\(profile\) \? parseTimerSuggestion/.test(chat))
  check('an applied circuit\'s Start in the chat is not drawn, and could not run if it were', /undoToken && !waitsForGp\(profile\) && \(\(\) => \{\s*const cc = /.test(chat) && /startRound\(circuitRoundConfig\(cc, intervalLeadIn\), 'plan'\)/.test(chat))
  const srv = code('supabase/functions/chat-gemini/index.ts')
  check('the coach\'s server holds the same cards and is told', /offerWordsProblem\(name, message, \{ hedged: isHedged\(message\), gpHold:/.test(srv) && /WAITING FOR THEIR GP/.test(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')))
  const setup = code('src/components/onboarding/ConversationalOnboarding.tsx')
  check('the health answers come only from taps on that card: not the setup coach, not a typed label, not a word said elsewhere', /CARD_ONLY_SLOTS\.includes\(key\)/.test(setup) && /CARD_ONLY_SLOTS\.includes\(pendingDef\.key\)/.test(setup) && /CARD_ONLY_SLOTS\.includes\(def\.key\) \|\|\s*!isSlotApplicable/.test(setup))
  check('the setup coach is told it was answered, never what he ticked', /def\.key === 'healthSymptoms' \? "answered on the app's card"/.test(setup) && /content: m\.forCoach \?\? m\.content/.test(setup) && /message: forCoach \?\? trimmed/.test(setup))
  check('his own workouts never go to the watch while he waits', /isPhoneApp\(\) && profileId && !ownHeld \? ownPlans/.test(code('src/components/exercise/TodayPanel.tsx')) && /!peekDay && !ownHeld/.test(code('src/components/exercise/TodayPanel.tsx')))
  // FROM SETUP'S ANSWERS TO THE DATABASE: the profile they make, and the row that is inserted.
  const { assembleProfile, initialSlotValues } = await import('../src/lib/onboarding-slots')
  const answered = (healthSymptoms: string[], currentTraining: string | null) => assembleProfile({ ...initialSlotValues(), displayName: 'Sam', age: '34', gender: 'male', heightCm: 180, weightKg: 82, fitnessGoal: 'hypertrophy', trainingExperience: 'intermediate',
    equipment: 'full_gym', trainingDays: ['Mon', 'Thu'], injuries: [], dietaryPreferences: [], trainingStyle: 'hybrid', sessionDuration: '45-60', recoveryCapacity: 'high', mealsPerDay: 3, healthSymptoms, currentTraining } as any)
  const ticked = answered(['chest_pain'], 'none')
  check('the profile setup makes holds the sign, its day and moment, and how often he trains', G.waitsForGp(ticked) && ticked.health_symptoms!.join() === 'chest_pain' && !!ticked.health_symptoms_on && !!ticked.health_symptoms_at && ticked.current_training === 'none' && G.gpHoldState(answered(['none'], null)) === 'clear' && G.gpHoldState(answered([], null)) === 'not_asked', ticked)
  check('...and the sign-up insert writes every one of them', S.HEALTH_SCREEN_COLUMNS.every(c => c === 'gp_cleared_on' ? /\n\s+gp_cleared_on: null,/.test(app) : new RegExp(`\\n\\s+${c}: enrichedProfile\\.${c} \\?\\? null,`).test(app)))
  const sql = readFileSync('supabase/migrations/20261227120000_setup_health_screen.sql', 'utf8')
  check('the migration only adds, and names every column the app writes', S.HEALTH_SCREEN_COLUMNS.every(c => new RegExp(`add column if not exists ${c} `).test(sql)) && !/drop|delete|truncate|alter column/i.test(sql.replace(/--.*$/gm, '')))
}
main().catch(e => { failures++; console.log('  FAIL: the gate threw', e) }).finally(() => { console.log(`\n${ran} checks ran, ${failures} failed`); process.exit(failures > 0 ? 1 : 0) })
