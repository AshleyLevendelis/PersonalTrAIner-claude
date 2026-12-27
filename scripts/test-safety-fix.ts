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
 * Every check runs every time; one exit.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { buildDayGuard, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { makePlanUpdateController, carryPrescription } from '../src/lib/plan-update'
import {
  PLAN_ENGINE_VERSION, SAFETY_FIX_VERSIONS, SAFETY_FIX_REACH, pendingSafetyFix, stampEngineVersion, makeLazyPlanUpdateController,
  planIsOlder, type PlanUpdateMemory,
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
  check('version 6 (D1, the testing week\'s first-session weights) is marked a safety fix, 7 (22 Dec), 8 (25 Dec), 9 (26 Dec) and 10 (27 Dec, each muscle\'s week) are offers; every marked version exists',
    PLAN_ENGINE_VERSION === 10 && SAFETY_FIX_VERSIONS.includes(6) && !SAFETY_FIX_VERSIONS.includes(7) && !SAFETY_FIX_VERSIONS.includes(8) && !SAFETY_FIX_VERSIONS.includes(9) && !SAFETY_FIX_VERSIONS.includes(10) && SAFETY_FIX_VERSIONS.every(v => v >= 1 && v <= PLAN_ENGINE_VERSION), SAFETY_FIX_VERSIONS)
  check('a plan ahead below a safety version has it pending; one at today\'s version has none',
    pendingSafetyFix(old, ahead) === 6 && pendingSafetyFix(current, ahead) === null, [pendingSafetyFix(old, ahead), pendingSafetyFix(current, ahead)])
  check('ANOTHER VERSION STAYS AN OFFER: with no safety version above the plan\'s, nothing is pending (the offer is unchanged)',
    pendingSafetyFix(old, ahead, undefined, [4, 5]) === null && pendingSafetyFix(old, ahead, undefined, []) === null && pendingSafetyFix(old, ahead, undefined, [5, 6]) === 6)
  const behind = old.map(w => ({ ...w, days: w.days.map(d => ({ ...d, engine_version: w.week_number === 1 && d.day === 'Monday' ? 5 : 6 })) }))
  check('days behind him never make a fix pending; a day the update may not change does not either',
    pendingSafetyFix(behind, ahead) === null && pendingSafetyFix(old, ahead, () => false) === null)
  check('the lazy controller (App\'s) says a fix is pending in the testing week, where the OFFER is held back',
    makeLazyPlanUpdateController(liveOf(old)).safetyFix === 6 && !makeLazyPlanUpdateController(liveOf(old)).outdated && makeLazyPlanUpdateController(liveOf(current)).safetyFix === null)
  const week2 = { ...liveOf(old), liveWeek: 2, today: '2026-12-29' }
  check('past the testing week a pending fix is applied, never offered as well (the offer line waits for a version that is not a fix)',
    makeLazyPlanUpdateController(week2).safetyFix === 6 && !makeLazyPlanUpdateController(week2).outdated && !makePlanUpdateController(week2).outdated)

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
  const slotsMatchEngine = untrained.every(day => {
    const mine = dayOf(after, 1, day)?.exercises ?? [], fresh = dayOf(current, 1, day)?.exercises ?? []
    return mine.length > 0 && mine.length === fresh.length && mine.every((e, i) => JSON.stringify(e) === JSON.stringify(fresh[i]))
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
  check('a failed read of what is trained: nothing written, nothing said, tried again on the next open', r === null && saves.length === 0 && shown === 0 && memory.landing === null && makeLazyPlanUpdateController(liveOf(old)).safetyFix === 6)
  reset(); saveFails = true
  const s = await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  check('a save that fails: nothing shown, nothing said as done, tried again on the next open', s === null && shown === 0 && memory.landing === null && makeLazyPlanUpdateController(liveOf(old)).safetyFix === 6)

  console.log('\n4. Undo, and a fix he undid')
  reset()
  await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  const applied = live
  const back = await silently(() => makePlanUpdateController(liveOf(applied)).undo())
  check('Undo puts back exactly the plan before', back.ok && JSON.stringify(saves[saves.length - 1]) === JSON.stringify(old) && live === old, back)
  check('A FIX HE UNDID IS NEVER APPLIED AGAIN ON ITS OWN on this phone (it stays an ordinary update he can ask for)',
    makeLazyPlanUpdateController(liveOf(old)).safetyFix === null && (await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())) === null && saves.length === 2)
  mem.clear()
  check('...for this profile and this version only', makeLazyPlanUpdateController(liveOf(old)).safetyFix === 6)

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
  const effect = app.slice(app.indexOf('const safetyFixDue'), app.indexOf('const safetyFixDue') + 500)
  check('App applies a pending safety fix itself, only once the server\'s plan is in, once per fix an open',
    /const safetyFixDue = planFromServer && profile\?\.id \? planUpdate\?\.safetyFix \?\? null : null/.test(effect) && /if \(safetyFixDue == null/.test(effect)
    && /void planUpdate\.applySafetyFix\(\)/.test(effect) && /if \(safetyTried\.current === key\) return/.test(effect), effect.slice(0, 400))
  const line = code('src/components/exercise/PlanUpdateLine.tsx')
  check('the Exercise line says what was applied, with its Undo (the controller\'s lastApplied, never its own copy)',
    /const applied = planUpdate\.lastApplied\(\)/.test(line) && /\{applied && planUpdate\.canUndo\(\) &&/.test(line))
  const upd = code('src/lib/plan-update.ts')
  const fix = upd.slice(upd.indexOf('async applySafetyFix()'), upd.indexOf('async plan()'))
  check('the fix is a trial of the update\'s own road under its guards, and only the CARRY reaches his plan',
    /await build\(live, context, /.test(fix) && /changeable\(context\)/.test(fix) && /carryPrescription\(live\.mesocycle, built\.next/.test(fix)
    && /live\.save\(carried\.weeks\)/.test(fix) && !/live\.save\(built\.next\)/.test(fix) && /safety: v/.test(fix) && /rememberSafetyUndone\(/.test(upd))
  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.log(`${failures} failure(s)`); process.exit(1) }
  console.log('A safety fix reaches his plan on its own, and he is told, with Undo.')
}
main().catch(e => { console.error(e); process.exit(1) })
