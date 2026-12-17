// ---------------------------------------------------------------------------
// Gate: a write that fails has to say so.
//
// THE FAMILY (audit §3.1-§3.5). Five separate places updated the screen first
// and then sent a write, and did nothing visible when the write failed:
//
//   - swapping an exercise: console.error only, so the swap sat there looking
//     applied until the next reload put the old exercise back. The SAME swap
//     made through the chat already returned a receipt and said "Couldn't
//     apply the swap" — one honest door and one dishonest one.
//   - banning an exercise: no error handling at all, so offline the handler
//     threw before changing anything and NOTHING happened. No ban, no error,
//     no visual change. The worst of the three outcomes, because it leaves
//     the user nothing to react to.
//   - logging steps: same, no handling.
//   - editing a remembered fact/goal/note: Supabase does not throw, it
//     returns { error }, which was dropped. The edit silently reverted.
//   - four of the five offline queues could dead-letter with no indicator
//     anywhere in the app. Only logged sets had a screen.
//
// Section 5 is behavioural — it drives a real store's dead-letter round trip
// against a stubbed localStorage. The rest scan source with comments
// stripped, so this file's own explanation can never be what satisfies it.
// ---------------------------------------------------------------------------

import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}
const stripComments = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

/** The real body of a top-level `const name = ...` in a component, not a guessed window. */
function handlerBody(src: string, decl: string): string {
  const start = src.indexOf(decl)
  if (start < 0) return ''
  const rest = src.slice(start)
  const endRel = rest.slice(1).search(/\n  (const |return |function |useEffect|\/\*)/)
  return endRel > 0 ? rest.slice(0, endRel + 1) : rest
}

const app = stripComments(readFileSync(join(ROOT, 'src/App.tsx'), 'utf8'))
const nutrition = stripComments(readFileSync(join(ROOT, 'src/components/NutritionDisplay.tsx'), 'utf8'))
const profile = stripComments(readFileSync(join(ROOT, 'src/components/ProfileScreen.tsx'), 'utf8'))
const indicator = stripComments(readFileSync(join(ROOT, 'src/components/OfflineStatusIndicator.tsx'), 'utf8'))
const chat = stripComments(readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8'))
// Steps moved off Nutrition to the Exercise tab on 5 Sep 2026. The handler
// travelled verbatim, so the checks travel with it rather than being relaxed.
// Steps moved to Home's "Today so far" grid on 6 Sep 2026 (VISION-ARCHITECTURE
// §5.1a). Same three assertions, pointed at the surface that now writes them.
const stepsHost = stripComments(readFileSync(join(ROOT, 'src/components/Dashboard.tsx'), 'utf8'))

console.log('\n1. Swapping an exercise')
{
  const body = handlerBody(app, 'const handleSwapExercise')
  check('the handler exists', body.length > 0)
  // RE-ANCHORED 9 Oct 2026 (H19). The swap moved out of App.tsx into
  // src/lib/screen-swap.ts so a browser driver can tap the same function the
  // app ships (App.tsx is booted by no harness page). These three pinned the
  // text of the old inline handler; the PROPERTIES are unchanged and are now
  // read where the code lives: whatever swapOnScreen returns is shown, a save
  // that throws puts the plan back through the caller's own setter, and no
  // sentence it can return names a table. Driven end to end by
  // verify:moved-edit, which a source check cannot replace.
  const swap = stripComments(readFileSync(join(ROOT, 'src/lib/screen-swap.ts'), 'utf8'))
  const caught = swap.slice(swap.indexOf('catch'))
  check('a failed save is reported, not only logged',
    /setWriteError\(\s*await swapOnScreen\(/.test(body) && /return (?:planSaveFailureText\(err, )?SWAP_DID_NOT_SAVE\)?/.test(caught))
  check('...and the screen is put back rather than left showing the swap',
    /show:\s*setMesocycle/.test(body) && /show\(mesocycle\)/.test(caught))
  check('...and a swap that changed NOTHING says so instead of saving the same week and closing',
    /if \(updated === mesocycle\) return SWAP_CHANGED_NOTHING/.test(swap)
    && swap.indexOf('updated === mesocycle') < swap.indexOf('saveScopedEdit('))
  const sentences = [...swap.matchAll(/export const SWAP_\w+ = "([^"]*)"/g)].map(m => m[1])
  check('the message does not blame the user or name a table',
    sentences.length === 2 && sentences.every(t => !/supabase|mesocycle_weeks|postgrest/i.test(t)), sentences)
}

console.log('\n2. Banning an exercise')
{
  const body = handlerBody(app, 'const handleBanExercise')
  check('the handler exists', body.length > 0)
  // RE-ANCHORED 9 Oct 2026 (M10). The ban's write moved out of App.tsx into
  // src/lib/screen-ban.ts, for the same reason the swap's did: so the browser
  // harness runs the function the app ships. It also stopped reporting through
  // the page's one write-error slot — a ban is now confirmed in a sheet, and
  // the sheet shows the result where the tap was. The three PROPERTIES these
  // checks exist for are unchanged and are read where the code now lives.
  const ban = stripComments(readFileSync(join(ROOT, 'src/lib/screen-ban.ts'), 'utf8'))
  const sheet = stripComments(readFileSync(join(ROOT, 'src/components/exercise/BanExerciseSheet.tsx'), 'utf8'))
  check('the handler is the shared function, and hands its outcome back', /return banOnScreen\(\{/.test(body))
  check('the memory write is guarded — offline it no longer silently does nothing',
    /try \{[\s\S]*createFact\(/.test(ban) && /catch \(err\) \{[\s\S]{0,200}?return \{ error: /.test(ban))
  check('a failed memory write is reported — in the sheet the tap was made in',
    /if \(!result\.banned\) \{ setError\(result\.error/.test(sheet) && /\{error && <p[^>]*data-testid="ban-error"/.test(sheet))
  // Two different failures, two different truths: if the ban landed but the
  // plan rewrite didn't, telling them "that didn't save" would send them off
  // to re-tap something that already worked.
  const messages = [...ban.matchAll(/error: `([^`]*)`/g)].map(m => m[1])
  check('the two failure paths say different things', new Set(messages).size >= 2 && messages.some(m => /hasn't been removed/.test(m)) && messages.some(m => /won't be picked again, but this plan couldn't be updated/.test(m)), messages)
  check('...and the one where the ban DID land still shows the receipt', /setOutcome\(result\)\s*\n\s*setError\(result\.error\)/.test(sheet))
}

console.log('\n3. Steps and the water target')
{
  const steps = handlerBody(stepsHost, 'const handleLogSteps')
  check('logging steps is guarded', /try \{/.test(steps) && /catch/.test(steps))
  // THE CATCH BLOCK, not the handler. This asserted `setStepsError(` anywhere
  // in the function and was satisfied by the plausibility guard's own call
  // thirty lines above the catch — so emptying the catch left it green.
  // Found by mutation on 6 Sep 2026 while re-pointing this file at Home; the
  // same weakness was in the version that read StepsRow.
  check('...and reports the failure from the CATCH, not just somewhere in the handler',
    /setStepsError\(/.test(steps.slice(steps.indexOf('} catch'))))
  // The value is the user's — losing it once is bad enough without making
  // them retype it. Checked by slicing the catch block, not by looking for
  // the clear anywhere in the handler: it legitimately appears in the
  // success path, and an earlier version of this check confused the two.
  const stepsCatch = steps.slice(steps.indexOf('} catch'))
  check('...and keeps the typed number instead of clearing it', !/setStepsInput\(''\)/.test(stepsCatch), stepsCatch.slice(0, 200))
  // Its own error state, not a borrowed one. On Nutrition this was SHARED
  // with the water-target handler, and a shared string is how one failure
  // comes to describe the other once the two live on different screens.
  check('...and the steps error is rendered on the tab that logs them',
    /\{stepsError && </.test(stepsHost))

  // RE-ANCHORED 4 Dec 2026 (batch 1): one save for the Targets box and the water sheet's −/+.
  const water = handlerBody(nutrition, 'const saveWaterTarget')
  check('saving the water target is guarded', /try \{/.test(water) && /catch/.test(water))
  check('...and puts the old target back on failure', /setWaterTarget\(previous\)/.test(water))
  check('the error is actually rendered somewhere', /\{entryError && \(/.test(nutrition))
  // THE WATER SHEET AND THE FOOD SHEET (batch 1, 4 Dec 2026): each write is guarded and its failure is drawn.
  const waterSheet = stripComments(readFileSync(join(ROOT, 'src/components/nutrition/WaterSheet.tsx'), 'utf8'))
  check('the water sheet says when the target did not save', /if \(!\(await onSaveTarget\(next\)\)\) setTargetError\(/.test(waterSheet) && /\{targetError && </.test(waterSheet))
  check('...and when a log, a removal or an Undo did not', (waterSheet.match(/catch \(err\) \{[\s\S]{0,120}setError\(/g) ?? []).length === 3 && /\{error && </.test(waterSheet))
  const foodSheet = stripComments(readFileSync(join(ROOT, 'src/components/nutrition/FoodLogSheet.tsx'), 'utf8'))
  // RE-ANCHORED (batch 1 review): log, change and removal are local-first now, so what can fail is the phone's own
  // save; both catches say so, and the error is drawn.
  check('the food sheet says when a log, a change or a removal did not save', (foodSheet.match(/catch \(err\) \{[\s\S]{0,240}setError\(/g) ?? []).length === 2 && /\{errorLine\}/.test(foodSheet))
  check('...and an Undo that did not reach the server says so', /setFoodUndoFailed\(!ok\)/.test(nutrition))
}

console.log('\n3b. Logging steps from chat')
{
  // steps-store is plain async with NO offline queue (its own header says so),
  // unlike water-store's local-first queue. So this await can genuinely reject
  // where logWater cannot, and a rejection must not produce "Logged 9,000
  // steps." — the exact shape of lie this whole file exists to stop.
  const body = handlerBody(chat, 'const resolveAndSaveSteps')
  check('the chat steps handler exists', body.length > 0)
  check('the write is guarded', /try \{/.test(body) && /catch/.test(body))
  check('...and a failure is reported, not swallowed', /status: 'failed'/.test(body))
  check('...and it does not claim a log it did not make',
    !/Logged \$\{[\s\S]{0,40}\} steps\./.test(body.slice(body.indexOf('} catch'))))
  // An implausible number is refused BEFORE the write, not stored and regretted.
  // PRESENCE FIRST, THEN ORDER. The first version compared indexOf positions
  // alone, and -1 < anything: deleting the guard entirely left this GREEN.
  // Found by running the mutation, not by reading the check.
  const guardAt = body.indexOf('isPlausibleStepCount')
  const writeAt = body.indexOf('logStepsManual')
  check('the bound is applied at all (sanity check on this check)', guardAt !== -1 && writeAt !== -1,
    { guardAt, writeAt })
  check('an implausible count is refused before anything is written',
    guardAt !== -1 && writeAt !== -1 && guardAt < writeAt, { guardAt, writeAt })
}

console.log('\n4. Editing and deleting what the app remembers')
{
  check('the three edits go through one guarded helper', /const saveMemoryEdit = async/.test(profile))
  check('...which checks the error Supabase returns rather than dropping it',
    /const \{ error \} = await supabase[\s\S]{0,160}if \(error\)/.test(profile))
  check('...and reports it', /saveMemoryEdit[\s\S]{0,400}setSaveError\(/.test(profile))
  check('the three deletes go through one guarded helper', /const runDelete = async/.test(profile))
  const usesRunDelete = (n: string) => profile.includes(`const ${n} = (id: string) => runDelete(`)
  check('...and all three use it',
    ['deleteFact', 'deleteGoal', 'deleteContext'].every(usesRunDelete),
    ['deleteFact', 'deleteGoal', 'deleteContext'].filter(n => !usesRunDelete(n)))
  // The regression: a bare `await supabase...update(...)` with the result
  // thrown away.
  check('no memory write drops its result any more',
    !/await supabase\.from\('user_(facts|goals|context_facts)'\)\.update\([^)]*\)\.eq\('id', id\)\n/.test(profile))
}

console.log('\n5. The offline indicator reads every queue')
{
  check('it reads the shared queue view, not one store\'s dead letters',
    /from '@\/lib\/queue-health'/.test(indicator))
  check('...and no longer imports set-log-store\'s own dead-letter functions',
    !/getDeadLetterItems.*from '@\/lib\/set-log-store'/.test(indicator))
  check('the badge counts every queue, not set-log-store\'s own count',
    /failedItems\.length > 0/.test(indicator) && !/state\.deadLetterCount > 0/.test(indicator))
  check('it subscribes to the other four so their failures repaint it',
    /subscribeAllQueues\(/.test(indicator))
  check('...and reads once on mount, since none of them fires on mount',
    /refreshFailures\(\)\n\s*return \(\) =>/.test(indicator))

  const qh = stripComments(readFileSync(join(ROOT, 'src/lib/queue-health.ts'), 'utf8'))
  for (const store of ['set-log-store', 'water-store', 'grocery-store', 'cardio-log-store', 'meal-store']) {
    check(`queue-health reads ${store}`, new RegExp(`from '\\./${store}'`).test(qh))
  }
}

console.log('\n6. The dead-letter round trip actually works — behavioural')
{
  // A minimal localStorage, because these stores are local-first by design
  // and there is no browser here.
  const mem = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, v) },
    removeItem: (k: string) => { mem.delete(k) },
    clear: () => mem.clear(),
    key: (i: number) => [...mem.keys()][i] ?? null,
    get length() { return mem.size },
  } as Storage

  const water = await import('../src/lib/water-store')

  const seeded = [{
    op: { kind: 'upsert', log: { id: 'w-1', profileId: 'p1', date: '2026-08-29', amountMl: 500, source: 'manual', createdAt: '2026-08-29T10:00:00.000Z', attempts: 5 } },
    reason: 'max-attempts',
    errorMessage: 'network',
    failedAt: '2026-08-29T10:05:00.000Z',
  }]
  mem.set('fitplan_water_deadletter_v1', JSON.stringify(seeded))

  const items = water.getDeadLetterItems()
  check('a dead-lettered water log is visible', items.length === 1, items)
  check('...labelled in the user\'s terms, not the store\'s', items[0]?.label === '500 ml', items[0]?.label)

  water.retryDeadLetterItem('w-1')
  check('retry clears it from the dead-letter store', water.getDeadLetterItems().length === 0)
  const pending = JSON.parse(mem.get('fitplan_water_pending_v1') || '[]')
  check('...and puts it back in the pending queue', pending.length === 1, pending)
  check('...with its attempt count reset, or it would fail again immediately',
    pending[0]?.log?.attempts === 0, pending[0]?.log?.attempts)

  mem.set('fitplan_water_deadletter_v1', JSON.stringify(seeded))
  water.discardDeadLetterItem('w-1')
  check('discard removes it for good', water.getDeadLetterItems().length === 0)
}

console.log('\n7. Chat message persistence -- four writes that used to vanish into .then()')
{
  // Found in a follow-up sweep, 3 Sep 2026 -- not part of the original
  // audit's five, but the identical shape: a write fires, the promise
  // resolves or rejects, and NOTHING reads which one happened. `.then()`
  // with no argument discards the result outright; it is not even an
  // unhandled-rejection warning, because .then() with zero arguments never
  // rejects itself.
  //
  // Every one of these four is fire-and-forget by design -- the screen has
  // already moved on by the time the write lands, and there is no undo to
  // offer. So the bar here is lower than the swap/ban/log family above (no
  // setWriteError banner is owed for a background persistence detail), but
  // the floor from the rest of this file still applies: a failure has to be
  // TRACEABLE, not silent. A `.then()` with no argument fails that on its
  // own -- it cannot even be told apart from success by reading the code.
  for (const [label, decl] of [
    ['persistUserMessage', 'const persistUserMessage'],
    ['finalizePlaceholder', 'const finalizePlaceholder'],
    ['retryMessage', 'const retryMessage'],
    ['handleClearChat', 'const handleClearChat'],
  ] as const) {
    const body = handlerBody(chat, decl)
    check(`${label} exists`, body.length > 0)
    check(`${label}: a failed write is at least logged, not discarded`,
      /\.then\(\(\{\s*error\s*\}\)\s*=>\s*\{[\s\S]*?console\.error\(/.test(body), body.slice(0, 200))
  }

  // The one with a stated promise a silent failure would break outright.
  // Regressing this to a bare `.then()` should not read as "acceptable" just
  // because the OTHER three checks above still pass on unrelated matches.
  const clearChatBody = handlerBody(chat, 'const handleClearChat')
  check('handleClearChat: the comment\'s own promise ("reload doesn\'t resurrect") is backed by a real check on the delete',
    /delete\(\)[\s\S]*?\.then\(\(\{\s*error\s*\}\)\s*=>/.test(clearChatBody))
}

console.log('\n8. The five found by the whole-app audit, 5 Sep 2026')
{
  // Every one of these updated the screen, or claimed a result, over a write
  // whose outcome was dropped. Same family as §1-§4, found by walking every
  // action rather than by a report — which is why they are held here rather
  // than in five separate gates.

  // (a) "Session complete" for a session the database never closed. The catch
  // logged and returned the success result, and the summary dialog opened on
  // it, so the tick, the streak and the coach's "have you reviewed it yet"
  // all disagreed with the row for good — nothing ever tried again.
  const session = stripComments(readFileSync(join(ROOT, 'src/hooks/useActiveSession.tsx'), 'utf8'))
  check('finishSession records that the server close failed',
    /serverCloseFailed = true/.test(session) && /serverCloseFailedAt/.test(session))
  check('...and returns it so the dialog can stop saying "complete"',
    /serverCloseFailed,?\s*\}/.test(session) || /serverCloseFailed \}/.test(session))
  check('...and something retries it later', /retryUnclosedSession/.test(session))
  const summary = stripComments(readFileSync(join(ROOT, 'src/components/exercise/SessionSummaryDialog.tsx'), 'utf8'))
  check('...and the dialog title changes when it has not landed',
    /serverCloseFailed \? 'Session saved'/.test(summary))

  // (b) The Nutrition Method switch (Standard / Dynamic CSCS) was TAKEN OUT on 25 Nov 2026 (his ruling, "Take it out"),
  // and its three checks with it. What it guarded lives on in the split handler, held below.
  check('the method switch is gone, not left half-wired', !/handleMacroModeChange|onMacroModeChange/.test(app))
  for (const [label, body] of [['split', handlerBody(app, 'const handleMacroSplitChange')]] as const) {
    const snapshotAt = body.indexOf('snapshotTargetsIfChanged')
    const writeAt = body.indexOf('fitness_profiles')
    check(`the ${label} handler snapshots only after the write`, snapshotAt > writeAt && writeAt >= 0, { snapshotAt, writeAt })
  }

  // (c) Unlogging a meal removed it locally whether or not the server agreed,
  // so the meal reappeared a moment later with nothing said.
  const mealStore = stripComments(readFileSync(join(ROOT, 'src/lib/meal-store.ts'), 'utf8'))
  check('voidMealEvent returns whether the void landed',
    /export async function voidMealEvent\([^)]*\): Promise<boolean>/.test(mealStore))
  check('...distinguishing a never-synced event from a failed one', /wasPendingOnly/.test(mealStore))
  const mealPlan = stripComments(readFileSync(join(ROOT, 'src/components/MealPlan.tsx'), 'utf8'))
  // FROM THE HANDLER, not just present in the file — setUnlogError also
  // appears in its own useState and in the banner's Dismiss button, so a bare
  // presence check passed with the call in onUnlog removed. Found by mutation.
  check('...and the screen says so when it did not',
    /onUnlog=\{async clientIds => \{[\s\S]{0,400}?setUnlogError\(removed \?/.test(mealPlan))

  // (d) A failed dashboard load left "Loading your day…" on screen forever:
  // `finally` cleared `loading` but `data` stayed null, and the render guard
  // is `loading || !data`.
  const dashboard = stripComments(readFileSync(join(ROOT, 'src/components/Dashboard.tsx'), 'utf8'))
  check('the dashboard load has a catch', /\.catch\(err =>[\s\S]{0,200}setLoadError\(true\)/.test(dashboard))
  check('...and a failed load renders a retry rather than a spinner',
    /loadError && !data/.test(dashboard) && /setRetryVersion/.test(dashboard))

  // (e) Foods to avoid — safety-adjacent under CLAUDE.md. The typed word was
  // cleared before the write was awaited, and every rejection was an
  // unhandled promise, so "shellfish" vanishing from the box read as saved.
  check('saving foods to avoid surfaces its failure', /Saving foods to avoid failed/.test(profile))
  check('...says plainly that the food is NOT being avoided', /it is NOT being avoided yet/.test(profile))
  check('...and rethrows so the typed word stays in the box', /throw err/.test(profile))
  // RE-ANCHORED 19 Nov 2026, RED SINCE THE FOOD-BOX FIX (the commit before): the box no longer always empties, it
  // keeps the words it could not read as a food. The property is the ORDER, and that is what is read: inside the try,
  // the save is awaited first and the box is only changed after it, and a failed save changes it not at all.
  const tagSave = /try \{\s*await onSave\(\[\.\.\.values, \.\.\.fresh\]\)\s*setInput\(([^)]*\)?)\)\s*\} catch \{([\s\S]{0,260}?)\} finally/.exec(profile)
  check('the tag list awaits its save before clearing the input', !!tagSave && !/setInput\(/.test(tagSave[2]), tagSave?.[0]?.slice(0, 200))
}

// ---------------------------------------------------------------------------
// 6. ONE SAVER, NOT A SECOND COPY OF IT
//
// Not a silent write, but the shape that produces one. saveScopedEdit exists
// so the screen's swap and the coach's swap cannot disagree about WHICH weeks
// reached the database — 'today' is one week, 'permanent' is the rest of that
// week's block. executeExerciseSwap inlined that branch anyway, byte for byte,
// under a comment promising it "mirrors handleSwapExercise exactly": a promise
// nothing checked, on a pair of copies that had already been the subject of
// one bug.
//
// THE PROPERTY IS "ONE", not "this file calls that function" — a check of the
// second kind is satisfied by the import line and by a copy sitting beside it.
// So: count the modules that decide weeks from a scope, and require exactly
// the one whose job that is.
{
  console.log('\n6. the scope branch lives in one module')
  const files = [
    'src/lib/mesocycle-persistence.ts',
    'src/lib/pending-action-executor.ts',
    'src/App.tsx',
    'src/components/exercise/TodayPanel.tsx',
    'src/components/ChatAssistant.tsx',
  ]
  // The branch, as a property rather than as its text: something tests a
  // scope against 'today', and something near it filters weeks by
  // block_number. Either alone is innocent; together they are the copy.
  const owners = files.filter(f => {
    const src = stripComments(readFileSync(join(ROOT, f), 'utf8'))
    return /scope\s*===\s*'today'/.test(src) && /block_number\s*===\s*\w*[Bb]lock/.test(src)
  })
  check(`exactly one module decides which weeks a scoped edit saves (found ${owners.length}: ${owners.join(', ') || 'none'})`,
    owners.length === 1 && owners[0] === 'src/lib/mesocycle-persistence.ts')

  // AND THE DETECTOR IS PROVEN, not trusted: the owner must be found by it,
  // or "exactly one" could be one false positive and the real thing missed.
  const owner = stripComments(readFileSync(join(ROOT, 'src/lib/mesocycle-persistence.ts'), 'utf8'))
  check('...and that module is the one that owns saveScopedEdit',
    /export async function saveScopedEdit/.test(owner))

  // The swap executor reaches it, rather than having simply dropped the save.
  const executor = stripComments(readFileSync(join(ROOT, 'src/lib/pending-action-executor.ts'), 'utf8'))
  const swapBody = executor.slice(executor.indexOf('export async function executeExerciseSwap'),
    executor.indexOf('export async function', executor.indexOf('export async function executeExerciseSwap') + 10))
  check('the coach\'s swap still persists, through the shared saver',
    /saveScopedEdit\s*\(/.test(swapBody), swapBody.length)
}

if (failures > 0) { console.error(`\n${failures} failure(s)`); process.exit(1) }
console.log('\nAll silent-write checks passed.')
