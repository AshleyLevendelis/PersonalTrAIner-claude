/**
 * test:safety-fix — HIS RULING OF 21 DEC 2026, "Apply safety fixes silently" (over offer-only and over always-apply).
 *
 * A plan-engine version marked as a SAFETY FIX is applied to the plan ahead on its own, through the one "Update my plan"
 * road (plan-update.ts: the same rebuild, the same guards), and he is told after, with Undo. Every other version stays an
 * offer. The current bump (6, Builder D1: the testing week's lighter first-session weights) is a safety fix, so a plan
 * still in its testing week picks up the lighter weights on its own.
 *
 *   1  which versions are safety fixes, and when one is pending
 *   2  applied on its own, in the testing week too: the untrained days re-priced, a trained day untouched, he is told
 *   3  nothing applied when it cannot be done safely: paused, a failed read, a failed save
 *   4  Undo puts the plan back, and a fix he undid is never applied again on its own (the offer stays)
 *   5  nothing he would see changes: marked current quietly, nothing said
 *   6  the wiring: App applies it once the server's plan is in; the line says it with Undo
 * Every check runs every time; one exit.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateExercisePlan, generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { buildDayGuard, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { makePlanUpdateController, PLAN_UPDATE_WORDS } from '../src/lib/plan-update'
import {
  PLAN_ENGINE_VERSION, SAFETY_FIX_VERSIONS, pendingSafetyFix, stampEngineVersion, makeLazyPlanUpdateController, planStamp,
  type PlanUpdateMemory,
} from '../src/lib/plan-version'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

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
  // THE OLDER PLAN (version 5): the same plan, its testing week priced half again heavier (his live report: an implied
  // max of 2.5x body weight on the deadlift), every day stamped 5.
  const old: MesocycleWeek[] = current.map((w, i) => ({ ...w, days: w.days.map(d => ({ ...d, engine_version: 5, exercises: d.exercises.map(e => (i === 0 && e.suggested_load_kg ? { ...e, suggested_load_kg: Math.round(e.suggested_load_kg * 1.5) } : e)) })) }))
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
  check('the current bump (D1, the testing week\'s first-session weights) is marked a safety fix; every marked version exists',
    PLAN_ENGINE_VERSION === 6 && SAFETY_FIX_VERSIONS.includes(6) && SAFETY_FIX_VERSIONS.every(v => v >= 1 && v <= PLAN_ENGINE_VERSION), SAFETY_FIX_VERSIONS)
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

  console.log('\n2. Applied on its own, in the testing week too')
  reset()
  const out = await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  const after = saves[0]
  check('it applies with no tap: one save, shown, and the line says so', out?.ok === true && saves.length === 1 && shown === 1 && out.text === PLAN_UPDATE_WORDS.safetyApplied, { out, saves: saves.length, shown })
  check('the line is one short plain sentence', /^[A-Z][^.!?]{10,90}\.$/.test(PLAN_UPDATE_WORDS.safetyApplied), PLAN_UPDATE_WORDS.safetyApplied)
  check('THE FIX REACHES HIM: the testing week\'s untrained days are back at today\'s prices (Tuesday and Thursday)',
    !!after && heaviest(after[0], 'Thursday') > 0 && heaviest(after[0], 'Thursday') <= heaviest(current[0], 'Thursday') && heaviest(after[0], 'Thursday') < heaviest(old[0], 'Thursday')
    && heaviest(after[0], 'Tuesday') < heaviest(old[0], 'Tuesday'),
    { before: loads(old[0], 'Thursday'), after: loads(after?.[0], 'Thursday'), engine: loads(current[0], 'Thursday') })
  check('...a day he trained (Monday) is exactly as it was', !!after && JSON.stringify(after[0].days.find(d => d.day === 'Monday')) === JSON.stringify(old[0].days.find(d => d.day === 'Monday')))
  check('...his place is kept: the testing week is still the testing week, same weeks', !!after && after.length === old.length && after.every((w, i) => !!w.isCalibrationWeek === !!old[i].isCalibrationWeek && !!w.is_deload === !!old[i].is_deload))
  check('...the plan ahead now reads current, so it is not applied again', !!after && pendingSafetyFix(after, ahead) === null && planStamp(after) === PLAN_ENGINE_VERSION)
  check('...the line lasts with its Undo (the controller\'s, read by every surface)', memory.landing?.text === PLAN_UPDATE_WORDS.safetyApplied && makeLazyPlanUpdateController(liveOf(after ?? old)).canUndo())

  console.log('\n3. Nothing applied when it cannot be done safely')
  reset(); paused = true
  const p = await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  check('a paused plan is left alone (applied when it runs again)', p === null && saves.length === 0 && makeLazyPlanUpdateController(liveOf(old)).safetyFix === null)
  reset(); readFails = true
  const r = await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  check('a failed read of what is trained: nothing written, nothing said (tried again on the next open)', r === null && saves.length === 0 && shown === 0 && memory.landing === null)
  reset(); saveFails = true
  const s = await silently(() => makePlanUpdateController(liveOf(old)).applySafetyFix())
  check('a save that fails: nothing shown, nothing said as done', s === null && shown === 0 && memory.landing === null)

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

  console.log('\n5. Nothing he would see changes')
  // The plan the fix itself produced, its stamps put back to 5: the same rebuild gives the same days.
  const same: MesocycleWeek[] = (after ?? current).map(w => ({ ...w, days: w.days.map(d => ({ ...d, engine_version: 5 })) }))
  reset()
  live = same
  const q = await silently(() => makePlanUpdateController(liveOf(same)).applySafetyFix())
  check('marked current quietly (saved, stamped), and nothing is said', q === null && saves.length === 1 && pendingSafetyFix(saves[0], ahead) === null && memory.landing === null, { q, saves: saves.length })

  console.log('\n6. The wiring')
  const app = code('src/App.tsx')
  const effect = app.slice(app.indexOf('const safetyFixDue'), app.indexOf('const safetyFixDue') + 500)
  check('App applies a pending safety fix itself, only once the server\'s plan is in, once per fix an open',
    /const safetyFixDue = planFromServer && profile\?\.id \? planUpdate\?\.safetyFix \?\? null : null/.test(effect) && /if \(safetyFixDue == null/.test(effect)
    && /void planUpdate\.applySafetyFix\(\)/.test(effect) && /if \(safetyTried\.current === key\) return/.test(effect), effect.slice(0, 400))
  const line = code('src/components/exercise/PlanUpdateLine.tsx')
  check('the Exercise line says what was applied, with its Undo (the controller\'s lastApplied, never its own copy)',
    /const applied = planUpdate\.lastApplied\(\)/.test(line) && /\{applied && planUpdate\.canUndo\(\) &&/.test(line))
  const upd = code('src/lib/plan-update.ts')
  const fix = upd.slice(upd.indexOf('async applySafetyFix()'), upd.indexOf('async applySafetyFix()') + 1800)
  check('the fix goes down the update\'s own road (build, the same guards), and its Undo is remembered',
    /await build\(live, context, seedKey\)/.test(fix) && /changeable\(context\)/.test(fix) && /safety: v/.test(fix) && /rememberSafetyUndone\(/.test(upd))

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.log(`${failures} failure(s)`); process.exit(1) }
  console.log('A safety fix reaches his plan on its own, and he is told, with Undo.')
}
main().catch(e => { console.error(e); process.exit(1) })
