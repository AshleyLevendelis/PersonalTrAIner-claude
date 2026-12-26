// ---------------------------------------------------------------------------
// A REBUILD KEEPS HIS EXERCISES (the lead's CSCS ruling, 11 Dec 2026; keep-his-lifts.ts). Measured before it: moving
// Friday to Saturday (the same four days) or ticking Shoulders on the injuries list swapped 22-31 exercises, the
// leg-day lunges and the main lifts among them. Now, per cause:
//   1. DAYS: sessions move, their exercises and earned weights go with them
//   2. INJURY: only the lifts that load that joint change (and its rehab drill comes in)
//   3. KIT: only what is no longer possible changes
//   4. SESSION LENGTH: his lifts stay in the new shape
//   5. GOAL / STYLE / EXPERIENCE / STARTING POINT re-pick (keep: false), and the rule says which
//   6. AN INJURY CLEARED brings its work back
//   7. every road is wired: Profile's offer and its card, the coach's trial and its executors, the coach's injury rebuild
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource, getConstrainedPool } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { rebuildForInjury, type PlanEditContext } from '../src/lib/plan-adaptations'
import { rebuildFromCurrentWeek, rebuildKeepsLifts, rebuildKeepFor, detectPlanInvalidation } from '../src/lib/plan-invalidation'
import { buildDayGuard, planDayDate, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { isMainLiftSlot } from '../src/lib/mesocycle-edit'
import { getExerciseEntry, isRehabOnly } from '../src/lib/exercise-db'
import { isMovementPrepRow } from '../src/lib/session-duration'
import { keepHisLifts } from '../src/lib/keep-his-lifts'
import { PREGNANCY_LATE_EXCLUDED } from '../src/lib/pregnancy-rules'
import type { MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}
const quiet = console.log, loud = console.warn, err = console.error
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; console.error = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud; console.error = err } }
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const lower = (s: string) => s.toLowerCase()
const rehab = (name: string) => { const e = getExerciseEntry(name); return !!e && isRehabOnly(e) }
const lifts = (d: WorkoutDay | undefined) => (d?.exercises ?? []).filter(e => !isMovementPrepRow(e) && !rehab(e.name))

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sam = {
  id: 'p-keep', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  preferred_time: 'evening', bmr: 1800, tdee: 2600, equipment_access: 'full_gym', injuries: [],
  training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation', skip_calibration_week: true,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
const withDays = (p: UserProfile, on: string[]): UserProfile => ({ ...p, training_days: DAYS.map(d => ({ day: d, available: on.includes(d) })) } as UserProfile)

// The plan began Monday 16 Nov 2026; today is Monday 23 Nov (week 2), nothing trained yet this week.
const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString()
const TODAY = '2026-11-23'
const LIVE = 2

/**
 * WHAT CHANGED, AS HE SEES IT: for every session ahead, the lifts in the rebuilt session that his session of the same
 * focus that week did not hold (warm-up drills and rehab drills aside). A session that moved day is compared with
 * itself, so a move alone counts nothing.
 */
function newLifts(before: MesocycleWeek[], after: MesocycleWeek[]): { week: number; day: string; name: string }[] {
  const out: { week: number; day: string; name: string }[] = []
  for (const w of after) {
    if (w.week_number < LIVE) continue
    const was = before.find(x => x.week_number === w.week_number)
    for (const d of w.days) {
      const his = was?.days.find(x => lower(x.focus) === lower(d.focus) && x.exercises.length > 0) ?? was?.days.find(x => x.day === d.day)
      const had = new Set(lifts(his).map(e => lower(e.name)))
      for (const e of lifts(d)) if (!had.has(lower(e.name))) out.push({ week: w.week_number, day: d.day, name: e.name })
    }
  }
  return out
}
const mainLifts = (weeks: MesocycleWeek[]) => weeks.filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => d.exercises.filter(isMainLiftSlot).map(e => `${w.week_number}|${lower(d.focus)}|${lower(e.name)}`))).sort()

async function main() {
  setRandomSource(seededRngFromKey('rebuild-keeps-lifts'))
  const plan: MesocycleWeek[] = await silently(() => generateMesocycle(sam))
  resetRandomSource()
  const cal: PlanCalendar = { planCreatedAt: CREATED, today: TODAY, moves: [] }
  const ctx = (p: MesocycleWeek[]): PlanEditContext => ({
    isProtected: buildDayGuard(p, { ...cal, loggedDates: [], closedDates: [] }),
    constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null,
  })
  const rebuild = async (p: UserProfile, opts: Parameters<typeof rebuildFromCurrentWeek>[5] = {}) => {
    const r = await silently(() => rebuildFromCurrentWeek(p, [], plan, LIVE, ctx(plan), { seedKey: 'keep-gate', ...opts }))
    if (!r.ok || !r.mesocycle) throw new Error(r.error ?? 'rebuild failed')
    return r.mesocycle
  }
  check('the fixture binds: a 16-week plan, sessions ahead, nothing trained this week', plan.length >= 8 && plan.filter(w => w.week_number >= LIVE).some(w => w.days.some(d => d.exercises.length > 0)))

  console.log('\n1. Days: Friday moves to Saturday (the same four days)')
  {
    const moved = withDays(sam, ['Monday', 'Wednesday', 'Thursday', 'Saturday'])
    const fresh = await rebuild(moved, { keep: false })
    const kept = await rebuild(moved)
    const was = newLifts(plan, fresh)
    const now = newLifts(plan, kept)
    console.log(`     new lifts ahead: re-picked ${was.length}, kept ${now.length}`)
    check('the fixture binds: a fresh draw re-picks many lifts (the defect, measured)', was.length >= 15, was.length)
    check('kept: no session ahead gains a lift it did not have', now.length === 0, now.slice(0, 6))
    check('...every main lift ahead is the one his plan had for that session', JSON.stringify(mainLifts(kept)) === JSON.stringify(mainLifts(plan)), { kept: mainLifts(kept).slice(0, 4), plan: mainLifts(plan).slice(0, 4) })
    const sat = kept.find(w => w.week_number === LIVE + 1)?.days.find(d => d.day === 'Saturday')
    const friBefore = plan.find(w => w.week_number === LIVE + 1)?.days.find(d => d.day === 'Friday')
    check('...and Saturday now holds the session Friday held, with its lifts', !!sat && !!friBefore && lower(sat.focus) === lower(friBefore.focus) && lifts(sat).every(e => lifts(friBefore).some(x => lower(x.name) === lower(e.name))), { sat: sat?.focus, fri: friBefore?.focus })
    // AN EARNED WEIGHT COMES WITH THE LIFT: a main lift raised before the move keeps its weight after it.
    const earnedPlan = plan.map(w => w.week_number !== LIVE + 1 ? w : { ...w, days: w.days.map(d => d.day !== 'Friday' ? d : { ...d, exercises: d.exercises.map(e => isMainLiftSlot(e) && e.suggested_load_kg != null ? { ...e, suggested_load_kg: e.suggested_load_kg + 20 } : e) }) })
    const r = await silently(() => rebuildFromCurrentWeek(moved, [], earnedPlan, LIVE, ctx(earnedPlan), { seedKey: 'keep-gate', ...rebuildKeepFor(moved, { field: 'training_days' } as never) }))
    const raised = earnedPlan.find(w => w.week_number === LIVE + 1)!.days.find(d => d.day === 'Friday')!.exercises.find(e => isMainLiftSlot(e) && e.suggested_load_kg != null)
    const landed = r.mesocycle?.find(w => w.week_number === LIVE + 1)?.days.flatMap(d => d.exercises).find(e => raised && lower(e.name) === lower(raised.name) && isMainLiftSlot(e))
    check('...and a main lift\'s earned weight moves with it', !!raised && !!landed && (landed.suggested_load_kg ?? 0) >= (raised.suggested_load_kg ?? 0) - 0.01, { raised: raised?.suggested_load_kg, landed: landed?.suggested_load_kg })
  }

  console.log('\n2. Injury: Shoulders ticked')
  {
    const hurt = { ...sam, injuries: ['shoulders'] } as UserProfile
    const pool = new Set(getConstrainedPool(hurt, [], { skipStyle: true }).map(e => lower(e.name)))
    const fresh = await rebuild(hurt, { keep: false })
    const kept = await rebuild(hurt)
    const was = newLifts(plan, fresh)
    const now = newLifts(plan, kept)
    console.log(`     new lifts ahead: re-picked ${was.length}, kept ${now.length}`)
    check('the fixture binds: his plan holds lifts a shoulder rules out', plan.some(w => w.week_number >= LIVE && w.days.some(d => lifts(d).some(e => !pool.has(lower(e.name))))))
    // NEW LIFTS ONLY WHERE THE SHOULDER TOOK ONE OF HIS OUT (restated 21 Dec 2026). This read "fewer than half a fresh
    // draw" and passed at 112 because every Monday ahead held one of his lifts TWICE (15 days), each duplicate counted as
    // kept. With one of each a day it is 131 of 240, all in places a shoulder emptied: it rules out 142 of his lifts ahead.
    const forced = plan.filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => lifts(d).filter(e => !pool.has(lower(e.name))))).length
    check('kept: new lifts only where the shoulder took one of his out, and far fewer than a fresh draw',
      now.length <= forced && forced < was.length, { was: was.length, now: now.length, forced })
    const twice = kept.filter(w => w.week_number >= LIVE).flatMap(w => w.days.filter(d => new Set(d.exercises.map(e => lower(e.name))).size !== d.exercises.length).map(d => `${w.week_number} ${d.day}`))
    check('...and no session ahead holds the same lift twice', twice.length === 0, twice.slice(0, 6))
    const ruledOut = kept.filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => lifts(d).filter(e => !pool.has(lower(e.name))).map(e => e.name)))
    check('...no lift ahead is one a shoulder rules out', ruledOut.length === 0, ruledOut.slice(0, 6))
    // Every lift that changed was one the shoulder ruled out: a lift his plan held that still suits him stays.
    const keptButFine = kept.filter(w => w.week_number >= LIVE).flatMap(w => {
      const was = plan.find(x => x.week_number === w.week_number)!
      return w.days.flatMap(d => {
        const his = was.days.find(x => lower(x.focus) === lower(d.focus) && x.exercises.length > 0)
        return lifts(his).filter(e => pool.has(lower(e.name)) && !lifts(d).some(x => lower(x.name) === lower(e.name)) && lifts(d).length >= lifts(his).length).map(e => `${w.week_number} ${d.day} ${e.name}`)
      })
    })
    check('...and no lift that still suits a sore shoulder was taken out of a session the same size', keptButFine.length === 0, keptButFine.slice(0, 6))
    const legs = (weeks: MesocycleWeek[]) => weeks.filter(w => w.week_number >= LIVE).flatMap(w => w.days.filter(d => /leg|lower/i.test(d.focus)).flatMap(d => lifts(d).map(e => lower(e.name)))).sort()
    check('...leg days keep their lifts (a shoulder does not reach them)', legs(kept).length > 0 && legs(kept).every(n => legs(plan).includes(n)), { kept: legs(kept).slice(0, 6) })
  }

  console.log('\n2b. Injury: a rehab drill the injury brings stays where the fresh plan put it')
  {
    // A drill counted only where it is a SESSION slot (a warm-up row never reaches the keep pass): the injury whose
    // plan has one binds the check.
    const drills = (weeks: MesocycleWeek[]) => weeks.filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => d.exercises.filter(e => rehab(e.name) && !isMovementPrepRow(e)).map(e => `${w.week_number}|${d.day}|${e.name}`))).sort()
    let found: { code: string; fresh: string[]; kept: string[] } | null = null
    for (const code of ['wrists', 'knees', 'ankles']) {
      const hurt = { ...sam, injuries: [code] } as UserProfile
      const fresh = drills(await rebuild(hurt, { keep: false }))
      if (fresh.length === 0) continue
      found = { code, fresh, kept: drills(await rebuild(hurt)) }
      break
    }
    console.log(`     ${found?.code}: ${found?.fresh.slice(0, 3).join(', ')}`)
    check('the fixture binds: one injury\'s fresh plan holds a rehab drill as a session exercise', !!found && found.fresh.length > 0, found?.code)
    check('...and the rebuild that keeps his lifts holds every one of them', !!found && JSON.stringify(found.kept) === JSON.stringify(found.fresh), found && { fresh: found.fresh.slice(0, 3), kept: found.kept.slice(0, 3) })
  }

  console.log('\n2c. The keep pass itself, on a day built for it: a rehab drill and an ordinary lift of the same movement')
  {
    // CONSTRUCTED (the mechanism, deterministic): the fresh day holds a rehab drill where his day held an ordinary lift
    // of the same movement and tier, and the other way round. Neither may stand in for the other.
    const base = plan.find(w => w.week_number === LIVE)!
    const day = base.days.find(d => lifts(d).length >= 2)!
    const at = day.exercises.findIndex(e => !isMovementPrepRow(e) && !isMainLiftSlot(e))
    const ordinary = day.exercises[at]
    const drill = { ...ordinary, name: 'Banded Terminal Knee Extension' }
    const swapIn = (d: WorkoutDay, e: typeof ordinary) => ({ ...d, exercises: d.exercises.map((x, i) => (i === at ? e : x)) })
    const run = async (hisSlot: typeof ordinary, freshSlot: typeof ordinary, who: UserProfile = sam) => {
      const his = [{ ...base, days: base.days.map(d => (d.day === day.day ? swapIn(d, hisSlot) : d)) }]
      const fresh = [{ ...base, days: base.days.map(d => (d.day === day.day ? swapIn(d, freshSlot) : d)) }]
      const out = await silently(() => keepHisLifts(his, fresh, (_w, n) => n === day.day, { liveWeek: LIVE, exclusions: [], profileFor: () => who }))
      return out.weeks[0].days.find(d => d.day === day.day)!.exercises.map(e => e.name)
    }
    check('the fixture binds: his ordinary lift is one he can still do', getConstrainedPool(sam, [], { skipStyle: true }).some(e => lower(e.name) === lower(ordinary.name)) && rehab(drill.name))
    check('a rehab drill the fresh plan placed is not replaced by his lift of the same movement', (await run(ordinary, drill)).includes(drill.name))
    // With the knee still sore his drill is in his pool, so only the rule keeps it out of an ordinary slot.
    const knees = { ...sam, injuries: ['knees'] } as UserProfile
    check('...his old rehab drill never stands in for an ordinary lift, even while the knee is still sore', getConstrainedPool(knees, [], { skipStyle: true }).some(e => lower(e.name) === lower(drill.name)) && !(await run(drill, ordinary, knees)).includes(drill.name))
  }

  console.log('\n2d. Pregnant, 30 weeks: a rebuild never brings a late-pregnancy move back (a hard stop)')
  {
    // His plan was made before (not pregnant); she is now 30 weeks by her due date. Days change: a keep rebuild.
    const late = (n: string) => { const e = getExerciseEntry(n); return PREGNANCY_LATE_EXCLUDED.has(n) || (!!e?.parent && PREGNANCY_LATE_EXCLUDED.has(e.parent)) }
    const pregnant = withDays({ ...sam, gender: 'female', health_conditions: ['pregnancy'], due_date: '2027-02-01' } as UserProfile, ['Monday', 'Wednesday', 'Thursday', 'Saturday'])
    const kept = await rebuild(pregnant)
    const lateAhead = (weeks: MesocycleWeek[]) => weeks.filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => d.exercises.filter(e => late(e.name)).map(e => `${w.week_number} ${d.day} ${e.name}`)))
    check('the fixture binds: his plan ahead holds late-pregnancy moves', lateAhead(plan).length > 0, lateAhead(plan).length)
    check('kept: none of them comes back into her weeks', lateAhead(kept).length === 0, lateAhead(kept).slice(0, 6))
    // ...while a pregnancy that does not reach 28 weeks inside the plan keeps them (the rule is the weeks, not the tick).
    const early = withDays({ ...sam, gender: 'female', health_conditions: ['pregnancy'], due_date: '2027-09-30' } as UserProfile, ['Monday', 'Wednesday', 'Thursday', 'Saturday'])
    const keptEarly = await rebuild(early)
    check('...and an early pregnancy (the plan ends before 28 weeks) keeps those of his still allowed', lateAhead(keptEarly).length > 0, lateAhead(keptEarly).length)
  }

  console.log('\n3. Kit: full gym to dumbbells at home')
  {
    const home = { ...sam, equipment_access: 'minimalist' } as UserProfile
    const pool = new Set(getConstrainedPool(home, [], { skipStyle: true }).map(e => lower(e.name)))
    const kept = await rebuild(home)
    const stillPossibleDropped = kept.filter(w => w.week_number >= LIVE).flatMap(w => {
      const was = plan.find(x => x.week_number === w.week_number)!
      return w.days.flatMap(d => {
        const his = was.days.find(x => lower(x.focus) === lower(d.focus) && x.exercises.length > 0)
        return lifts(his).filter(e => pool.has(lower(e.name)) && !lifts(d).some(x => lower(x.name) === lower(e.name)) && lifts(d).length >= lifts(his).length).map(e => e.name)
      })
    })
    const impossible = kept.filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => lifts(d).filter(e => !pool.has(lower(e.name))).map(e => e.name)))
    check('nothing ahead needs kit he no longer has', impossible.length === 0, impossible.slice(0, 6))
    check('...and every lift still possible at home stays', stillPossibleDropped.length === 0, stillPossibleDropped.slice(0, 6))
  }

  console.log('\n4. Session length: 45-60 to 30-45')
  {
    const shorter = { ...sam, session_duration_preference: '30-45' } as UserProfile
    const fresh = await rebuild(shorter, { keep: false })
    const kept = await rebuild(shorter)
    const now = newLifts(plan, kept)
    console.log(`     new lifts ahead: re-picked ${newLifts(plan, fresh).length}, kept ${now.length}`)
    check('kept: a shorter session holds his lifts, fewer of them, and no new ones', now.length === 0, now.slice(0, 6))
    check('...and every main lift stays', JSON.stringify(mainLifts(kept)) === JSON.stringify(mainLifts(plan)))
  }

  console.log('\n5. Goal, style, experience and the starting point may re-pick; everything else keeps')
  {
    check('goal, style, experience and the starting point re-pick', ['fitness_goal', 'training_style', 'training_experience', 'start_preference'].every(f => !rebuildKeepsLifts(f as never)))
    check('days, injuries, kit, length, recovery, conditioning, cardio days, running, other sports and known lifts keep',
      ['training_days', 'injuries', 'equipment_access', 'session_duration_preference', 'recovery_capacity', 'conditioning_preference', 'cardio_days_per_week', 'running_goal', 'concurrent_activities', 'health_conditions'].every(f => rebuildKeepsLifts(f as never)) && rebuildKeepsLifts(null))
    const goal = { ...sam, fitness_goal: 'fat_loss' } as UserProfile
    const repicked = await rebuild(goal, rebuildKeepFor(goal, detectPlanInvalidation(sam, { fitness_goal: 'fat_loss' })))
    check('a goal change through its own rule re-picks (it is a different plan)', newLifts(plan, repicked).length > 0, newLifts(plan, repicked).length)
  }

  console.log('\n6. An injury cleared brings its work back')
  {
    const hurt = { ...sam, injuries: ['shoulders'] } as UserProfile
    setRandomSource(seededRngFromKey('rebuild-keeps-lifts'))
    const hurtPlan: MesocycleWeek[] = await silently(() => generateMesocycle(hurt))
    resetRandomSource()
    const healedPool = new Set(getConstrainedPool(sam, [], { skipStyle: true }).map(e => lower(e.name)))
    const hurtPool = new Set(getConstrainedPool(hurt, [], { skipStyle: true }).map(e => lower(e.name)))
    const cause = detectPlanInvalidation(hurt, { injuries: [] })
    check('the offer names the injuries as they were', JSON.stringify(cause?.previousInjuries) === JSON.stringify(['shoulders']), cause)
    const r = await silently(() => rebuildFromCurrentWeek(sam, [], hurtPlan, LIVE, ctx(hurtPlan), { seedKey: 'keep-gate', ...rebuildKeepFor(sam, cause) }))
    const back = (r.mesocycle ?? []).filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => lifts(d).filter(e => !hurtPool.has(lower(e.name)) && healedPool.has(lower(e.name))).map(e => e.name)))
    const without = await silently(() => rebuildFromCurrentWeek(sam, [], hurtPlan, LIVE, ctx(hurtPlan), { seedKey: 'keep-gate' }))
    const backWithout = (without.mesocycle ?? []).filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => lifts(d).filter(e => !hurtPool.has(lower(e.name)) && healedPool.has(lower(e.name))).map(e => e.name)))
    console.log(`     shoulder work back: ${back.length} (without the before-profile ${backWithout.length})`)
    check('the shoulder work a cleared injury ruled out comes back', back.length > 0 && back.length > backWithout.length, { back: back.slice(0, 4), backWithout: backWithout.length })
  }

  console.log('\n7. Every road is wired')
  {
    const inval = strip(readFileSync('src/lib/plan-invalidation.ts', 'utf8'))
    check('the shared rebuild keeps his lifts unless told not to', /if \(opts\.keep !== false\)/.test(inval) && /keepAfterRebuild\(mesocycle, fresh, \{ liveWeek: currentWeek, exclusions, profileFor, before: opts\.before, planCreatedAt: context\.calendar\.planCreatedAt, loadCarries: opts\.loadCarries === true, mayRaise: opts\.mayRaise \}\)/.test(inval))
    const app = strip(readFileSync('src/App.tsx', 'utf8'))
    check('Profile\'s offer and its card read the same rule for the change that raised them', (app.match(/\.\.\.rebuildKeepFor\((?:p|profile), (?:cause|planInvalidation)\)/g) ?? []).length === 2 && /rebuildPlanFrom\(profile, rebuildPreview\?\.seedKey, planInvalidation\)/.test(app))
    const exec = strip(readFileSync('src/lib/pending-action-executor.ts', 'utf8'))
    const fn = (name: string) => exec.slice(exec.indexOf(`export async function ${name}(`), exec.indexOf('export async function', exec.indexOf(`export async function ${name}(`) + 10))
    check('the coach\'s style and goal changes re-pick; its days change keeps', /keep: rebuildKeepsLifts\('training_style'\)/.test(fn('executeStyleChange')) && /keep: rebuildKeepsLifts\('fitness_goal'\)/.test(fn('executeGoalChange')) && !/keep:/.test(fn('executeScheduleChange')))
    const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
    check('...and the coach\'s card reads the same rule as its confirm', /keep: rebuildKeepsLifts\(kind === 'propose_style_change' \? 'training_style' : kind === 'propose_goal_change' \? 'fitness_goal' : null\), loadCarries: rebuildLoadCarries\(kind === 'propose_schedule_change' \? 'training_days' : kind === 'propose_session_length' \? 'session_duration_preference' : kind === 'propose_style_change' \? 'training_style' : kind === 'propose_goal_change' \? 'fitness_goal' : null\)/.test(chat))
    const kit = strip(readFileSync('src/lib/kit-change.ts', 'utf8'))
    check('the kit list\'s rebuild keeps them (only what is no longer possible changes)', /next = await keepAfterRebuild\(mesocycle, fresh, \{[^}]*profileFor: profileForWeeks\(profileAfter, windowed, fresh, context\.calendar\.planCreatedAt, context\.calendar\.today\), planCreatedAt: context\.calendar\.planCreatedAt, loadCarries: false \}\)/.test(kit))
    const ceiling = strip(readFileSync('src/lib/ceiling-reconcile.ts', 'utf8'))
    check('...and a stated weight limit re-prices without re-picking', /const kept = await keepAfterRebuild\(mesocycle, fresh, /.test(ceiling))
    const update = strip(readFileSync('src/lib/plan-update.ts', 'utf8'))
    check('the plan update keeps them itself (once, not twice)', /pickFreshWeek: matchDeload, keep: false/.test(update) && /keepHisLifts\(plan, next, regenerated,/.test(update))
    // The coach's lasting injury and the temporary ease-off rebuild through rebuildForInjury.
    const hurt = { ...sam, injuries: [] } as UserProfile
    const targetDays = plan.filter(w => w.week_number >= LIVE).flatMap(w => w.days.map(d => ({ weekNumber: w.week_number, dayName: d.day })))
    const viaInjury = await silently(() => rebuildForInjury({ profile: hurt, injuryCode: 'shoulders', exclusions: [], mesocycle: plan, targetDays, context: ctx(plan) }))
    const injuredPool = new Set(getConstrainedPool({ ...sam, injuries: ['shoulders'] } as UserProfile, [], { skipStyle: true }).map(e => lower(e.name)))
    const legs = (weeks: MesocycleWeek[]) => weeks.filter(w => w.week_number >= LIVE).flatMap(w => w.days.filter(d => /leg|lower/i.test(d.focus)).flatMap(d => lifts(d).map(e => lower(e.name)))).sort()
    check('the coach\'s injury rebuild keeps them too: leg days unchanged, nothing a shoulder rules out', legs(viaInjury).length > 0 && legs(viaInjury).every(n => legs(plan).includes(n)) && viaInjury.filter(w => w.week_number >= LIVE).every(w => w.days.every(d => lifts(d).every(e => injuredPool.has(lower(e.name))))))
    void planDayDate
  }
}

main().then(() => {
  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
  console.log('A rebuild changes what the change is about, and keeps his exercises.\n')
}, e => { console.error(e); console.log(`\n${ran} checks ran.`); process.exit(1) })
