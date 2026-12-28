// ---------------------------------------------------------------------------
// ENDING AND STARTING AN EASE-OFF, ALL OR NOTHING, FOR THE PERSON ON SCREEN (B6, 13 Dec 2026; the B5 D2 review).
//   a. Ending one works the plan out BEFORE it claims the row: a step that throws leaves the row running (it used to be
//      claimed first, so "That didn't end just now" sat over a row already ended with the swaps never undone). A save
//      that fails still reopens it. In the expiry sweep, one ending that throws leaves the others to end.
//   b. "End now" writes the plan and the list only onto the profile it was ended for.
//   c. The restore chain's later checks write the plan and their messages only onto the profile they were run for.
//   d. A new ease-off is on the list the moment it is saved; a read begun before the save never drops it, a read begun
//      after it settles it. A save or a refresh that lands after the person on screen changed is nothing (B6 review, 3a).
//   e. An expired ease-off whose ending keeps throwing ends after EASE_OFF_END_ATTEMPTS loads, without the put-back, and
//      says so (B6 review, 1c); starting one is all or nothing: a row that cannot be saved puts the weeks back (1b), and
//      a week save that failed makes no row (1a).
// The database is a fake that keeps each row's status. One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { setSupabaseClient } from '../src/lib/supabase'
import { endAdaptationEarly, checkAndRevertExpiredAdaptations, recordEaseOffOrPutBack, type PlanAdaptationRow, type LivePlan } from '../src/lib/plan-adaptations-store'
import { makeEaseOffReads, restoreClaimsScreen, forShownProfile, isShown } from '../src/lib/rebuild-guards'
import { saveEaseOffWeeks, markEaseOffStandIns, bringStandInsBack, planAsSavedRead } from '../src/lib/pending-action-executor'
import { toRow } from '../src/lib/mesocycle-shape'
import { EASE_OFF_HALF_SAVED, easeOffHalfSaved, STAND_INS_PART_BACK_UNREAD } from '../src/lib/coach-voice'
import { substituteForInjury } from '../src/lib/plan-adaptations'
import { keepHisLifts, bringBackStandIns, profileForWeeks } from '../src/lib/keep-his-lifts'
import { isConnectionFailure } from '../src/lib/connection-error'
import { buildDayGuard, planDaysInWindow } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const quiet = console.log, loud = console.warn, err = console.error
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; console.error = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud; console.error = err } }

// THE FAKE DATABASE: rows keep a status; a conditional update applies only where every filter matches. Week saves fail
// while `saveFails` is set.
let rows: PlanAdaptationRow[] = []
let saveFails = false
let insertFails = false
/** Week numbers whose save is refused (one week of an ease-off that reaches two). */
const failWeeks = new Set<number>()
/** Weeks allowed this many more saves, then refused (a week that lands and whose put-back is then refused). */
const savesLeft = new Map<number, number>()
const saved: { week: number; first: string | undefined; days?: MesocycleWeek['days'] }[] = []
/** What a read of the stored plan returns (null: the read fails, as restoreMesocycle reads an empty answer). */
let storedRows: unknown[] | null = null
const builder = (table: string) => {
  const state: { op: string; patch: Record<string, unknown>; filters: Record<string, unknown> } = { op: 'select', patch: {}, filters: {} }
  const matching = () => rows.filter(r => Object.entries(state.filters).every(([k, v]) => (r as unknown as Record<string, unknown>)[k] === v))
  const result = () => {
    if (table === 'mesocycle_weeks' && state.op === 'select') return storedRows ? { data: storedRows, error: null } : { data: null, error: { message: 'offline' } }
    if (table !== 'plan_adaptations') return { data: null, error: null }
    if (state.op === 'insert') {
      if (insertFails) return { data: null, error: { message: 'insert refused' } }
      const r = { id: `new-${rows.length}`, status: 'active', ...state.patch } as unknown as PlanAdaptationRow
      rows.push(r)
      return { data: r, error: null }
    }
    if (state.op === 'update') {
      const hit = matching()
      for (const r of hit) Object.assign(r, state.patch)
      return { data: hit.map(r => ({ id: r.id })), error: null }
    }
    if (state.filters.id) return { data: matching()[0] ?? null, error: null }
    return { data: matching(), error: null }
  }
  const b: Record<string, unknown> = {
    select: () => b, update: (v: Record<string, unknown>) => { state.op = 'update'; state.patch = v; return b },
    insert: (v: Record<string, unknown>) => { state.op = 'insert'; state.patch = v; return b },
    single: () => Promise.resolve(result()),
    upsert: (v: Record<string, unknown>) => {
      const w = v as { week_number: number; days: MesocycleWeek['days'] }
      const left = table === 'mesocycle_weeks' ? savesLeft.get(w.week_number) : undefined
      if (left !== undefined) savesLeft.set(w.week_number, left - 1)
      const refused = saveFails || (table === 'mesocycle_weeks' && (failWeeks.has(w.week_number) || (left !== undefined && left <= 0)))
      if (!refused && table === 'mesocycle_weeks') saved.push({ week: w.week_number, first: w.days.find(d => d.exercises.length > 0)?.exercises[0]?.name, days: w.days })
      return Promise.resolve({ error: refused ? { message: 'refused' } : null })
    },
    eq: (k: string, v: unknown) => { state.filters[k] = v; return b }, lt: () => b, order: () => b,
    maybeSingle: () => Promise.resolve(result()),
    then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(result()).then(ok, bad),
  }
  return b
}
setSupabaseClient({ from: (t: string) => builder(t) } as never)

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const sam = {
  id: 'p-guards', age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'hypertrophy',
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding', training_experience: 'intermediate',
  session_duration_preference: '45-60', skip_calibration_week: true, health_conditions: [], due_date: null,
  training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Wednesday', 'Thursday', 'Friday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], recovery_capacity: 'moderate',
} as unknown as UserProfile
const CREATED = new Date(Date.now() - 3 * 86400000).toISOString()
const row = (id: string, expiresInDays = 60): PlanAdaptationRow => ({
  id, profile_id: sam.id!, kind: 'injury', status: 'active', injury_code: 'knees', equipment_override: null, severity: 'niggle', reason: null,
  affected_week_numbers: [2], pre_image: { version: 2, days: [], changes: [] }, pending_action_id: null,
  starts_at: new Date(Date.now() - 86400000).toISOString(), expires_at: new Date(Date.now() + expiresInDays * 86400000).toISOString(), ended_at: null,
} as unknown as PlanAdaptationRow)
const strip0 = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const statusOf = (id: string) => rows.find(r => r.id === id)?.status

async function main() {
  setRandomSource(seededRngFromKey('ease-off-guards'))
  const plan: MesocycleWeek[] = await silently(() => generateMesocycle(sam))
  resetRandomSource()
  // A plan whose weeks THROW when the ending reads them: a step after the plan is read fails, as a lazy import or a
  // re-pricing can. Every week is touched by the stand-in pass, so the throw is certain.
  const poisoned = (): MesocycleWeek[] => plan.map(w => ({ ...w, get days(): never { throw new Error('a step that throws') } }) as unknown as MesocycleWeek)
  const live = (over: Partial<LivePlan> = {}): LivePlan => ({ mesocycle: plan, isProtected: () => false, profile: sam, exclusions: [], planCreatedAt: CREATED, ...over })

  console.log('\na. An ending is all or nothing')
  rows = [row('ok')]; saveFails = false
  const fine = await silently(() => endAdaptationEarly(sam.id!, 'ok', live()))
  check('fixture: an ordinary ending ends (the row is claimed and the plan comes back)', !!fine.mesocycle && statusOf('ok') === 'ended_early', [statusOf('ok')])

  rows = [row('t')]
  let threw = false
  const thrown = await silently(() => endAdaptationEarly(sam.id!, 't', live({ mesocycle: poisoned() })).catch(() => { threw = true; return null }))
  check('a step that throws while the ending is worked out leaves the row RUNNING (never claimed)', statusOf('t') === 'active', [statusOf('t'), threw])
  check('...and nothing reports it ended', threw || thrown?.mesocycle == null)

  // A save needs a change: the ease-off's record swaps week 2's first exercise, so ending it writes week 2.
  const w2 = plan.find(w => w.week_number === 2)!
  const d2 = w2.days.find(d => d.exercises.length > 0)!
  const STAND_IN = 'Cable Crunch'
  const record = { version: 2, days: [], changes: [{ weekNumber: 2, dayName: d2.day, was: d2, became: d2.exercises.map((e, i) => (i === 0 ? STAND_IN : e.name)), slots: [{ position: 0, was: d2.exercises[0], became: STAND_IN }] }] }
  const eased = plan.map(w => w.week_number !== 2 ? w : { ...w, days: w.days.map(d => d.day !== d2.day ? d : { ...d, exercises: d.exercises.map((e, i) => (i === 0 ? { ...e, name: STAND_IN } : e)) }) })
  rows = [{ ...row('s'), pre_image: record } as unknown as PlanAdaptationRow]
  const wrote = await silently(() => endAdaptationEarly(sam.id!, 's', live({ mesocycle: eased })))
  check('fixture: that ending writes a week (so a failing save binds)', !!wrote.mesocycle && wrote.mesocycle.find(w => w.week_number === 2)?.days.find(d => d.day === d2.day)?.exercises[0]?.name !== STAND_IN)
  rows = [{ ...row('s'), pre_image: record } as unknown as PlanAdaptationRow]; saveFails = true
  const unsaved = await silently(() => endAdaptationEarly(sam.id!, 's', live({ mesocycle: eased })))
  saveFails = false
  check('a save that fails reopens the row and reports nothing ended', unsaved.mesocycle === null && statusOf('s') === 'active', [statusOf('s')])

  // B (third review): a lift the ending puts back that was ITSELF standing in (here for a lift on his never-again list)
  // stays a stand-in, so his own lift returns once that reason ends too; the put-back had made it his for good.
  const HIS_OWN = 'Back Squat'
  const wasStanding = { ...d2.exercises[0], stands_in_for: { name: HIS_OWN, reason: 'ban' as const } }
  const d2Standing = { ...d2, exercises: d2.exercises.map((e, i) => (i === 0 ? wasStanding : e)) }
  const recordB = { version: 2, days: [], changes: [{ weekNumber: 2, dayName: d2.day, was: d2Standing, became: d2.exercises.map((e, i) => (i === 0 ? STAND_IN : e.name)), slots: [{ position: 0, was: wasStanding, became: STAND_IN }] }] }
  rows = [{ ...row('sb'), pre_image: recordB } as unknown as PlanAdaptationRow]
  const endedB = await silently(() => endAdaptationEarly(sam.id!, 'sb', live({ mesocycle: eased, exclusions: [HIS_OWN] })))
  const putBackRow = endedB.mesocycle?.find(w => w.week_number === 2)?.days.find(d => d.day === d2.day)?.exercises.find(e => e.name === d2.exercises[0].name)
  check('an ending puts back a lift that was itself standing in AS a stand-in (its record kept)',
    putBackRow?.stands_in_for?.name === HIS_OWN && putBackRow.stands_in_for.reason === 'ban', putBackRow && { name: putBackRow.name, sif: putBackRow.stands_in_for })

  // The sweep: two expired rows; the first's ending throws (a pre-image the planner cannot read), the second ends.
  const broken = { ...row('x1', -1), pre_image: { version: 2, get changes(): never { throw new Error('unreadable') }, days: [] } } as unknown as PlanAdaptationRow
  rows = [broken, row('x2', -1)]
  let sweepThrew = false
  const swept = await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()).catch(() => { sweepThrew = true; return { mesocycle: null, messages: [] as string[] } }))
  check('fixture: the broken row really throws (it stays running)', statusOf('x1') === 'active', statusOf('x1'))
  check('the expiry sweep: one ending that throws leaves the others to end, and their plan reaches the caller',
    !sweepThrew && statusOf('x2') === 'expired' && !!swept.mesocycle && swept.messages.length === 1, [sweepThrew, statusOf('x2'), swept.messages])

  console.log('\ne. Never silently past its window; starting is all or nothing')
  // The same broken row keeps throwing on every load. A retry is kept for a slip that passes; a deterministic throw
  // ends the row by the third load, says so once, and names the rebuild.
  const second = await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  check('a second failing load still retries (the row runs, nothing said)', statusOf('x1') === 'active' && second.messages.length === 0, [statusOf('x1'), second.messages])
  const third = await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  check('the third failing load ends it without the put-back, and one line says so and names the rebuild',
    statusOf('x1') === 'expired' && third.messages.length === 1 && /couldn't be put back/.test(third.messages[0]) && /Update my plan/.test(third.messages[0]) && third.mesocycle === null,
    [statusOf('x1'), third.messages])
  const after = await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  check('...and it is said once (an ended row is not read again)', after.messages.length === 0, after.messages)
  // A row that fails twice and then ends on the next load ends as usual, the count no bar to it.
  const flaky = { ...row('y1', -1), pre_image: { version: 2, get changes(): never { throw new Error('once') }, days: [] } } as unknown as PlanAdaptationRow
  rows = [flaky]
  await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  rows = [row('y1', -1)]
  await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  check('fixture: a row that ends on a later load ends as usual', statusOf('y1') === 'expired', statusOf('y1'))

  // A DROPPED CONNECTION NEVER COUNTS (B6 second review, 3): a part of the app not fetched, or a fetch that failed, on
  // every load, keeps the row running and says nothing; it never ends without the put-back.
  for (const [label, thrown] of [['a part of the app not fetched', 'Importing a module script failed.'], ['no connection', 'TypeError: Failed to fetch']] as const) {
    const offline = { ...row(`z-${label}`, -1), pre_image: { version: 2, get changes(): never { throw new Error(thrown) }, days: [] } } as unknown as PlanAdaptationRow
    rows = [offline]
    const said: string[] = []
    for (let i = 0; i < 4; i++) said.push(...(await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))).messages)
    check(`${label}, four loads running: the row still runs and nothing is said (never counted toward giving up)`, statusOf(offline.id) === 'active' && said.length === 0, [statusOf(offline.id), said])
  }
  // Two counted failures, then the row is ended elsewhere: its count goes, so the same id cannot inherit it.
  const elsewhere = { ...row('w1', -1), pre_image: { version: 2, get changes(): never { throw new Error('broken') }, days: [] } } as unknown as PlanAdaptationRow
  rows = [elsewhere]
  await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  rows = [{ ...row('w1', -1), status: 'expired' } as unknown as PlanAdaptationRow]
  await silently(() => endAdaptationEarly(sam.id!, 'w1', live()))
  // Were the count kept, one more failing load of the same id would be its third and end it.
  rows = [elsewhere]
  await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  const afterOne = statusOf('w1')
  await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  await silently(() => checkAndRevertExpiredAdaptations(sam.id!, live()))
  check('a row ended elsewhere after counted failures: its count is cleared (the next failure is the first, the third ends it)', afterOne === 'active' && statusOf('w1') === 'expired', [afterOne, statusOf('w1')])

  // Starting: the eased week is saved, then the row is refused. The week goes back as it was.
  const input = { profileId: sam.id!, kind: 'injury' as const, injuryCode: 'knees', durationDays: 7, affectedWeekNumbers: [2], record: record as never }
  rows = []; saved.length = 0; insertFails = true
  const refused = await silently(() => recordEaseOffOrPutBack(input, plan, eased))
  insertFails = false
  const putBack = saved.filter(x => x.week === 2)
  check('a row that cannot be saved: no row, and the week it changed is saved back as it was',
    refused.row === null && 'putBack' in refused && refused.putBack === true && rows.length === 0 && putBack.length === 1 && putBack[0].first !== STAND_IN,
    { refused, saved })
  check('...and only the week the ease-off changed is written back', saved.length === 1, saved)
  saved.length = 0; insertFails = true; saveFails = true
  const stuck = await silently(() => recordEaseOffOrPutBack(input, plan, eased))
  insertFails = false; saveFails = false
  check('a put-back that fails too says so (the caller re-reads the stored plan)', stuck.row === null && 'putBack' in stuck && stuck.putBack === false, stuck)
  rows = []; saved.length = 0
  const ok = await silently(() => recordEaseOffOrPutBack(input, plan, eased))
  check('a row that saves: recorded, nothing written back', !!ok.row && rows.length === 1 && saved.length === 0, { ok, saved })

  // A WEEK SAVE THAT HALF-LANDS (B6 second review, 1): an ease-off reaching weeks 2 and 3, week 3 refused. Week 2 landed,
  // so it is saved back as it was; nothing is left eased with no row to end it.
  const w3 = plan.find(w => w.week_number === 3)!
  const d3 = w3.days.find(d => d.exercises.length > 0)!
  const easedTwo = eased.map(w => w.week_number !== 3 ? w : { ...w, days: w.days.map(d => d.day !== d3.day ? d : { ...d, exercises: d.exercises.map((e, i) => (i === 0 ? { ...e, name: STAND_IN } : e)) }) })
  saved.length = 0; failWeeks.add(3)
  const half = await silently(() => saveEaseOffWeeks(sam.id!, plan, easedTwo, 'test'))
  failWeeks.clear()
  const lastOf = (n: number) => [...saved].reverse().find(x => x.week === n)
  check('fixture: week 2 really landed eased first (so the put-back binds)', saved.some(x => x.week === 2 && x.first === STAND_IN), saved)
  check('one week of two refused: the save fails, and the week that landed is saved back as it was (never left eased)',
    half === 'refused' && lastOf(2)?.first === d2.exercises[0].name && lastOf(3) === undefined, { half, saved })
  saved.length = 0
  const whole = await silently(() => saveEaseOffWeeks(sam.id!, plan, easedTwo, 'test'))
  check('both weeks land: the save holds, nothing written back', whole === 'saved' && saved.length === 2 && saved.every(x => x.first === STAND_IN), saved)

  // D (third review): the week that landed cannot be put back either. Said as that, never as a plain "didn't save".
  saved.length = 0; failWeeks.add(3); savesLeft.set(2, 1)
  const stuckSave = await silently(() => saveEaseOffWeeks(sam.id!, plan, easedTwo, 'test'))
  failWeeks.clear(); savesLeft.clear()
  check('a week refused AND the put-back of the one that landed refused: reported as stuck (part of it stayed), never as a clean refusal',
    stuckSave === 'stuck' && saved.length === 1 && saved[0].week === 2 && saved[0].first === STAND_IN, { stuckSave, saved })
  const execSrcD = strip0(readFileSync(new URL('../src/lib/pending-action-executor.ts', import.meta.url), 'utf8'))
  check('both ease-off executors say a stuck save in its own words (the half-saved sentence), a refused one as "didn\'t save"',
    (execSrcD.match(/=== 'stuck' \? EASE_OFF_HALF_SAVED : didNotSave\('The adaptation'\)/g) ?? []).length === 2)

  console.log('\nf. An ease-off\'s swaps are stand-ins, so a rebuild puts his lifts back once it is over (B6 second review, 2)')
  // The case measured: a knee ease-off over a week whose Thursday holds five knee lifts. The ending could not be worked
  // out, so the give-up line sends him to Update my plan, whose keep pass (keepHisLifts) must hand back HIS lifts.
  const kim = {
    id: undefined, age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'fat_loss',
    equipment_access: 'minimalist', injuries: ['shoulders'], training_style: 'bodybuilding', training_experience: 'intermediate',
    session_duration_preference: '30-45', workout_split_preference: 'ai_recommendation', max_dumbbell_kg: 24,
    training_days: DAYS.map(d => ({ day: d, available: ['Monday', 'Tuesday', 'Thursday', 'Saturday'].includes(d) })),
    weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
  } as unknown as UserProfile
  setRandomSource(seededRngFromKey('sam:3')); const kimPlan: MesocycleWeek[] = await silently(() => generateMesocycle(kim)); resetRandomSource()
  setRandomSource(seededRngFromKey('fresh')); const kimFresh: MesocycleWeek[] = await silently(() => generateMesocycle(kim)); resetRandomSource()
  const KIM_CREATED = new Date(2026, 9, 5).toISOString()
  const cal = { planCreatedAt: KIM_CREATED, today: '2026-10-08', moves: [] }
  const kimContext = { isProtected: buildDayGuard(kimPlan, { ...cal, loggedDates: [], closedDates: [] }), constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal, constrainedUntil: null } as never
  const window = planDaysInWindow(kimPlan, cal, 7)
  const sub = await silently(() => substituteForInjury({ mesocycle: kimPlan, profile: kim, injuryCode: 'knees', targetDays: window, exclusions: [], context: kimContext }))
  const swaps = sub.touchedSlots.filter(t => t.after)
  const kimEased = markEaseOffStandIns(kimPlan, sub.mesocycle, sub.touchedSlots, 'injury')
  const slotOf = (m: MesocycleWeek[], t: { weekNumber: number; dayName: string }, name: string) => m.find(w => w.week_number === t.weekNumber)?.days.find(d => d.day === t.dayName)?.exercises.find(e => e.name === name)
  check('fixture: the ease-off swaps at least three lifts', swaps.length >= 3, swaps.length)
  check('every lift the ease-off swapped in names the lift it stands in for, and why',
    swaps.every(t => { const e = slotOf(kimEased, t, t.after!); return e?.stands_in_for?.name === t.before && e.stands_in_for.reason === 'injury' }), swaps)
  const regen = (w: number, d: string) => window.some(t => t.weekNumber === w && t.dayName === d)
  const kept = await silently(() => keepHisLifts(kimEased, kimFresh, regen, { liveWeek: 1, exclusions: [], planCreatedAt: KIM_CREATED, profileFor: () => kim, loadCarries: true }))
  // A swap within the same movement hands his lift back in place. A swap for "the day's own kind of work" (a lunge
  // off an upper day) leaves that slot to the fresh build's own choice for the day; either way no stand-in stays.
  const samePattern = swaps.filter(t => slotOf(kimEased, t, t.after!)?.movement_pattern === slotOf(kimPlan, t, t.before)?.movement_pattern)
  const left = swaps.filter(t => slotOf(kept.weeks, t, t.after!))
  const back = samePattern.filter(t => slotOf(kept.weeks, t, t.before))
  check('fixture: at least three of the swaps are within the same movement', samePattern.length >= 3, samePattern.length)
  check('the ease-off over: the rebuild\'s keep pass hands back every same-movement lift it swapped, and keeps none of its stand-ins',
    left.length === 0 && back.length === samePattern.length, { left, back: back.length, of: samePattern.length })
  // A road run while it is still on builds its fresh weeks against the profile with the knee flagged, as every road does.
  const kneeKim = { ...kim, injuries: [...(kim.injuries ?? []), 'knees'] } as UserProfile
  setRandomSource(seededRngFromKey('fresh')); const kneeFresh: MesocycleWeek[] = await silently(() => generateMesocycle(kneeKim)); resetRandomSource()
  const stillEased = await silently(() => keepHisLifts(kimEased, kneeFresh, regen, { liveWeek: 1, exclusions: [], planCreatedAt: KIM_CREATED, profileFor: w => (window.some(t => t.weekNumber === w) ? kneeKim : kim), loadCarries: true }))
  check('while it still runs (the profile with the knee flagged), none of his knee lifts comes back early',
    swaps.every(t => !slotOf(stillEased.weeks, t, t.before)), swaps.filter(t => slotOf(stillEased.weeks, t, t.before)))
  // HIS LIFT COMES BACK IN HIS SLOT'S ROLE (B6 third review, A). The stand-in records the movement and tier of the slot he
  // held; the keep pass had read the stand-in's OWN catalogue role, so a main lift stood in for by a tier-2 lift came back
  // as an accessory (no main-lift weight carried, a fresh main lift kept beside or instead of it).
  check('every stand-in records the role of the slot he held (his movement and tier, not its own)',
    swaps.every(t => { const e = slotOf(kimEased, t, t.after!); const his = slotOf(kimPlan, t, t.before); return !!e?.stands_in_for?.slot && e.stands_in_for.slot.tier === his?.tier && e.stands_in_for.slot.movement_pattern === his?.movement_pattern }), swaps)
  const cross = swaps.filter(t => slotOf(kimEased, t, t.after!)?.movement_pattern !== slotOf(kimPlan, t, t.before)?.movement_pattern)
  check('fixture: one swap is cross-movement (the day\'s own work on an upper day)', cross.length >= 1, cross)
  const crossBack = await silently(() => keepHisLifts(kimEased, kimPlan, regen, { liveWeek: 1, exclusions: [], planCreatedAt: KIM_CREATED, profileFor: () => kim, loadCarries: true }))
  check('a cross-movement stand-in: against his own shape, his lift comes back in its own slot with its own movement and tier (never the stand-in\'s)',
    cross.every(t => { const d = crossBack.weeks.find(w => w.week_number === t.weekNumber)?.days.find(x => x.day === t.dayName); const was = kimPlan.find(w => w.week_number === t.weekNumber)?.days.find(x => x.day === t.dayName); const i = was?.exercises.findIndex(e => e.name === t.before) ?? -1; const e = d?.exercises.find(x => x.name === t.before); return i >= 0 && d?.exercises.filter(x => x.name === t.before).length === 1 && e?.movement_pattern === was!.exercises[i].movement_pattern && e?.tier === was!.exercises[i].tier }),
    cross.map(t => crossBack.weeks.find(w => w.week_number === t.weekNumber)?.days.find(x => x.day === t.dayName)?.exercises.map(e => `${e.name}|${e.movement_pattern}|${e.tier}`)))
  // A MAIN LIFT (full gym): his Front Squat, eased for a tier-2 Leg Press. The fresh build drew another main lift that day.
  const sal = { ...kim, equipment_access: 'full_gym', injuries: [], fitness_goal: 'hypertrophy', session_duration_preference: '45-60' } as unknown as UserProfile
  setRandomSource(seededRngFromKey('sam:3')); const salPlan: MesocycleWeek[] = await silently(() => generateMesocycle(sal)); resetRandomSource()
  const thu = salPlan[0].days.find(d => d.day === 'Thursday')
  const mainAt = thu ? thu.exercises.findIndex(e => e.tier === 'tier_1_primary') : -1
  const hisMain = mainAt >= 0 ? thu!.exercises[mainAt] : undefined
  check('fixture: his Thursday holds a main lift (tier 1)', !!hisMain, thu?.exercises.map(e => e.name))
  const STAND = 'Leg Press'
  const salEasedRaw = salPlan.map(w => w.week_number !== 1 ? w : { ...w, days: w.days.map(d => d.day !== 'Thursday' ? d : { ...d, exercises: d.exercises.map((e, i) => (i === mainAt ? { ...e, name: STAND, tier: 'tier_2_secondary' as const, movement_pattern: 'squat' as const } : e)) }) })
  const salEased = markEaseOffStandIns(salPlan, salEasedRaw, [{ weekNumber: 1, dayName: 'Thursday', before: hisMain?.name ?? '', after: STAND }], 'injury')
  const standRow = salEased[0].days.find(d => d.day === 'Thursday')?.exercises[mainAt]
  check('the tier-2 stand-in remembers it stood in for a MAIN lift', standRow?.stands_in_for?.slot?.tier === 'tier_1_primary' && standRow.stands_in_for.name === hisMain?.name, standRow?.stands_in_for)
  const OTHER = 'Back Squat'
  const salFresh = salPlan.map(w => w.week_number !== 1 ? w : { ...w, days: w.days.map(d => d.day !== 'Thursday' ? d : { ...d, exercises: d.exercises.map((e, i) => (i === mainAt ? { ...e, name: OTHER } : e)) }) })
  const thuOnly = (w: number, d: string) => w === 1 && d === 'Thursday'
  const salKept = await silently(() => keepHisLifts(salEased, salFresh, thuOnly, { liveWeek: 1, exclusions: [], planCreatedAt: KIM_CREATED, profileFor: () => sal, loadCarries: true }))
  const keptThu = salKept.weeks[0].days.find(d => d.day === 'Thursday')!
  const mains = keptThu.exercises.filter(e => e.tier === 'tier_1_primary')
  check('the ease-off over: his main lift comes back AS the main lift, once (never an accessory beside the fresh main lift)',
    mains.length === 1 && mains[0].name === hisMain?.name && keptThu.exercises.filter(e => e.name === hisMain?.name).length === 1 && !keptThu.exercises.some(e => e.name === STAND),
    keptThu.exercises.map(e => `${e.name}|${e.tier}`))
  // On the plan itself (an ending's bring-back, no rebuild): his main lift is the main lift again, never the accessory
  // tier the stand-in had (the stand-in kept his slot's sets and reps, so those come back as they were).
  const onPlan = await silently(() => bringBackStandIns(salEased[0], d => d === 'Thursday', sal, salEased, { exclusions: [], planCreatedAt: KIM_CREATED }, false))
  const backRow = onPlan.week.days.find(d => d.day === 'Thursday')?.exercises.find(e => e.name === hisMain?.name)
  check('ended on the plan: his main lift is back as the main lift (tier 1), at his own reps',
    backRow?.tier === 'tier_1_primary' && backRow.reps === hisMain?.reps, { back: backRow && `${backRow.tier} ${backRow.sets}x${backRow.reps}`, his: hisMain && `${hisMain.sets}x${hisMain.reps}` })
  // C: the recovered card's bring-back saves all or nothing. Two weeks hold the stand-in; week 2's save is refused, so week
  // 1, which landed, is put back as it was (the stand-in), and nothing reports his lift back.
  const salTwo = salEased.map(w => w.week_number !== 2 ? w : { ...w, days: w.days.map(d => d.day !== 'Thursday' ? d : { ...d, exercises: d.exercises.map((e, i) => (i === mainAt ? { ...salEased[0].days.find(x => x.day === 'Thursday')!.exercises[mainAt] } : e)) }) })
  const salCal = { planCreatedAt: KIM_CREATED, today: '2026-10-04', moves: [] }
  const salCtx = { isProtected: () => false, constraints: NO_ACTIVE_ADAPTATIONS, calendar: salCal, constrainedUntil: null, readFailed: false } as never
  const salWithId = { ...sal, id: 'p-guards' } as UserProfile
  saved.length = 0; failWeeks.add(2)
  const half2 = await silently(() => bringStandInsBack(salWithId, salTwo, salCtx, []))
  failWeeks.clear()
  check('fixture: week 1 landed with his lift back first (so the put-back binds)', saved.some(x => x.week === 1 && x.days?.find(d => d.day === 'Thursday')?.exercises[mainAt]?.name === hisMain?.name), saved.map(x => x.week))
  const week1Last = [...saved].reverse().find(x => x.week === 1)
  check('C. his lifts back, one week refused: nothing reported back, failed said, and the week that landed is put back as it was',
    half2.failed === true && half2.back === 0 && half2.mesocycle === salTwo && !saved.some(x => x.week === 2)
    && week1Last?.days?.find(d => d.day === 'Thursday')?.exercises[mainAt]?.name === STAND, { half2: { failed: half2.failed, back: half2.back }, saved: saved.map(x => ({ week: x.week, thu: x.days?.find(d => d.day === 'Thursday')?.exercises[mainAt]?.name })) })
  saved.length = 0
  const whole2 = await silently(() => bringStandInsBack(salWithId, salTwo, salCtx, []))
  check('C. ...and when every week saves, his lift is back in both', whole2.failed === false && whole2.back === 2, { failed: whole2.failed, back: whole2.back })

  // FOURTH REVIEW, 2: a failed read is said ("couldn't put them back"), never "nothing stood in"; with no stand-in on the
  // plan there was nothing to put back. Nothing is written either way.
  saved.length = 0
  const readBad = await silently(() => bringStandInsBack(salWithId, salTwo, { ...(salCtx as object), readFailed: true } as never, []))
  const readBadNone = await silently(() => bringStandInsBack(salWithId, salPlan, { ...(salCtx as object), readFailed: true } as never, []))
  check('2. a failed read with stand-ins on the plan: failed, said as a read, nothing written', readBad.failed === true && readBad.why === 'read' && readBad.back === 0 && readBad.mesocycle === salTwo && saved.length === 0, { readBad: { failed: readBad.failed, why: readBad.why }, saved: saved.length })
  check('2. ...and with none on the plan: nothing to say', readBadNone.failed === false && readBadNone.back === 0, { failed: readBadNone.failed, why: readBadNone.why })
  // FOURTH REVIEW, 3: refused (the landed week put back) and stuck (it could not be) are told apart.
  saved.length = 0; failWeeks.add(2); savesLeft.set(1, 1)
  const stuck2 = await silently(() => bringStandInsBack(salWithId, salTwo, salCtx, []))
  failWeeks.clear(); savesLeft.clear()
  check('3. one week refused and the landed one cannot be put back: failed, as STUCK (part of it stayed)', stuck2.failed === true && stuck2.why === 'stuck' && stuck2.back === 0, { failed: stuck2.failed, why: stuck2.why })
  check('3. ...while a refusal whose landed week went back is REFUSED', half2.why === 'refused', half2.why)
  // FIFTH REVIEW: stuck with the stored plan unreadable (the connection is gone) draws the plan from before and says so
  // (unread, so the card does not claim "your plan now shows what was saved"); readable, it draws the stored plan.
  check('5. stuck and the read-back fails: the plan from before, marked unread', stuck2.mesocycle === salTwo && stuck2.unread === true, { unread: stuck2.unread, same: stuck2.mesocycle === salTwo })
  storedRows = salPlan.map(w => toRow(salWithId.id!, w))
  saved.length = 0; failWeeks.add(2); savesLeft.set(1, 1)
  const stuckRead = await silently(() => bringStandInsBack(salWithId, salTwo, salCtx, []))
  failWeeks.clear(); savesLeft.clear(); storedRows = null
  check('5. ...and when it reads back: the stored plan, not marked unread', stuckRead.why === 'stuck' && stuckRead.unread !== true && stuckRead.mesocycle !== salTwo && stuckRead.mesocycle.length === salPlan.length, { unread: stuckRead.unread, why: stuckRead.why })
  // The words follow: the unread line never claims the plan on screen is what was saved, the read one does.
  check('5. the unread half-saved lines drop "your plan now shows what was saved"', !/now shows what was saved/i.test(STAND_INS_PART_BACK_UNREAD) && !/now shows what was saved/i.test(easeOffHalfSaved(false)) && easeOffHalfSaved(true) === EASE_OFF_HALF_SAVED && /now shows what was saved/i.test(EASE_OFF_HALF_SAVED))
  // The read-back flag every half-saved line is chosen by: a failed save whose stored plan cannot be read draws the plan
  // from before, NOT read back; one that reads draws the stored plan, read back.
  const unreadDraw = await silently(() => planAsSavedRead(salWithId.id, { mesocycle: salTwo, preImage: salPlan, receipt: { failed: [1] } }, salPlan))
  storedRows = salPlan.map(w => toRow(salWithId.id!, w))
  const readDraw = await silently(() => planAsSavedRead(salWithId.id, { mesocycle: salTwo, preImage: salPlan, receipt: { failed: [1] } }, salPlan))
  storedRows = null
  check('5. the plan drawn after a failed save says whether it was read back', unreadDraw.readBack === false && unreadDraw.weeks === salPlan && readDraw.readBack === true && readDraw.weeks !== salPlan, { unread: unreadDraw.readBack, read: readDraw.readBack })
  // FIFTH REVIEW, low: a failed read counts a stand-in only on a day still to come; one on a trained day says nothing.
  const readBadPast = await silently(() => bringStandInsBack(salWithId, salTwo, { ...(salCtx as object), readFailed: true, isProtected: () => true } as never, []))
  check('5. a failed read with stand-ins only on trained days: nothing to say', readBadPast.failed === false && readBadPast.back === 0, { failed: readBadPast.failed, why: readBadPast.why })
  // The screen and the card choose the line by the read-back (sources: the receipt swaps the line when the read failed).
  const rec5 = strip0(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  const scr5 = strip0(readFileSync('src/lib/screen-adaptations.ts', 'utf8'))
  check('5. the coach card swaps the half-saved line when the plan was not read back (both ease-off kinds), and the stand-ins line by unread',
    (rec5.match(/if \(!drawn\.readBack\) result\.receipt = [^\n]*easeOffHalfSaved\(false\)/g) ?? []).length === 2 && /back\.unread \? STAND_INS_PART_BACK_UNREAD : STAND_INS_PART_BACK/.test(rec5))
  check('5. the screen says the half-saved line through the read-back', /saidFailure\(failed, drawn\.readBack\)/.test(scr5) && !/EASE_OFF_HALF_SAVED, mesocycle:/.test(scr5))

  // FOURTH REVIEW, 4: a stand-in STILL RUNNING when the plan is rebuilt (Update my plan during the ease-off) matches by the
  // slot it holds, never its own tier: the tier-2 Leg Press standing in for his main lift takes the MAIN slot (the fresh
  // main lift goes), so when the ease-off ends his own main lift comes back as the one main lift of the day.
  const kneeSal = { ...sal, injuries: ['knees'] } as UserProfile
  const duringKept = await silently(() => keepHisLifts(salEased, salFresh, thuOnly, { liveWeek: 1, exclusions: [], planCreatedAt: KIM_CREATED, profileFor: () => kneeSal, loadCarries: true }))
  const duringThu = duringKept.weeks[0].days.find(d => d.day === 'Thursday')!
  const legRow = duringThu.exercises.find(e => e.name === STAND)
  check('4. during the ease-off the stand-in keeps the main slot (never an accessory slot under a fresh main lift)',
    !!legRow && legRow.stands_in_for?.name === hisMain?.name && !duringThu.exercises.some(e => e.name === OTHER), duringThu.exercises.map(e => `${e.name}|${e.tier}|${e.stands_in_for?.slot?.tier ?? ''}`))
  const afterEnd = await silently(() => bringBackStandIns(duringKept.weeks[0], d => d === 'Thursday', sal, duringKept.weeks, { exclusions: [], planCreatedAt: KIM_CREATED }, false))
  const endThu = afterEnd.week.days.find(d => d.day === 'Thursday')!
  const endMains = endThu.exercises.filter(e => e.tier === 'tier_1_primary')
  check('4 (low). the main lift that comes back is priced as a main lift (a new main lift finds its weight), never as the accessory the stand-in was',
    /^New lift/.test(endMains[0]?.load_guidance ?? ''), endMains[0]?.load_guidance)
  // An ACCESSORY stand-in still running, cross-movement (an upper day's own work standing in for his lunge): against his
  // own shape it matches HIS slot by its recorded movement, so it stays in his slot and nothing of the fresh day is lost.
  const kneeKim2 = { ...kim, injuries: [...(kim.injuries ?? []), 'knees'] } as UserProfile
  const crossDuring = await silently(() => keepHisLifts(kimEased, kimPlan, regen, { liveWeek: 1, exclusions: [], planCreatedAt: KIM_CREATED, profileFor: () => kneeKim2, loadCarries: true }))
  const crossAt = (m: MesocycleWeek[], t: { weekNumber: number; dayName: string }, name: string) => m.find(w => w.week_number === t.weekNumber)?.days.find(d => d.day === t.dayName)?.exercises.findIndex(e => e.name === name) ?? -1
  check('4. a cross-movement stand-in still running stays in HIS slot (matched by the movement it holds, never its own)',
    cross.length > 0 && cross.every(t => { const i = crossAt(kimEased, t, t.after!); return i >= 0 && crossAt(crossDuring.weeks, t, t.after!) === i }),
    cross.map(t => ({ was: crossAt(kimEased, t, t.after!), now: crossAt(crossDuring.weeks, t, t.after!) })))
  check('4. ...and when it ends: exactly one main lift on the day, his own', endMains.length === 1 && endMains[0].name === hisMain?.name && !endThu.exercises.some(e => e.name === STAND),
    endThu.exercises.map(e => `${e.name}|${e.tier}`))

  // B: a stand-in for a lift that was ITSELF standing in names the lift at the end of the chain, and keeps its role.
  const chainedRaw = salPlan.map(w => w.week_number !== 1 ? w : { ...w, days: w.days.map(d => d.day !== 'Thursday' ? d : { ...d, exercises: d.exercises.map((e, i) => (i === mainAt ? { ...e, name: 'Goblet Squat', tier: 'tier_2_secondary' as const, stands_in_for: { name: hisMain?.name ?? '', reason: 'pregnancy' as const, slot: { movement_pattern: 'squat' as const, tier: 'tier_1_primary' as const } } } : e)) }) })
  const chainedEased = markEaseOffStandIns(chainedRaw, chainedRaw.map(w => w.week_number !== 1 ? w : { ...w, days: w.days.map(d => d.day !== 'Thursday' ? d : { ...d, exercises: d.exercises.map((e, i) => { if (i !== mainAt) return e; const { stands_in_for: _s, ...rest } = e; return { ...rest, name: STAND } }) }) }), [{ weekNumber: 1, dayName: 'Thursday', before: 'Goblet Squat', after: STAND }], 'injury')
  const chainedRow = chainedEased[0].days.find(d => d.day === 'Thursday')?.exercises[mainAt]
  check('a stand-in for a stand-in names HIS lift at the end of the chain, in his role (B)',
    chainedRow?.stands_in_for?.name === hisMain?.name && chainedRow.stands_in_for.slot?.tier === 'tier_1_primary', chainedRow?.stands_in_for)

  const execSrc = strip0(readFileSync(new URL('../src/lib/pending-action-executor.ts', import.meta.url), 'utf8'))
  check('both ease-off executors mark their swaps (injury and kit)',
    /markEaseOffStandIns\(mesocycle, substitution!\.mesocycle, substitution!\.touchedSlots, 'injury'\)/.test(execSrc) && /markEaseOffStandIns\(mesocycle, substituted\.mesocycle, substituted\.touchedSlots, 'kit'\)/.test(execSrc))

  console.log('\nd. A new ease-off is on the list the moment it is saved')
  let onScreen: string | null = 'p-A'
  const app = () => {
    const order = makeEaseOffReads(() => onScreen)
    let list: Row[] = []
    return {
      get list() { return list.map(r => r.id).sort().join(',') },
      read() { const newest = order.begin(); return (got: Row[]) => { if (!newest()) return; list = order.landed(got, newest) } },
      add(r: Row) { order.added(r); list = order.landed(list) },
      end(id: string) { order.ended(id); list = order.landed(list) },
      reset(next: string | null = onScreen) { onScreen = next; order.reset(); list = [] },
    }
  }
  type Row = { id: string; profile_id?: string }
  const knee: Row = { id: 'knee', profile_id: 'p-A' }, wrist: Row = { id: 'wrist', profile_id: 'p-A' }
  const p = app(); p.read()([knee]); p.add(wrist)
  check('saved: on the list at once, before any refresh lands', p.list === 'knee,wrist', p.list)
  const q = app(); q.read()([knee]); const before = q.read(); q.add(wrist); before([knee])
  check('a read begun BEFORE the save lands without it: the saved one stays', q.list === 'knee,wrist', q.list)
  const r = app(); r.read()([knee]); r.add(wrist); r.read()([knee, wrist])
  check('the refresh after the save confirms it (listed once)', r.list === 'knee,wrist', r.list)
  const s = app(); s.read()([knee]); s.add(wrist); s.read()([knee]); s.read()([knee])
  check('a read begun AFTER the save is the whole answer: one ended elsewhere goes', s.list === 'knee', s.list)
  const t = app(); t.add(wrist); t.end('wrist'); t.read()([])
  check('saved then ended here: gone', t.list === '', t.list)
  const u = app(); u.add(wrist); u.reset(); u.add(knee)
  check('a reset carries nothing saved to the next list (the next person\'s first save brings only theirs)', u.list === 'knee', u.list)
  // A save for A that finishes AFTER the screen moved to B (a new plan, another sign-in): never on B's list.
  onScreen = 'p-A'
  const v = app(); v.read()([knee]); v.reset('p-B'); const bRead = v.read(); v.add(wrist); bRead([{ id: 'hip', profile_id: 'p-B' }])
  check('a late save for the last person, after a reset to the next one, never joins the new list', v.list === 'hip', v.list)
  onScreen = 'p-A'
  const w = app(); w.reset(null); w.add(wrist)
  check('...nor while no one is on screen (New Plan)', w.list === '', w.list)
  onScreen = 'p-A'

  console.log('\nb, c, d. App wires it for the person on screen')
  const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const appSrc = strip(readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8'))
  const endAt = appSrc.indexOf('const handleEndAdaptation = async')
  const endFn = appSrc.slice(endAt, appSrc.indexOf('\n  }\n', endAt))
  const guardAt = endFn.search(/if \(shownProfileId\.current !== forId\) return null/)
  const firstSet = endFn.search(/setMesocycle\(|setActiveAdaptations\(|setLogsVersion\(/)
  check('b. "End now" checks the profile on screen after the await and before any plan or list write',
    endAt >= 0 && /const forId = profile\.id/.test(endFn) && guardAt > 0 && firstSet > guardAt, [guardAt, firstSet])
  // THE WHOLE RESTORE, not only the chain (B6 review, 2b): from today's meal picks to the targets notice, every write of
  // the plan, the messages or the picks sits directly under an `if` whose condition is an on-screen check, joined only
  // by `&&` (an `||` lets it through), with nothing but `{` between the condition and the write.
  const restoreAt = appSrc.indexOf('getMealPicksForDate(picksFor')
  const restoreEnd = appSrc.indexOf('{ text: moved }', restoreAt)
  const restore = appSrc.slice(restoreAt, restoreEnd + 40)
  const SHOWN = /^(chainShown\(\)|stillShown|shownProfileId\.current === \w+(\.id)?)$/
  const guardedAt = (src: string, i: number): boolean => {
    const ifAt = src.lastIndexOf('if (', i)
    if (ifAt < 0 || i - ifAt > 400) return false
    let depth = 0, j = ifAt + 3
    for (; j < i; j++) { if (src[j] === '(') depth++; else if (src[j] === ')' && --depth === 0) break }
    if (j >= i) return false
    const cond = src.slice(ifAt + 4, j)
    if (/\|\|/.test(cond)) return false
    if (!cond.split('&&').map(t => t.trim()).some(t => SHOWN.test(t))) return false
    return /^[\s{]*$/.test(src.slice(j + 1, i))
  }
  // Prove the detector on shapes that must fail and one that must pass.
  const probe = (code: string) => guardedAt(code, code.indexOf('setX('))
  check('c. fixture: the guard reader refuses `|| true`, a guard ended before the write, and a sibling with no guard',
    !probe('if (chainShown() || true) setX(1)') && !probe('if (chainShown()) a(); setX(1)') && !probe('if (r) setX(1)')
    && !probe('if (chainShown()) { a() }\n setX(1)') && probe('if (catchup && chainShown()) {\n setX(1)'))
  const writes = [...restore.matchAll(/setMesocycle\(|setAdaptationMessages\(|setManualMealPicks\(/g)].map(m => m.index!)
  const unguarded = writes.filter(i => !guardedAt(restore, i))
  // (The three checks after the sweep land through one function, `landCheck`, whose own write is among these and guarded there.)
  const landed = (restore.match(/[^.\w]landCheck\(/g) ?? []).length - (/const landCheck = \(result/.test(restore) ? 1 : 0)
  check('c. every plan, message and meal-pick write in the restore is behind the on-screen profile check',
    restoreAt >= 0 && restoreEnd > restoreAt && writes.length + landed >= 12 && unguarded.length === 0
    && /const chainShown = \(\) => shownProfileId\.current === restoredProfile\.id/.test(appSrc),
    { writes: writes.length, landed, unguarded: unguarded.map(i => restore.slice(i - 80, i + 20)) })
  check('c. the restore\'s memory and shopping-list reads land only for the profile still on screen',
    /reloadMemory\(restoredProfile\.id, true\)/.test(restore) && /reloadGrocery\(restoredProfile\.id, true\)/.test(restore)
    && /const reloadMemory = async \(profileId: string, onlyIfShown = false\) => \{[^}]*?await Promise\.all\([\s\S]*?\n\s*if \(onlyIfShown && shownProfileId\.current !== profileId\) return\n/.test(appSrc)
    && /const reloadGrocery = async \(profileId: string, onlyIfShown = false\) => \{\s*const items = await getAllGroceryItems\(profileId\)\s*if \(onlyIfShown && shownProfileId\.current !== profileId\) return\s*setGroceryItems\(items\)/.test(appSrc))
  // WHOSE IT IS IS ASKED OF THE SCREEN, NOT OF THE RENDER THAT STARTED IT (3a): the order is told who is on screen, a
  // saved row joins only if the order takes it, and a refresh for anyone else begins no read.
  const refreshAt = appSrc.indexOf('const refreshAdaptations = () => {')
  const refresh = appSrc.slice(refreshAt, appSrc.indexOf('\n  }\n', refreshAt))
  const shownGuard = refresh.search(/if \(shownProfileId\.current !== forId\) return/)
  check('d. App\'s order reads the profile ON SCREEN, a saved row joins only when added() takes it, and a refresh for anyone else begins nothing',
    /makeEaseOffReads\(\(\) => shownProfileId\.current\)/.test(appSrc)
    && /if \(added && adaptationsOrder\.added\(added\)\) setActiveAdaptations\(/.test(appSrc)
    && !/added\.profile_id === profile\.id/.test(appSrc)
    && shownGuard > 0 && shownGuard < refresh.indexOf('adaptationsOrder.begin()')
    && /landed\(r\.rows, stillNewest\)/.test(appSrc) && /landed\(context\.adaptations, restoreNewest\)/.test(appSrc)
    && (appSrc.match(/onAdaptationsChanged=\{handleAdaptationsChanged\}/g) ?? []).length === 2)
  check('d. the person on screen changes at once at both resets (a new plan, New Plan), before a late save can land',
    /shownProfileId\.current = enrichedProfile\.id \?\? null\s*setProfile\(enrichedProfile\)/.test(appSrc)
    && /shownProfileId\.current = null\s*setProfile\(null\)/.test(appSrc))
  // Both targets notices (the restore's and the ordinary one): each says its line only for the person still on screen.
  // (The weigh-in handler's own line is a pre-existing gap in a handler with other unguarded writes: BACKLOG.)
  const notices = [...appSrc.matchAll(/snapshotTargetsIfChanged\(/g)].map(m => {
    const tail = appSrc.slice(m.index!, m.index! + 900)
    return /if \(([^)]*)\)\s*\{\s*setAdaptationMessages\(prev => \[\.\.\.prev, \{ text: moved \}\]\)/.exec(tail)?.[1]
  }).filter((c): c is string => !!c)
  check('c. every "your targets moved" line is said only for the profile still on screen (B6 second review, 8)',
    notices.length === 2 && notices.every(c => /shownProfileId\.current === \w+(\.id)?\b/.test(c) && !/\|\|/.test(c)), notices)
  const tab = strip(readFileSync(new URL('../src/components/exercise/ExerciseTab.tsx', import.meta.url), 'utf8'))
  const chat = strip(readFileSync(new URL('../src/components/ChatAssistant.tsx', import.meta.url), 'utf8'))
  check('d. both places that save one hand the saved row on (the exercise row and the coach card)',
    (tab.match(/onAdaptationsChanged\?\.\(r\.adaptation\)/g) ?? []).length === 2 && (chat.match(/onAdaptationsChanged\?\.\(added\)/g) ?? []).length === 2)

  // STARTING, ON BOTH SURFACES (1a, 1b): a failed week save makes no row, and the row goes through the one road that
  // puts the weeks back; the coach records it BEFORE the plan reaches the screen.
  const rowSrc = strip(readFileSync(new URL('../src/lib/screen-adaptations.ts', import.meta.url), 'utf8'))
  const rowStarts = [...rowSrc.matchAll(/recordEaseOffOrPutBack\(/g)].map(m => m.index!)
  // The receipt read first is only safe because a failed receipt leaves no week eased: both executors save through the
  // all-or-nothing week save (B6 second review, 1), never a bare Promise.all of week saves.
  const exec = strip(readFileSync(new URL('../src/lib/pending-action-executor.ts', import.meta.url), 'utf8'))
  const execBody = (name: string) => { const at = exec.indexOf(`export async function ${name}(`); return exec.slice(at, exec.indexOf('\nexport ', at + 10)) }
  check('e. both ease-off executors save their weeks all or nothing (a refused week puts back the ones that landed)',
    ['executeInjuryAdaptation', 'executeEquipmentAdaptation'].every(n => { const b = execBody(n); return /saveEaseOffWeeks\(profile\.id/.test(b) && !/saveMesocycleWeek\(/.test(b) }))
  check('e. the exercise row: each start reads the week save\'s receipt first, then records through the put-back road',
    rowStarts.length === 2 && !/createPlanAdaptation\(/.test(rowSrc)
    && rowStarts.every(i => { const before = rowSrc.slice(Math.max(0, i - 700), i); return /if \(result\.receipt\.failed\.length > 0\) return failedSave\(profile\.id, result, mesocycle, result\.receipt\.failed\)/.test(before) })
    && (rowSrc.match(/if \(!recorded\.row\) return recorded\.putBack \? \{ message: DID_NOT_SAVE \} : failedSave\([^\n]*\[\{ error: EASE_OFF_HALF_SAVED \}\]\)/g) ?? []).length === 2)
  const chatStarts = ['propose_injury_adaptation', 'propose_equipment_adaptation'].map(k => {
    const at = chat.indexOf(`row.kind === '${k}'`)
    return chat.slice(at, chat.indexOf('} else if (row.kind', at + 10))
  })
  check('e. the exercise row says a half-saved ease-off in its own words (the executor\'s stuck receipt passes through)',
    /const saidFailure = \(failed: readonly \{ error: string \}\[\], readBack: boolean\) => \(failed\.some\(f => f\.error === EASE_OFF_HALF_SAVED\) \? easeOffHalfSaved\(readBack\) : DID_NOT_SAVE\)/.test(rowSrc))
  check('e. the coach: each start records through the put-back road before the plan reaches the screen, and a refused row fails the receipt',
    !/createPlanAdaptation\(/.test(chat) && chatStarts.every(b => {
      const rec = b.indexOf('recordEaseOffOrPutBack('), shown = b.indexOf('onMesocycleUpdated(')
      return rec > 0 && shown > rec && /if \(!recorded\.row\) result\.receipt = \{ landed: \[\], failed: \[\{ op: 'save', error: recorded\.putBack \? didNotSave\('The adaptation'\) : EASE_OFF_HALF_SAVED \}\] \}/.test(b)
    }))
  // C (third review): the recovered card works on the plan AFTER the ending and the profile after the change.
  const rec = chat.slice(chat.indexOf("row.kind === 'propose_injury_recovered'"), chat.indexOf("} else if (row.kind === 'propose_kit_change')"))
  check('C. the coach\'s recovered card brings his lifts back from the stored plan once an ease-off was ended (never the plan the card was drawn on), with the profile after',
    /const planNow = payload\.alsoEndAdaptationId \? \(await restoreMesocycle\(profile\.id!\)/.test(rec)
    && /bringStandInsBack\(profileAfter, planNow, await loadPlanEditContext\(profileAfter, planNow,/.test(rec) && !/bringStandInsBack\([^)]*, mesocycle,/.test(rec))
  check('C. ...and says so when they did not come back (STAND_INS_NOT_BACK)', /else if \(back\.failed\)[\s\S]{0,300}STAND_INS_NOT_BACK/.test(rec))
  check('3. ...and a stuck one in its own words (STAND_INS_PART_BACK, or _UNREAD when the read-back failed), a refused or unread-plan one as STAND_INS_NOT_BACK (only with a stand-in on the card\'s plan)',
    /else if \(back\.failed\)[\s\S]{0,400}back\.why === 'stuck' \? \(back\.unread \? STAND_INS_PART_BACK_UNREAD : STAND_INS_PART_BACK\) : STAND_INS_NOT_BACK/.test(rec) && /: \{ mesocycle: null, back: 0, failed: mesocycle\.some\([^\n]*stands_in_for[^\n]*why: 'read'/.test(rec))

  console.log('\nE, F (third review)')
  check('E. a fault in the app\'s own code is never a dropped connection, even quoting "timeout"',
    !isConnectionFailure(new TypeError("Cannot read properties of undefined (reading 'timeout')")) && !isConnectionFailure("Cannot read properties of undefined (reading 'timeout')")
    && isConnectionFailure(new TypeError('Failed to fetch')) && isConnectionFailure({ message: 'The request timed out' }))
  const easedCtx = { constraints: { temporaryInjuries: ['knees'], temporaryEquipment: null }, constrainedUntil: '2026-10-12' } as never
  const undated = profileForWeeks(kim, easedCtx, kimPlan, undefined, '2026-10-08')(1)
  const dated = profileForWeeks(kim, easedCtx, kimPlan, KIM_CREATED, '2026-10-08')
  check('F. with no plan start a running ease-off still applies (fail safe), as it does to a dated week it reaches',
    (undated.injuries ?? []).includes('knees') && (dated(1).injuries ?? []).includes('knees') && !(dated(9).injuries ?? []).includes('knees'), { undated: undated.injuries, w1: dated(1).injuries, w9: dated(9).injuries })

  console.log('\nG (sweep): the first person keeps his own restore answers')
  // The B6 guard dropped the first person's own "targets moved" line on a first open: the restore's answer landed before
  // React drew him, so "who is on screen" still read nobody. The restore now claims the screen as it sets him.
  check('G1. with no kept copy the restore claims the screen (first open: nobody drawn yet)', restoreClaimsScreen(false, null, null) === true)
  check('G2. with a kept copy still shown, it claims it; after a reset (nobody) or another person, it does not',
    restoreClaimsScreen(true, 'sam', 'sam') && !restoreClaimsScreen(true, null, 'sam') && !restoreClaimsScreen(true, 'sal', 'sam'))
  const appG = strip(readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8'))
  const claimAt = appG.indexOf('restoreClaimsScreen(!!boot, shownProfileId.current')
  const claimLine = claimAt >= 0 ? appG.slice(claimAt, appG.indexOf('\n', claimAt)) : ''
  const setterAt = appG.search(/setProfile\(cur => \(stillAsKept<[^>]*>\(cur, bootProfile\) \? savedProfile/)
  const snapAt = appG.indexOf('snapshotTargetsIfChanged(restoredProfile.id!')
  check('G3. the restore sets "who is on screen" to its profile BEFORE its setter and its snapshot, not at the next render',
    claimAt >= 0 && setterAt >= 0 && snapAt >= 0 && claimAt < setterAt && setterAt < snapAt && /shownProfileId\.current = savedProfile\.id/.test(claimLine), { claimAt, setterAt, snapAt })

  console.log('\nH (B8): a late handler call after a sign-in switch lands on nobody')
  // B6's item 5: an ease-off or lasting injury for A still saving when a sign-in switch puts B on screen. The awaited
  // caller calls the handler ITS render held; that handler is bound to A and refused once B is shown.
  let screenNow: string | null = 'ann'
  const drawn: string[] = []
  const forAnn = forShownProfile('ann', () => screenNow, (plan: string) => { drawn.push(plan) })
  forAnn('ann-plan-1')
  screenNow = 'ben'
  const forBen = forShownProfile('ben', () => screenNow, (plan: string) => { drawn.push(plan) })
  forAnn('ann-plan-late')
  forBen('ben-plan')
  check('H1. the handler held by A\'s render applies while A is shown, and is refused once B is (B\'s own applies)',
    drawn.join(',') === 'ann-plan-1,ben-plan', drawn)
  const unbound: string[] = []
  forShownProfile(null, () => null, (x: string) => { unbound.push(x) })('x')
  screenNow = null
  forAnn('after-reset')
  check('H2. a handler bound to nobody never applies, and A\'s is refused after a reset (nobody shown)', unbound.length === 0 && !drawn.includes('after-reset'))
  const appH = strip(readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8'))
  const handedMeso = [...appH.matchAll(/onMesocycleUpdated=\{([^}]*)\}/g)].map(m => m[1])
  const handedProfile = [...appH.matchAll(/onProfileChanged=\{([^}]*)\}/g)].map(m => m[1])
  check('H3. every screen and the coach are handed the bound handlers, never the raw setter or patcher',
    handedMeso.length >= 2 && handedProfile.length >= 4 && handedMeso.every(h => h === 'mesocycleUpdatedForShown') && handedProfile.every(h => h === 'profilePatchedForShown'), { handedMeso, handedProfile })
  check('H4. each is bound to the profile drawn this render, judged by who is on screen at the call, and kept per person',
    /const shownId = storedProfile\?\.id \?\? null/.test(appH)
    && /mesocycleUpdatedForShown = useMemo\(\(\) => forShownProfile\(shownId, \(\) => shownProfileId\.current, [^\n]*setMesocycle\(weeks\)\), \[shownId\]\)/.test(appH)
    && /profilePatchedForShown = useMemo\(\(\) => forShownProfile\(shownId, \(\) => shownProfileId\.current, [^\n]*profilePatchedNow\.current\(patch\)\), \[shownId\]\)/.test(appH))
  const lateApp = [...appH.matchAll(/\.then\([^\n]*handleProfilePatched\(|saveMealsElsewhere[\s\S]{0,200}?handleProfilePatched\(|runPlanPause\([\s\S]{0,600}?handleProfilePatched\(|patch: patch => handleProfilePatched\(/g)]
  check('H5. App\'s own profile patches said after a save go through patchProfileFor (the person they were saved for)',
    lateApp.length === 0 && (appH.match(/patchProfileFor\(/g) ?? []).length >= 5 && /if \(stillShown\(id\)\) handleProfilePatched\(patch\)/.test(appH), lateApp.map(m => m[0].slice(0, 80)))
  // H5b (B8b, 15 Dec 2026): the fat-loss controller's patch is said for the id its action STARTED with, never the profile
  // read when the patch lands (its ref is rebuilt every render, so `profile?.id` there is whoever is on screen by then).
  const fatHook = appH.slice(appH.indexOf('useFatLossTrend({'), appH.indexOf('useFatLossTrend({') + 400)
  check('H5b. the fat-loss hook\'s patch goes to patchProfileFor with the id the controller hands it, never the profile on screen',
    /patch: \((\w+), (\w+)\) => patchProfileFor\(\2, \1\)/.test(fatHook) && !/patchProfileFor\(profile\?\.id/.test(fatHook), fatHook)
  check('H8. isShown: nobody bound, nobody shown, or somebody else shown is false; the same person is true',
    isShown('a', 'a') && !isShown('a', 'b') && !isShown('a', null) && !isShown(null, null) && !isShown(undefined, 'a'))
  // H9: every screen write App makes AFTER an await (or inside a .then) in its late handlers asks stillShown first, since
  // that await. A property of the bodies, not of one handler's text: a new setter after an await without the ask fails.
  const SETTERS = /\b(setMesocycle|setProfile|setMacros|setAdaptationMessages|setWriteError|setPlanInvalidation|setDueDateNotice|setLatestWeightKg|setTargetWeightAnchorKg|setExercisePlan|setMesocycleCreatedAt|setLogsVersion)\(/g
  const bodyOf = (name: string): string => {
    const at = appH.indexOf(`const ${name} = `)
    if (at < 0) return ''
    const rest = appH.slice(at + 1)
    const end = rest.search(/\n  (const|type|let|function|useEffect|\/\/|\/\*\*) /)
    return end < 0 ? '' : appH.slice(at, at + 1 + end)
  }
  const lateUnguarded = (body: string): string[] => {
    const marks = [...body.matchAll(/\bawait\b|\.then\(/g)].map(m => m.index!)
    const out: string[] = []
    for (const m of body.matchAll(SETTERS)) {
      // Clearing (`setX(null)`) never puts one person's data on another's screen.
      if (body.startsWith('null)', m.index! + m[0].length)) continue
      const before = marks.filter(i => i < m.index!)
      if (before.length === 0) continue
      // A guard inside a catch block that has closed covers only that branch, never what follows it.
      let since = body.slice(before[before.length - 1], m.index!)
      for (let c = since.search(/(?<!\.)\bcatch\s*(?:\([^)]*\))?\s*\{/); c >= 0; c = since.search(/(?<!\.)\bcatch\s*(?:\([^)]*\))?\s*\{/)) {
        const open = since.indexOf('{', c)
        let depth = 0, end = -1
        for (let i = open; i < since.length; i++) { if (since[i] === '{') depth++; else if (since[i] === '}' && --depth === 0) { end = i; break } }
        if (end < 0) break
        since = since.slice(0, c) + since.slice(end + 1)
      }
      if (!/stillShown\(/.test(since)) out.push(body.slice(Math.max(0, m.index! - 60), m.index! + 30))
    }
    return out
  }
  check('H9a. the detector finds an lateUnguarded write after an await, and passes a guarded one',
    lateUnguarded('const f = async () => { await x(); setMesocycle(a) }').length === 1
    && lateUnguarded('const f = async () => { await x(); if (!stillShown(id)) return; setMesocycle(a) }').length === 0
    && lateUnguarded('const f = () => { p.then(r => setProfile(r)) }').length === 1
    && lateUnguarded('const f = async () => { await x(); setPlanInvalidation(null) }').length === 0
    && lateUnguarded('const f = async () => { try { await x() } catch { if (!stillShown(id)) return; setMesocycle(b) } setMesocycle(a) }').length === 1)
  const LATE = ['rebuildPlanFrom', 'handleCeilingsCorrected', 'runAutomaticRebuild', 'undoDueDateRebuild', 'handlePlanInvalidated', 'handleFirstSessionLifts', 'handleConfirmRebuild', 'handleWeightLogged', 'handleRestartPlan']
  const bodies = LATE.map(n => [n, bodyOf(n)] as const)
  const offenders = bodies.flatMap(([n, b]) => lateUnguarded(b).map(x => `${n}: ${x}`))
  check('H9b. every late App handler asks stillShown (the id its action started for) before each screen write after an await',
    bodies.every(([, b]) => b.length > 200 && /await|\.then\(/.test(b)) && offenders.length === 0, { offenders, empty: bodies.filter(([, b]) => b.length <= 200).map(([n]) => n) })
  const macro = bodyOf('handleMacroSplitChange')
  const revertAt = macro.indexOf('const revert = ')
  const revertBody = revertAt >= 0 ? macro.slice(revertAt, macro.indexOf('\n    }', revertAt)) : ''
  check('H9c. the macro split\'s revert (called from a .then) puts back only onto the person it was changed for',
    /const forId = profile\.id/.test(macro) && /if \(!stillShown\(forId\)\) return false/.test(revertBody) && revertBody.indexOf('stillShown(') < revertBody.indexOf('setProfile('), revertBody)
  check('H9d. the late write guard is the one definition (isShown with who is on screen now), shared with patchProfileFor',
    /const stillShown = \(id: string \| null \| undefined\) => isShown\(id, shownProfileId\.current\)/.test(appH) && /if \(stillShown\(id\)\) handleProfilePatched\(patch\)/.test(appH))
  const handedInv = [...appH.matchAll(/onPlanInvalidated=\{([^}]*)\}/g)].map(m => m[1])
  const handedCeil = [...appH.matchAll(/onCeilingsCorrected=\{([^}]*)\}/g)].map(m => m[1])
  check('H10. a screen\'s rebuild offer and ceiling re-price are handed bound to the profile drawn that render',
    handedInv.length >= 2 && handedCeil.length >= 1 && handedInv.every(h => h === 'planInvalidatedForShown') && handedCeil.every(h => h === 'ceilingsCorrectedForShown')
    && /planInvalidatedForShown = useMemo\(\(\) => forShownProfile\(shownId, \(\) => shownProfileId\.current,/.test(appH)
    && /ceilingsCorrectedForShown = useMemo\(\(\) => forShownProfile\(shownId, \(\) => shownProfileId\.current,/.test(appH), { handedInv, handedCeil })
  // H12-H14 (B8b review, 15 Dec 2026): a late action keeps SAVING the person's own data under their own id; only the
  // screen is guarded. So no return (guarded or not) may stand between the action and its save.
  const rpf = bodyOf('rebuildPlanFrom')
  const writeAt = rpf.indexOf('const write = async')
  const toSave = writeAt >= 0 ? rpf.slice(writeAt, rpf.indexOf('await saveMesocycle(p.id!', writeAt)) : ''
  check('H12a. a rebuild saves her rebuilt plan under her id before any "not shown" return (a switch never drops her save)',
    writeAt >= 0 && toSave.length > 0 && rpf.indexOf('await saveMesocycle(p.id!', writeAt) > writeAt && !/\breturn\b/.test(toSave), toSave)
  const fsl = bodyOf('handleFirstSessionLifts')
  const nextAt = fsl.indexOf('const next = ')
  const toRebuild = nextAt >= 0 ? fsl.slice(nextAt, fsl.indexOf('await rebuildPlanFrom(next)', nextAt)) : ''
  check('H12b. first-session lifts rebuild HIS plan after his numbers save, whoever is on screen by then',
    nextAt >= 0 && fsl.indexOf('await rebuildPlanFrom(next)', nextAt) > nextAt && !/\breturn\b/.test(toRebuild), toRebuild)
  const rsp = bodyOf('handleRestartPlan')
  const rsSave = rsp.indexOf('await saveMesocycle(profile.id')
  const toAdj = rsSave >= 0 ? rsp.slice(rsSave, rsp.indexOf('saveCalorieAdjustment(profile.id', rsSave)) : ''
  check('H12c. the restart saves her plan and its fat-loss reset before any "not shown" return; the screen side is guarded',
    rsSave >= 0 && rsp.indexOf('saveCalorieAdjustment(profile.id', rsSave) > rsSave && !/\breturn\b/.test(toAdj)
    && /if \(!stillShown\(profile\.id\)\) return null\s+setMesocycle\(weeks\)/.test(rsp), toAdj)
  const rar = bodyOf('runAutomaticRebuild')
  const afterRun = rar.slice(rar.indexOf('await rebuildPlanFrom('))
  const firstReturn = afterRun.search(/\breturn\b/)
  check('H13a. a due-date rebuild whose person is no longer shown clears its "working" line before it stops',
    firstReturn > 0 && /if \(!stillShown\(p\.id\)\) \{ setDueDateNotice\(n => \(n\?\.kind === 'working' \? null : n\)\); return \}/.test(afterRun.slice(0, firstReturn + 10)), afterRun.slice(0, 400))
  const resetBody = bodyOf('handleReset')
  check('H13b. a reset clears every per-person notice, the due-date line among them (a "working" line has no OK)',
    ['setDueDateNotice(null)', 'setRebuildPreview(null)', 'setRebuildDoneFor(null)', 'setMealRefitError(null)', 'setPlanInvalidation(null)', 'setWriteError(null)'].every(x => resetBody.includes(x)), resetBody.length)
  const refuse = bodyOf('refuseDueDate')
  check('H14. a refused due date is said only to the person it was typed for',
    /if \(stillShown\(id\)\) setWriteError\(refusal\)/.test(refuse) && !/^\s*setWriteError\(refusal\)/m.test(refuse), refuse)
  const exH = strip(readFileSync(new URL('../src/components/exercise/ExerciseTab.tsx', import.meta.url), 'utf8'))
  const mirror = exH.slice(exH.indexOf('if (r.addInjuryCode'), exH.indexOf('if (r.addInjuryCode') + 220)
  check('H11. the Exercise row mirrors a noted injury only when it is not already listed',
    /if \(r\.addInjuryCode && !\(saved\.injuries \?\? \[\]\)\.includes\(r\.addInjuryCode\)\) onProfileChanged/.test(mirror), mirror)
  const chatH = strip(readFileSync(new URL('../src/components/ChatAssistant.tsx', import.meta.url), 'utf8'))
  const lastingAt = chatH.indexOf("row.kind === 'propose_injury_as_lasting'")
  const lastingBlock = lastingAt >= 0 ? chatH.slice(lastingAt, chatH.indexOf("title = ok ? RECEIPTS['propose_injury_as_lasting']", lastingAt)) : ''
  check('H6. the coach\'s lasting-injury card mirrors the injury only when its save landed',
    /if \(result\.receipt\.failed\.length === 0\) onProfileChanged\(\{ injuries:/.test(lastingBlock) && !/^\s*onProfileChanged\(\{ injuries:/m.test(lastingBlock), lastingBlock.slice(0, 200))
  const rowH = strip(readFileSync(new URL('../src/lib/screen-adaptations.ts', import.meta.url), 'utf8'))
  const notedAt = rowH.indexOf('message: NOTHING_LOADS_THAT_AREA_NOTED')
  const beforeNoted = notedAt >= 0 ? rowH.slice(Math.max(0, notedAt - 600), notedAt) : ''
  check('H7. "I\'ve noted it for future plans" is said only after the injury is saved (a failed save says it did not save)',
    /await updateProfileField\(profile\.id, \{ injuries: \[/.test(beforeNoted) && /catch \{ return \{ message: DID_NOT_SAVE \} \}/.test(beforeNoted), beforeNoted.slice(-300))

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
