// ---------------------------------------------------------------------------
// test:bans-known — his never-again bans are KNOWN or NOT, and no plan is stored while they are not (P3e item 1).
//
// A ban is a hard stop. The list is read after the app opens, and a failed read had left it empty, so for a while every
// edit road settled and saved his plan as if he had banned nothing. Held here: the module's three states, the save
// layer's refusal (all four ways a plan reaches the database), the app declaring the list where it READS it (never on
// render, which would put back the list from before a road's own ban), the coach's ban joining it at once, the restore's
// failed read handled, and today's card following the list (P3e item 3).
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
const chain: Record<string, unknown> = {}
for (const k of ['upsert', 'delete', 'eq', 'gt', 'select', 'insert', 'update']) chain[k] = () => { if (k === 'upsert' || k === 'delete') requests++; return chain }
;(chain as { then: unknown }).then = (res: (v: unknown) => void) => res(noSignal)

async function main() {
  const S = await import('../src/lib/standing-exclusions')
  const P = await import('../src/lib/mesocycle-persistence')
  const { setSupabaseClient } = await import('../src/lib/supabase')
  setSupabaseClient({ from: () => chain } as never)
  const week = { week_number: 2, block_number: 1, days: [] } as never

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
    threw instanceof S.BansUnreadError && /couldn't read your settings/i.test((threw as Error).message) && /try again/i.test((threw as Error).message) && asked === 1, { threw: String(threw), asked })
  S.setStandingExclusions([])
  threw = null
  try { S.refuseWhileBansUnread() } catch (e) { threw = e }
  check('1f. read and empty: the guard lets the save through', threw === null)
  S.resetStandingExclusions()

  // --- 2. The save layer --------------------------------------------------------------------------------------------
  const refused = async (fn: () => Promise<unknown>) => { try { await fn(); return 'ran' } catch (e) { return e instanceof S.BansUnreadError ? 'refused' : 'other' } }
  S.setStandingExclusions(null)
  requests = 0
  const r = {
    whole: await refused(() => P.saveMesocycle('p1', [week])),
    one: await refused(() => P.saveMesocycleWeek('p1', week)),
    // With the phone offline every error reads as "no network": the refusal must come before that net, or the week would
    // be kept and sent later.
    offline: await (async () => {
      Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true })
      try { return await refused(() => P.saveWeekKeepingOffline('p1', week)) } finally { Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true }) }
    })(),
    scoped: await refused(() => P.saveScopedEdit('p1', [week], 2, 'today', { keepOffline: true })),
  }
  check('2a. not read: a whole plan, one week, the offline net and a scoped edit are each refused before any request', Object.values(r).every(v => v === 'refused') && requests === 0, { r, requests })
  check('2b. nothing refused was kept on the phone to send later', !P.hasKeptPlanWeeks())
  const own = await refused(() => P.saveMesocycle('p1', [week], undefined, { ownBans: true }))
  check('2c. setup\'s first plan (its whole list in hand) is not refused: it reaches the database', own === 'other' && requests === 1, { own, requests })
  S.setStandingExclusions([])
  const before = requests
  const known = await refused(() => P.saveMesocycleWeek('p1', week))
  check('2d. read: the save goes to the database (here it meets no signal)', known === 'other' && requests === before + 1, { known, requests })
  // A week kept on the phone while they were known waits, never dropped, while they are not read.
  const kept = await P.saveWeekKeepingOffline('p1', week)
  S.setStandingExclusions(null)
  const waiting = await P.sendKeptPlanWeeks('p1')
  check('2e. a week kept on the phone is held, not sent and not dropped, while the bans are not read', kept === 'kept' && waiting === 1 && P.keptPlanWeeks('p1').size === 1, { kept, waiting })
  S.resetStandingExclusions()

  // --- 3. The app declares where it reads ---------------------------------------------------------------------------
  const app = strip(readFileSync('src/App.tsx', 'utf8'))
  const reload = app.slice(app.indexOf('const reloadMemory = async'), app.indexOf('const reloadGrocery'))
  check('3a. no render-time declaration: setStandingExclusions is never called with the render\'s compiled list',
    !/setStandingExclusions\(compiledExerciseExclusions\)/.test(app) && !/setStandingExclusions\(effectiveExclusions\)/.test(app))
  check('3b. reloadMemory declares the list at once on a read, and NOT known on a failed read',
    /setStandingExclusions\(compileExerciseExclusions\(facts\)\)/.test(reload) && /catch \(err\)[\s\S]{0,200}setStandingExclusions\(null\)[\s\S]{0,40}throw err/.test(reload), reload.slice(0, 200))
  check('3c. the first render declares the kept copy, or not known when there is none',
    /setStandingExclusions\(boot\?\.facts \? compileExerciseExclusions\(boot\.facts\) : null\)/.test(app))
  check('3d. the restore\'s failed facts read is never declared as "no bans", and its reloadMemory rejection is caught',
    /factsUnread = true/.test(app) && /if \(!factsUnread[\s\S]{0,200}?\) setStandingExclusions\(compileExerciseExclusions\(restoredFacts\)\)/.test(app) && /reloadMemory\(restoredProfile\.id, true\)\.catch\(/.test(app) && !/void reloadMemory\(restoredProfile\.id/.test(app))
  check('3e. starting a new plan forgets the last person\'s list; the new account\'s is known from setup',
    /setMemoryFacts\(\[\]\)\s*setStandingExclusions\(null\)/.test(app) && /enrichedProfile\.id = data\.id[\s\S]{0,400}setStandingExclusions\(resolvedDislikeRefs\)/.test(app))
  check('3f. a refused save asks for a fresh read (the app registers its re-read)', /onBansUnread\(id \? \(\) => \{ reloadMemory\(id, true\)/.test(app))

  // --- 4. The coach's ban joins at once; the card and the rested days follow the list ----------------------------------
  const exec = strip(readFileSync('src/lib/pending-action-executor.ts', 'utf8'))
  const ban = exec.slice(exec.indexOf('export async function executeExerciseBan'), exec.indexOf('export async function executeExerciseReorder'))
  const addAt = ban.indexOf('addStandingExclusions([name])'), saveAt = ban.indexOf('await saveMesocycle(')
  check('4a. the coach\'s ban adds the move to the list before it saves the plan', addAt > 0 && saveAt > addAt, { addAt, saveAt })
  const tp = strip(readFileSync('src/components/exercise/TodayPanel.tsx', 'utf8'))
  check('4b. today\'s card stands down with his list and re-reads when it changes',
    /withTypesStoodDown\(storedWorkout, profile, \{[\s\S]{0,300}exclusions,\s*\}\), \[storedWorkout, profile, currentMesoWeekObj, exclusionsKey\]\)/.test(tp))
  check('4c. the rested days read his list and re-read when it changes',
    /daysDroppedForRecovery\(profile, exclusions\) : \[\]\), \[profile, exclusionsKey\]\)/.test(tp))
}

main().catch(err => { failures++; console.error('  FAIL: the gate crashed —', err) }).finally(() => {
  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
})
