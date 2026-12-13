// ---------------------------------------------------------------------------
// ENDING AND STARTING AN EASE-OFF, ALL OR NOTHING, FOR THE PERSON ON SCREEN (B6, 13 Dec 2026; the B5 D2 review).
//   a. Ending one works the plan out BEFORE it claims the row: a step that throws leaves the row running (it used to be
//      claimed first, so "That didn't end just now" sat over a row already ended with the swaps never undone). A save
//      that fails still reopens it. In the expiry sweep, one ending that throws leaves the others to end.
//   b. "End now" writes the plan and the list only onto the profile it was ended for.
//   c. The restore chain's later checks write the plan and their messages only onto the profile they were run for.
//   d. A new ease-off is on the list the moment it is saved; a read begun before the save never drops it, a read begun
//      after it settles it.
// The database is a fake that keeps each row's status. One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { setSupabaseClient } from '../src/lib/supabase'
import { endAdaptationEarly, checkAndRevertExpiredAdaptations, type PlanAdaptationRow, type LivePlan } from '../src/lib/plan-adaptations-store'
import { makeEaseOffReads } from '../src/lib/rebuild-guards'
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
const builder = (table: string) => {
  const state: { op: string; patch: Record<string, unknown>; filters: Record<string, unknown> } = { op: 'select', patch: {}, filters: {} }
  const matching = () => rows.filter(r => Object.entries(state.filters).every(([k, v]) => (r as unknown as Record<string, unknown>)[k] === v))
  const result = () => {
    if (table !== 'plan_adaptations') return { data: null, error: null }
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
    upsert: () => Promise.resolve({ error: saveFails ? { message: 'refused' } : null }),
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

  console.log('\nd. A new ease-off is on the list the moment it is saved')
  type Row = { id: string }
  const app = () => {
    const order = makeEaseOffReads()
    let list: Row[] = []
    return {
      get list() { return list.map(r => r.id).sort().join(',') },
      read() { const newest = order.begin(); return (got: Row[]) => { if (!newest()) return; list = order.landed(got, newest) } },
      add(r: Row) { order.added(r); list = order.landed(list) },
      end(id: string) { order.ended(id); list = order.landed(list) },
      reset() { order.reset(); list = [] },
    }
  }
  const knee = { id: 'knee' }, wrist = { id: 'wrist' }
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

  console.log('\nb, c, d. App wires it for the person on screen')
  const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const appSrc = strip(readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8'))
  const endAt = appSrc.indexOf('const handleEndAdaptation = async')
  const endFn = appSrc.slice(endAt, appSrc.indexOf('\n  }\n', endAt))
  const guardAt = endFn.search(/if \(shownProfileId\.current !== forId\) return null/)
  const firstSet = endFn.search(/setMesocycle\(|setActiveAdaptations\(|setLogsVersion\(/)
  check('b. "End now" checks the profile on screen after the await and before any plan or list write',
    endAt >= 0 && /const forId = profile\.id/.test(endFn) && guardAt > 0 && firstSet > guardAt, [guardAt, firstSet])
  const chainAt = appSrc.indexOf(";startupStep('adaptation sweep'")
  const chain = appSrc.slice(chainAt, appSrc.indexOf('.catch(console.error)', chainAt))
  const writes = [...chain.matchAll(/setMesocycle\(|setAdaptationMessages\(/g)].map(m => m.index!)
  // Guarded: the nearest `chainShown()` before the write has no statement end (`;` or `}`) between it and the write.
  const unguarded = writes.filter(i => { const before = chain.slice(Math.max(0, i - 200), i); const at = before.lastIndexOf('chainShown()'); return at < 0 || /[;}]/.test(before.slice(at)) })
  check('c. every plan and message write in the restore chain is behind the on-screen profile check',
    chainAt >= 0 && writes.length >= 8 && unguarded.length === 0 && /const chainShown = \(\) => shownProfileId\.current === restoredProfile\.id/.test(appSrc),
    { writes: writes.length, unguarded: unguarded.map(i => chain.slice(i - 80, i + 20)) })
  check('d. App puts a saved ease-off on the list through added(), for its own profile, and both readers settle with their own read',
    /adaptationsOrder\.added\(added\)/.test(appSrc) && /added\.profile_id === profile\.id/.test(appSrc)
    && /landed\(r\.rows, stillNewest\)/.test(appSrc) && /landed\(context\.adaptations, restoreNewest\)/.test(appSrc)
    && (appSrc.match(/onAdaptationsChanged=\{handleAdaptationsChanged\}/g) ?? []).length === 2)
  const tab = strip(readFileSync(new URL('../src/components/exercise/ExerciseTab.tsx', import.meta.url), 'utf8'))
  const chat = strip(readFileSync(new URL('../src/components/ChatAssistant.tsx', import.meta.url), 'utf8'))
  check('d. both places that save one hand the saved row on (the exercise row and the coach card)',
    (tab.match(/onAdaptationsChanged\?\.\(r\.adaptation\)/g) ?? []).length === 2 && (chat.match(/onAdaptationsChanged\?\.\(added\)/g) ?? []).length === 2)

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
