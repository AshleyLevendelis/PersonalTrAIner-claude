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
import { makeEaseOffReads } from '../src/lib/rebuild-guards'
import { saveEaseOffWeeks, markEaseOffStandIns } from '../src/lib/pending-action-executor'
import { substituteForInjury } from '../src/lib/plan-adaptations'
import { keepHisLifts } from '../src/lib/keep-his-lifts'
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
const saved: { week: number; first: string | undefined }[] = []
const builder = (table: string) => {
  const state: { op: string; patch: Record<string, unknown>; filters: Record<string, unknown> } = { op: 'select', patch: {}, filters: {} }
  const matching = () => rows.filter(r => Object.entries(state.filters).every(([k, v]) => (r as unknown as Record<string, unknown>)[k] === v))
  const result = () => {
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
      const refused = saveFails || (table === 'mesocycle_weeks' && failWeeks.has(w.week_number))
      if (!refused && table === 'mesocycle_weeks') saved.push({ week: w.week_number, first: w.days.find(d => d.exercises.length > 0)?.exercises[0]?.name })
      return Promise.resolve({ error: refused ? { message: 'refused' } : null })
    },
    eq: (k: string, v: unknown) => { state.filters[k] = v; return b }, lt: () => b,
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
    half === false && lastOf(2)?.first === d2.exercises[0].name && lastOf(3) === undefined, { half, saved })
  saved.length = 0
  const whole = await silently(() => saveEaseOffWeeks(sam.id!, plan, easedTwo, 'test'))
  check('both weeks land: the save holds, nothing written back', whole === true && saved.length === 2 && saved.every(x => x.first === STAND_IN), saved)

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
  const kimEased = markEaseOffStandIns(sub.mesocycle, sub.touchedSlots, 'injury')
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
  const execSrc = strip0(readFileSync(new URL('../src/lib/pending-action-executor.ts', import.meta.url), 'utf8'))
  check('both ease-off executors mark their swaps (injury and kit)',
    /markEaseOffStandIns\(substitution!\.mesocycle, substitution!\.touchedSlots, 'injury'\)/.test(execSrc) && /markEaseOffStandIns\(substituted\.mesocycle, substituted\.touchedSlots, 'kit'\)/.test(execSrc))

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
  check('c. every plan, message and meal-pick write in the restore is behind the on-screen profile check',
    restoreAt >= 0 && restoreEnd > restoreAt && writes.length >= 12 && unguarded.length === 0
    && /const chainShown = \(\) => shownProfileId\.current === restoredProfile\.id/.test(appSrc),
    { writes: writes.length, unguarded: unguarded.map(i => restore.slice(i - 80, i + 20)) })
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
    && rowStarts.every(i => { const before = rowSrc.slice(Math.max(0, i - 700), i); return /if \(result\.receipt\.failed\.length > 0\) return \{ message: DID_NOT_SAVE/.test(before) })
    && (rowSrc.match(/if \(!recorded\.row\) return \{ message: DID_NOT_SAVE/g) ?? []).length === 2)
  const chatStarts = ['propose_injury_adaptation', 'propose_equipment_adaptation'].map(k => {
    const at = chat.indexOf(`row.kind === '${k}'`)
    return chat.slice(at, chat.indexOf('} else if (row.kind', at + 10))
  })
  check('e. the coach: each start records through the put-back road before the plan reaches the screen, and a refused row fails the receipt',
    !/createPlanAdaptation\(/.test(chat) && chatStarts.every(b => {
      const rec = b.indexOf('recordEaseOffOrPutBack('), shown = b.indexOf('onMesocycleUpdated(')
      return rec > 0 && shown > rec && /if \(!recorded\.row\) result\.receipt = \{ landed: \[\], failed:/.test(b)
    }))

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
