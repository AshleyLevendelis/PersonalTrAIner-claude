/**
 * "UPDATE MY PLAN TO THE LATEST VERSION" (his words, 11 Dec 2026: "yes add the update my plan button").
 *
 * A saved plan keeps the shape it was built with; the engine moved on. This rebuilds the rest of it with today's engine
 * through the ONE rebuild road, and keeps his place, his trained days, his bans, swaps and earned weights.
 *
 *   1  the version: an unstamped plan reads older; a stamped one does not; days behind him never count
 *   2  the trial: the card lists the shape changes, his position and what stays; an up-to-date plan says so
 *   3  Apply: position kept (week, block, phase, deload, testing week), trained days and days before today untouched
 *   4  Apply carries his ban, his swap and an earned weight
 *   5  Undo: puts the plan back; refused after ten minutes, after another change, after a set on an updated day
 *   6  the wiring: new plans and restarts are stamped; App builds one controller; the coach and the screen use it
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { buildDayGuard, planDayDate, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { swapExerciseInMesocycle, getReplacementCandidates } from '../src/lib/mesocycle-edit'
import {
  PLAN_ENGINE_VERSION, PLAN_UPDATE_WORDS, PLAN_UPDATE_UNDO_MS, dayEngineVersion, stampEngineVersion, planIsOlder,
  makePlanUpdateController, describeShapeChanges, type PlanUpdateLanding,
} from '../src/lib/plan-update'
import { makeLazyPlanUpdateController } from '../src/lib/plan-version'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

const ROOT = join(import.meta.dirname, '..')
let failures = 0
let checks = 0
function check(label: string, condition: boolean, extra?: unknown) {
  checks++
  if (condition) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const quiet = console.log
const loud = console.warn
const err = console.error
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud } }
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

// His shape of person: a gym, four days, mid-plan. The OLD plan is built as an older engine would have built it: a
// longer session, so more exercises a day (the update is "6 exercises to 5"); today's engine builds the current answer.
const ash = {
  id: 'p-update', age: 36, gender: 'male', height_cm: 180, weight_kg: 84, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  preferred_time: 'evening', bmr: 1800, tdee: 2600, equipment_access: 'full_gym', injuries: [],
  training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation', skip_calibration_week: true,
  training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    .map(d => ({ day: d, available: ['Monday', 'Tuesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
const olderEngine = { ...ash, session_duration_preference: '90+' } as UserProfile

// The plan began on Monday 2 Nov 2026; today is Thursday 26 Nov, week 4, a training day not yet trained. Monday 23
// and Tuesday 24 are trained.
const CREATED = new Date(2026, 10, 2, 0, 0, 0).toISOString()
const TODAY = '2026-11-26'
const LIVE = 4

async function main() {
  setRandomSource(seededRngFromKey('plan-update:old'))
  const old: MesocycleWeek[] = await silently(() => generateMesocycle(olderEngine))
  resetRandomSource()
  const cal: PlanCalendar = { planCreatedAt: CREATED, today: TODAY, moves: [] }
  const ctxWith = (plan: MesocycleWeek[], logged: string[]): PlanEditContext => ({
    isProtected: buildDayGuard(plan, { ...cal, loggedDates: logged, closedDates: [] }),
    constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null,
  })
  const TRAINED = ['2026-11-23', '2026-11-24']
  const ahead = { liveWeek: LIVE, planCreatedAt: CREATED, today: TODAY }

  console.log('\n1. The version')
  {
    check('the fixture: today is a week-4 training day', planDayDate(CREATED, 4, 'Thursday') === TODAY && old[3].days.some(d => d.day === 'Thursday' && d.exercises.length > 0))
    check('a day with no stamp reads version 1, and today\'s version is above it', dayEngineVersion({}) === 1 && PLAN_ENGINE_VERSION > 1)
    check('an unstamped plan reads OLDER', planIsOlder(old, ahead) === true)
    const stamped = stampEngineVersion(old, ahead)
    check('a stamped plan does not', planIsOlder(stamped, ahead) === false)
    const mon = stamped.find(w => w.week_number === 4)!.days.find(d => d.day === 'Monday')
    check('a day before today is history: never stamped', mon !== undefined && mon.engine_version === undefined, mon?.engine_version)
    check('...and earlier weeks are left as the same objects', stamped[0] === old[0] && stamped[2] === old[2])
    check('...so a plan old only BEHIND him does not read older', planIsOlder(stamped, ahead) === false && mon?.engine_version === undefined)
    check('a stamp below today\'s version reads older (the next bump offers again)', planIsOlder(stampEngineVersion(old, ahead, PLAN_ENGINE_VERSION - 1), ahead) === true)
    check('stamping does not touch the input', old.every(w => w.days.every(d => d.engine_version === undefined)))
  }

  // One controller, as App builds it: saves recorded, the plan shown, memory held outside it.
  let live = old
  const saves: MesocycleWeek[][] = []
  const memory: { landing: PlanUpdateLanding | null } = { landing: null }
  let clock = 1_000_000
  let logged = [...TRAINED]
  let saveFails = false
  const controller = (exclusions: string[] = []) => makePlanUpdateController({
    profile: ash, mesocycle: live, planCreatedAt: CREATED, exclusions, liveWeek: LIVE, today: TODAY,
    loadContext: async () => ctxWith(live, logged),
    save: async weeks => { if (saveFails) throw new Error('offline'); saves.push(weeks) },
    show: weeks => { live = weeks },
    memory, now: () => clock,
  })

  console.log('\n2. The trial: what the card says')
  const trial = await silently(() => controller().plan())
  {
    check('an older plan with changes ahead gets an offer', trial.kind === 'offer', trial)
    if (trial.kind === 'offer') {
      const all = trial.lines.join(' ')
      check('it keeps his place, in words', trial.position === PLAN_UPDATE_WORDS.position(4, old.length) && /week 4 of \d+/.test(trial.position) && /no restart/.test(trial.position))
      check('it says what stays', trial.stays === "Your logged sets, weights and swaps stay. Days you've trained aren't touched.")
      check('it starts from today', /^Starts from today/.test(trial.lines[0] ?? ''), trial.lines[0])
      check('it lists the shape day by day, read off the trial ("N exercises to M", sets each)', /Week 4, day by day: .*\d+ exercises to \d+, \d+(-\d+)? sets each/.test(all), all)
      check('a trained day is not on the list (Mon 23, Tue 24)', !/Mon 23 Nov|Tue 24 Nov/.test(all), all)
      check('nothing is written by a trial', saves.length === 0 && live === old)
    }
    const shape = describeShapeChanges(old, old, CREATED)
    check('no change, no shape line', shape.length === 0)
  }

  {
    // AN OLDER PLAN WHOSE UPDATE WOULD CHANGE NOTHING: the last week, today its last session, and he has trained it.
    const last = old[old.length - 1]
    const lastDay = [...last.days].filter(d => d.exercises.length > 0).sort((a, b) => (planDayDate(CREATED, last.week_number, b.day) ?? '').localeCompare(planDayDate(CREATED, last.week_number, a.day) ?? ''))[0]
    const endDate = planDayDate(CREATED, last.week_number, lastDay.day)!
    const endCal: PlanCalendar = { planCreatedAt: CREATED, today: endDate, moves: [] }
    const c = makePlanUpdateController({
      profile: ash, mesocycle: old, planCreatedAt: CREATED, exclusions: [], liveWeek: last.week_number, today: endDate,
      loadContext: async () => ({ isProtected: buildDayGuard(old, { ...endCal, loggedDates: [endDate], closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: endCal, constrainedUntil: null }),
      save: async () => { throw new Error('nothing may be saved') }, show: () => { throw new Error('nothing may be shown') }, memory: { landing: null },
    })
    check('the fixture: an older plan, today its last session, already trained', c.outdated === true)
    const t = await silently(() => c.plan())
    check('an older plan whose update would change nothing says it is up to date, and offers no card', t.kind === 'up_to_date' && t.text === PLAN_UPDATE_WORDS.upToDate, t)
  }

  console.log('\n3. Apply: his place, his trained days, his history')
  {
    const done = trial.kind === 'offer' ? await silently(() => controller().confirm(trial.seedKey)) : { ok: false, text: 'no offer' }
    check('Apply lands and says so', done.ok && done.text === PLAN_UPDATE_WORDS.applied, done)
    check('one save, of the whole plan, the same number of weeks', saves.length === 1 && saves[0].length === old.length)
    const after = live
    check('the plan shown is the plan saved', after === saves[0])
    check('every week keeps its number, block, label and phase', after.every((w, i) => w.week_number === old[i].week_number && w.block_number === old[i].block_number && w.label === old[i].label && w.phase_label === old[i].phase_label))
    check('...its deload and its testing week (no restart, no new testing week)', after.every((w, i) => !!w.is_deload === !!old[i].is_deload && !!w.isCalibrationWeek === !!old[i].isCalibrationWeek))
    check('weeks behind him are the same objects', [0, 1, 2].every(i => after[i] === old[i]))
    const day = (weeks: MesocycleWeek[], d: string) => weeks.find(w => w.week_number === 4)!.days.find(x => x.day === d)
    check('the days he trained this week are exactly as they were', ['Monday', 'Tuesday'].every(d => JSON.stringify(day(after, d) ?? null) === JSON.stringify(day(old, d) ?? null)))
    const changedAhead = after.filter(w => w.week_number >= 5).some((w, i) => JSON.stringify(w.days.map(d => d.exercises.map(e => e.name))) !== JSON.stringify(old[i + 4].days.map(d => d.exercises.map(e => e.name)))
      || JSON.stringify(w.days.map(d => d.exercises.length)) !== JSON.stringify(old[i + 4].days.map(d => d.exercises.length)))
    check('the weeks ahead are rebuilt', changedAhead)
    const working = (weeks: MesocycleWeek[]) => weeks.filter(w => w.week_number >= 5).reduce((n, w) => n + w.days.reduce((m, d) => m + d.exercises.length, 0), 0)
    check('...to today\'s engine (the shorter session holds fewer exercises)', working(after) < working(old), [working(old), working(after)])
    check('the update is stamped, so it is not offered again', planIsOlder(after, ahead) === false && controller().outdated === false)
    const again = await silently(() => controller().plan())
    check('...and asking again says it is up to date, offering nothing', again.kind === 'up_to_date' && again.text === 'Your plan is already up to date.')
  }

  console.log('\n4. Apply carries his ban, his swap and an earned weight')
  {
    // His choices on the old plan: a lift banned, a swap made for the block, and a weight the plan had moved up to.
    const wk5 = old.find(w => w.week_number === 5)!
    const loaded = wk5.days.flatMap(d => d.exercises.map((e, i) => ({ d: d.day, i, e }))).filter(x => x.e.suggested_load_kg != null && x.e.tier !== 'tier_0_primer')
    // THE BAN MUST BIND: a lift the update would put in his plan were it not banned (read off an update with no ban).
    const scratch = { landing: null as PlanUpdateLanding | null }
    let probe = old
    const p = makePlanUpdateController({ profile: ash, mesocycle: old, planCreatedAt: CREATED, exclusions: [], liveWeek: LIVE, today: TODAY, loadContext: async () => ctxWith(old, TRAINED), save: async () => {}, show: w => { probe = w }, memory: scratch })
    const pt = await silently(() => p.plan())
    if (pt.kind === 'offer') await silently(() => p.confirm(pt.seedKey))
    const freshNames = new Set(probe.filter(w => w.week_number >= 5).flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.tier !== 'tier_0_primer').map(e => e.name))))
    const banned = [...freshNames].find(n => n !== loaded[0].e.name) ?? ''
    check('the fixture: the update, unbanned, would put the lift he bans in his plan', probe !== old && banned !== '' && freshNames.has(banned), banned)
    // A swap: the first main lift of the week, to a candidate the swap list itself offers.
    const target = loaded[0]
    const cand = getReplacementCandidates(target.e.name, ash, [banned])[0]
    let mine = old
    if (cand) {
      for (const w of old.filter(x => x.week_number >= 5 && x.block_number === wk5.block_number)) {
        const day = w.days.find(d => d.day === target.d)
        const ix = day?.exercises.findIndex(e => e.name === target.e.name) ?? -1
        if (day && ix >= 0) mine = await silently(() => swapExerciseInMesocycle({ mesocycle: mine, profile: ash, currentWeekNumber: w.week_number, dayName: target.d, exIndex: ix, newExercise: cand.exercise, scope: 'today' }))
      }
    }
    check('the fixture: a swap was made on the old plan', !!cand && mine.some(w => w.days.some(d => d.exercises.some(e => e.swapped_for === target.e.name))))
    live = mine
    memory.landing = null
    saves.length = 0
    const c = controller([banned])
    const t = await silently(() => c.plan())
    const r = t.kind === 'offer' ? await silently(() => c.confirm(t.seedKey)) : { ok: false }
    check('it applies', r.ok, t)
    const ahead5 = live.filter(w => w.week_number >= 5)
    check('the banned lift is nowhere ahead', !ahead5.some(w => w.days.some(d => d.exercises.some(e => e.name === banned))), banned)
    const fresh = live.find(w => w.week_number === 5)!
    const swappedBack = fresh.days.some(d => d.exercises.some(e => e.name === cand?.exercise.name))
    const original = fresh.days.some(d => d.exercises.some(e => e.name === target.e.name))
    check('his swap holds where the new plan still holds that lift (never the lift he swapped away)', !original || swappedBack, { original, swappedBack, lift: target.e.name })
    // Earned: a lift kept at the same reps in the same week never comes back lighter than the old plan had it.
    let lighter = 0
    let kept = 0
    for (const w of ahead5) {
      const was = mine.find(x => x.week_number === w.week_number)!
      if (w.is_deload) continue
      for (const d of w.days) for (const e of d.exercises) {
        if (e.suggested_load_kg == null) continue
        const before = was.days.flatMap(x => x.exercises).filter(x => x.name === e.name && x.reps === e.reps && x.suggested_load_kg != null)
        if (before.length === 0) continue
        kept++
        if (e.suggested_load_kg < Math.max(...before.map(x => x.suggested_load_kg!))) lighter++
      }
    }
    check('lifts kept at the same reps keep the weight the plan had moved up to (never lighter)', kept > 0 && lighter === 0, { kept, lighter })
  }

  console.log('\n5. Undo')
  {
    check('right after Apply it can be undone', controller().canUndo())
    const before = memory.landing?.previous ?? []
    const back = await silently(() => controller().undo())
    check('Undo puts the plan back exactly, and says so', back.ok && back.text === PLAN_UPDATE_WORDS.undone && live === before && saves[saves.length - 1] === before, back)
    check('...and the plan reads older again, so it is offered again', controller().outdated === true)
    check('a second Undo has nothing to undo', !(await controller().undo()).ok)

    // Too late.
    let t = await silently(() => controller().plan())
    if (t.kind === 'offer') await silently(() => controller().confirm(t.seedKey))
    clock += PLAN_UPDATE_UNDO_MS + 1
    const late = await controller().undo()
    check('after ten minutes Undo is refused and nothing changes', !late.ok && /10 minutes/.test(late.text) && planIsOlder(live, ahead) === false, late)
    check('...canUndo agrees', controller().canUndo() === false)

    // Changed since.
    if (memory.landing) memory.landing = { ...memory.landing, at: clock }
    const updated = live
    live = updated.map(w => (w.week_number === 6 ? { ...w, days: w.days.slice(1) } : w))
    const since = await controller().undo()
    check('a newer change: Undo refused, plan untouched', !since.ok && /changed again since/.test(since.text) && live !== before, since)
    live = updated

    // Trained since on an updated day: Thursday 26 Nov (today) is rebuilt; he logs a set on it.
    const wed = !!memory.landing?.changedDays.some(d => d.weekNumber === 4 && d.dayName === 'Thursday')
    logged = [...TRAINED, TODAY]
    const trained = await controller().undo()
    check('the fixture: today\'s session was one the update changed', wed, memory.landing?.changedDays)
    check('a set logged on an updated day since: Undo refused in words, plan stays', !trained.ok && trained.text === PLAN_UPDATE_WORDS.trainedSince && live === updated, trained)
    logged = [...TRAINED]

    // A save that fails says so and changes nothing.
    saveFails = true
    const failedUndo = await silently(async () => { console.error = () => {}; try { return await controller().undo() } finally { console.error = err } })
    check('an Undo that cannot save says so, and the plan stays as shown', !failedUndo.ok && /didn't undo/.test(failedUndo.text) && live === updated)
    live = before
    memory.landing = null
    t = await silently(() => controller().plan())
    const failedApply = t.kind === 'offer' ? await silently(async () => { console.error = () => {}; try { return await controller().confirm(t.seedKey) } finally { console.error = err } }) : { ok: true, text: '' }
    check('an Apply that cannot save says so, and the plan is not changed', !failedApply.ok && failedApply.text === PLAN_UPDATE_WORDS.failed && live === before && memory.landing === null)
    saveFails = false
  }

  console.log('\n5b. The light controller App builds answers the same, and loads the rest only when asked')
  {
    const mem: { landing: PlanUpdateLanding | null } = { landing: null }
    let shown: MesocycleWeek[] | null = null
    const mk = () => ({
      profile: ash, mesocycle: old, planCreatedAt: CREATED, exclusions: [] as string[], liveWeek: LIVE, today: TODAY,
      loadContext: async () => ctxWith(old, TRAINED), save: async () => {}, show: (w: MesocycleWeek[]) => { shown = w }, memory: mem, now: () => 5,
    })
    const lazy = makeLazyPlanUpdateController(mk())
    const real = makePlanUpdateController(mk())
    check('it reads the plan as older, as the real one does', lazy.outdated === true && real.outdated === true)
    const [a, b] = await silently(() => Promise.all([lazy.plan(), real.plan()]))
    check('its trial is the real trial, word for word', a.kind === 'offer' && JSON.stringify(a) === JSON.stringify(b))
    const r = a.kind === 'offer' ? await silently(() => lazy.confirm(a.seedKey)) : { ok: false, text: '' }
    check('its Apply is the real Apply (saved, shown, remembered)', r.ok && shown !== null && mem.landing !== null)
    check('its Undo window is read from the same memory', lazy.canUndo() === true && makeLazyPlanUpdateController({ ...mk(), now: () => 5 + PLAN_UPDATE_UNDO_MS + 1 }).canUndo() === false)
    const u = await silently(() => makeLazyPlanUpdateController({ ...mk(), mesocycle: shown ?? [] }).undo())
    check('its Undo is the real Undo', u.ok && shown === old)
  }

  console.log('\n6. The wiring')
  {
    const app = code('src/App.tsx')
    check('a new plan is stamped when it is made (setup and New Plan)', /stampEngineVersion\(\s*generateMesocycle\(enrichedProfile/.test(app) || /mesocycleData = stampEngineVersion\(/.test(app))
    check('a restarted plan is stamped', /stampEngineVersion\(/.test(code('src/lib/plan-restart.ts')))
    check('App builds ONE controller and hands it to Exercise and the coach', /makeLazyPlanUpdateController\(/.test(app) && /planUpdate=\{planUpdate\}[\s\S]*planUpdate=\{planUpdate\}/.test(app))
    const chat = code('src/components/ChatAssistant.tsx')
    check('the coach\'s card is planned and confirmed through the controller, never a second rebuild', /planUpdate\.plan\(\)/.test(chat) && /planUpdate\.confirm\(/.test(chat) && /planUpdate\.undo\(\)/.test(chat))
    check('the Exercise line plans, confirms and undoes through the same controller', /planUpdate\.plan\(\)/.test(code('src/components/exercise/PlanUpdateLine.tsx')) && /\.confirm\(/.test(code('src/components/exercise/PlanUpdateLine.tsx')) && /\.undo\(\)/.test(code('src/components/exercise/PlanUpdateLine.tsx')))
    check('the controller rebuilds through the one road (rebuildFromCurrentWeek), from today', /rebuildFromCurrentWeek\([^)]*fromDate: today/.test(code('src/lib/plan-update.ts')))
  }

  console.log(`\n${checks} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
