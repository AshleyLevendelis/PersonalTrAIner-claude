// ---------------------------------------------------------------------------
// HER DUE DATE REBUILDS THE PLAN AT ONCE (his ruling 11 Dec 2026, "Rebuild automatically"). Adding or changing the due
// date while Pregnant is ticked rebuilds the plan from today with no question, keeping trained days, history and her
// exercises except the moves her new weeks rule out; one line says so; Undo puts back everything EXCEPT a move her weeks
// rule out (a hard stop), and says so; a failure says so and offers to try again. Both surfaces: Profile's date and a
// date said in the chat (saved on her tap). One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import type { PlanEditContext } from '../src/lib/plan-adaptations'
import { rebuildFromCurrentWeek, rebuildKeepFor, rebuildKeepsLifts, detectPlanInvalidation, PLAN_INVALIDATING_FIELDS } from '../src/lib/plan-invalidation'
import { buildDayGuard, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { pregnancyBans, undoKeepingPregnancyRules } from '../src/lib/keep-his-lifts'
import { dueDateSaid, DUE_DATE_REBUILD_WORDS } from '../src/lib/due-date-ask'
import { isMovementPrepRow } from '../src/lib/session-duration'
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
const lifts = (d: WorkoutDay | undefined) => (d?.exercises ?? []).filter(e => !isMovementPrepRow(e))

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
// She is pregnant; the plan began Monday 16 Nov 2026 and today is Monday 23 Nov (week 2).
const CREATED = new Date(2026, 10, 16, 0, 0, 0).toISOString()
const TODAY = '2026-11-23'
const LIVE = 2
// Due 30 Sep 2027: about 8 weeks pregnant today, so a 16-week plan never reaches 28 weeks. Due 1 Feb 2027: 30 weeks now.
const EARLY = '2027-09-30'
const LATE = '2027-02-01'
const mia = {
  id: 'p-due', age: 31, gender: 'female', height_cm: 168, weight_kg: 66, activity_level: 'moderate', fitness_goal: 'functional',
  preferred_time: 'evening', bmr: 1400, tdee: 2100, equipment_access: 'full_gym', injuries: [], health_conditions: ['pregnancy'], due_date: EARLY,
  training_style: 'hybrid', training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation', skip_calibration_week: true,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile

async function main() {
  console.log('\n1. A due date changed while pregnant rebuilds with no question')
  {
    const inv = detectPlanInvalidation(mia, { due_date: LATE })
    check('the due date is one of the fields that change the plan', (PLAN_INVALIDATING_FIELDS as readonly string[]).includes('due_date'))
    check('a new date while pregnant: automatic, carrying the date saved, in his words', inv?.field === 'due_date' && inv.automatic?.due_date === LATE && inv.title === DUE_DATE_REBUILD_WORDS.done, inv)
    check('...added where there was none: automatic too', detectPlanInvalidation({ ...mia, due_date: null } as UserProfile, { due_date: LATE })?.automatic?.due_date === LATE)
    check('the same date again: nothing', detectPlanInvalidation(mia, { due_date: EARLY }) === null)
    check('not pregnant: nothing', detectPlanInvalidation({ ...mia, health_conditions: [] } as UserProfile, { due_date: LATE }) === null)
    check('it keeps her exercises (only what her weeks rule out changes)', rebuildKeepsLifts('due_date'))
    check('his words, as ruled', DUE_DATE_REBUILD_WORDS.done === 'Your due date changed, so your plan now follows your weeks: from 28 weeks lying-flat and face-down moves are swapped for supported ones and your weights hold.' && DUE_DATE_REBUILD_WORDS.undone === 'Undone, except the moves your pregnancy weeks rule out.')
  }

  console.log('\n2. The rebuild: her late weeks lose their late moves, the rest of her exercises stay')
  setRandomSource(seededRngFromKey('due-date-rebuild'))
  const plan: MesocycleWeek[] = await silently(() => generateMesocycle(mia))
  resetRandomSource()
  const cal: PlanCalendar = { planCreatedAt: CREATED, today: TODAY, moves: [] }
  const ctx: PlanEditContext = { isProtected: buildDayGuard(plan, { ...cal, loggedDates: [], closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null }
  const late = { ...mia, due_date: LATE } as UserProfile
  const banned = pregnancyBans(late, plan, CREATED)
  const bannedAhead = (weeks: MesocycleWeek[]) => weeks.filter(w => w.week_number >= LIVE).flatMap(w => w.days.flatMap(d => d.exercises.filter(e => banned(w.week_number, e.name)).map(e => `${w.week_number} ${d.day} ${e.name}`)))
  const inv = detectPlanInvalidation(mia, { due_date: LATE })!
  const r = await silently(() => rebuildFromCurrentWeek(late, [], plan, LIVE, ctx, { seedKey: 'due-gate', ...rebuildKeepFor(late, inv) }))
  const rebuilt = r.mesocycle ?? []
  check('the fixture binds: her plan ahead (made for an early pregnancy) holds moves her late weeks rule out', bannedAhead(plan).length > 0, bannedAhead(plan).length)
  check('the rebuild runs', r.ok && rebuilt.length === plan.length, r.error)
  check('...and no session ahead holds a move her weeks rule out', bannedAhead(rebuilt).length === 0, bannedAhead(rebuilt).slice(0, 6))
  const keptLifts = rebuilt.filter(w => w.week_number >= LIVE).flatMap(w => {
    const was = plan.find(x => x.week_number === w.week_number)!
    return w.days.flatMap(d => {
      const his = was.days.find(x => lower(x.focus) === lower(d.focus) && x.exercises.length > 0)
      return lifts(his).filter(e => !banned(w.week_number, e.name)).map(e => lifts(d).some(x => lower(x.name) === lower(e.name)))
    })
  })
  const share = keptLifts.filter(Boolean).length / Math.max(1, keptLifts.length)
  console.log(`     her lifts still allowed that stayed: ${Math.round(share * 100)}% of ${keptLifts.length}`)
  check('...while most of her lifts her weeks still allow stay', share >= 0.8, share)
  check('the weeks behind her are untouched', rebuilt.filter(w => w.week_number < LIVE).every(w => w === plan.find(x => x.week_number === w.week_number)))

  console.log('\n3. Undo puts back everything except a move her weeks rule out')
  {
    const { weeks, kept } = undoKeepingPregnancyRules(plan, rebuilt, late, CREATED, LIVE)
    check('the fixture binds: there were banned moves to keep out', kept > 0, kept)
    check('no session ahead holds a move her weeks rule out after Undo', bannedAhead(weeks).length === 0, bannedAhead(weeks).slice(0, 6))
    const sameDays = weeks.filter(w => w.week_number >= LIVE).flatMap(w => w.days.filter(d => {
      const was = plan.find(x => x.week_number === w.week_number)!.days.find(x => x.day === d.day)
      return was && !was.exercises.some(e => banned(w.week_number, e.name))
    }).map(d => JSON.stringify(d) === JSON.stringify(plan.find(x => x.week_number === w.week_number)!.days.find(x => x.day === d.day))))
    check('...every day that held no banned move is exactly as it was', sameDays.length > 0 && sameDays.every(Boolean), { days: sameDays.length, differ: sameDays.filter(x => !x).length })
    check('...and a day that did keeps its other exercises', weeks.filter(w => w.week_number >= LIVE).some(w => w.days.some(d => {
      const was = plan.find(x => x.week_number === w.week_number)!.days.find(x => x.day === d.day)
      return !!was && was.exercises.some(e => banned(w.week_number, e.name)) && was.exercises.filter(e => !banned(w.week_number, e.name)).every(e => d.exercises.some(x => x.name === e.name))
    })))
    check('...weeks behind her are the plan as it was', weeks.filter(w => w.week_number < LIVE).every((w, i) => w === plan[i]))
  }

  console.log('\n4. A due date said in the chat')
  {
    check('"I\'m due on 3 March": the next 3 March', dueDateSaid("I'm due on 3 March", TODAY) === '2027-03-03')
    check('"my due date is 01/03/2027" (day first: 1 March, not 3 January)', dueDateSaid('my due date is 01/03/2027', TODAY) === '2027-03-01')
    check('"due 2027-02-01"', dueDateSaid('due 2027-02-01', TODAY) === '2027-02-01')
    check('"due March 3rd, 2027"', dueDateSaid('due March 3rd, 2027', TODAY) === '2027-03-03')
    check('no "due": nothing ("my birthday is 3 March")', dueDateSaid('my birthday is 3 March', TODAY) === null)
    check('a date in the past or beyond 42 weeks: nothing', dueDateSaid('I was due 1 November 2026', TODAY) === null && dueDateSaid('due 1 March 2029', TODAY) === null)
    check('two dates: nothing (it never guesses)', dueDateSaid('due 3 March, or maybe 10 March', TODAY) === null)
    const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
    check('the chat offers it only while pregnant, as the app\'s card', /else if \(isPregnant\(profile\) && saidDueDate\(userText\)\) await offerFromApp\('propose_due_date'/.test(chat))
    const confirm = chat.slice(chat.indexOf("row.kind === 'propose_due_date'"), chat.indexOf("row.kind === 'propose_pregnancy_tick'", chat.indexOf("row.kind === 'propose_due_date'")))
    const saveAt = confirm.indexOf(".update({ due_date: dueDate })"), rebuildAt = confirm.indexOf('onPlanInvalidated?.(offer)')
    check('its Apply saves the date first, then hands the change to the same automatic rebuild', saveAt > 0 && rebuildAt > saveAt && /if \(ok\) \{/.test(confirm) && /detectPlanInvalidation\(profile, \{ due_date: dueDate \}\)/.test(confirm), { saveAt, rebuildAt })
  }

  console.log('\n5. App: automatic means no question, a line, Undo, and a failure said')
  {
    const app = strip(readFileSync('src/App.tsx', 'utf8'))
    check('every change that may rebuild comes through one handler, on Profile and the chat', (app.match(/onPlanInvalidated=\{planInvalidatedForShown\}/g) ?? []).length === 2 && /planInvalidatedNow\.current = handlePlanInvalidated/.test(app) && !/onPlanInvalidated=\{setPlanInvalidation\}/.test(app))
    // 12 Dec 2026 (#13): the automatic branch first asks the reader whether the date can be used.
    check('...which runs an automatic one and offers the rest', /const handlePlanInvalidated = \(inv: PlanInvalidation\) => \{[\s\S]{0,900}?if \(inv\.automatic\) \{[\s\S]{0,900}?void runAutomaticRebuild\(inv\)[\s\S]{0,40}?\} else setPlanInvalidation\(inv\)/.test(app))
    const run = app.slice(app.indexOf('const runAutomaticRebuild'), app.indexOf('const undoDueDateRebuild'))
    check('the rebuild reads the date the change saved, through the one rebuild road and its keep rule', /const p: UserProfile = \{ \.\.\.profile, \.\.\.inv\.automatic \}/.test(run) && /rebuildPlanFrom\(p, `due-date:[^`]*`, inv, \{ fromDate: today, isCurrent \}\)/.test(run) && /const today = getLocalDateString\(now\)/.test(run))
    check('a failure is never silent: it says so and offers Try again', /if \(failed \|\| !rebuilt\) \{ setDueDateNotice\(\{ kind: 'failed', inv\b/.test(run) && /data-testid="due-date-retry"/.test(app) && /DUE_DATE_REBUILD_WORDS\.failed/.test(app))
    const undo = app.slice(app.indexOf('const undoDueDateRebuild'), app.indexOf('const handlePlanInvalidated'))
    check('Undo goes through the rule that keeps her pregnancy bans, and says so', /undoKeepingPregnancyRules\(previous, unrested\(n\.rebuilt\), n\.p,/.test(undo) && /const previous = unrested\(n\.previous\)/.test(undo) && /setDueDateNotice\(\{ kind: 'undone' \}\)/.test(undo) && /DUE_DATE_REBUILD_WORDS\.undone/.test(app))
    // (28 Dec 2026: the plan as STORED. The one on screen is a copy once her due date falls inside it, so asked of that the Undo always refused: verify:due-date-rebuild B1.)
    check('...only while the plan is as the rebuild left it, for ten minutes', /if \(storedMesocycle !== n\.rebuilt \|\| Date\.now\(\) - n\.at > 10 \* 60_000/.test(undo))
    const profile = strip(readFileSync('src/components/ProfileScreen.tsx', 'utf8'))
    check('Profile hands the change on only after the save lands', /updateProfileField\(profileId, patch\)\.then\([\s\S]{0,600}if \(invalidation\) onPlanInvalidated\?\.\(invalidation\)/.test(profile))
  }
}

main().then(() => {
  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
  console.log('Her due date rebuilds the plan at once, and Undo never brings back a move her weeks rule out.\n')
}, e => { console.error(e); console.log(`\n${ran} checks ran.`); process.exit(1) })
