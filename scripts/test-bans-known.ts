// ---------------------------------------------------------------------------
// test:bans-known — his never-again bans are KNOWN or NOT, and no plan is stored while they are not (P3e item 1).
//
// A ban is a hard stop. The list is read after the app opens, and a failed read had left it empty, so for a while every
// edit road settled and saved his plan as if he had banned nothing. Held here: the module's three states, the save
// layer's refusal (all four ways a plan reaches the database), the app declaring the list where it READS it (never on
// render, which would put back the list from before a road's own ban), the coach's ban joining it at once, the restore's
// failed read handled, and today's card following the list (P3e item 3).
//
// P3f (the review of P3e): the guard was doing more harm than the gap it closed. Held now, as real flows: a failed RE-read
// never downgrades a known list (and a goals or context failure never touches it); the newest read wins, and none begun
// before New Plan lands; OFFLINE COMES FIRST (an edit with the list unread is kept on the phone, never refused, and
// settled against the list before it is sent); the sender never drops a week for want of the list, mid-send included;
// roads that ADD a hard stop save anyway and the open-time settle brings the bans in; the expiry sweep never claims a row
// it cannot save; the open-time roads re-run when the list is read; the screen says the app's own sentence.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

// A database with no signal: every write is counted and fails as the client reports a dropped connection, so a save
// that is NOT refused reaches it and shows a network error.
let requests = 0
// The phone's storage, where a week kept with no signal waits.
const store = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } }
const noSignal = { error: { message: 'TypeError: Failed to fetch', code: '' } }
// `signal`: the database answers (an upsert succeeds). `onUpsert`: what happens the moment a week reaches it (a mid-send
// flip). `upserted`: what reached it.
let signal = false
let onUpsert: (() => void) | null = null
const upserted: { week_number: number; plan_data?: unknown }[] = []
const chain: Record<string, unknown> = {}
for (const k of ['upsert', 'delete', 'eq', 'gt', 'select', 'insert', 'update']) chain[k] = (row?: unknown) => {
  if (k === 'upsert' || k === 'delete') requests++
  if (k === 'upsert') { upserted.push(row as never); onUpsert?.() }
  return chain
}
;(chain as { then: unknown }).then = (res: (v: unknown) => void) => res(signal ? { error: null, data: [] } : noSignal)

async function main() {
  const S = await import('../src/lib/standing-exclusions')
  const P = await import('../src/lib/mesocycle-persistence')
  const { makeMemoryReader } = await import('../src/lib/memory-read')
  const { causeAddsHardStop } = await import('../src/lib/bans-settle')
  const { saveEaseOffWeeks } = await import('../src/lib/pending-action-executor')
  const { setSupabaseClient } = await import('../src/lib/supabase')
  setSupabaseClient({ from: () => chain } as never)
  const week = { week_number: 2, block_number: 1, days: [] } as never
  const wk = (n: number) => ({ week_number: n, block_number: 1, days: [] }) as never
  const SENTENCE = "I couldn't read your settings just now, so nothing was changed. Try again in a moment."

  // --- 1. The module ------------------------------------------------------------------------------------------------
  S.resetStandingExclusions()
  check('1a. undeclared (no app reading them): known, joins nothing', S.standingExclusionsKnown() && S.withStandingExclusions(['A']).join() === 'A')
  S.setStandingExclusions(['B'])
  check('1b. read: known, and joined with a road\'s own list', S.standingExclusionsKnown() && S.withStandingExclusions(['A']).sort().join() === 'A,B')
  S.addStandingExclusions(['C'])
  check('1c. a ban a road just wrote is added to a known list at once', S.withStandingExclusions([]).sort().join() === 'B,C')
  S.setStandingExclusions(null)
  S.addStandingExclusions(['D'])
  check('1d. not read: not known, nothing joined, and one name never makes it known', !S.standingExclusionsKnown() && S.withStandingExclusions(['A']).join() === 'A')
  let asked = 0
  S.onBansUnread(() => { asked++ })
  let threw: unknown = null
  try { S.refuseWhileBansUnread() } catch (e) { threw = e }
  check('1e. the guard refuses while not read, in the app\'s "couldn\'t read, try again" words, and asks for a fresh read',
    threw instanceof S.BansUnreadError && (threw as Error).message === SENTENCE && asked === 1, { threw: String(threw), asked })
  S.setStandingExclusions([])
  threw = null
  try { S.refuseWhileBansUnread() } catch (e) { threw = e }
  check('1f. read and empty: the guard lets the save through', threw === null)
  check('1g. the screen\'s words: a refusal for unread settings is the app\'s own sentence; anything else keeps the caller\'s',
    S.planSaveFailureText(new S.BansUnreadError(), 'check your connection') === SENTENCE && S.planSaveFailureText(new Error('Failed to fetch'), 'check your connection') === 'check your connection')
  S.resetStandingExclusions()

  // --- 2. Reading his memory: the very function App runs (memory-read.ts) --------------------------------------------
  type Fact = { name: string }
  const deferred = <T,>() => { let resolve!: (v: T) => void, reject!: (e: unknown) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
  const landed = { facts: null as Fact[] | null, goals: null as string[] | null, context: null as string[] | null }
  const reader = (reads: { facts: () => Promise<Fact[]>; goals: () => Promise<string[]>; context?: () => Promise<string[]> }) => makeMemoryReader<Fact, string, string>({
    getFacts: reads.facts, getGoals: reads.goals, getContext: reads.context ?? (async () => []),
    bansOf: facts => facts.map(f => f.name),
    setFacts: f => { landed.facts = f }, setGoals: g => { landed.goals = g }, setContext: c => { landed.context = c },
  })
  const fail = async () => { throw new Error('TypeError: Failed to fetch') }
  const settle = (p: Promise<unknown>) => p.then(() => 'ok', () => 'threw')

  S.resetStandingExclusions(); S.setStandingExclusions(null); landed.goals = ['old goal']
  const g = await settle(reader({ facts: async () => [{ name: 'Burpees' }], goals: fail }).read('p1'))
  check('2a. a goals read that fails after a facts read that worked: his bans are known (the facts\' list), the old goals stand, the failure is still thrown',
    S.standingExclusionsKnown() && S.withStandingExclusions([]).join() === 'Burpees' && landed.goals?.[0] === 'old goal' && g === 'threw', { known: S.standingExclusionsKnown(), list: S.withStandingExclusions([]), goals: landed.goals, g })
  const f2 = await settle(reader({ facts: fail, goals: async () => ['g'] }).read('p1'))
  check('2b. a facts RE-read that fails never downgrades a known list (a save still goes through)',
    S.standingExclusionsKnown() && S.withStandingExclusions([]).join() === 'Burpees' && f2 === 'threw', S.withStandingExclusions([]))
  S.resetStandingExclusions(); S.setStandingExclusions(null)
  await settle(reader({ facts: fail, goals: async () => ['g'] }).read('p1'))
  check('2c. a facts read that has never succeeded leaves the list not known', !S.standingExclusionsKnown())

  // Newest wins: an older read landing after a newer one cannot put back a list missing a ban.
  S.resetStandingExclusions(); S.setStandingExclusions(['Burpees'])
  const older = deferred<Fact[]>(), newer = deferred<Fact[]>()
  let calls = 0
  const r2 = reader({ facts: () => (++calls === 1 ? older.promise : newer.promise), goals: async () => [] })
  const pOld = r2.read('p1'), pNew = r2.read('p1')
  newer.resolve([{ name: 'Burpees' }, { name: 'Box Jumps' }]); await pNew
  older.resolve([{ name: 'Burpees' }]); await pOld
  check('2d. newest wins: an older read landing after a newer one cannot put back a list missing a ban',
    S.withStandingExclusions([]).sort().join() === 'Box Jumps,Burpees' && (landed.facts ?? []).length === 2, S.withStandingExclusions([]))
  // Newest wins for his goals and context too: an older read's goals never land over a newer read's.
  const og = deferred<string[]>(), ng = deferred<string[]>()
  let gcalls = 0
  const rg = reader({ facts: async () => [{ name: 'Burpees' }, { name: 'Box Jumps' }], goals: () => (++gcalls === 1 ? og.promise : ng.promise) })
  const pog = rg.read('p1'), png = rg.read('p1')
  ng.resolve(['newer goal']); await png
  og.resolve(['older goal']); await pog
  check('2d2. newest wins for his goals too: an older read landing last never puts its goals over the newer read\'s', landed.goals?.[0] === 'newer goal', landed.goals)
  // A ban added mid-read (the coach's or the screen's): the read begun before it cannot drop it.
  const mid = deferred<Fact[]>()
  const pMid = reader({ facts: () => mid.promise, goals: async () => [] }).read('p1')
  S.addStandingExclusions(['Kettlebell Swings'])
  mid.resolve([{ name: 'Burpees' }, { name: 'Box Jumps' }]); await pMid
  check('2e. a ban added while a read was out: the read begun before it lands nothing, the ban stands',
    S.withStandingExclusions([]).includes('Kettlebell Swings'), S.withStandingExclusions([]))
  // New Plan: a read for the previous person landing after it puts nothing on the next.
  const prev = deferred<Fact[]>()
  const r3 = reader({ facts: () => prev.promise, goals: async () => ['their goal'] })
  landed.goals = null
  const pPrev = r3.read('p1')
  r3.forget()
  prev.resolve([{ name: 'Burpees' }]); await pPrev
  check('2f. New Plan forgets the last person\'s list, and a read for them landing afterwards puts nothing on the next person',
    !S.standingExclusionsKnown() && landed.goals === null, { known: S.standingExclusionsKnown(), goals: landed.goals })
  S.resetStandingExclusions()

  // --- 3. The save layer --------------------------------------------------------------------------------------------
  const refused = async (fn: () => Promise<unknown>) => { try { return await fn() } catch (e) { return e instanceof S.BansUnreadError ? 'refused' : 'other' } }
  S.setStandingExclusions(null)
  asked = 0; S.onBansUnread(() => { asked++ })
  requests = 0
  const r = { whole: await refused(() => P.saveMesocycle('p1', [week])), one: await refused(() => P.saveMesocycleWeek('p1', week)) }
  check('3a. not read: a whole plan and one week from a road that cannot wait are refused before any request', r.whole === 'refused' && r.one === 'refused' && requests === 0, { r, requests })
  // OFFLINE COMES FIRST: the screen's own edit, with no signal and the list unread, is KEPT, never refused.
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true })
  asked = 0
  const offline = await refused(() => P.saveScopedEdit('p1', [wk(3)], 3, 'today', { keepOffline: true }))
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })
  const online = await refused(() => P.saveWeekKeepingOffline('p1', wk(4)))
  check('3b. offline first: the screen\'s edit with the list unread is kept on the phone (offline or not), never refused, nothing sent, and a fresh read is asked for',
    offline === 'kept' && online === 'kept' && requests === 0 && P.keptPlanWeeks('p1').has(3) && P.keptPlanWeeks('p1').has(4) && asked >= 1, { offline, online, requests, asked })
  const own = await refused(() => P.saveMesocycle('p9', [week], undefined, { ownBans: true }))
  const stop = await refused(() => P.saveMesocycleWeek('p9', week, { addsHardStop: true }))
  const scopedStop = await refused(() => P.saveScopedEdit('p9', [week], 2, 'today', { addsHardStop: true }))
  check('3c. setup\'s first plan and a road that ADDS a hard stop are not refused: each reaches the database', own === 'other' && stop === 'other' && scopedStop === 'other' && requests === 3, { own, stop, scopedStop, requests })
  // The sender: list unread, the kept weeks wait (never dropped) and a fresh read is asked for.
  asked = 0
  const waiting = await P.sendKeptPlanWeeks('p1')
  check('3d. the sender with the list unread: nothing sent, nothing dropped, a fresh read asked for', waiting === 2 && requests === 3 && asked >= 1, { waiting, requests, asked })
  // Read now: each kept week is SETTLED against the list before it goes, and a flip mid-send keeps the rest.
  S.setStandingExclusions(['Burpees'])
  signal = true
  const settledSeen: number[] = []
  P.setKeptWeekSettler((pid, w) => { settledSeen.push(w.week_number); return { ...w, days: [{ day: 'Monday', focus: 'settled', exercises: [] }] } as never })
  onUpsert = () => { S.setStandingExclusions(null) } // New Plan, or the list turning unknown, the moment the first week lands
  asked = 0
  upserted.length = 0
  const left = await P.sendKeptPlanWeeks('p1')
  onUpsert = null
  const sentFocus = (upserted[0] as { plan_data?: { days?: { focus?: string }[] } } | undefined)
  check('3e. a week kept while unread is settled against the list before it is sent (what reaches the database is the settled week)',
    settledSeen.length >= 1 && upserted.length === 1 && JSON.stringify(upserted[0]).includes('"settled"'), { settledSeen, upserted: JSON.stringify(sentFocus ?? null).slice(0, 120) })
  check('3f. the list turning unknown mid-send: the week already sent is gone from the phone, the rest is KEPT (not dropped), and a read is asked for',
    left === 1 && P.keptPlanWeeks('p1').size === 1 && asked >= 1, { left, kept: [...P.keptPlanWeeks('p1').keys()], asked })
  // A refusal for unread settings that reaches the save itself is never taken for a database refusal (dropped).
  S.setStandingExclusions(['Burpees'])
  P.setKeptWeekSettler((pid, w) => { S.setStandingExclusions(null); return w })
  const left2 = await P.sendKeptPlanWeeks('p1')
  check('3g. a refusal for unread settings at the save itself keeps the week (a database refusal would drop it)', left2 === 1 && P.keptPlanWeeks('p1').size === 1, { left2 })
  P.setKeptWeekSettler(null)
  S.setStandingExclusions(['Burpees'])
  const left3 = await P.sendKeptPlanWeeks('p1')
  check('3h. read again: the last kept week goes', left3 === 0 && !P.hasKeptPlanWeeks(), { left3 })
  signal = false
  // An ease-off's weeks while unread: refused whole as "unread" (nothing written, nothing to put back); an injury's go.
  S.setStandingExclusions(null)
  const before = [wk(5)], after = [{ ...(wk(5) as object), days: [{ day: 'Monday', focus: 'x', exercises: [] }] }] as never
  requests = 0
  const kit = await saveEaseOffWeeks('p1', before, after, 'gate')
  const kitRequests = requests
  const injury = await saveEaseOffWeeks('p1', before, after, 'gate', { addsHardStop: true })
  check('3i. while unread, a kit ease-off is refused as "unread" before any request; an injury ease-off (a hard stop added) is saved',
    kit === 'unread' && kitRequests === 0 && injury !== 'unread' && requests >= 1, { kit, kitRequests, injury, requests })
  S.resetStandingExclusions()

  const hook = strip(readFileSync('src/hooks/useKeptPlanSender.ts', 'utf8'))
  check('3j. the sender knocks the moment the list is read (not only on its 20-second timer), and stops listening when unmounted',
    /const offBans = subscribeStandingExclusions\(send\)/.test(hook) && /offBans\(\)/.test(hook))

  // --- 4. Which rebuilds add a hard stop ----------------------------------------------------------------------------
  const prof = (injuries: string[], health: string[] = []) => ({ injuries, health_conditions: health }) as never
  check('4a. a due date, an injury added, a health condition on: a hard stop added; a goal, an injury taken off, nothing: not',
    causeAddsHardStop({ field: 'due_date', automatic: { due_date: '2027-03-01' } }, prof([])) && causeAddsHardStop({ field: 'injuries', previousInjuries: ['knees'] }, prof(['knees', 'lower_back']))
    && causeAddsHardStop({ field: 'health_conditions' }, prof([], ['pregnancy']))
    && !causeAddsHardStop({ field: 'fitness_goal' }, prof(['knees'])) && !causeAddsHardStop({ field: 'injuries', previousInjuries: ['knees', 'lower_back'] }, prof(['knees'])) && !causeAddsHardStop(null, prof(['knees'])))

  // --- 5. The app's wiring (source; the behaviour is above and in the drivers) ---------------------------------------
  const app = strip(readFileSync('src/App.tsx', 'utf8'))
  check('5a. no render-time declaration: setStandingExclusions is never called with the render\'s compiled list',
    !/setStandingExclusions\(compiledExerciseExclusions\)/.test(app) && !/setStandingExclusions\(effectiveExclusions\)/.test(app))
  check('5b. reloadMemory is the memory reader (memory-read.ts), and New Plan forgets through it',
    /makeMemoryReader\(\{/.test(app) && /const reloadMemory = \(profileId: string, onlyIfShown = false\) =>\s*memoryReader\.read\(/.test(app) && /setMemoryFacts\(\[\]\)\s*memoryReader\.forget\(\)/.test(app))
  check('5c. the first render declares the kept copy, or not known when there is none',
    /setStandingExclusions\(boot\?\.facts \? compileExerciseExclusions\(boot\.facts\) : null\)/.test(app))
  check('5d. the restore\'s facts read lands by its own token (a failed one never downgrades), and its reloadMemory rejection is caught',
    /const restoreBansToken = beginBansRead\(\)/.test(app) && /landBansRead\(restoreBansToken, factsUnread \? null : compileExerciseExclusions\(restoredFacts\)\)/.test(app) && /reloadMemory\(restoredProfile\.id, true\)\.catch\(/.test(app))
  check('5e. the new account\'s list is known from setup', /enrichedProfile\.id = data\.id[\s\S]{0,400}setStandingExclusions\(resolvedDislikeRefs\)/.test(app))
  check('5f. a refused save asks for a fresh read (the app registers its re-read)', /onBansUnread\(id \? \(\) => \{ reloadMemory\(id, true\)/.test(app))
  const effectOf = (marker: string) => { const at = app.indexOf(marker); return at < 0 ? '' : app.slice(app.lastIndexOf('useEffect(', at), app.indexOf('}, [', at) + 200) }
  const sweep = effectOf('sweepCalibrationWeek({'), primer = effectOf('repricePrimerSlots(mesocycleNow.current'), settleFx = effectOf('settlePlanForBans(before')
  check('5g. the testing-week sweep and the primer repair wait for the list and re-run when it is read',
    /!standingExclusionsKnown\(\)/.test(sweep) && /\}, \[[^\]]*bansVersion\]/.test(sweep) && /!standingExclusionsKnown\(\)/.test(primer) && /\}, \[[^\]]*bansVersion\]/.test(primer), { sweep: sweep.slice(-160), primer: primer.slice(-160) })
  check('5h. the open-time settle starts only once the list is read, checks again when the plan context lands, re-runs when the list changes, and saves only the weeks it changed',
    /if \(!profile\?\.id \|\| !planReady \|\| !adaptationsKnown \|\| !standingExclusionsKnown\(\)\) return/.test(settleFx) && /if \(!live \|\| context\.readFailed \|\| !standingExclusionsKnown\(\)\) return/.test(settleFx)
    && /\}, \[[^\]]*bansVersion\]/.test(settleFx) && /r\.weeks\.filter\(w => r\.changed\.includes\(w\.week_number\)\)\.map\(w => saveMesocycleWeek\(profileId, w\)\)/.test(settleFx), settleFx.slice(0, 200))
  check('5i. the kept-week settler is registered (days after today, his profile as now)', /setKeptWeekSettler\(\(profileId, week\) =>[\s\S]{0,300}settleKeptWeek\(week, p, createdAt/.test(app))
  check('5j. a rebuild saves with the hard stop its cause adds, and the due-date Undo too',
    /saveMesocycle\(p\.id!, rebuilt, [^)]*\{ addsHardStop: causeAddsHardStop\(cause, p\) \}\)/.test(app) && /saveMesocycle\(n\.p\.id, weeks, [^)]*\{ addsHardStop: true \}\)/.test(app))

  // --- 6. The roads that add a hard stop, the expiry sweep, the screen's words ----------------------------------------
  const exec = strip(readFileSync('src/lib/pending-action-executor.ts', 'utf8'))
  const between = (src: string, a: string, b: string) => src.slice(src.indexOf(a), src.indexOf(b, src.indexOf(a) + 1))
  const ban = between(exec, 'export async function executeExerciseBan', 'export async function executeExerciseReorder')
  const addAt = ban.indexOf('addStandingExclusions([name])'), saveAt = ban.indexOf('await saveMesocycle(')
  check('6a. the coach\'s ban adds the move to the list before it saves, and its save adds a hard stop', addAt > 0 && saveAt > addAt && /await saveMesocycle\([^)]*\{ addsHardStop: true \}\)/.test(ban), { addAt, saveAt })
  const injuryRoad = between(exec, 'export async function executeInjuryAdaptation', 'export type InjuryAdaptationMode')
  const lasting = between(exec, 'export async function executeLastingInjury', 'export async function executeInjuryRecovered')
  const kitRoad = between(exec, 'export async function executeEquipmentAdaptation', 'export async function executeVolumeChange')
  check('6b. an injury ease-off and a lasting injury save with a hard stop added; a kit ease-off does not',
    /saveEaseOffWeeks\([^)]*\{ addsHardStop: true \}\)/.test(injuryRoad) && /saveMesocycleWeek\(profile\.id!, w, \{ addsHardStop: true \}\)/.test(lasting) && /saveEaseOffWeeks\(/.test(kitRoad) && !/addsHardStop/.test(kitRoad))
  const screenBan = strip(readFileSync('src/lib/screen-ban.ts', 'utf8'))
  check('6c. the screen\'s ban joins the list at once and its save adds a hard stop', /addStandingExclusions\(\[exerciseName\]\)/.test(screenBan) && /saveMesocycle\(profileId, updated, [^)]*\{ addsHardStop: true \}\)/.test(screenBan))
  const store = strip(readFileSync('src/lib/plan-adaptations-store.ts', 'utf8'))
  const revert = between(store, 'async function revertAdaptation(', 'export interface RevertResult')
  const knownAt = revert.indexOf('if (!standingExclusionsKnown()) return null'), claimAt = revert.indexOf(".update({ status, ended_at")
  check('6d. the expiry sweep checks the list is known BEFORE it claims the row (never claims, is refused, reopens)', knownAt > 0 && claimAt > knownAt, { knownAt, claimAt })
  const swap = strip(readFileSync('src/lib/screen-swap.ts', 'utf8'))
  check('6e. the screen\'s swap says the app\'s own sentence for unread settings, not "check your connection"', /return planSaveFailureText\(err, SWAP_DID_NOT_SAVE\)/.test(swap))
  check('6f. the executors\' plan-save failures go through the same words (no bare "didn\'t save" in a catch)',
    (exec.match(/planSaveFailureText\(err, /g) ?? []).length >= 15 && !/catch \{ failed\.push\(\{ op: 'save', error: `Week/.test(exec))

  // --- 7. The card and the rested days follow the list ----------------------------------------------------------------
  const tp = strip(readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8'))
  check('7a. today\'s card stands down with his list and re-reads when it changes',
    /withTypesStoodDown\(storedWorkout, profile, \{[\s\S]{0,300}exclusions,\s*\}\), \[storedWorkout, profile, currentMesoWeekObj, exclusionsKey\]\)/.test(tp))
  check('7b. the rested days read his list and re-read when it changes',
    /daysDroppedForRecovery\(profile, exclusions\) : \[\]\), \[profile, exclusionsKey\]\)/.test(tp))
}

main().catch(err => { failures++; console.error('  FAIL: the gate crashed —', err) }).finally(() => {
  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
})
