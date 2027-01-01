/**
 * test:safety-fix — HIS RULING OF 21 DEC 2026, "Apply safety fixes silently" (over offer-only and over always-apply).
 *
 * A plan-engine version marked as a SAFETY FIX is applied to the plan ahead on its own and he is told after, with Undo
 * ("Your first-session weights were made lighter to keep you safe.", HIS wording, 21 Dec 2026). Every other version stays an offer.
 * THE LEAD'S DECISION THE SAME DAY: a silent fix changes the PRESCRIPTION only. It takes a trial of the "Update my plan"
 * road and carries onto his plan the weight of each slot whose exercise is the same in both, in the weeks the fix lives
 * in, never heavier; every exercise, its order and every warm-up drill stay as they are. 6 (Builder D1: the testing
 * week's lighter first-session weights) is the first, read on a REAL plan built by the engine before D1
 * (scripts/fixtures/safety-fix-pre-d1-plan.json: his answers, 86 kg Advanced, Deadlifts 152.5 kg in the testing week).
 *
 *   1  which versions are safety fixes, where each lives, and when one is pending
 *   2  applied on its own to his kind of plan: the untrained testing-week days at today's prices, nothing else moved
 *   3  nothing applied when it cannot be done safely: paused, a failed read, a failed save
 *   4  Undo puts the plan back, and a fix he undid is never applied again on its own (the offer stays)
 *   5  nothing to carry: nothing written, nothing said, not tried again (and no rebuild once the testing week is behind)
 *   6  the carry itself: same exercise only, never heavier, never his own weight, nothing added or removed
 *   7  the full update keeps one of each exercise on a day (the duplicate found tracing it, keep-his-lifts.ts)
 *   8  the wiring: App applies it once the server's plan is in; the line says it with Undo
 *   9  version 9 (26 Dec 2026): the hack squat, belt squat, good morning and weight belt nobody lifted, every week ahead, block by
 *      block, with version 6 or without it. ITS SENTENCE IS PROPOSED, NOT YET HIS
 * Every check runs every time; one exit.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { buildDayGuard, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { makePlanUpdateController, carryPrescription, carryRepriced, repricedLine } from '../src/lib/plan-update'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { getEquipmentFloorKg, prescribeAddedLoad, prescribeLoad } from '../src/lib/load-prescription'
import { phaseOfLabel } from '../src/lib/periodization'
import { noteTrainingHistory, provenKgFrom } from '../src/lib/training-base'
import {
  PLAN_ENGINE_VERSION, SAFETY_FIX_VERSIONS, SAFETY_FIX_REACH, pendingSafetyFix, stampEngineVersion, makeLazyPlanUpdateController,
  planIsOlder, type PlanUpdateMemory,
  rememberSafetyUndone, safetyFixSettled,
} from '../src/lib/plan-version'
import type { Exercise, MesocycleWeek, UserProfile } from '../src/lib/types'

const ROOT = join(import.meta.dirname, '..')
let ran = 0, failures = 0
function check(label: string, ok: boolean, extra?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.log(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const quiet = console.log, loud = console.warn, err = console.error
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; console.error = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud; console.error = err } }
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const mem = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, String(v)) }, removeItem: (k: string) => { mem.delete(k) },
}

const days = (names: string[]) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: names.includes(day) }))
// HIS SETUP OF 21 DEC 2026 (Builder D1's report): an 86 kg man who ticked Advanced, with a testing week.
const ashley = { id: 'p-safety', age: 37, gender: 'male', height_cm: 178, weight_kg: 86, activity_level: 'light', preferred_time: 'evening', bmr: 1850, tdee: 2500, workout_split_preference: 'ai_recommendation', weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'love', created_at: '2026-12-21T08:00:00.000Z', equipment_access: 'full_gym', injuries: [], session_duration_preference: '30-45', fitness_goal: 'fat_loss', training_experience: 'advanced', training_style: 'functional', training_days: days(['Monday', 'Tuesday', 'Thursday', 'Friday']) } as unknown as UserProfile
// The plan began Monday 21 Dec 2026 (week 1, the testing week); today is Tuesday 22 Dec; Monday is trained.
const CREATED = new Date(2026, 11, 21, 0, 0, 0).toISOString()
const TODAY = '2026-12-22'
const ahead = { liveWeek: 1, planCreatedAt: CREATED, today: TODAY }
const loads = (w: MesocycleWeek | undefined, day: string) => (w?.days.find(d => d.day === day)?.exercises ?? []).filter(e => e.suggested_load_kg != null).map(e => `${e.name}=${e.suggested_load_kg}`).join(',')
const heaviest = (w: MesocycleWeek | undefined, day: string) => Math.max(0, ...(w?.days.find(d => d.day === day)?.exercises ?? []).map(e => e.suggested_load_kg ?? 0))

async function main() {
  setRandomSource(seededRngFromKey('safety-fix:today'))
  const current: MesocycleWeek[] = stampEngineVersion(await silently(() => generateMesocycle(ashley, generateExercisePlan(ashley, []).plan)), { liveWeek: 1 })
  resetRandomSource()
  // THE OLDER PLAN (version 5): HIS ANSWERS through the engine as it was before D1 (generated at e293631~1, same seed,
  // every day stamped 5). Its testing week asks for Deadlifts 152.5 kg (his live report: an implied max of 2.5x body weight).
  const old: MesocycleWeek[] = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/safety-fix-pre-d1-plan.json'), 'utf8'))
  const cal = (): PlanCalendar => ({ planCreatedAt: CREATED, today: TODAY, moves: [] })
  let readFails = false, saveFails = false
  const ctxOf = (plan: MesocycleWeek[]): PlanEditContext & { readFailed?: boolean } => ({
    isProtected: buildDayGuard(plan, { ...cal(), loggedDates: ['2026-12-21'], closedDates: [] }),
    constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal(), constrainedUntil: null, readFailed: readFails,
  })
  let memory: PlanUpdateMemory = { landing: null }
  let live = old
  let saves: MesocycleWeek[][] = []
  let shown = 0
  let paused = false
  const liveOf = (plan: MesocycleWeek[]) => ({
    profile: ashley, mesocycle: plan, planCreatedAt: CREATED, exclusions: [] as string[], liveWeek: 1, today: TODAY, paused,
    loadContext: async () => ctxOf(plan),
    save: async (weeks: MesocycleWeek[]) => { if (saveFails) throw new Error('offline'); saves.push(weeks) },
    show: (weeks: MesocycleWeek[]) => { live = weeks; shown++ },
    memory, now: () => 1_000_000,
  })
  const reset = () => { memory = { landing: null }; live = old; saves = []; shown = 0; paused = false; readFails = false; saveFails = false; mem.clear() }

  console.log('\n1. Which versions are safety fixes, and when one is pending')
  check('versions 6 (the testing week\'s first-session weights) and 9 (26 Dec, four kinds of weight) are safety fixes, 7, 8, 10 (27 Dec, each muscle\'s week) and 11 (28 Dec, the paired mark) are offers; every marked version exists',
    PLAN_ENGINE_VERSION === 11 && SAFETY_FIX_VERSIONS.join() === '6,9' && SAFETY_FIX_VERSIONS.every(v => v >= 1 && v <= PLAN_ENGINE_VERSION && !!SAFETY_FIX_REACH[v]), SAFETY_FIX_VERSIONS)
  check('a plan ahead below a safety version has it pending; one at today\'s version has none',
    pendingSafetyFix(old, ahead) === 9 && pendingSafetyFix(current, ahead) === null, [pendingSafetyFix(old, ahead), pendingSafetyFix(current, ahead)])
  check('ANOTHER VERSION STAYS AN OFFER: with no safety version above the plan\'s, nothing is pending (the offer is unchanged)',
    pendingSafetyFix(old, ahead, undefined, [4, 5]) === null && pendingSafetyFix(old, ahead, undefined, []) === null && pendingSafetyFix(old, ahead, undefined, [5, 6]) === 6)
  const behind = old.map(w => ({ ...w, days: w.days.map(d => ({ ...d, engine_version: w.week_number === 1 && d.day === 'Monday' ? 5 : PLAN_ENGINE_VERSION })) }))
  check('days behind him never make a fix pending; a day the update may not change does not either',
    pendingSafetyFix(behind, ahead) === null && pendingSafetyFix(old, ahead, () => false) === null)
  check('the lazy controller (App\'s) says a fix is pending in the testing week, where the OFFER is held back',
    makeLazyPlanUpdateController(liveOf(old)).safetyFix === 9 && !makeLazyPlanUpdateController(liveOf(old)).outdated && makeLazyPlanUpdateController(liveOf(current)).safetyFix === null)
  const week2 = { ...liveOf(old), liveWeek: 2, today: '2026-12-29' }
  check('past the testing week a pending fix is applied, never offered as well (the offer line waits for a version that is not a fix)',
    makeLazyPlanUpdateController(week2).safetyFix === 9 && !makeLazyPlanUpdateController(week2).outdated && !makePlanUpdateController(week2).outdated)

  check('EVERY SAFETY VERSION SAYS WHERE IT LIVES AND WHAT IT CARRIES; 6 is the testing week alone, weight alone',
    SAFETY_FIX_VERSIONS.every(v => !!SAFETY_FIX_REACH[v]) && SAFETY_FIX_REACH[6]?.weeks === 'testing_week' && SAFETY_FIX_REACH[6]?.setsAndReps === false, SAFETY_FIX_REACH)

  const W = (plan: MesocycleWeek[] | undefined, n: number) => plan?.find(w => w.week_number === n)
  const dayOf = (plan: MesocycleWeek[] | undefined, n: number, day: string) => W(plan, n)?.days.find(d => d.day === day)
  const kg = (plan: MesocycleWeek[] | undefined, n: number, day: string, name: string) => dayOf(plan, n, day)?.exercises.find(e => e.name === name)?.suggested_load_kg
  const WEIGHT_KEYS = ['suggested_load_kg', 'suggested_load', 'per_set_load', 'suggested_added_load_kg', 'suggested_assistance_kg']
  const strip = (e: Exercise) => { const r: Record<string, unknown> = { ...e }; for (const k of WEIGHT_KEYS) delete r[k]; return JSON.stringify(r) }

  console.log('\n2. Applied on its own to his kind of plan (built before D1), in the testing week')
  reset()
  const out = await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  const after = saves[0]
  check('it applies with no tap: one save, shown, and the line says so', out?.ok === true && saves.length === 1 && shown === 1 && out.text === SAFETY_FIX_REACH[6].line, { out, saves: saves.length, shown })
  check('the line NAMES THE FIX, his wording word for word ("Name the fix", 21 Dec 2026)', out?.text === 'Your first-session weights were made lighter to keep you safe.', out?.text)
  check('THE FIX REACHES HIM: Thursday\'s deadlift 152.5 to 102.5 kg, Friday\'s squat 122.5 to 77.5, Tuesday\'s bench 90 to 52.5 (D1\'s numbers)',
    kg(old, 1, 'Thursday', 'Deadlifts') === 152.5 && kg(after, 1, 'Thursday', 'Deadlifts') === 102.5 && kg(old, 1, 'Friday', 'Barbell Squats') === 122.5 && kg(after, 1, 'Friday', 'Barbell Squats') === 77.5
    && kg(old, 1, 'Tuesday', 'Barbell Bench Press') === 90 && kg(after, 1, 'Tuesday', 'Barbell Bench Press') === 52.5,
    { dl: kg(after, 1, 'Thursday', 'Deadlifts'), sq: kg(after, 1, 'Friday', 'Barbell Squats'), bp: kg(after, 1, 'Tuesday', 'Barbell Bench Press') })
  const untrained = ['Tuesday', 'Thursday', 'Friday']
  // Today's engine, on the same answers and seed, prints the same exercises on these days: each slot of his is now exactly
  // the slot today's engine prints (D1 moved only the weight), its build-up and its words included.
  // (But for a rest that alternated with nobody, which today's engine prints as 60 seconds, and a set weight past the sets his saved plan asks for,
  // 28 Dec 2026: a weight fix leaves both as they were saved.)
  const own = <T extends { rest: string; sets: number; superset_label?: string | null; per_set_load?: unknown[] | null }>(e: T): T => ({ ...e, ...(e.rest === 'alternate' && !e.superset_label ? { rest: '60s' } : {}), ...(e.per_set_load ? { per_set_load: e.per_set_load.slice(0, e.sets) } : {}) })
  const slotsMatchEngine = untrained.every(day => {
    const mine = dayOf(after, 1, day)?.exercises ?? [], fresh = dayOf(current, 1, day)?.exercises ?? []
    return mine.length > 0 && mine.length === fresh.length && mine.every((e, i) => JSON.stringify(own(e)) === JSON.stringify(fresh[i]))
  })
  check('...every untrained testing-week slot is now exactly what today\'s engine prints for him', slotsMatchEngine)
  check('...EVERY EXERCISE, ITS ORDER AND EVERY WARM-UP DRILL STAY: on every day, only the weight fields moved',
    !!after && after.every(w => w.days.every(d => {
      const b = dayOf(old, w.week_number, d.day)
      return !!b && JSON.stringify(b.warmup) === JSON.stringify(d.warmup) && b.exercises.length === d.exercises.length
        && b.exercises.every((e, i) => e.name === d.exercises[i].name && strip(e) === strip(d.exercises[i]))
        && JSON.stringify({ ...b, exercises: null }) === JSON.stringify({ ...d, exercises: null })
    })) && after.length === old.length)
  check('...only the testing week moved: every week after it is exactly as it was (re-priced from his log once he tests)',
    !!after && after.filter(w => !w.isCalibrationWeek).every(w => JSON.stringify(w) === JSON.stringify(W(old, w.week_number))) && untrained.every(d => JSON.stringify(dayOf(after, 1, d)) !== JSON.stringify(dayOf(old, 1, d))))
  check('...a day he trained (Monday) is exactly as it was', !!after && JSON.stringify(dayOf(after, 1, 'Monday')) === JSON.stringify(dayOf(old, 1, 'Monday')))
  check('...nothing heavier anywhere', !!after && after.every(w => w.days.every(d => d.exercises.every((e, i) => (e.suggested_load_kg ?? 0) <= (dayOf(old, w.week_number, d.day)?.exercises[i]?.suggested_load_kg ?? 0)))))
  check('...THE REST OF THE NEW VERSION STAYS AN OFFER: no stamp moved, the plan still reads older, and the offer comes back past the testing week',
    !!after && planIsOlder(after, ahead) && JSON.stringify(after.map(w => w.days.map(d => d.engine_version))) === JSON.stringify(old.map(w => w.days.map(d => d.engine_version)))
    && makeLazyPlanUpdateController({ ...liveOf(after), liveWeek: 2, today: '2026-12-29' }).outdated)
  check('...and it is not applied again on this phone (the fix is done for this plan)', !!after && makeLazyPlanUpdateController(liveOf(after)).safetyFix === null)
  check('...the line lasts with its Undo (the controller\'s, read by every surface)', memory.landing?.text === SAFETY_FIX_REACH[6].line && makeLazyPlanUpdateController(liveOf(after ?? old)).canUndo()
    && JSON.stringify(memory.landing?.changedDays) === JSON.stringify(untrained.map(dayName => ({ weekNumber: 1, dayName }))), memory.landing?.changedDays)

  reset()
  const missedMonday = { ...liveOf(old), loadContext: async () => ({ ...ctxOf(old), isProtected: buildDayGuard(old, { ...cal(), loggedDates: [], closedDates: [] }) }) }
  await silently(() => makePlanUpdateController(missedMonday).applySafetyFix())
  check('A DAY BEFORE TODAY IS HISTORY: Monday, missed and never logged, keeps its weights (today and after are re-priced)',
    saves.length === 1 && JSON.stringify(dayOf(saves[0], 1, 'Monday')) === JSON.stringify(dayOf(old, 1, 'Monday')) && kg(saves[0], 1, 'Thursday', 'Deadlifts') === 102.5)

  console.log('\n3. Nothing applied when it cannot be done safely')
  reset(); paused = true
  const p = await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  check('a paused plan is left alone (applied when it runs again)', p === null && saves.length === 0 && makeLazyPlanUpdateController(liveOf(old)).safetyFix === null)
  reset(); readFails = true
  const r = await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  check('a failed read of what is trained: nothing written, nothing said, tried again on the next open', r === null && saves.length === 0 && shown === 0 && memory.landing === null && makeLazyPlanUpdateController(liveOf(old)).safetyFix === 9)
  reset(); saveFails = true
  const s = await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  check('a save that fails: nothing shown, nothing said as done, tried again on the next open', s === null && shown === 0 && memory.landing === null && makeLazyPlanUpdateController(liveOf(old)).safetyFix === 9)

  console.log('\n4. Undo, and a fix he undid')
  reset()
  await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  const applied = live
  const back = await silently(() => makePlanUpdateController(liveOf(applied)).undo())
  check('Undo puts back exactly the plan before', back.ok && JSON.stringify(saves[saves.length - 1]) === JSON.stringify(old) && live === old, back)
  check('A FIX HE UNDID IS NEVER APPLIED AGAIN ON ITS OWN on this phone (it stays an ordinary update he can ask for)',
    makeLazyPlanUpdateController(liveOf(old)).safetyFix === null && (await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())) === null && saves.length === 2)
  mem.clear()
  check('...for this profile and this version only', makeLazyPlanUpdateController(liveOf(old)).safetyFix === 9)

  console.log('\n5. Nothing to carry')
  reset()
  const again = await silently(() => makePlanUpdateController(liveOf(after ?? old)).applySafetyFix())
  check('A PLAN ALREADY CARRIED: nothing written, nothing said, and not tried again on this phone',
    again === null && saves.length === 0 && shown === 0 && memory.landing === null && makeLazyPlanUpdateController(liveOf(after ?? old)).safetyFix === null, { again, saves: saves.length })
  reset()
  let built = 0
  const pastTesting = { ...liveOf(old), liveWeek: 2, today: '2026-12-29', loadContext: async () => { built++; return ctxOf(old) } }
  const later = await silently(() => makePlanUpdateController(pastTesting).applySafetyFix())
  check('THE TESTING WEEK BEHIND HIM: nothing written, nothing said, not tried again, and the offer is drawn instead',
    later === null && saves.length === 0 && memory.landing === null && makeLazyPlanUpdateController(pastTesting).safetyFix === null && makeLazyPlanUpdateController(pastTesting).outdated, { later, saves: saves.length })

  console.log('\n6. The carry itself')
  const ex = (name: string, kgv: number | null, more: Partial<Exercise> = {}) => ({ name, sets: 3, reps: '8-10', rest: '90s', substitution: '', suggested_load_kg: kgv, ...more }) as Exercise
  const wk = (exs: Exercise[], warm = 'drill') => [{ week_number: 1, label: 'W1', isCalibrationWeek: true, days: [{ day: 'Tuesday', focus: 'Push', exercises: exs, warmup: { note: warm } as unknown as Exercise['ramp_up'] }] }] as unknown as MesocycleWeek[]
  const hisW = wk([ex('Drill', null), ex('Bench', 90), ex('Kickback', 6), ex('Kickback', 8), ex('Curl', 10, { weight_set_by_user: true }), ex('Row', 40, { load_from_log: true }), ex('Fly', 12)])
  const fresh = wk([ex('Other Drill', null), ex('Bench', 52.5, { sets: 4, reps: '5-6', load_guidance: 'lighter' }), ex('Kickback', 4), ex('Kickback', 10), ex('Curl', 6), ex('Row', 30), ex('Lunge', 20), ex('Fly', 14)], 'other')
  const c1 = carryPrescription(hisW, fresh, () => true, false)
  const d1 = c1.weeks[0].days[0]
  check('the same exercise takes the weight, never the rebuild\'s words; sets and reps stay (6 is a weight fix)', d1.exercises[1].suggested_load_kg === 52.5 && d1.exercises[1].load_guidance === undefined && d1.exercises[1].sets === 3 && d1.exercises[1].reps === '8-10', d1.exercises[1])
  check('a different exercise, an added one and a removed one: none of it (his 7 slots, his names, his order, his drill, his warm-up)',
    d1.exercises.map(e => e.name).join() === 'Drill,Bench,Kickback,Kickback,Curl,Row,Fly' && JSON.stringify(d1.warmup) === JSON.stringify(hisW[0].days[0].warmup))
  check('two of one name are matched in order, and NEVER HEAVIER (the second kickback 8 stays, not 10; the fly 12 stays, not 14)',
    d1.exercises[2].suggested_load_kg === 4 && d1.exercises[3].suggested_load_kg === 8 && d1.exercises[6].suggested_load_kg === 12)
  check('a weight he set or lifted is his: never moved by a fix', d1.exercises[4].suggested_load_kg === 10 && d1.exercises[5].suggested_load_kg === 40)
  check('sets and reps come too only for a fix that needs them', carryPrescription(hisW, fresh, () => true, true).weeks[0].days[0].exercises[1].sets === 4)
  check('a day it may not touch is left alone, and nothing is listed as changed', carryPrescription(hisW, fresh, () => false, false).changed.length === 0 && carryPrescription(hisW, fresh, () => false, false).weeks[0] === hisW[0])
  const placed = [{ ...hisW[0], days: [{ ...hisW[0].days[0], added_session: { prior: null } }] }] as unknown as MesocycleWeek[]
  check('a session he placed on a day is his: never touched', carryPrescription(placed, fresh, () => true, false).changed.length === 0)
  check('the changed days are listed, once', JSON.stringify(c1.changed) === JSON.stringify([{ weekNumber: 1, dayName: 'Tuesday' }]))

  console.log('\n7. The full update keeps one of each exercise on a day')
  // Outside the testing week, the whole update on a plan built by today's engine (stamped 5): before the fix in
  // keep-his-lifts.ts, Tuesdays in weeks 13-16 came back with two Dumbbell Tricep Kickbacks.
  reset()
  const old5 = current.map(w => ({ ...w, days: w.days.map(d => ({ ...d, engine_version: 5 })) }))
  const offerLive = { ...liveOf(old5), liveWeek: 2, today: '2026-12-29', loadContext: async () => ctxOf(old5) }
  ;(globalThis as { __safetyFixVersionsForTest?: unknown }).__safetyFixVersionsForTest = []
  const trial = await silently(() => makePlanUpdateController(offerLive).plan())
  const ok = trial.kind === 'offer' && (await silently(() => makePlanUpdateController(offerLive).confirm(trial.seedKey))).ok
  delete (globalThis as { __safetyFixVersionsForTest?: unknown }).__safetyFixVersionsForTest
  const dupes = (saves[0] ?? []).flatMap(w => w.days.filter(d => new Set(d.exercises.map(e => e.name)).size !== d.exercises.length).map(d => `W${w.week_number} ${d.day}`))
  check('no day ahead holds the same exercise twice after Update my plan', ok && saves.length === 1 && dupes.length === 0, { ok, dupes })

  console.log('\n8. The wiring')
  const app = code('src/App.tsx')
  const effect = app.slice(app.indexOf('const safetyFixDue'), app.indexOf('const safetyFixDue') + 900)
  check('App applies a pending safety fix itself, only once the server\'s plan is in, once per fix an open',
    /const safetyFixDue = planFromServer && profile\?\.id \? planUpdate\?\.safetyFix \?\? null : null/.test(effect) && /if \(safetyFixDue == null/.test(effect)
    && /void noLongerThan\(planUpdate\.applySafetyFix\(\)\)/.test(effect) && /if \(safetyTried\.current === key\) \{ next\(\); return \}\s*safetyTried\.current = key/.test(effect)
    // (28 Dec 2026: and in its turn in the start-up chain, which it hands on whether or not it had anything to do.)
    && /if \(!safetyTurn \|\| !profile\?\.id\) return/.test(effect) && /applySafetyFix\(\)\)\.then\(\(\) => \{[^}]*next\(\)/.test(effect), effect.slice(0, 400))
  const line = code('src/components/exercise/PlanUpdateLine.tsx')
  check('the Exercise line says what was applied, with its Undo (the controller\'s lastApplied, never its own copy)',
    /const applied = planUpdate\.lastApplied\(\)/.test(line) && /\{applied && planUpdate\.canUndo\(\) &&/.test(line))
  const upd = code('src/lib/plan-update.ts')
  const fix = upd.slice(upd.indexOf('async applySafetyFix()'), upd.indexOf('async plan()'))
  check('the fix is a trial of the update\'s own road under its guards, and only the CARRY reaches his plan',
    /await build\(live, context, /.test(fix) && /changeable\(context\)/.test(fix) && /carryPrescription\(weeks, built\.next/.test(fix)
    && /live\.save\(carried\.weeks, true\)/.test(fix) && !/live\.save\(built\.next/.test(fix) && /safety: v/.test(fix) && /rememberSafetyUndone\(/.test(upd))

  console.log('\n9. Version 9: four kinds of weight nobody had lifted, in every week ahead')
  {
    const NINE = '2026-09-07T08:00:00.000Z', KIND = /^(Hack Squat|Belt Squat|Good Mornings)$/, BELT = /^(Chest Dips|Tricep Dips|Pull-Ups|Chin-Ups)$/
    const man = { ...ashley, id: 'p-nine', age: 31, height_cm: 181, weight_kg: 88, training_style: 'bodybuilding', fitness_goal: 'hypertrophy', recovery_capacity: 'high', session_duration_preference: '60-90', created_at: NINE, training_days: days(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']) } as unknown as UserProfile
    const date9 = (w: number) => new Date(Date.parse(NINE) + (w - 1) * 7 * 864e5).toISOString().slice(0, 10)
    const make = (p: UserProfile, seed: string) => silently(() => { setRandomSource(seededRngFromKey(`nine:${seed}`)); try { return generateMesocycle(p, generateExercisePlan(p, []).plan, [], undefined, NINE) } finally { resetRandomSource() } })
    /** As the older engine saved it: those lifts at twice today's price, a heavier belt, both marked "from your log" as its rebuilds did. */
    const older = (m: MesocycleWeek[], v: number, only?: string) => m.map(w => ({ ...w, days: w.days.map(d => ({ ...d, engine_version: v, exercises: d.exercises.map(e => {
      if (KIND.test(e.name) && (!only || only === e.name) && e.suggested_load_kg) { const k = e.suggested_load_kg * 2; return { ...e, suggested_load_kg: k, suggested_load: `${k}kg`, per_set_load: e.per_set_load?.map(x => ({ ...x, load_kg: x.load_kg * 2, display: `${x.load_kg * 2}kg` })), load_from_log: true } }
      if (BELT.test(e.name) && !only && !w.is_deload && !w.isCalibrationWeek) return { ...e, suggested_added_load_kg: (e.suggested_added_load_kg ?? 0) + 15 }
      return v < 6 && w.isCalibrationWeek && e.suggested_load_kg ? { ...e, suggested_load_kg: e.suggested_load_kg * 1.5 } : e
    }) })) }))
    const go = async (p: UserProfile, plan: MesocycleWeek[], week: number, trained: (n: number, d: string) => boolean = () => false) => {
      memory = { landing: null }
      const c: PlanCalendar = { planCreatedAt: NINE, today: date9(week), moves: [] }, out9: { saves: MesocycleWeek[][] } = { saves: [] }
      const l = (m: MesocycleWeek[]) => ({ profile: p, mesocycle: m, planCreatedAt: NINE, exclusions: [] as string[], liveWeek: week, today: date9(week), paused: false, loadContext: async () => ({ isProtected: trained, constraints: NO_ACTIVE_ADAPTATIONS, calendar: c, constrainedUntil: null }), save: async (w: MesocycleWeek[]) => { out9.saves.push(w) }, show: () => {}, memory, now: () => 1_000_000 })
      const said = await silently(() => makePlanUpdateController(l(plan)).applySafetyFix())
      return { said: said?.text ?? null, after: out9.saves[0] ?? plan, saves: out9.saves, live: l }
    }
    type R9 = { w: MesocycleWeek; day: string; i: number; e: Exercise }
    const rows9 = (m: MesocycleWeek[], keep: (r: R9) => boolean) => m.flatMap(w => w.days.flatMap(d => d.exercises.map((e, i) => ({ w, day: d.day, i, e })))).filter(keep)
    const at9 = (m: MesocycleWeek[], r: R9) => m.find(w => w.week_number === r.w.week_number)!.days.find(d => d.day === r.day)!.exercises[r.i]
    const lineOf = (...k: Parameters<typeof repricedLine>[0] extends ReadonlySet<infer K> ? K[] : never) => repricedLine(new Set(k))
    check('the sentence names only what changed: one kind, two, all four',
      lineOf('belt squat') === 'Your belt squat weights were made lighter to keep you safe.' && lineOf('weight-belt', 'hack squat') === 'Your hack squat and weight-belt weights were made lighter to keep you safe.'
      && lineOf('good morning', 'weight-belt', 'belt squat', 'hack squat') === SAFETY_FIX_REACH[9].line && SAFETY_FIX_REACH[9].line === 'Your hack squat, belt squat, good morning and weight-belt weights were made lighter to keep you safe.')

    noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: {} })
    const heavy: unknown[] = [], up: unknown[] = [], other: unknown[] = [], share: unknown[] = [], wrongSaid: unknown[] = [], past: unknown[] = [], stays: unknown[] = []
    let lifted = 0, belts = 0, deloads = 0
    for (const seed of ['a', 'b', 'c', 'd']) for (const week of [1, 6]) {
      mem.clear()
      const was = older(await make(man, seed), 8), r = await go(man, was, week, (n, d) => n === week && d === 'Monday'), kinds = new Set<string>()
      for (const x of rows9(was, () => true)) {
        const now = at9(r.after, x), a = x.e.suggested_load_kg ?? 0, b = now.suggested_load_kg ?? 0, c = x.e.suggested_added_load_kg ?? 0, d = now.suggested_added_load_kg ?? 0
        if (b > a || d > c || now.per_set_load?.some(q => q.load_kg > b)) up.push([seed, week, x.w.week_number, x.e.name, a, b, c, d])
        const moved = JSON.stringify(now) !== JSON.stringify(x.e), entry = getExerciseEntry(x.e.name)
        if (moved && (x.w.week_number < week || (x.w.week_number === week && x.day === 'Monday'))) past.push([seed, x.w.week_number, x.day, x.e.name])
        if (moved && !(KIND.test(x.e.name) || (BELT.test(x.e.name) && c > 0))) other.push([seed, x.w.week_number, x.e.name])
        if (now.name !== x.e.name || now.sets !== x.e.sets || now.reps !== x.e.reps || now.rest !== x.e.rest) stays.push([seed, x.w.week_number, x.e.name])
        if (moved) kinds.add(KIND.test(x.e.name) ? ({ 'Hack Squat': 'hack squat', 'Belt Squat': 'belt squat' } as Record<string, string>)[x.e.name] ?? 'good morning' : 'weight-belt')
        if (x.w.week_number <= week || x.w.is_deload || x.w.isCalibrationWeek || !entry) continue
        if (KIND.test(x.e.name) && a) { const today = prescribeLoad(entry, man, { targetRpeLabel: x.e.intensity ?? 'RPE 8', repRangeLabel: x.e.reps }).starting_weight_kg!
          // (Only a lift today's plan still holds in that block: the rest is the offer's.)
          if (b < a) { lifted++; if (b > today * 1.25 + 5) heavy.push([seed, week, x.w.week_number, x.e.name, a, b, today]) } }
        if (BELT.test(x.e.name) && c) { if (d < c) belts++; const phase = phaseOfLabel(x.w.phase_label)!; if (d > (prescribeAddedLoad(entry, man, { repRangeLabel: x.e.reps, phase, isDeload: false })?.added_kg ?? 0)) heavy.push([seed, week, x.w.week_number, x.e.name, c, d]) }
      }
      for (const x of rows9(was, q => !!q.w.is_deload && q.w.week_number > week && KIND.test(q.e.name) && !!q.e.suggested_load_kg)) {
        const before = rows9(was, q => q.w.week_number === x.w.week_number - 1 && q.e.name === x.e.name && !!q.e.suggested_load_kg).pop(); if (!before || before.w.week_number < week) continue
        const now = at9(r.after, x).suggested_load_kg!, load = at9(r.after, before).suggested_load_kg!
        deloads++; if (now > getEquipmentFloorKg(getExerciseEntry(x.e.name)!) && Math.abs(now / load - x.e.suggested_load_kg! / before.e.suggested_load_kg!) > 0.1) share.push([seed, x.w.week_number, x.e.name, before.e.suggested_load_kg, x.e.suggested_load_kg, load, now])
      }
      if (r.said !== (kinds.size ? repricedLine(kinds as never) : null) || r.saves.length !== (kinds.size ? 1 : 0)) wrongSaid.push([seed, week, r.said, [...kinds]])
    }
    check(`the four kinds come down to what today's plan would print (${lifted} lifts, ${belts} belts)`, heavy.length === 0 && lifted >= 20 && belts >= 20, [heavy.length, ...heavy.slice(0, 5)])
    check('...nothing is ever heavier, a set of it included', up.length === 0, up.slice(0, 5))
    check('...no other lift moves, and no name, order, sets, reps or rest', other.length === 0 && stays.length === 0, [...other.slice(0, 4), ...stays.slice(0, 4)])
    check(`...a deload stays the same step under its block (${deloads} read)`, share.length === 0 && deloads >= 8, share.slice(0, 5))
    check('...no week behind him and no trained day', past.length === 0, past.slice(0, 5))
    check('...one save, and the sentence names exactly the kinds that moved', wrongSaid.length === 0, wrongSaid.slice(0, 3))

    // His own: a weight he set, one forecast from his log, one his sets stand behind.
    mem.clear()
    const base9 = older(await make(man, 'a'), 8), first = rows9(base9, r => r.w.week_number >= 5 && !r.w.is_deload && KIND.test(r.e.name) && !!r.e.suggested_load_kg)[0], name9 = first.e.name
    const mark = (m: MesocycleWeek[], more: Partial<Exercise>) => m.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.name === name9 ? { ...e, ...more } : e)) })) }))
    const held = async (m: MesocycleWeek[], kg: Record<string, number> = {}) => { mem.clear(); noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: kg }); const r = await go(man, m, 2); noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: {} }); return rows9(m, x => x.w.week_number >= 2 && x.e.name === name9 && !!x.e.suggested_load_kg).filter(x => at9(r.after, x).suggested_load_kg !== x.e.suggested_load_kg).length }
    const [plain, setByHim, forecast, proven] = [await held(base9), await held(mark(base9, { weight_set_by_user: true })), await held(mark(base9, { load_source: 'log_forecast' })), await held(base9, { [name9]: 400 })]
    check(`a weight he set, one forecast from his log and one his sets stand behind all stay (${name9}, ${plain} would move)`, plain > 0 && setByHim === 0 && forecast === 0 && proven === 0, [plain, setByHim, forecast, proven])
    const some = first.e.suggested_load_kg! * 0.7
    noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: { [name9]: some } }); mem.clear()
    const partly = (await go(man, base9, 5)).after, part = at9(partly, first).suggested_load_kg!
    const down9 = rows9(base9, r => !!r.w.is_deload && r.w.block_number === first.w.block_number && r.e.name === name9)[0], step9 = [at9(partly, down9).suggested_load_kg! / Math.max(...rows9(partly, r => !r.w.is_deload && r.w.block_number === first.w.block_number && r.e.name === name9).map(r => r.e.suggested_load_kg ?? 0)), down9.e.suggested_load_kg! / Math.max(...rows9(base9, r => !r.w.is_deload && r.w.block_number === first.w.block_number && r.e.name === name9).map(r => r.e.suggested_load_kg ?? 0))]
    noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: {} })
    check('...and one over what he has lifted comes down to what he has, no further', part < first.e.suggested_load_kg! && part > some * 0.93, [first.e.suggested_load_kg, some, part])
    check('...its deload the same step under it as before (6\'s trap)', Math.abs(step9[0] - step9[1]) <= 0.08, step9)
    // THE REVIEW, 27 Dec 2026: his weight for a block is marked on its first week only; and a set is worth what it is at the row's reps.
    {
      const mine9 = rows9(base9, r => r.w.block_number === first.w.block_number && r.e.name === name9 && !!r.e.suggested_load_kg)
      const once = base9.map(w => (w !== first.w ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e === first.e ? { ...e, weight_set_by_user: true } : e)) })) }))
      const moved = async (m: MesocycleWeek[], from: number, kg: Record<string, number>) => { mem.clear(); noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: kg }); const r = await go(man, m, from); noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: {} }); return mine9.filter(x => x.w.week_number >= from).filter(x => at9(r.after, x).suggested_load_kg !== x.e.suggested_load_kg).map(x => [x.w.week_number, x.e.suggested_load_kg, at9(r.after, x).suggested_load_kg]) }
      const [free, his1, later] = [await moved(base9, first.w.week_number, {}), await moved(once, first.w.week_number, {}), await moved(once, first.w.week_number + 1, {})]
      check(`a weight he set for the block is his for all of it, the weeks after the marked one and the deload too (${free.length} rows would move)`, free.length >= 3 && his1.length === 0 && later.length === 0, [free, his1, later])
      // (A 6-8 block as the older engine printed one: a step a loading week.)
      const top6 = first.e.suggested_load_kg!, climbs = base9.map(w => (w.block_number !== first.w.block_number || w.is_deload ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.name === name9 ? { ...e, reps: '6-8', suggested_load_kg: Math.round(top6 * (1 + 0.055 * (w.week_number - first.w.week_number)) / 2.5) * 2.5 } : e)) })) }))
      const low = 6, did = provenKgFrom([{ exercise_name: name9, weight_kg: top6, reps_completed: low }])
      mem.clear(); noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: did }); const kept = (await go(man, climbs, first.w.week_number + 1)).after; noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: {} })
      const after = mine9.map(x => [x.w.week_number, at9(climbs, x).suggested_load_kg, at9(kept, x).suggested_load_kg]).filter(([, was, now]) => was !== now)
      check(`the block done as printed, ${top6} kg for the ${low} its range starts at, is not dropped after it`, after.length === 0 && did[name9] < top6, [did, after])
      const half = provenKgFrom([{ exercise_name: name9, weight_kg: first.e.suggested_load_kg! * 0.93, reps_completed: Number(/\d+/.exec(first.e.reps)![0]) }]), top = Math.max(...mine9.filter(x => !x.w.is_deload).map(x => x.e.suggested_load_kg!))
      const taller = base9.map(w => (w.block_number !== first.w.block_number || w === first.w || w.is_deload ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.name === name9 ? { ...e, suggested_load_kg: top * 1.5 } : e)) })) }))
      mem.clear(); noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: half }); const flat = (await go(man, taller, first.w.week_number)).after; noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: {} })
      const line9 = rows9(flat, r => r.w.block_number === first.w.block_number && !r.w.is_deload && r.e.name === name9 && !!r.e.suggested_load_kg).map(r => r.e.suggested_load_kg!)
      check('a week far over what he did comes down to the week he did, never under it', line9.length >= 3 && line9.every(k => k <= line9[0] && k >= line9[0] * 0.98) && line9[0] === first.e.suggested_load_kg, line9)
      const w1st = first.w.week_number, spike = climbs.map(w => (w.week_number !== w1st + 2 || w.is_deload ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.name === name9 ? { ...e, suggested_load_kg: top6 * 1.6 } : e)) })) }))
      mem.clear(); noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: did }); const eased = (await go(man, spike, w1st)).after; noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: {} })
      const kgOf = (m: MesocycleWeek[], n: number) => rows9(m, r => r.w.week_number === n && r.e.name === name9)[0]?.e.suggested_load_kg ?? 0
      check('...and the week a step over what he did stays as printed, the far one coming down to it', kgOf(eased, w1st + 1) === kgOf(spike, w1st + 1) && kgOf(eased, w1st + 2) < top6 * 1.6 && kgOf(eased, w1st + 2) >= kgOf(spike, w1st + 1) * 0.96, [1, 2].map(k => [kgOf(spike, w1st + k), kgOf(eased, w1st + k)]))
      // The same block where the plan built today holds another exercise: today's own price, not left at the old guess.
      const other9 = mine9[0].w.days.length > 0 ? carryRepriced(base9, base9.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.filter(e => e.name !== name9) })) })), (n) => n >= first.w.week_number, man) : null
      const left = mine9.filter(x => x.w.week_number >= first.w.week_number).map(x => [x.e.suggested_load_kg!, at9(other9!.weeks, x).suggested_load_kg!])
      check('a lift today\'s plan has swapped away is priced too, its deload with it', left.length >= 3 && left.every(([a, b]) => b < a), left)
      // 6 after 9 leaves what 9 priced from his sets.
      const settledRow = ex('Hack Squat', 105), one9 = wk([settledRow]), lowTwin = wk([ex('Hack Squat', 70)])
      check('6 never takes down again a row 9 has just priced', carryPrescription(one9, lowTwin, () => true, false, new Set([settledRow])).changed.length === 0 && carryPrescription(one9, lowTwin, () => true, false).changed.length === 1)
      check('...and is handed them by the controller', /settled = one\.rows/.test(fix) && /r\.setsAndReps, settled\)/.test(fix))
      mem.clear(); rememberSafetyUndone('p-u', 9)
      check('one Undo of both is remembered for both, and never for a later one', safetyFixSettled('p-u', 6, NINE) && safetyFixSettled('p-u', 9, NINE) && !safetyFixSettled('p-u', 10, NINE))
      mem.clear()
    }
    // Only the deload of the block left ahead: judged on the weight it came from.
    const de = rows9(base9, r => !!r.w.is_deload && r.e.name === name9 && !!r.e.suggested_load_kg)[0], deload = async (kg: Record<string, number>) => { mem.clear(); noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: kg }); return at9((await go(man, base9, de.w.week_number)).after, de).suggested_load_kg! }
    const [guessed, his9] = [await deload({}), await deload({ [name9]: (de.e.suggested_load_kg ?? 0) / 0.7 })]
    noteTrainingHistory(man.id!, { baseWeeks: 6, provenMoves: [], provenKg: {} })
    check('...a deload left on its own comes down when its block was a guess, and stays when he lifted that block', guessed < de.e.suggested_load_kg! && his9 === de.e.suggested_load_kg, [de.e.suggested_load_kg, guessed, his9])

    const dePrice = prescribeLoad(getExerciseEntry(name9)!, man, { targetRpeLabel: de.e.intensity ?? 'RPE 8', repRangeLabel: de.e.reps }).starting_weight_kg!, near = Math.round(dePrice * 1.05 / 2.5) * 2.5
    const nearly = base9.map(w => (w.week_number !== de.w.week_number ? w : { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (e.name === name9 ? { ...e, suggested_load_kg: near } : e)) })) }))
    mem.clear()
    check('...and one that looks ordinary for a loading week is still too much for a deload', at9((await go(man, nearly, de.w.week_number)).after, de).suggested_load_kg! < near, [dePrice, near])
    // A figure a step over today's is not the old guess: the offer's, never a silent change.
    mem.clear()
    const slight = (await make(man, 'a')).map(w => ({ ...w, days: w.days.map(d => ({ ...d, engine_version: 8, exercises: d.exercises.map(e => (KIND.test(e.name) && e.suggested_load_kg ? { ...e, suggested_load_kg: e.suggested_load_kg + 2.5 } : e)) })) })), slightly = await go(man, slight, 2)
    check('a weight one step over today\'s price is left to the offer', slightly.said === null && slightly.saves.length === 0, slightly.said)

    const today9 = await make(man, 'a'), halved = today9.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => (KIND.test(e.name) && e.suggested_load_kg ? { ...e, suggested_load_kg: e.suggested_load_kg / 2 } : e)) })) }))
    check('...even where the rebuild happens to print it lighter still', carryRepriced(today9, halved, () => true, man).changed.length === 0 && carryRepriced(older(today9, 8), halved, () => true, man).changed.length > 0)

    // One kind only, and a plan missing 6 as well.
    let one: string | null = null
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) { if (one) break; mem.clear(); const m = await make(man, seed); if (rows9(m, r => r.e.name === 'Belt Squat' && !!r.e.suggested_load_kg).length > 0) one = (await go(man, older(m, 8, 'Belt Squat'), 2)).said }
    check('a plan with only its belt squat at the old price says only that', one === 'Your belt squat weights were made lighter to keep you safe.', one)
    mem.clear()
    const both = older(await make(man, 'a'), 5), b = await go(man, both, 1), wk1 = (m: MesocycleWeek[]) => rows9(m, r => r.w.week_number === 1 && !!r.e.suggested_load_kg), kinds9 = rows9(both, r => KIND.test(r.e.name) || (BELT.test(r.e.name) && !!r.e.suggested_added_load_kg)).filter(r => JSON.stringify(at9(b.after, r)) !== JSON.stringify(r.e))
    check('A PLAN MISSING BOTH: one save, both sentences, the oldest first', b.saves.length === 1 && !!b.said?.startsWith(SAFETY_FIX_REACH[6].line + ' Your ') && b.said.split('keep you safe.').length === 3, b.said)
    check('...6 reaches only the testing week and 9 its own kinds after it', wk1(both).filter(r => at9(b.after, r).suggested_load_kg! < r.e.suggested_load_kg!).length > 5 && kinds9.some(r => r.w.week_number > 1)
      && rows9(both, r => r.w.week_number > 1 && !KIND.test(r.e.name) && !BELT.test(r.e.name)).every(r => JSON.stringify(at9(b.after, r)) === JSON.stringify(r.e)))
    mem.clear(); mem.set(`fitplan_safety_fix_undone:${man.id}`, '6')
    const undone = await go(man, both, 1)
    check('...one he has already undone is not brought back by the other', !!undone.said && !undone.said.includes(SAFETY_FIX_REACH[6].line) && rows9(both, r => r.w.week_number === 1 && !KIND.test(r.e.name)).every(r => JSON.stringify(at9(undone.after, r)) === JSON.stringify(r.e)), undone.said)
    mem.clear()
    const again9 = await go(man, both, 1), backTo = await silently(() => makePlanUpdateController(again9.live(again9.after)).undo())
    check('Undo puts back exactly the plan before, and neither is tried again', backTo.ok && JSON.stringify(again9.saves[1]) === JSON.stringify(both) && makeLazyPlanUpdateController(again9.live(both)).safetyFix === null, backTo)
    mem.clear()
    const now9 = await go(man, (await make(man, 'b')).map(w => ({ ...w, days: w.days.map(d => ({ ...d, engine_version: 8 })) })), 2)
    check('a plan already at today\'s prices: nothing written, nothing said', now9.said === null && now9.saves.length === 0, now9.said)

    // THREE PLANS, THREE ANSWERS (27 Dec 2026, version 10 an ordinary offer on top of 9).
    const says = (at: Awaited<ReturnType<typeof go>>, m: MesocycleWeek[]) => { const c = makeLazyPlanUpdateController(at.live(m)); return [c.safetyFix, c.outdated] }
    const stamped = (m: MesocycleWeek[], v: number) => m.map(w => ({ ...w, days: w.days.map(d => ({ ...d, engine_version: v })) }))
    mem.clear()
    const eight = older(await make(man, 'a'), 8), before8 = says(now9, eight), got8 = await go(man, eight, 2), after8 = says(got8, got8.after), twice8 = await go(man, got8.after, 2)
    check('A VERSION 8 PLAN: the silent fix first and once, then the offer', before8.join() === '9,false' && got8.saves.length === 1 && !!got8.said && after8.join() === ',true' && twice8.saves.length === 0 && twice8.said === null, [before8, got8.saves.length, after8, twice8.saves.length, twice8.said])
    mem.clear()
    const nineOld = stamped(eight, 9), says9 = says(now9, nineOld), got9 = await go(man, nineOld, 2)
    check('A VERSION 9 PLAN: only the offer, whatever its weights', says9.join() === ',true' && got9.saves.length === 0 && got9.said === null, [says9, got9.said])
    mem.clear()
    const tenOld = stamped(eight, 10), says10 = says(now9, tenOld), got10 = await go(man, tenOld, 2)
    check('A VERSION 10 PLAN: only the offer', says10.join() === ',true' && got10.saves.length === 0 && got10.said === null, [says10, got10.said])
    mem.clear()
    const elevenOld = stamped(eight, 11), says11 = says(now9, elevenOld), got11 = await go(man, elevenOld, 2)
    check('A VERSION 11 PLAN: nothing at all', says11.join() === ',false' && got11.saves.length === 0 && got11.said === null, [says11, got11.said])
  }
  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.log(`${failures} failure(s)`); process.exit(1) }
  console.log('A safety fix reaches his plan on its own, and he is told, with Undo.')
}
main().catch(e => { console.error(e); process.exit(1) })
