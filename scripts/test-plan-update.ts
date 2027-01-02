/**
 * "UPDATE MY PLAN TO THE LATEST VERSION" (his words, 11 Dec 2026: "yes add the update my plan button"), and the lead's
 * review of the first build (R1-R6).
 *
 *   1  the version: per day, a day without a stamp reads as its plan; days behind him never count
 *   2  R1: a current plan stays current through every road that writes the plan (derived from the save calls)
 *   3  the trial: an older plan gets an offer read off the trial; the card says the shape, the place, what stays
 *   4  R2: the same lifts (main lift every week ahead, his accessories this block, new ones named)
 *   5  R5: his place (deload, testing week, week in block from HIS plan); paused and testing week offer nothing
 *   6  Apply: trained days, days before today, moved sessions, sessions he placed, bans, earned weights, ease-offs
 *   7  R3: a failed read means no offer and no write (plan, confirm, undo)
 *   8  R6: a stale trial is refused; the trial is cached per day and plan; Undo in the controller
 *   9  the wiring
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { execSync } from 'node:child_process'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { rebuildForInjury, rebuildForWeightBasis, substituteForInjury, type PlanEditContext } from '../src/lib/plan-adaptations'
import { rebuildFromCurrentWeek } from '../src/lib/plan-invalidation'
import { buildDayGuard, planDayDate, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { swapExerciseInMesocycle, getReplacementCandidates, banExerciseFromMesocycle, isMainLiftSlot } from '../src/lib/mesocycle-edit'
import { addExerciseToSession, removeExerciseFromSession, moveExerciseInSession } from '../src/lib/session-edit'
import { repriceForCorrectedProfile } from '../src/lib/reprice-plan'
import { emptyRestRow } from '../src/lib/pending-action-executor'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { getConstrainedPool } from '../src/lib/exercise-plan'
import { isMovementPrepRow } from '../src/lib/session-duration'
import { offerStillHolds } from '../src/lib/offer-still-holds'
import {
  PLAN_UPDATE_WORDS, PLAN_UPDATE_UNDO_MS, dayEngineVersion, stampEngineVersion, planIsOlder as older,
  makePlanUpdateController, describeShapeChanges, earnedMainKg, type PlanUpdateLanding,
} from '../src/lib/plan-update'
import { OLD_GENERATOR_VERSION as PLAN_ENGINE_VERSION } from '../src/lib/plan-version'
import { makeLazyPlanUpdateController, planStamp, type PlanUpdateMemory } from '../src/lib/plan-version'
import type { MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'
// (THE UPDATE ROAD ITSELF, old generator to old generator: run with PLAN_SOURCE=scored, whose latest version is 11. An old plan that becomes the
// session sheet's is test:blueprint-roads.)
const planIsOlder = (weeks: Parameters<typeof older>[0], at: Parameters<typeof older>[1], may?: Parameters<typeof older>[2]) => older(weeks, at, may, PLAN_ENGINE_VERSION)

const ROOT = join(import.meta.dirname, '..')
// THE OFFER (his 11 Dec ruling) needs an older plan whose missing versions are not safety fixes. Today every older plan is
// missing 6, a safety fix applied on its own (his ruling 21 Dec 2026; test:safety-fix holds that road), so this gate runs
// the offer with no safety versions, as verify:plan-update's offer sections do.
;(globalThis as { __safetyFixVersionsForTest?: number[] }).__safetyFixVersionsForTest = []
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
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; console.error = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud; console.error = err } }
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const lower = (s: string) => s.toLowerCase()
const names = (d: WorkoutDay | undefined) => (d?.exercises ?? []).filter(e => !isMovementPrepRow(e)).map(e => e.name)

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

// The plan began Monday 16 Nov 2026; today is Thursday 26 Nov, week 2 (mid-block), a training day not yet trained; Mon 23
// and Tue 24 are trained.
const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString()
const TODAY = '2026-11-26'
const LIVE = 2
const TRAINED = ['2026-11-23', '2026-11-24']

/**
 * THE SAME PROFILE, ONLY THE VERSION DIFFERENT. Today's engine builds his plan (seeded); the OLDER engine's shape is the
 * same plan with each session widened by the accessories a longer session of his adds (not his main lift), unstamped.
 * So the update's job is exactly the shape: back to today's count, his lifts kept.
 */
function olderShape(current: MesocycleWeek[], wide: MesocycleWeek[]): MesocycleWeek[] {
  return current.map((w, i) => ({
    ...w,
    days: w.days.map(d => {
      const extra = (wide[i]?.days.find(x => x.focus === d.focus)?.exercises ?? [])
        .filter(e => !isMovementPrepRow(e) && !isMainLiftSlot(e) && !d.exercises.some(x => lower(x.name) === lower(e.name)))
        .slice(0, 3)
      const { engine_version: _v, ...rest } = d
      return { ...rest, exercises: d.exercises.length > 0 ? [...d.exercises, ...extra] : d.exercises }
    }),
  }))
}

async function main() {
  setRandomSource(seededRngFromKey('plan-update:current'))
  const current: MesocycleWeek[] = stampEngineVersion(await silently(() => generateMesocycle(ash)), { liveWeek: 1 })
  resetRandomSource()
  setRandomSource(seededRngFromKey('plan-update:wide'))
  const wide: MesocycleWeek[] = await silently(() => generateMesocycle({ ...ash, session_duration_preference: '90+' } as UserProfile))
  resetRandomSource()
  const old = olderShape(current, wide)
  const cal = (today = TODAY, moves: PlanCalendar['moves'] = []): PlanCalendar => ({ planCreatedAt: CREATED, today, moves })
  const ctxWith = (plan: MesocycleWeek[], logged: string[], extra: Partial<PlanEditContext & { readFailed: boolean }> = {}, today = TODAY): PlanEditContext & { readFailed?: boolean } => ({
    isProtected: buildDayGuard(plan, { ...cal(today, extra.calendar?.moves ?? []), loggedDates: logged, closedDates: [] }),
    constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal(today, extra.calendar?.moves ?? []), constrainedUntil: null, readFailed: false, ...extra,
  })
  const ahead = { liveWeek: LIVE, planCreatedAt: CREATED, today: TODAY }

  // One controller, as App builds it.
  const memory: PlanUpdateMemory = { landing: null }
  let live = old
  const saves: MesocycleWeek[][] = []
  let clock = 1_000_000
  let logged = [...TRAINED]
  let saveFails = false
  let readFails = false
  let contextReads = 0
  let moves: PlanCalendar['moves'] = []
  let paused = false
  let exclusions: string[] = []
  function liveOf(plan: MesocycleWeek[], load = () => ctxWith(plan, logged, { readFailed: readFails, calendar: cal(TODAY, moves) }), today = TODAY, liveWeek = LIVE) {
    return {
      profile: ash, mesocycle: plan, planCreatedAt: CREATED, exclusions, liveWeek, today, paused,
      loadContext: async () => { contextReads++; return load() },
      save: async (weeks: MesocycleWeek[]) => { if (saveFails) throw new Error('offline'); saves.push(weeks) },
      show: (weeks: MesocycleWeek[]) => { live = weeks },
      memory, now: () => clock,
    }
  }
  const controller = () => makePlanUpdateController(liveOf(live))

  console.log('\n1. The version')
  {
    check('the fixture: today is a week-2 training day, mid-block', planDayDate(CREATED, LIVE, 'Thursday') === TODAY && old[LIVE - 1].days.some(d => d.day === 'Thursday' && d.exercises.length > 0) && old[LIVE].block_number === old[LIVE - 1].block_number)
    check('the fixture: the older plan carries no stamp, the current one carries today\'s', planStamp(old) === null && planStamp(current) === PLAN_ENGINE_VERSION)
    check('...and the older one has more exercises a session (the older shape)', old[5].days.reduce((n, d) => n + d.exercises.length, 0) > current[5].days.reduce((n, d) => n + d.exercises.length, 0))
    check('an older plan reads older, a current one does not', planIsOlder(old, ahead) && !planIsOlder(current, ahead))
    check('a day without a stamp reads as its plan; in an unstamped plan it reads 1', dayEngineVersion({}, PLAN_ENGINE_VERSION) === PLAN_ENGINE_VERSION && dayEngineVersion({}, null) === 1)
    check('a stamp below today\'s version reads older (the next bump offers again)', planIsOlder(stampEngineVersion(old, { liveWeek: 1 }, undefined, PLAN_ENGINE_VERSION - 1), ahead))
    const partly = stampEngineVersion(old, ahead, (w, d) => w === LIVE && d === 'Thursday')
    check('stamping can name the days (the update stamps only what it rebuilt)', partly[LIVE - 1].days.find(d => d.day === 'Thursday')?.engine_version === PLAN_ENGINE_VERSION && partly[5].days.every(d => d.engine_version === undefined))
    check('...and a plan stamped on one day reads as that stamp everywhere unstamped', !planIsOlder(partly, ahead))
    // Days behind him stamped OLDER on purpose (not left to read as the plan): weeks gone, and this week's Mon and Tue.
    const behind = old.map(w => ({ ...w, days: w.days.map(d => {
      const dt = planDayDate(CREATED, w.week_number, d.day)
      return { ...d, engine_version: dt && dt < TODAY ? 1 : PLAN_ENGINE_VERSION }
    }) }))
    check('the fixture: this week\'s trained days carry an older stamp', behind[LIVE - 1].days.some(d => d.day === 'Monday' && d.engine_version === 1))
    check('days behind him never make a plan older', !planIsOlder(behind, ahead))
  }

  console.log('\n2. R1: a current plan stays current through every road that writes it')
  {
    const ctx = ctxWith(current, TRAINED)
    const roads: [string, () => Promise<MesocycleWeek[]>][] = [
      ['a Profile or coach rebuild (rebuildFromCurrentWeek)', async () => (await rebuildFromCurrentWeek({ ...ash, fitness_goal: 'fat_loss' } as UserProfile, [], current, LIVE, ctx)).mesocycle!],
      ['a lasting injury (rebuildForInjury)', async () => rebuildForInjury({ profile: ash, injuryCode: 'knees', exclusions: [], mesocycle: current, targetDays: current.filter(w => w.week_number >= LIVE).flatMap(w => w.days.map(d => ({ weekNumber: w.week_number, dayName: d.day }))), context: ctx })],
      ['a weight basis rebuild', async () => rebuildForWeightBasis({ profile: ash, basisWeightKg: 90, exclusions: [], mesocycle: current, weekNumbers: [5, 6, 7], context: ctx })],
      ['a temporary injury (substituteForInjury)', async () => (await substituteForInjury({ mesocycle: current, profile: ash, injuryCode: 'shoulders', targetDays: [{ weekNumber: 5, dayName: 'Monday' }, { weekNumber: 5, dayName: 'Thursday' }], exclusions: [], context: ctx })).mesocycle],
      ['a swap', async () => { const d = current[4].days.find(x => x.exercises.length > 2)!; const c = getReplacementCandidates(d.exercises[2].name, ash, [])[0]; return swapExerciseInMesocycle({ mesocycle: current, profile: ash, currentWeekNumber: 5, dayName: d.day, exIndex: 2, newExercise: c.exercise, scope: 'permanent' }) }],
      ['a ban', async () => banExerciseFromMesocycle({ mesocycle: current, profile: ash, bannedName: current[4].days.find(x => x.exercises.length > 2)!.exercises[2].name, exclusions: [current[4].days.find(x => x.exercises.length > 2)!.exercises[2].name], isProtected: ctx.isProtected })],
      ['an exercise added to a rest day (a new row)', async () => addExerciseToSession({ mesocycle: current, profile: ash, weekNumber: 5, dayName: 'Saturday', entry: getExerciseEntry('Plank')!, load: null, scope: 'permanent' }).mesocycle],
      ['an exercise removed', async () => removeExerciseFromSession({ mesocycle: current, profile: ash, weekNumber: 5, dayName: current[4].days.find(x => x.exercises.length > 3)!.day, exIndex: 3, scope: 'today' }).mesocycle],
      ['an exercise moved', async () => moveExerciseInSession({ mesocycle: current, profile: ash, weekNumber: 5, dayName: current[4].days.find(x => x.exercises.length > 3)!.day, fromIndex: 3, toIndex: 2, scope: 'today' }).mesocycle],
      ['a corrected ceiling re-priced', async () => repriceForCorrectedProfile(current, ash, { ...ash, max_dumbbell_kg: 20 } as UserProfile, [5, 6, 7]).mesocycle],
      ['an empty rest row put on a day (a cardio session\'s row)', async () => current.map(w => (w.week_number === 6 ? { ...w, days: [...w.days, { ...emptyRestRow('Sunday'), exercises: [], plannedActivity: { activity: 'Walk', duration: 30 } }] } : w))],
    ]
    for (const [name, run] of roads) {
      const after = await silently(run)
      check(`${name}: still current, nothing offered`, Array.isArray(after) && after.length > 0 && !planIsOlder(after, ahead) && !makeLazyPlanUpdateController({ ...liveOf(after, () => ctx) }).outdated)
    }
    // EACH ROAD, DERIVED: every file that saves the plan is one this section drives or one that only copies days.
    const savers = execSync(`grep -rlE "saveMesocycle\\(|saveMesocycleWeek\\(|saveScopedEdit\\(|saveWeeks\\(|savePlan\\(|writeForApp\\(|sendWeeks\\(" src --include=*.ts --include=*.tsx`, { cwd: ROOT }).toString().trim().split('\n').filter(f => !/mesocycle-persistence\.ts$/.test(f)).sort()
    // Each saver, and why it keeps a current plan current: it writes back weeks of the plan it was handed (a copied or
    // spliced day reads as the plan's stamp), or it is a road driven above.
    const reviewed: Record<string, string> = {
      'src/App.tsx': 'new plan stamped; rebuildPlanFrom drives rebuildFromCurrentWeek (driven above); edits are spliced',
      'src/components/exercise/TodayPanel.tsx': 'saves edits of the plan it was handed',
      'src/lib/beat-target-offer.ts': 're-prices weights in weeks of the plan',
      'src/lib/block-consistency.ts': 'patches weeks of the plan',
      'src/lib/block-review.ts': 'patches weeks of the plan',
      'src/lib/calibration-anchor.ts': 're-prices weights in weeks of the plan',
      'src/lib/ceiling-reconcile.ts': 'rebuildAgainstProfile (the road driven above)',
      'src/lib/kit-change.ts': 'rebuildAgainstProfile and slot substitution (driven above)',
      'src/lib/load-suggestions.ts': 'patches weights in weeks of the plan',
      'src/lib/pending-action-executor.ts': 'the coach: rebuildFromCurrentWeek, swaps, adds, an emptyRestRow (driven above)',
      'src/lib/plan-live.ts': 'the queue every other row here writes through: whole days as it was handed them (test:plan-queue 7d-7e: an update stamps only days that landed)',
      'src/lib/reforecast.ts': 're-prices weights in weeks of the plan it read (through the beat-target writer); its Undo puts back weeks as they were',
      'src/lib/plan-adaptations-store.ts': 'substitution and rebuild for an injury (driven above)',
      'src/lib/screen-ban.ts': 'banExerciseFromMesocycle (driven above)',
      'src/lib/screen-edit-undo.ts': 'puts back weeks of the plan as they were',
      'src/lib/screen-session-save.ts': 'saves a session edit (add, remove, move: driven above)',
      'src/lib/screen-swap.ts': 'swapExerciseInMesocycle (driven above)',
      'src/lib/weight-basis-offer.ts': 'rebuildForWeightBasis (driven above)',
    }
    const unreviewed = savers.filter(f => !(f in reviewed))
    check('every file that saves the plan is a road this gate has a reason for (a new saver fails until added)', unreviewed.length === 0, unreviewed)
    check('...and the list is read off the code (a real number of savers)', savers.length >= 8, savers.length)
  }


  console.log('\n3. The trial: what the card says')
  const trial = await silently(() => controller().plan())
  {
    check('an older plan gets an offer', trial.kind === 'offer', trial)
    if (trial.kind === 'offer') {
      const all = trial.lines.join(' ')
      check('it keeps his place, in words', trial.position === PLAN_UPDATE_WORDS.position(LIVE, old.length))
      check('it says what stays', trial.stays === "Your logged sets, weights and swaps stay. Days you've trained aren't touched.")
      check('it starts from today', /^Starts from today/.test(trial.lines[0] ?? ''), trial.lines[0])
      check('it lists the shape day by day ("N exercises to M")', /Week 2, day by day: .*\d+ exercises to \d+, \d+(-\d+)? sets each/.test(all), all)
      check('it says his lifts stay', all.includes(PLAN_UPDATE_WORDS.sameLifts))
      check('a trained day is not on the list (Mon 23, Tue 24)', !/Mon 23 Nov|Tue 24 Nov/.test(all), all)
      check('nothing is written by a trial', saves.length === 0 && live === old)
    }
    const reads = contextReads
    const again = await silently(() => controller().plan())
    check('R6: the day\'s trial is kept (the same plan asks nothing again)', contextReads === reads && JSON.stringify(again) === JSON.stringify(trial))
  }

  console.log('\n4. R2: the same lifts, the new shape')
  const applied = trial.kind === 'offer' ? await silently(() => controller().confirm(trial.seedKey)) : { ok: false, text: 'no offer' }
  const after = live
  {
    check('Apply lands and says so', applied.ok && applied.text === PLAN_UPDATE_WORDS.applied, applied)
    const block = old.find(w => w.week_number === LIVE)!.block_number
    let mainKept = 0, mainChanged: string[] = [], extraAccessories: string[] = [], fewer = 0, newOnes = 0
    for (const w of after.filter(x => x.week_number >= LIVE)) {
      const was = old.find(x => x.week_number === w.week_number)!
      for (const d of w.days) {
        const date = planDayDate(CREATED, w.week_number, d.day)
        if (date && date < TODAY) continue
        const wd = was.days.find(x => x.focus === d.focus && x.exercises.length > 0) ?? was.days.find(x => x.day === d.day)
        if (!wd || d.exercises.length === 0) continue
        const m = d.exercises.find(isMainLiftSlot)
        const mw = wd.exercises.find(isMainLiftSlot)
        if (m && mw) { if (lower(m.name) === lower(mw.name)) mainKept++; else mainChanged.push(`${w.week_number} ${d.day}: ${mw.name} -> ${m.name}`) }
        {
          const leftover = wd.exercises.filter(e => !isMovementPrepRow(e) && !d.exercises.some(x => lower(x.name) === lower(e.name)))
          for (const e of d.exercises.filter(x => !isMovementPrepRow(x) && !wd.exercises.some(y => lower(y.name) === lower(x.name)))) {
            if (leftover.some(l => l.movement_pattern && l.movement_pattern === e.movement_pattern)) extraAccessories.push(`${w.week_number} ${d.day}: ${e.name}`)
            else newOnes++
          }
          if (names(d).length < names(wd).length) fewer++
        }
      }
    }
    check('every main lift ahead is his (the whole plan)', mainKept > 5 && mainChanged.length === 0, { mainKept, mainChanged: mainChanged.slice(0, 4) })
    // HIS MAIN LIFT'S WEIGHT IS NEVER LOWERED (the lead's ruling): at the same reps his number, at other reps the same
    // effort; a deload is the generator's. Within one plate step (rounding to a real weight).
    const lowered: string[] = []
    let compared = 0
    for (const w of after.filter(x => x.week_number >= LIVE && !x.is_deload)) {
      const was = old.find(x => x.week_number === w.week_number)!
      for (const d of w.days) {
        const date = planDayDate(CREATED, w.week_number, d.day)
        if (date && date < TODAY) continue
        const m = d.exercises.find(isMainLiftSlot)
        const hisDay = was.days.find(x => x.focus === d.focus && x.exercises.length > 0) ?? was.days.find(x => x.day === d.day)
        const hm = hisDay?.exercises.find(isMainLiftSlot)
        const floor = hm && m ? earnedMainKg(hm, m.reps) : null
        if (floor == null || m?.suggested_load_kg == null) continue
        compared++
        if (m.suggested_load_kg < floor - 2.5) lowered.push(`${w.week_number} ${d.day} ${m.name}: ${hm!.suggested_load_kg}x${hm!.reps} -> ${m.suggested_load_kg}x${m.reps}`)
      }
    }
    check('his main lift\'s weight is never lowered by the new shape (same effort at the new reps)', compared > 5 && lowered.length === 0, { compared, lowered: lowered.slice(0, 4) })
    check('the conversion: same reps keeps his number; more reps, the same effort is lighter; fewer, heavier', earnedMainKg({ suggested_load_kg: 100, reps: '6-8' }, '6-8') === 100 && (earnedMainKg({ suggested_load_kg: 100, reps: '6-8' }, '10-12') ?? 999) < 100 && (earnedMainKg({ suggested_load_kg: 100, reps: '10-12' }, '6-8') ?? 0) > 100)
    check('a new exercise comes in only where none of his with that movement is left on the day', extraAccessories.length === 0, extraAccessories.slice(0, 6))
    check('...in the new, shorter shape', fewer > 0, fewer)
    if (trial.kind === 'offer') check('...and a new one is named on the card', newOnes === 0 || /New, where none of yours fits: /.test(trial.lines.join(' ')), { newOnes })
    const nextBlock = after.find(w => w.week_number > LIVE && w.block_number !== block)
    check('the fixture: there is a later block', !!nextBlock)
    // FROM THE NEXT BLOCK, HIS PLAN'S OWN ROTATION: that block's accessories are the ones his plan already had for it.
    let rotated = 0, his = 0
    for (const w of after.filter(x => x.block_number !== block && x.week_number > LIVE)) {
      const was = old.find(x => x.week_number === w.week_number)!
      for (const d of w.days) {
        const wd = was.days.find(x => x.focus === d.focus && x.exercises.length > 0)
        if (!wd) continue
        const leftover = wd.exercises.filter(e => !isMovementPrepRow(e) && !d.exercises.some(x => lower(x.name) === lower(e.name)))
        for (const e of d.exercises.filter(x => !isMovementPrepRow(x))) {
          if (names(wd).includes(e.name)) his++
          else if (leftover.some(l => l.movement_pattern && l.movement_pattern === e.movement_pattern)) rotated++
        }
      }
    }
    check('from the next block, the accessories his plan already had for it (his rotation, not a fresh one)', his > 10 && rotated === 0, { his, rotated })
    check('weeks behind him are the same objects', after[0] === old[0])
    check('the days he trained this week are exactly as they were', ['Monday', 'Tuesday'].every(d => JSON.stringify(after[LIVE - 1].days.find(x => x.day === d)) === JSON.stringify(old[LIVE - 1].days.find(x => x.day === d))))
    check('the update is stamped, so it is not offered again', !planIsOlder(after, ahead) && !controller().outdated)
    const asks = await silently(() => controller().plan())
    check('...and asking again says it is up to date', asks.kind === 'up_to_date' && asks.text === 'Your plan is already up to date.', asks)
    check('only the days it rebuilt carry the stamp (a kept day keeps its own)', after[LIVE - 1].days.find(d => d.day === 'Monday')?.engine_version === undefined && after[5].days.some(d => d.engine_version === PLAN_ENGINE_VERSION))
  }

  console.log('\n5. R5: his place')
  {
    check('every week keeps its number, block, label and phase', after.every((w, i) => w.week_number === old[i].week_number && w.block_number === old[i].block_number && w.label === old[i].label && w.phase_label === old[i].phase_label))
    check('...his deload, testing-week and week-in-block flags', after.every((w, i) => !!w.is_deload === !!old[i].is_deload && !!w.isCalibrationWeek === !!old[i].isCalibrationWeek && w.week_in_block === old[i].week_in_block))
    // "LEAVE IT": his plan's deload sits where the fresh one's does not. The flags are his, and the deload is a deload.
    const shifted = old.map(w => (w.week_number === 6 ? { ...w, is_deload: true } : w))
    memory.landing = null; memory.trial = undefined
    const c = makePlanUpdateController(liveOf(shifted))
    const t = await silently(() => c.plan())
    let shownShift: MesocycleWeek[] | null = null
    const lv = liveOf(shifted); lv.show = (w: MesocycleWeek[]) => { shownShift = w }
    const r = t.kind === 'offer' ? await silently(() => makePlanUpdateController(lv).confirm(t.seedKey)) : null
    const w6 = (shownShift as MesocycleWeek[] | null)?.find(w => w.week_number === 6)
    const w5 = (shownShift as MesocycleWeek[] | null)?.find(w => w.week_number === 5)
    const sets = (w?: MesocycleWeek) => (w?.days ?? []).reduce((n, d) => n + d.exercises.reduce((m, e) => m + e.sets, 0), 0)
    check('a week he has as a deload stays a deload, with a deload\'s work (fewer sets than the week before)', !!r?.ok && !!w6?.is_deload && sets(w6) < sets(w5), { ok: r?.ok, deload: w6?.is_deload, s6: sets(w6), s5: sets(w5) })
    check('...and keeps its own week in the block (the content came from another week of the fresh plan)', w6?.week_in_block === shifted[5].week_in_block, [w6?.week_in_block, shifted[5].week_in_block])
    // Paused, and the testing week: nothing offered.
    paused = true; memory.trial = undefined
    const p = await silently(() => makePlanUpdateController(liveOf(old)).plan())
    check('a paused plan is offered nothing, and says why', p.kind === 'not_now' && p.reason === 'paused' && !makeLazyPlanUpdateController(liveOf(old)).outdated, p)
    paused = false
    const testing = old.map(w => (w.week_number === 1 ? { ...w, isCalibrationWeek: true } : w))
    const tw = await silently(() => makePlanUpdateController({ ...liveOf(testing), liveWeek: 1, today: '2026-11-19' }).plan())
    check('in the testing week nothing is offered (after it, it is)', tw.kind === 'not_now' && tw.reason === 'testing_week' && !makeLazyPlanUpdateController({ ...liveOf(testing), liveWeek: 1, today: '2026-11-19' }).outdated && makeLazyPlanUpdateController(liveOf(testing)).outdated, tw)
    const none = await silently(() => makePlanUpdateController({ ...liveOf(old), liveWeek: old.length + 1, today: '2027-03-01' }).plan())
    check('past the last week: a typed "no weeks left", not error text', none.kind === 'no_weeks', none)
  }

  console.log('\n6. Apply keeps what he has done and chosen')
  {
    // A moved session still owed, a running ease-off, a session he placed, a banned lift, an earned weight.
    // On a day the new plan fills too (its optional-cardio rest day), so only "he placed it" keeps it.
    const placed = old.map(w => (w.week_number === 6 ? { ...w, days: w.days.map(d => (d.day === 'Wednesday' ? { ...d, focus: 'Swim', exercises: [], is_scheduled: true, recommendedCardio: undefined, plannedActivity: { activity: 'Swim', duration: 30, placed_by_person: true } } : d)) } : w))
    check('the fixture: the new plan has its own Wednesday row that week', !!current[5].days.find(d => d.day === 'Wednesday'))
    const wk5 = placed.find(w => w.week_number === 5)!
    const thu = wk5.days.find(d => d.day === 'Thursday')!
    const mainThu = thu.exercises.find(isMainLiftSlot)!
    const earned = placed.map(w => (w.week_number === 5 ? { ...w, days: w.days.map(d => (d.day === 'Thursday' ? { ...d, exercises: d.exercises.map(e => (e === mainThu ? { ...e, suggested_load_kg: (e.suggested_load_kg ?? 40) + 25 } : e)) } : d)) } : w))
    // A BAN THAT BINDS: an accessory of his in THIS block (next week's Thursday), which the update would otherwise keep.
    const thisBlockThu = placed.find(w => w.week_number === LIVE + 1)!.days.find(d => d.day === 'Thursday')!
    const banned = names(thisBlockThu).filter(n => n !== thisBlockThu.exercises.find(isMainLiftSlot)?.name)[0]
    const owedDate = planDayDate(CREATED, 5, 'Friday')!
    moves = [{ fromDate: planDayDate(CREATED, 5, 'Tuesday')!, toDate: owedDate }]
    exclusions = [banned]
    memory.landing = null; memory.trial = undefined; saves.length = 0
    let shown: MesocycleWeek[] = earned
    const lv = liveOf(earned); lv.show = (w: MesocycleWeek[]) => { shown = w }
    const c = makePlanUpdateController(lv)
    const t = await silently(() => c.plan())
    const r = t.kind === 'offer' ? await silently(() => c.confirm(t.seedKey)) : { ok: false }
    check('it applies', r.ok, t)
    const wed = shown.find(w => w.week_number === 6)?.days.find(d => d.day === 'Wednesday')
    check('a cardio session he put on a day stays exactly', !!wed && JSON.stringify(wed) === JSON.stringify(earned.find(w => w.week_number === 6)!.days.find(d => d.day === 'Wednesday')))
    check('the session moved and still owed (week 5 Tuesday\'s, moved to Friday) stays as it was', JSON.stringify(shown[4].days.find(d => d.day === 'Tuesday')) === JSON.stringify(earned[4].days.find(d => d.day === 'Tuesday')))
    check('the banned lift is nowhere ahead', !shown.filter(w => w.week_number >= LIVE).some(w => w.days.some(d => d.exercises.some(e => lower(e.name) === lower(banned)))), banned)
    // RE-ANCHORED 12 Dec 2026 (the version moved to 3, and with it the seed): which lift fills the banned one's place
    // follows the seed (another of his, or a new one). The property: a lift ahead that is not his is named as new, and
    // with none the card does not say so.
    // His lifts are his for THAT week (the keep pass keeps each block's own accessories), so "not his" is per week.
    const hisIn = (wk: number) => new Set((earned.find(w => w.week_number === wk)?.days ?? []).flatMap(d => d.exercises.map(e => lower(e.name))))
    const newAhead = shown.filter(w => w.week_number >= LIVE).flatMap(w => { const his = hisIn(w.week_number); return w.days.flatMap(d => d.exercises.filter(e => !isMovementPrepRow(e) && !his.has(lower(e.name))).map(e => e.name)) })
    if (t.kind === 'offer') check('...and what replaced it is named as new when it is not his', /New, where none of yours fits/.test(t.lines.join(' ')) === newAhead.length > 0, { newAhead: newAhead.slice(0, 4), lines: t.lines })
    const newMain = shown[4].days.find(d => d.day === 'Thursday')?.exercises.find(isMainLiftSlot)
    check('a weight the plan had moved up to is kept (his main lift, the same reps)', !!newMain && newMain.name === mainThu.name && (newMain.reps !== mainThu.reps || (newMain.suggested_load_kg ?? 0) >= (mainThu.suggested_load_kg ?? 0) + 25), { was: (mainThu.suggested_load_kg ?? 40) + 25, now: newMain?.suggested_load_kg, reps: [mainThu.reps, newMain?.reps] })
    moves = []; exclusions = []
    // A running ease-off: the weeks it reaches are built against the knee flag.
    memory.landing = null; memory.trial = undefined
    let eased: MesocycleWeek[] = old
    const elv = liveOf(old, () => ({ ...ctxWith(old, logged), constraints: { temporaryInjuries: ['knees'], temporaryEquipment: null }, constrainedUntil: '2026-12-06' }))
    elv.show = (w: MesocycleWeek[]) => { eased = w }
    const ec = makePlanUpdateController(elv)
    const et = await silently(() => ec.plan())
    const er = et.kind === 'offer' ? await silently(() => ec.confirm(et.seedKey)) : { ok: false }
    const kneePool = new Set(getConstrainedPool({ ...ash, injuries: ['knees'] } as UserProfile, [], { skipStyle: true }).map(e => lower(e.name)))
    const kneeLoaded = (weeks: MesocycleWeek[]) => weeks.filter(w => w.week_number === LIVE + 1).flatMap(w => w.days.flatMap(d => d.exercises.filter(e => !isMovementPrepRow(e) && !kneePool.has(lower(e.name))).map(e => e.name)))
    check('the fixture: his plan has knee-loading lifts in the week the ease-off reaches', kneeLoaded(old).length > 0, kneeLoaded(old))
    check('with a knee ease-off running, Apply carries it (none of his knee-loading lifts comes back that week)', er.ok && kneeLoaded(eased).length === 0, kneeLoaded(eased))
    // NO PLAN START (B6 fourth review, 1): App can hand the update no start date. The weeks are read as eased, never free,
    // through the road's own profileForWeeks (its own copy had read every week as free there).
    memory.landing = null; memory.trial = undefined
    let undatedEased: MesocycleWeek[] = old
    const ulv = { ...liveOf(old, () => ({ ...ctxWith(old, logged), constraints: { temporaryInjuries: ['knees'], temporaryEquipment: null }, constrainedUntil: '2026-12-06' })), planCreatedAt: undefined }
    ulv.show = (w: MesocycleWeek[]) => { undatedEased = w }
    const ut = await silently(() => makePlanUpdateController(ulv).plan())
    const ur = ut.kind === 'offer' ? await silently(() => makePlanUpdateController(ulv).confirm(ut.seedKey)) : { ok: false }
    check('with a knee ease-off running and NO plan start, Apply still carries it (no knee-loading lift of his comes back)', ur.ok && kneeLoaded(undatedEased).length === 0, { ok: ur.ok, kind: ut.kind, back: kneeLoaded(undatedEased) })
    // Today's session running / sets logged: today is not touched.
    memory.landing = null; memory.trial = undefined
    logged = [...TRAINED, TODAY]
    let todayRun: MesocycleWeek[] = old
    const tlv = liveOf(old); tlv.show = (w: MesocycleWeek[]) => { todayRun = w }
    const tc = makePlanUpdateController(tlv)
    const tt = await silently(() => tc.plan())
    if (tt.kind === 'offer') await silently(() => tc.confirm(tt.seedKey))
    check('with today\'s sets logged, today\'s session is exactly as it was', JSON.stringify(todayRun[LIVE - 1].days.find(d => d.day === 'Thursday')) === JSON.stringify(old[LIVE - 1].days.find(d => d.day === 'Thursday')))
    logged = [...TRAINED]
    // A mid-week start: the plan began on a Thursday.
    const midCreated = new Date(2026, 10, 19, 18, 30, 0).toISOString()
    memory.landing = null; memory.trial = undefined
    const mlv = { ...liveOf(old), planCreatedAt: midCreated }
    let mid: MesocycleWeek[] = old
    mlv.show = (w: MesocycleWeek[]) => { mid = w }
    const mc = makePlanUpdateController(mlv)
    const mt = await silently(() => mc.plan())
    if (mt.kind === 'offer') await silently(() => mc.confirm(mt.seedKey))
    check('a plan begun midweek keeps its start date and every day before today', mt.kind === 'offer' && mid !== old && mid.filter(w => w.week_number < LIVE).every((w, i) => w === old[i]))
  }

  {
    // UP TO DATE BY VERSION, counting only days the update may change: a current plan whose only older day is a session
    // moved and still owed is up to date.
    const owedDay = planDayDate(CREATED, 5, 'Tuesday')!
    const one = current.map(w => (w.week_number === 5 ? { ...w, days: w.days.map(d => (d.day === 'Tuesday' ? { ...d, engine_version: 1 } : d)) } : w))
    moves = [{ fromDate: owedDay, toDate: planDayDate(CREATED, 5, 'Saturday')! }]
    memory.trial = undefined
    const t = await silently(() => makePlanUpdateController(liveOf(one)).plan())
    check('the only older day is a moved session still owed: up to date, nothing offered', t.kind === 'up_to_date', t)
    moves = []
    memory.trial = undefined
  }

  {
    // NOTHING HE WOULD SEE CHANGES (the lead's ruling): no card, the days ahead quietly marked current, once. The fixture:
    // the very plan today's update made, with its stamps taken off (a plan already in today's shape, read as older).
    const unstamped = after.map(w => ({ ...w, days: w.days.map(d => { const { engine_version: _v, ...rest } = d; return rest }) }))
    memory.trial = undefined; memory.landing = null; saves.length = 0
    let marked: MesocycleWeek[] | null = null
    const lv = liveOf(unstamped); lv.show = (w: MesocycleWeek[]) => { marked = w }
    const t = await silently(() => makePlanUpdateController(lv).plan())
    const m = marked as MesocycleWeek[] | null
    check('an older plan whose update would change nothing he sees: no offer, up to date', t.kind === 'up_to_date', t.kind === 'offer' ? t.lines : t)
    check('...its days ahead quietly marked current (saved), with no Undo to show', saves.length === 1 && !!m && !planIsOlder(m, ahead) && memory.landing === null)
    check('...and what he sees is exactly what he had', !!m && JSON.stringify(m.map(w => w.days.map(d => { const { engine_version: _v, ...rest } = d; return rest }))) === JSON.stringify(unstamped.map(w => w.days)))
    saves.length = 0; memory.trial = undefined
  }

  {
    // THE SAME SESSION FROM ANOTHER DRAW: the plan today's update makes, read as older, with one day ahead as another
    // draw of the same session would leave it (a set moved from one accessory to another, the same lifts). The day is
    // the same session, so it stays his and he is offered nothing.
    const unstamped = after.map(w => ({ ...w, days: w.days.map(d => { const { engine_version: _v, ...rest } = d; return rest }) }))
    const w7 = unstamped.find(w => w.week_number === LIVE + 1)!
    const di = w7.days.findIndex(d => d.exercises.filter(e => !isMovementPrepRow(e) && e.sets > 2).length >= 2)
    const ex = w7.days[di].exercises.map(e => ({ ...e }))
    const movable = ex.map((e, i) => i).filter(i => !isMovementPrepRow(ex[i]) && ex[i].sets > 2)
    ex[movable[movable.length - 1]].sets -= 1; ex[movable[movable.length - 2]].sets += 1
    w7.days[di] = { ...w7.days[di], exercises: ex }
    memory.trial = undefined; memory.landing = null; saves.length = 0
    const t = await silently(() => makePlanUpdateController(liveOf(unstamped)).plan())
    check('the fixture moved a set on a day ahead', movable.length >= 2, movable)
    check('the same session from another draw: no offer, up to date', t.kind === 'up_to_date', t.kind === 'offer' ? t.lines : t)
    saves.length = 0; memory.trial = undefined
  }

  console.log('\n7. R3: could not check, nothing done')
  {
    memory.landing = null; memory.trial = undefined; saves.length = 0
    live = old
    readFails = true
    const t = await silently(() => controller().plan())
    check('a failed read: no offer, in words', t.kind === 'error' && t.text === "Couldn't check your plan right now. Try again in a moment.", t)
    readFails = false
    const ok = await silently(() => controller().plan())
    readFails = true
    const r = ok.kind === 'offer' ? await silently(() => controller().confirm(ok.seedKey)) : { ok: true, text: '' }
    check('a failed read at Apply: nothing written, said', !r.ok && r.text === PLAN_UPDATE_WORDS.couldNotCheck && saves.length === 0 && live === old)
    readFails = false
    const r2 = ok.kind === 'offer' ? await silently(() => controller().confirm(ok.seedKey)) : { ok: false, text: '' }
    readFails = true
    const u = await silently(() => controller().undo())
    check('a failed read at Undo: nothing put back, said', r2.ok && !u.ok && u.text === PLAN_UPDATE_WORDS.couldNotCheck && live !== old)
    readFails = false
  }

  console.log('\n8. R6: stale, cache, Undo')
  {
    const stale = await silently(() => controller().confirm('plan-update:p-update:v2:2026-11-25'))
    check('a trial from another day is not applied', !stale.ok && 'stale' in stale && !!stale.stale && stale.text === PLAN_UPDATE_WORDS.stale, stale)
    const holds = await offerStillHolds('propose_plan_update', { fromDate: TODAY, fromWeek: LIVE, planCreatedAt: CREATED }, { profileId: 'p', today: TODAY, planForDate: () => [], weekOf: () => LIVE, mesocycle: old })
    const stillAfter = await offerStillHolds('propose_plan_update', { fromDate: TODAY, fromWeek: LIVE, planCreatedAt: CREATED }, { profileId: 'p', today: TODAY, planForDate: () => [], weekOf: () => LIVE, mesocycle: after })
    const yesterday = await offerStillHolds('propose_plan_update', { fromDate: '2026-11-25', fromWeek: LIVE, planCreatedAt: CREATED }, { profileId: 'p', today: TODAY, planForDate: () => [], weekOf: () => LIVE, mesocycle: old })
    check('the coach\'s card holds while the plan is older, today; stale once updated or on another day', holds && !stillAfter && !yesterday, { holds, stillAfter, yesterday })
    check('the Undo lives in the controller (a new controller still has it, the line and the card read one slot)', makeLazyPlanUpdateController(liveOf(live)).canUndo() && makeLazyPlanUpdateController(liveOf(live)).lastApplied() === PLAN_UPDATE_WORDS.applied)
    const updated = live
    const before = memory.landing?.previous ?? []
    // A set logged on a day the update changed (today, Thursday): refused.
    logged = [...TRAINED, TODAY]
    const trained = await silently(() => controller().undo())
    check('the fixture: today\'s session was one the update changed', !!memory.landing?.changedDays.some(d => d.weekNumber === LIVE && d.dayName === 'Thursday'))
    check('a set logged on an updated day since: Undo refused in words, plan stays', !trained.ok && trained.text === PLAN_UPDATE_WORDS.trainedSince && live === updated, trained)
    logged = [...TRAINED]
    live = updated.map(w => (w.week_number === 6 ? { ...w, days: w.days.slice(1) } : w))
    const since = await silently(() => controller().undo())
    check('a newer change: Undo refused, plan untouched', !since.ok && /changed again since/.test(since.text), since)
    live = updated
    clock += PLAN_UPDATE_UNDO_MS + 1
    const late = await silently(() => controller().undo())
    check('after ten minutes Undo is refused, and canUndo agrees', !late.ok && /10 minutes/.test(late.text) && !controller().canUndo())
    clock -= PLAN_UPDATE_UNDO_MS + 1
    saveFails = true
    const failedUndo = await silently(() => controller().undo())
    check('an Undo that cannot save says so, and the plan stays as shown', !failedUndo.ok && /didn't undo/.test(failedUndo.text) && live === updated)
    saveFails = false
    const back = await silently(() => controller().undo())
    check('Undo puts the plan back exactly, and says so', back.ok && back.text === PLAN_UPDATE_WORDS.undone && live === before && saves[saves.length - 1] === before, back)
    check('...the slot is empty, and the plan is offered again', !controller().canUndo() && controller().outdated)
    saveFails = true
    memory.trial = undefined
    const t = await silently(() => controller().plan())
    const failedApply = t.kind === 'offer' ? await silently(() => controller().confirm(t.seedKey)) : { ok: true, text: '' }
    check('an Apply that cannot save says so, and the plan is not changed', !failedApply.ok && failedApply.text === PLAN_UPDATE_WORDS.failed && live === before && memory.landing === null)
    saveFails = false
    const shape = describeShapeChanges(old, old, CREATED)
    check('no change, no shape line', shape.length === 0)
    const cardioDay = describeShapeChanges(old, old.map(w => (w.week_number === 5 ? { ...w, days: w.days.map(d => (d.day === 'Thursday' ? { ...d, exercises: [], plannedActivity: { activity: 'Bike', duration: 30 } } : d)) } : w)), CREATED).join(' ')
    check('R4: a session that becomes cardio is named a cardio day, never a rest day', /becomes a cardio day \(Bike, 30 min\)/.test(cardioDay) && !/rest day/.test(cardioDay), cardioDay)
  }

  console.log('\n8b. F7 (B5e): the main slot follows the fresh plan\'s scheduled base-or-variation')
  {
    // AN OLDER PLAN MADE BEFORE THE VARIATION: his main lift is the base in every block. "Update my plan" must give him
    // the fresh plan's variation in the blocks that take one (an intermediate: 2 and 4), and his base where it schedules
    // the base. Built from the current plan by putting each scheduled variation back to the base it replaced.
    const { variationNote, MAIN_LIFT_VARIATIONS, blockTakesVariation } = await import('../src/lib/main-lift-variation')
    const baseOf = (e: { name: string; selection_note?: string }) => Object.keys(MAIN_LIFT_VARIATIONS).find(b => e.selection_note === variationNote(e.name, b))
    let undone = 0
    const preVariation: MesocycleWeek[] = old.map(w => ({ ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(e => {
      const b = isMainLiftSlot(e) ? baseOf(e) : undefined
      if (!b) return e
      undone++
      const { selection_note: _n, ...rest } = e
      return { ...rest, name: b, id: getExerciseEntry(b)?.id ?? rest.id }
    }) })) }))
    memory.landing = null; memory.trial = undefined
    let shownPre: MesocycleWeek[] | null = null
    const lvPre = liveOf(preVariation); lvPre.show = (w: MesocycleWeek[]) => { shownPre = w }
    const tPre = await silently(() => makePlanUpdateController(liveOf(preVariation)).plan())
    const rPre = tPre.kind === 'offer' ? await silently(() => makePlanUpdateController(lvPre).confirm(tPre.seedKey)) : null
    let varied = 0, baseKept = 0
    const wrong: string[] = []
    for (const w of ((shownPre as MesocycleWeek[] | null) ?? []).filter(x => x.week_number > LIVE)) {
      const was = preVariation.find(x => x.week_number === w.week_number)!
      for (const d of w.days) {
        const m = d.exercises.find(isMainLiftSlot)
        const hm = (was.days.find(x => x.day === d.day)?.exercises ?? []).find(isMainLiftSlot)
        if (!m || !hm) continue
        const vars = MAIN_LIFT_VARIATIONS[hm.name] ?? []
        const takes = blockTakesVariation(ash.training_experience, (w.block_number ?? 1) - 1) && vars.length > 0
        if (takes && vars.includes(m.name)) varied++
        else if (!takes && lower(m.name) === lower(hm.name)) baseKept++
        else if (takes && lower(m.name) === lower(hm.name)) wrong.push(`${w.week_number} ${d.day}: kept ${hm.name} in a variation block`)
        else wrong.push(`${w.week_number} ${d.day}: ${hm.name} -> ${m.name}`)
      }
    }
    check('8b-a. the case binds: the older plan held the base where today\'s schedules a variation', undone > 0, undone)
    check('8b-b. Update my plan: the variation is back in the blocks that take one, his base lift in the others, nothing else changed',
      !!rPre?.ok && varied > 0 && baseKept > 0 && wrong.length === 0, { ok: rPre?.ok, varied, baseKept, wrong: wrong.slice(0, 4) })
  }

  console.log('\n9. The wiring')
  {
    const app = code('src/App.tsx')
    check('a new plan is stamped when it is made (setup and New Plan)', /mesocycleData = stampEngineVersion\(/.test(app))
    check('a restarted plan is stamped', /stampEngineVersion\(/.test(code('src/lib/plan-restart.ts')))
    check('App builds ONE controller, tells it about a pause, and hands it to Exercise and the coach', /makeLazyPlanUpdateController\(/.test(app) && /paused: isPausedOn\(/.test(app) && /planUpdate=\{planUpdate\}[\s\S]*planUpdate=\{planUpdate\}/.test(app))
    const chat = code('src/components/ChatAssistant.tsx')
    check('the coach\'s card is planned, confirmed and undone through the controller', /planUpdate\.plan\(\)/.test(chat) && /planUpdate\.confirm\(/.test(chat) && /planUpdate\.undo\(\)/.test(chat))
    const line = code('src/components/exercise/PlanUpdateLine.tsx')
    check('the Exercise line too, and its Undo line is read from the controller', /planUpdate\.plan\(\)/.test(line) && /\.confirm\(/.test(line) && /\.undo\(\)/.test(line) && /planUpdate\.lastApplied\(\)/.test(line))
    check('"Not now" is remembered on this phone for this version', /setItem\(dismissKey\(profileId\), String\(PLAN_ENGINE_VERSION\)\)/.test(line) && /=== String\(PLAN_ENGINE_VERSION\)/.test(line))
    check('the controller rebuilds through the one road, from today, matching deloads', /rebuildFromCurrentWeek\([^)]*fromDate: live\.today, seedKey, pickFreshWeek: matchDeload/.test(code('src/lib/plan-update.ts')))
  }

  console.log(`\n${checks} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
