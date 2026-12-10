/**
 * Gate: a write reaches the screen that shows it.
 *
 * Ashley, 5 Sep 2026: "fix the reload bug. also fix it for any other items
 * that need a refresh to update."
 *
 * WHAT THE BUG ACTUALLY WAS, because I got it wrong first and the correction
 * is the useful part. I reported that `onWaterChanged` being declared and
 * never passed meant "the Nutrition tab keeps showing the old number until you
 * reload". Two things make that false, and both were readable at the time:
 * water-store is local-first, so anything reading it fresh already sees the
 * write (the prop's own doc comment says so), and every tab EXCEPT chat
 * unmounts when inactive, so coming back to Nutrition is a fresh mount and a
 * fresh read.
 *
 * The real staleness is the opposite shape. `chat` is the ONE TabsContent with
 * forceMount — App keeps it alive so the conversation survives tab switches —
 * so it is the one surface that never gets a free re-read. Everything it
 * fetches for itself was keyed on [profile.id], which in a component that
 * never unmounts means once per session. Log a set on Exercise, come back and
 * ask what you lifted, and the answer came from app-start.
 *
 * So §1 pins which surfaces are exempt from remount, §2 kills dead callback
 * props (the thing that misled me), and §3-§5 pin that the always-mounted one
 * actually re-reads.
 */
import { readFileSync } from 'fs'
import { execSync } from 'child_process'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const raw = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const read = (p: string) =>
  raw(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const app = read('src/App.tsx')
const fn = read('supabase/functions/chat-gemini/index.ts')
const chat = read('src/components/ChatAssistant.tsx')
// Steps moved to Home's "Today so far" grid, 6 Sep 2026 (§5.1a).
const stepsRow = read('src/components/Dashboard.tsx')

let failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}

console.log('\n1. Which surfaces never get a fresh mount\n')
{
  const tabs = [...app.matchAll(/<TabsContent value="(\w+)"([^>]*)>/g)].map(m => ({ tab: m[1], attrs: m[2] }))
  check('the tab list was found (sanity check on this check)', tabs.length >= 4, tabs.map(t => t.tab))
  const forced = tabs.filter(t => /forceMount/.test(t.attrs)).map(t => t.tab)
  // This is the fact the rest of the file depends on. If a second tab ever
  // gains forceMount, it inherits the same problem and this goes red so
  // somebody has to think about it rather than inherit it silently.
  // 10 DEC 2026 (his watch sync report): Exercise is ALSO kept mounted, but only in the phone app while a watch is in
  // use (App's exerciseLive, watch-sync.ts keepExerciseLive), so it can send the watch every change and save its sets.
  // It reads its logs through logsVersion and the session provider, which every writer already bumps.
  const always = tabs.filter(t => /forceMount(?! \?)/.test(t.attrs) && !/exerciseLive \?/.test(t.attrs)).map(t => t.tab)
  const whileWatch = tabs.filter(t => /\{\.\.\.\(exerciseLive \? \{ forceMount: true/.test(t.attrs)).map(t => t.tab)
  check('exactly one tab is always kept mounted, and it is chat; Exercise only while a watch is in use in the phone app', always.length === 1 && always[0] === 'chat' && whileWatch.join() === 'exercise' && forced.length === 2, { always, whileWatch, forced })
  console.log(`     unmounting on switch (so they re-read for free): ${tabs.filter(t => !/forceMount/.test(t.attrs)).map(t => t.tab).join(', ')}`)

  // 7 SEP 2026 — HOME NOW REMEMBERS WHAT IT LAST DREW, and this is where that
  // gets kept honest. "A fresh mount is a fresh read" was costing Ashley two
  // to four seconds of blank card on every switch to Home, so the tab paints
  // its last snapshot immediately (dashboard-cache.ts). The compatible version
  // of that is PAINT-ONLY: the cache decides what is on screen for a beat, and
  // never whether to fetch.
  //
  // If the fetch ever becomes conditional on the cache, this file's whole
  // premise is gone — Home would be showing numbers from the last time it felt
  // like asking — so the unconditional fetch is asserted here rather than
  // trusted. forceMount would break the premise differently and is still
  // forbidden by the check above.
  const cacheFile = 'src/lib/dashboard-cache.ts'
  const home = read('src/components/Dashboard.tsx')
  // RE-ANCHORED 8 Sep 2026. Both of these pinned the exact call shape — the
  // initialiser had to BE `() => loadDashboardCache(...)` and the save had to
  // pass the literal `d`. Home now runs both through withMealSnapshot, which
  // re-derives the day's calorie figures from the meal store so a meal logged
  // on another tab (while Home was unmounted, so nothing here saw it) is not
  // painted as the pre-meal number. That changes the shape and not the
  // property, so the property is what is asserted now: the cache is read for
  // the first paint, and written back from inside the load's own `then`.
  check('Home reads its last-known snapshot for the first paint',
    /useState<DashboardData \| null>\([\s\S]{0,200}?loadDashboardCache\(profile\.id, activeSession\.date\)/.test(home))
  check('...and writes one back after every successful load',
    /\.then\(d => \{[\s\S]{0,700}?saveDashboardCache\(profile\.id, activeSession\.date, \w+\)/.test(home))
  // AND ACTUALLY PAINTS IT. `loading` is true on every mount while the
  // aggregate re-reads, so leaving it in the render guard means the snapshot
  // is loaded, held, and never shown — the cache would exist and the screen
  // would still be blank, which is the bug wearing a fix's clothes.
  check('...and a re-read in flight no longer blanks a screen that has numbers',
    // RE-ANCHORED 31 Oct 2026 (app start): the guard no longer waits for the sets read either; data alone decides.
    /if \(!data\) \{/.test(home) && !/loading \|\| !data/.test(home))
  // THE PROPERTY. loadDashboardData is called with no cache test in front of
  // it — no `if (!cached)`, no early return, no ternary choosing between them.
  const loadCall = home.slice(home.indexOf('loadDashboardData({') - 400, home.indexOf('loadDashboardData({'))
  check('...but the fetch still runs unconditionally on every mount',
    !/cached|loadDashboardCache/.test(loadCall), loadCall.slice(-200))
  check('...so a snapshot can never be served instead of a read',
    !/if \(!?\s*cache/i.test(home) && !/return cached/.test(home))
  // Yesterday's Home wearing today's date is the one genuinely harmful thing
  // a paint cache can do, so the date is checked twice: in the key and in the
  // payload.
  const cacheSrc = read(cacheFile)
  check('the snapshot is filed under the day it describes', /\$\{DASHBOARD_CACHE_PREFIX\}\$\{profileId\}_\$\{date\}/.test(cacheSrc))
  check('...and refused if its own date disagrees', /parsed\.today !== date\) return null/.test(cacheSrc))
  check('...and older days are swept rather than kept forever', /sweepOtherDays\(profileId, date\)/.test(cacheSrc))
}

console.log('\n2. No callback prop is declared and then never passed\n')
{
  // THE onWaterChanged CLASS. It was declared, awaited in two places, and
  // passed by nobody — so every call site was a no-op that read as wiring.
  // A prop that looks connected and is not is worse than an absent one,
  // because it stops the next person looking.
  const i = chat.indexOf('interface ChatAssistantProps')
  const j = chat.indexOf('export function ChatAssistant', i)
  const block = chat.slice(i, j)
  check('the props block was found (sanity check on this check)', i !== -1 && j > i, { i, j })
  const declared = [...block.matchAll(/^\s{2}(on[A-Z]\w*)\??:/gm)].map(m => m[1])
  check(`there are callbacks to check (${declared.length})`, declared.length > 8, declared.length)
  const unpassed = declared.filter(d => !new RegExp(`\\b${d}=\\{`).test(app))
  check('every callback ChatAssistant declares is passed by App', unpassed.length === 0, unpassed)
}

console.log('\n3. The always-mounted tab re-reads what it fetched itself\n')
{
  // The loaders and the conversation are on SEPARATE effects on purpose:
  // re-running loadChatHistory on every logged set would refetch and re-render
  // the conversation underneath the user.
  const loaderEffect = /useEffect\(\(\) => \{\s*if \(profile\.id\) \{\s*loadFavorites\(\)\s*loadWorkoutLogs\(\)\s*loadTodaySteps\(\)\s*\}[\s\S]{0,200}?\}, \[([^\]]*)\]\)/.exec(chat)
  check('the data loaders sit in their own effect', !!loaderEffect, loaderEffect?.[1])
  const deps = loaderEffect?.[1] ?? ''
  check('...keyed on more than profile.id, or it runs once per session', /dataVersion/.test(deps), deps)
  check('...including writes made on other tabs', /dataVersion/.test(deps), deps)
  check('...and writes made in this tab', /ownWriteVersion/.test(deps), deps)
  check('...and sets logged during a session', /logs\.length/.test(deps), deps)
  check('the conversation is NOT reloaded alongside the data',
    !/loadChatHistory/.test(loaderEffect?.[0] ?? ''), loaderEffect?.[0]?.slice(0, 160))

  // proactiveData carries the water figure the coach quotes back at you.
  const proactive = /loadDashboardData\(\{[\s\S]*?\}, \[([^\]]*)\]\)/.exec(chat)
  check('the dashboard read the coach quotes was found (sanity check)', !!proactive, proactive?.[1])
  check('...and refreshes after this tab writes, so it cannot quote a pre-log total',
    /ownWriteVersion/.test(proactive?.[1] ?? ''), proactive?.[1])
}

console.log('\n4. Every write in the chat tab bumps its own view\n')
{
  // Each of these changes something the coach reads back. Missing one means a
  // confident, wrong number in the very next sentence.
  for (const [what, anchor] of [
    ['water', 'const resolveAndSaveWater'],
    ['steps', 'const resolveAndSaveSteps'],
  ] as const) {
    const at = chat.indexOf(anchor)
    const body = at === -1 ? '' : chat.slice(at, at + 3000)
    check(`${what}: handler found (sanity check on this check)`, body.length > 100, at)
    check(`${what}: the write bumps this tab's own read`, /bumpOwnWrites\(\)/.test(body))
  }
  // Undo changes the number back — and must be just as visible.
  const undoAt = chat.indexOf("receipt.kind === 'steps_logged'")
  const undoBody = undoAt === -1 ? '' : chat.slice(undoAt, undoAt + 900)
  check('undoing steps refreshes too', /bumpOwnWrites\(\)/.test(undoBody))
}

console.log('\n5. Writes on other tabs reach the tab that never unmounts\n')
{
  check('App keeps one version for what the coach reads', /coachDataVersion/.test(app))
  check('...bumped when a set is logged', /onLogsUpdated=\{[^}]*bumpCoachData/.test(app))
  check('...when the coach itself logs water', /onWaterChanged=\{bumpCoachData\}/.test(app))
  check('...when the coach itself logs steps', /onStepsChanged=\{[^}]*bumpCoachData/.test(app))
  check('...and when steps are typed on the Exercise tab', /onStepsLogged=\{bumpCoachData\}/.test(app))
  check('the version actually reaches chat', /dataVersion=\{coachDataVersion\}/.test(app))

  // Home's step entry has the shortest trip now (Dashboard -> App ->
  // ChatAssistant) but the same rule: the callback fires on success only.
  check('the Steps cell reports a successful log', /onStepsLogged\?\.\(\)/.test(stepsRow))
  const handler = /const handleLogSteps[\s\S]*?\n  \}/.exec(stepsRow)?.[0] ?? ''
  check('...only after the write succeeded, never in the catch',
    handler.indexOf('onStepsLogged?.()') !== -1
    && handler.indexOf('onStepsLogged?.()') < handler.indexOf('} catch'), handler.slice(0, 200))
}

console.log('\n6. Every local-first writer reaches the tab that never unmounts\n')
{
  // Ashley, 5 Sep 2026: she logged the rest-day cardio and the coach asked, one
  // message later, whether she'd done any walking. Cardio is logged from FOUR
  // components and none of them told anyone. Threading a callback out of each
  // would have fixed those four and missed the next one — so the chat tab
  // subscribes to the store instead, which every writer already notifies.
  // COUNTED AS SCREENS, not as files that call the store. Since 24 Sep 2026
  // (Ashley's "like a lifting set") the screens log through one shared row,
  // so the direct callers fell to two while the places cardio is logged from
  // stayed at four — and the point of this sanity check is the second number.
  const cardioWriters = execSync(
    "grep -rlE 'saveCardioLog\\(|<(PlannedCardioRow|UnplannedCardioEntry|FinisherRow)\\b' src/components/ || true",
    { cwd: ROOT, encoding: 'utf8' },
  ).split('\n').filter(Boolean)
  check(`cardio is written from several places (${cardioWriters.length})`, cardioWriters.length >= 3, cardioWriters)
  check('...so chat subscribes to the store rather than to each of them',
    /subscribeCardioLogStore\(/.test(chat))
  check('...and to water for the same reason', /subscribeWaterStore\(/.test(chat))
  // A subscription that never unsubscribes leaks a listener per mount.
  check('the subscriptions are cleaned up', /unsubs\.forEach\(u => u\(\)\)/.test(chat))
  // And the store really does broadcast, or subscribing proves nothing.
  const cardioStore = read('src/lib/cardio-log-store.ts')
  check('cardio-log-store notifies on write (sanity check on this check)',
    (cardioStore.match(/notify\(\)/g) ?? []).length >= 2)
}

console.log('\n7. The coach is given the time, so it need not invent one\n')
{
  // "You logged one set of Clamshells at 10:00 PM today" — said at 17:41.
  // completed_at was on every row and formatLogsForAI dropped it, so the model
  // had no source for a time and produced a plausible-sounding one.
  const tracking = read('src/lib/daily-tracking.ts')
  check('the set formatter reads completed_at', /completed_at/.test(tracking))
  check('...renders it on the local clock, never UTC',
    /toLocaleTimeString/.test(tracking) && !/toISOString\(\)[\s\S]{0,40}getHours/.test(tracking))
  check('...and omits it entirely when the row has none',
    /times\.length > 0 \?/.test(tracking))
  // The prompt half: given the time or not, it may not make one up.
  check('the prompt forbids inventing a time', /never an invented hour/i.test(fn))
  check('...and forbids inventing the log itself', /it was not logged/i.test(fn))
  check('...while still trusting the user over the list', /Their memory outranks/i.test(fn))
}

if (failures > 0) { console.error(`\n${failures} check(s) failed\n`); process.exit(1) }
console.log('\nA write reaches the screen that shows it.\n')
