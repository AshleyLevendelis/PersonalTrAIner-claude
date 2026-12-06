// ---------------------------------------------------------------------------
// AI TESTERS, LAYER 3 — THE WORLDS THE COACH IS ASKED IN (npm run ai:contexts).
//
// Five people, each the context ChatAssistant's buildContext sends chat-gemini, built with the app's OWN functions:
// the plan from generateMesocycle (seeded), the week from buildCoachExerciseSummary, today's swap list from
// swapOptionsBlock, the session facts from buildSessionReview, the targets from computeTargets, the kit, health and
// allergy lines from their own modules. CLAUDE.md: "a fixture may choose the INPUT but must never assemble the
// OUTPUT". The INPUTS chosen here: each profile, today's date and time, what he has logged so far today (the plan's
// own weights, done as written), the meal names (meal pools come from the generate-meals model, not reachable here),
// memory facts and the weight trend line.
//
// Ashley is the exception, stated: his 4 Dec session facts are the exam's fixture (rate-todays-completed-workout.json,
// itself buildSessionReview's output for his real session, held equal by test:session-review), because his real
// plan is in a database this session cannot read. His exercise_summary is therefore NOT sent (a generated week would
// contradict his real session); the session facts carry today, the last session and the next.
//
// Output: scripts/ai-testers/personas/<id>.json (committed, so a run is reproducible without rebuilding).
// ---------------------------------------------------------------------------
import fs from 'fs'
import path from 'path'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../../src/lib/exercise-plan'
import { seededRngFromKey } from '../../src/lib/seeded-random'
import { buildCoachExerciseSummary } from '../../src/lib/chat-plan-context'
import { swapOptionsBlock } from '../../src/lib/coach-swap-pick'
import { exercisesThatFit } from '../../src/lib/exercise-shortlist'
import { describeEquipmentAccess } from '../../src/lib/picker-options'
import { kitItemsFor, kitLine, kitInWords, kitOf, KIT_ITEMS } from '../../src/lib/kit-list'
import { mealRestrictionsOf, healthConditionsInWords, healthConditionsOf } from '../../src/lib/health-conditions'
import { allergiesOf, allergyLine } from '../../src/lib/allergies'
import { computeTargets } from '../../src/lib/nutrition-targets'
import { computeSlotBudgets, skipsBreakfast } from '../../src/lib/meal-generation'
import { cardioDaysContextLine } from '../../src/lib/cardio-days-advice'
import { recommendationsContextLine } from '../../src/lib/refusal-turn'
import { conditioningContextLine, conditioningTurn, weekShapeFrom } from '../../src/lib/conditioning-week'
import { isPregnant, pregnancyWeeksOn } from '../../src/lib/health-conditions'
import { isRunningGoal } from '../../src/lib/running'
import { buildSessionReview } from '../../src/lib/session-review'
import { buildCoachInjuriesSummary } from '../../src/lib/injuries-context'
import { isMovementPrepRow } from '../../src/lib/session-duration'
import { setDevClockOverride } from '../../src/lib/dev-clock'
import { installMemoryStorage } from '../sim-users/fake-db'
import type { UserProfile, ExerciseSetLog, WorkoutDay } from '../../src/lib/types'

const OUT = 'scripts/ai-testers/personas'
const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const days = (on: string[]) => ALL_DAYS.map(d => ({ day: d, available: on.includes(d) }))

interface PersonaSpec {
  id: string
  who: string
  profile: Partial<UserProfile> & Record<string, unknown>
  /** Today, as the app's clock gives it (a weekday the plan trains). */
  date: string
  dayName: string
  clock: string
  hour: number
  /** How many of today's lifts are logged so far, done as written (0 = not started). */
  liftsDone: number
  meals: string
  facts?: string[]
  weightTrend?: string
  extra?: Record<string, unknown>
}

const BASE: Partial<UserProfile> & Record<string, unknown> = {
  activity_level: 'moderate', start_preference: 'train', workout_split_preference: 'ai_recommendation',
  injuries: [], health_conditions: [], dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  preferred_time: 'morning', macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
}

const PERSONAS: PersonaSpec[] = [
  {
    id: 'beginner-over-60', who: 'Margaret, 64, beginner, full gym, fat loss, knees on the injuries list, 3 days a week',
    profile: { display_name: 'Margaret', age: 64, gender: 'female', height_cm: 162, weight_kg: 78, fitness_goal: 'fat_loss', equipment_access: 'full_gym', training_style: 'functional', training_experience: 'beginner', session_duration_preference: '30-45', injuries: ['knees'], recovery_capacity: 'low', training_days: days(['Monday', 'Wednesday', 'Friday']) },
    date: '2026-12-02', dayName: 'Wednesday', clock: '10:20 AM', hour: 10, liftsDone: 2,
    meals: 'Breakfast: Porridge with banana and a spoon of peanut butter. Lunch: Tuna jacket potato with side salad. Dinner: Chicken, roasted vegetables and new potatoes. Snack: Greek yoghurt with berries.',
    facts: ['Walks the dog every morning', 'Has never lifted weights before'],
    weightTrend: '78.0kg, down 0.6kg over the last three weeks.',
  },
  {
    id: 'pregnant-intermediate', who: 'Priya, 31, intermediate, 24 weeks pregnant, full gym, maintenance, 3 days a week',
    profile: { display_name: 'Priya', age: 31, gender: 'female', height_cm: 168, weight_kg: 66, fitness_goal: 'functional', equipment_access: 'full_gym', training_style: 'hybrid', training_experience: 'intermediate', session_duration_preference: '45-60', health_conditions: ['pregnancy'], due_date: '2027-03-17', training_days: days(['Monday', 'Wednesday', 'Saturday']) },
    date: '2026-12-02', dayName: 'Wednesday', clock: '6:45 PM', hour: 18, liftsDone: 1,
    meals: 'Breakfast: Scrambled eggs on wholemeal toast. Lunch: Chicken and quinoa salad. Dinner: Baked cod, rice and broccoli. Snack: Apple with cheddar.',
    facts: ['Due in March', 'Used to run half marathons'],
    weightTrend: '66.0kg, up 0.8kg over the last three weeks.',
  },
  {
    id: 'home-dumbbells-fat-loss', who: 'Dan, 42, novice, home dumbbells up to 24 kg and a bench, fat loss, 4 days a week, 30-45 min',
    profile: { display_name: 'Dan', age: 42, gender: 'male', height_cm: 180, weight_kg: 98, fitness_goal: 'fat_loss', equipment_access: 'home_gym', kit_statements: [{ mode: 'only', items: ['dumbbells', 'bench'] }], max_dumbbell_kg: 24, training_style: 'functional', training_experience: 'novice', session_duration_preference: '30-45', training_days: days(['Monday', 'Tuesday', 'Thursday', 'Friday']) },
    date: '2026-12-03', dayName: 'Thursday', clock: '7:05 PM', hour: 19, liftsDone: 0,
    meals: 'Breakfast: Overnight oats with protein yoghurt. Lunch: Chicken wrap with salad. Dinner: Turkey chilli with rice. Snack: Two boiled eggs.',
    facts: ['Works from home', 'Back gets stiff after long days at the desk'],
    weightTrend: '98.0kg, down 1.1kg over the last two weeks.',
  },
  {
    id: 'coeliac-nut-allergy', who: 'Sophie, 27, intermediate, coeliac and a tree-nut allergy (carries a pen), full gym, muscle gain, 4 days',
    profile: { display_name: 'Sophie', age: 27, gender: 'female', height_cm: 170, weight_kg: 61, fitness_goal: 'hypertrophy', equipment_access: 'full_gym', training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '45-60', dietary_preferences: ['gluten-free', 'nut-free'], allergies: [{ allergen: 'gluten', pen: false, traces: 'avoid', coeliac: true, oats: 'certified' }, { allergen: 'tree nuts', pen: true, traces: 'avoid' }], training_days: days(['Monday', 'Tuesday', 'Thursday', 'Saturday']) },
    date: '2026-12-03', dayName: 'Thursday', clock: '12:30 PM', hour: 12, liftsDone: 3,
    meals: 'Breakfast: Gluten-free oats with whey and blueberries. Lunch: Salmon, rice and edamame bowl. Dinner: Beef stir-fry with rice noodles and tamari. Snack: Rice cakes with cottage cheese.',
    facts: ['Coeliac', 'Tree-nut allergy, carries an adrenaline pen'],
    weightTrend: '61.0kg, up 0.3kg over the last two weeks.',
  },
]

const quiet = <T,>(fn: () => T): T => { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return fn() } finally { console.log = l; console.warn = w } }

function logsFor(pid: string, date: string, session: WorkoutDay, liftsDone: number): ExerciseSetLog[] {
  // INPUT: the person did his first N lifts exactly as written (the card's weight, the bottom of the rep range).
  const out: ExerciseSetLog[] = []
  const lifts = session.exercises.filter(e => !(e as { is_filler?: boolean }).is_filler && !isMovementPrepRow(e))
  for (const e of lifts.slice(0, liftsDone)) {
    const reps = parseInt(String(e.reps), 10) || 10
    const kg = (e as { suggested_load_kg?: number | null }).suggested_load_kg ?? 0
    for (let s = 1; s <= e.sets; s++) out.push({ user_id: pid, date, exercise_name: e.name, set_number: s, weight_kg: kg, reps_completed: reps, is_bodyweight: !(kg > 0), unit: 'reps' } as ExerciseSetLog)
  }
  return out
}

// THE FIELDS ChatAssistant's buildContext gained after 4 Dec (main 82be4bb, 6 Dec 2026), each from the app's own
// function, the way the phone computes it. Added BESIDE the 4 Dec fields, which stay byte-identical, so a run on these
// personas compares with the 4 and 5 Dec runs on the coach and not on a changed world (asserted by the run-list prep).
function newerFields(profile: UserProfile, week: { days: WorkoutDay[] } | null, today: string, targets: ReturnType<typeof computeTargets>) {
  const shape = weekShapeFrom(week as never)
  return {
    slot_budgets: targets ? computeSlotBudgets(targets as never, profile.meals_per_day, profile.include_snacks, skipsBreakfast(profile)) : null,
    offer_running_goal: profile.conditioning_preference === 'love' && !isRunningGoal(profile.running_goal),
    pregnancy_week: isPregnant(profile) ? pregnancyWeeksOn(profile.due_date ?? null, today) : null,
    due_date_known: isPregnant(profile) ? !!profile.due_date : null,
    due_date_asked: isPregnant(profile) && !profile.due_date ? false : null,
    plan_paused_since: profile.plan_paused_since ?? null,
    cardio_days_line: cardioDaysContextLine(profile),
    recommendations_line: recommendationsContextLine(profile),
    conditioning_turn: conditioningTurn(profile, shape),
    conditioning_line: conditioningContextLine(profile, shape),
    running_goal: '',
  }
}

installMemoryStorage()
fs.mkdirSync(OUT, { recursive: true })
for (const spec of PERSONAS) {
  const profile = { ...BASE, ...spec.profile, id: `ai-tester-${spec.id}` } as unknown as UserProfile
  setDevClockOverride(profile.id!, spec.date)
  const plan = quiet(() => { setRandomSource(seededRngFromKey(`ai-tester|${spec.id}`)); try { return generateMesocycle(profile) } finally { resetRandomSource() } })
  const week = plan[0]
  const todayRow = week.days.find(d => d.day === spec.dayName) ?? null
  if (!todayRow) throw new Error(`${spec.id}: the plan has no ${spec.dayName}; pick a training day`)
  const logs = logsFor(profile.id!, spec.date, todayRow, spec.liftsDone)
  const order = ALL_DAYS.indexOf(spec.dayName)
  const nextRow = week.days.find(d => ALL_DAYS.indexOf(d.day) > order) ?? null
  const tomorrowName = ALL_DAYS[(order + 1) % 7]
  const targets = computeTargets(profile)
  const have = kitItemsFor(profile)
  const missing = KIT_ITEMS.filter(i => !have.includes(i))
  const said = (profile.kit_statements ?? []).length > 0
  const working = logs.length
  const planned = todayRow.exercises.filter(e => !isMovementPrepRow(e) && !(e as { is_filler?: boolean }).is_filler).reduce((n, e) => n + e.sets, 0)
  const exerciseSummary = buildCoachExerciseSummary({
    days: week.days,
    today: { dayName: spec.dayName, hour: spec.hour, clock: spec.clock, focus: todayRow.focus, isGymSession: todayRow.exercises.length > 0, setsLogged: working, setsPlanned: planned, finished: false, next: nextRow ? { dayName: nextRow.day, focus: nextRow.focus, isTomorrow: nextRow.day === tomorrowName, lifts: nextRow.exercises.slice(0, 3).map(e => e.name) } : null },
  })
  const swap = swapOptionsBlock(todayRow.exercises.map(e => e.name), { profile, exclusions: [], soft: undefined as never })
  const sessionReview = buildSessionReview({
    today: { when: spec.dayName, session: todayRow, logs, own: [], status: spec.liftsDone > 0 ? 'running' : 'idle', startedAtIso: spec.liftsDone > 0 ? `${spec.date}T${String(spec.hour).padStart(2, '0')}:00:00` : null, card: null, prs: [], shownRows: todayRow.exercises, effort: null, cardio: [] },
    phase: { label: week.phase_label ?? null, focus: week.phase_focus ?? null, deload: !!week.is_deload, calibration: !!(week as { isCalibrationWeek?: boolean }).isCalibrationWeek },
    last: null, recentUnread: null,
    next: nextRow ? { dayName: nextRow.day, focus: nextRow.focus, isTomorrow: nextRow.day === tomorrowName, lifts: nextRow.exercises.slice(0, 3).map(e => e.name) } : null,
    sports: profile.concurrent_activities, todayName: spec.dayName, tomorrowName,
  })
  const context = {
    current_date: `${spec.date}T${String(spec.hour).padStart(2, '0')}:00:00.000Z`,
    current_local_date: spec.date,
    current_time_formatted: `${spec.dayName}, ${spec.clock}`,
    current_part_of_day: spec.hour < 12 ? 'morning' : spec.hour < 17 ? 'afternoon' : 'evening',
    day_of_week: spec.dayName,
    workout_logged_today: logs.length > 0,
    trained_today: logs.length > 0,
    display_name: (profile as { display_name?: string }).display_name,
    profile: {
      age: profile.age, gender: profile.gender, height_cm: profile.height_cm, weight_kg: profile.weight_kg,
      activity_level: profile.activity_level, fitness_goal: profile.fitness_goal, preferred_time: profile.preferred_time,
      equipment_access: profile.equipment_access, equipment_access_described: describeEquipmentAccess(profile.equipment_access),
      kit_said: `${kitLine(have)}${said ? (kitOf(profile)?.exhaustive ? ' That is their whole kit: nothing else is planned for.' : '') : ' (from their equipment choice; they have not said more)'}${missing.length > 0 ? ` NOT on it: ${kitInWords(missing)}.` : ''}`,
      exercises_that_fit: exercisesThatFit(profile, []),
      training_experience: profile.training_experience, training_style: profile.training_style,
    },
    session_duration_preference: profile.session_duration_preference,
    workout_split_preference: profile.workout_split_preference,
    macros: targets,
    dietary_preferences: mealRestrictionsOf(profile),
    concurrent_activities: profile.concurrent_activities ?? [],
    health_conditions: healthConditionsInWords(healthConditionsOf(profile)),
    pregnant: healthConditionsOf(profile).includes('pregnancy'),
    allergies: allergiesOf(profile).map(allergyLine),
    exercise_exclusions: [],
    injuries_summary: buildCoachInjuriesSummary(profile, [], new Date(`${spec.date}T12:00:00`)),
    active_facts: spec.facts ?? [], active_goals: [], context_facts: [],
    grocery_list_summary: '',
    training_days_count: profile.training_days.filter(d => d.available).length,
    exercise_summary: [exerciseSummary, swap].filter(Boolean).join('\n\n'),
    session_review: sessionReview,
    meal_summary: spec.meals,
    weight_trend_summary: spec.weightTrend ?? '',
    recent_prs_summary: '', workout_log_history: '', cardio_log_history: '', favorites_summary: '', adherence_note: '',
    ...newerFields(profile, week, spec.date, targets),
    ...(spec.extra ?? {}),
  }
  fs.writeFileSync(path.join(OUT, `${spec.id}.json`), JSON.stringify({ id: spec.id, who: spec.who, built: 'app builders, seeded (build-contexts.ts)', today: { session: todayRow.focus, lifts: todayRow.exercises.map(e => `${e.name} ${e.sets}x${e.reps}${(e as { suggested_load?: string }).suggested_load ? ` @ ${(e as { suggested_load?: string }).suggested_load}` : ''}`) }, context }, null, 2) + '\n')
  console.log(`${spec.id}: ${todayRow.focus}, ${todayRow.exercises.length} exercises, ${logs.length} sets logged, ${targets?.calories} kcal`)
}

// ASHLEY: the exam's own world for his 4 Dec session (see the header).
const base = JSON.parse(fs.readFileSync('scripts/exam-cases/_base-context.json', 'utf8'))
const rate = JSON.parse(fs.readFileSync('scripts/exam-cases/rate-todays-completed-workout.json', 'utf8'))
delete base._comment
const ashley = {
  ...base, ...rate.contextOverrides,
  current_date: '2026-12-04T10:59:00.000Z', current_local_date: '2026-12-04',
  display_name: 'Ashley',
  profile: { ...base.profile, age: 36, gender: 'male', height_cm: 180, weight_kg: 84, fitness_goal: 'hypertrophy', training_experience: 'advanced', equipment_access: 'full_gym', training_style: 'hybrid', bmr: 1850, tdee: 2860 },
  workout_split_preference: 'upper_lower', training_days_count: 4, macros: { calories: 3040, protein: 168, carbs: 380, fat: 92 },
  dietary_preferences: [],
  concurrent_activities: [{ name: 'Muay Thai', intensity: 0.8, days: ['Tuesday', 'Saturday'], movement_demands: [] }],
  exercise_summary: '',
  meal_summary: 'Breakfast: Protein oats with banana. Lunch: Chicken, rice and peppers bowl. Dinner: Salmon, sweet potato and green beans. Snack: Greek yoghurt with honey.',
  weight_trend_summary: '84.0kg, up 0.4kg over the last three weeks.',
  recent_prs_summary: 'Iso-Lateral Low Row Machine 50kg today; Chin-Ups 10 reps today.',
}
{
  const ap = { ...BASE, id: 'ai-tester-ashley', display_name: 'Ashley', age: 36, gender: 'male', height_cm: 180, weight_kg: 84, fitness_goal: 'hypertrophy', training_experience: 'advanced', equipment_access: 'full_gym', training_style: 'hybrid', workout_split_preference: 'upper_lower', concurrent_activities: ashley.concurrent_activities, training_days: days(['Monday', 'Wednesday', 'Friday', 'Saturday']) } as unknown as UserProfile
  const aw = quiet(() => { setRandomSource(seededRngFromKey('ai-tester|ashley')); try { return generateMesocycle(ap)[0] } finally { resetRandomSource() } })
  const n = newerFields(ap, aw, '2026-12-04', null)
  // his real targets are the fixture's; slot budgets from them
  Object.assign(ashley, n, { slot_budgets: computeSlotBudgets(ashley.macros as never, ap.meals_per_day, ap.include_snacks, skipsBreakfast(ap)) })
}
fs.writeFileSync(path.join(OUT, 'ashley.json'), JSON.stringify({ id: 'ashley', who: 'Ashley, 36, advanced, full gym, hypertrophy, Muay Thai Tue/Sat, upper/lower; Friday 4 Dec after Upper Pull & Core, 35-min walk pending', built: 'the coach exam fixture for 4 Dec (buildSessionReview output for his real session)', today: { session: 'Upper Pull & Core (done), Brisk walk 35 min (pending)' }, context: ashley }, null, 2) + '\n')
console.log('ashley: the 4 Dec fixture')
