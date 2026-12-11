// ---------------------------------------------------------------------------
// Gate: what survives you putting the phone down mid-workout.
//
// Audit §6.3/§6.4/§5.1 — three things that made the app worse to actually
// use in a gym, plus one bug found while fixing them.
//
//   §6.3  Weight and reps typed into a set row, and any extra set rows added
//         by hand, lived in component state only. Reload, or leave the app
//         long enough for the browser to discard the tab — which is what a
//         locked phone eventually becomes — and they were gone. Logged sets
//         were always safe; this is the in-progress typing.
//   §6.4  No screen wake-lock anywhere, so the phone dimmed and locked on its
//         normal schedule mid-set and the user unlocked it between every set.
//   §5.1  The shopping list re-derived today from the meal pools, ignoring
//         what the user had actually chosen — so a swapped dinner was still
//         shopped for as the meal it replaced.
//
//   FOUND WHILE FIXING THEM: patchRecord listed the session-record fields to
//   carry forward by hand, and had fallen behind. prSnapshotAtStart was
//   missing, so the PR baseline captured at startSession was wiped by the
//   very next patch — starting a rest timer was enough — and finishSession
//   then built the session summary by diffing against nothing.
//
// Section 1 is behavioural, against the real store and a stubbed
// localStorage. The rest scan source with comments stripped.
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

const mem = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, v) },
  removeItem: (k: string) => { mem.delete(k) },
  clear: () => mem.clear(),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() { return mem.size },
} as Storage

const store = await import('../src/lib/active-session-store')

console.log('\n1. The session record carries drafts, and never drops a field')
{
  const base = {
    profileId: 'p1', date: '2026-08-30', dayName: 'Sunday', liveWeek: 2,
    status: 'running' as const, startedAtIso: '2026-08-30T09:00:00.000Z',
    lastActivityIso: '2026-08-30T09:00:00.000Z',
  }

  store.saveActiveSessionRecord({
    ...base,
    prSnapshotAtStart: { 'barbell-squats': { weightKg: 100, reps: 5, e1rm: 112, achievedAt: '2026-08-01' } as never },
    drafts: { 'barbell-squats:2': { weight: '82.5', reps: '8', isBodyweight: false } },
    extraSets: { 'barbell-squats': [4] },
  })

  const read = store.getActiveSessionRecord('p1', '2026-08-30')
  check('a typed set value survives a round trip through storage',
    read?.drafts?.['barbell-squats:2']?.weight === '82.5', read?.drafts)
  check('...and so does an added set row', read?.extraSets?.['barbell-squats']?.[0] === 4, read?.extraSets)
  check('...alongside the PR baseline', read?.prSnapshotAtStart != null)

  // THE BUG THIS FOUND. A later patch must not drop unrelated fields.
  store.saveActiveSessionRecord({ ...read!, restEndsAt: '2026-08-30T09:03:00.000Z', restLabel: 'Rest' })
  const afterRest = store.getActiveSessionRecord('p1', '2026-08-30')
  check('starting a rest does not wipe the PR baseline', afterRest?.prSnapshotAtStart != null, afterRest)
  check('...nor the drafts', afterRest?.drafts?.['barbell-squats:2'] != null)
}

console.log('\n2. The hook merges rather than re-listing fields')
{
  const hook = stripComments(readFileSync(join(ROOT, 'src/hooks/useActiveSession.tsx'), 'utf8'))
  const start = hook.indexOf('const patchRecord')
  const body = hook.slice(start, hook.indexOf('}, [identity.profileId', start))

  // The fix that makes forgetting impossible. A hand-maintained list of
  // fields to carry forward is a rule someone has to remember to update, in
  // a record the design says later phases will keep growing.
  check('patchRecord spreads the existing record', /\.\.\.\(existing \?\? \{\}\)/.test(body), body.slice(0, 300))
  check('...instead of enumerating fields to carry forward',
    !/restTargetSetNumber: existing\?\./.test(body))
  check('the draft accessors are exposed on the session value',
    ['setDraft', 'saveSetDraft', 'clearSetDrafts', 'extraSetsFor', 'setExtraSets']
      .every(n => new RegExp(`${n},`).test(hook)),
    ['setDraft', 'saveSetDraft', 'clearSetDrafts', 'extraSetsFor', 'setExtraSets']
      .filter(n => !new RegExp(`${n},`).test(hook)))
}

console.log('\n3. The set grid reads and writes those drafts')
{
  const grid = stripComments(readFileSync(join(ROOT, 'src/components/exercise/SetGrid.tsx'), 'utf8'))
  // RE-ANCHORED 17 Sep 2026, when a row became a KIND and a number. These
  // three pinned the literal `exerciseId` argument; the grid now files a
  // build-up's draft under its own namespace, so working set 1 cannot sweep
  // away a typed-but-unsaved warm-up 3 (clearSetDrafts matches on the id
  // prefix). The PROPERTY is unchanged and is what is checked now: a typed
  // value survives, a logged set beats a draft, and a save clears its own.
  check('a typed value is written to the record', /saveSetDraft\(draftIdFor\(ref\), setNumber, next\)/.test(grid))
  check('a stored draft is read back when nothing is in component state', /const draft = setDraft\(draftIdFor\(ref\), ref\.setNumber\)/.test(grid))
  // Ordering matters: a real logged set is always the truth, and must win.
  const inputFor = grid.slice(grid.indexOf('const inputFor'), grid.indexOf('const ghostFor'))
  // TWO indexOf RESULTS COMPARED WITHOUT ASKING WHETHER EITHER WAS FOUND —
  // the standing rule, found live in this gate on 19 Sep 2026. `logsFor` was
  // replaced by a resolver that handles all three row kinds, indexOf returned
  // -1, and -1 is less than everything, so this check went on printing a tick
  // over an anchor that no longer exists. Both ends are asserted present now,
  // and the first is anchored on the resolver by whatever name it has.
  const loggedAt = /logged\w*\(ref\)|logsFor\(ref\)/.exec(inputFor)?.index ?? -1
  const draftAt = inputFor.indexOf('setDraft(')
  check('...but a logged set still wins over a draft',
    loggedAt >= 0 && draftAt >= 0 && loggedAt < draftAt, { loggedAt, draftAt })
  check('the draft is cleared once the set is logged', /clearSetDrafts\(draftIdFor\(ref\)\)/.test(grid))
  // AND THE TWO KINDS DO NOT SHARE A DRAWER. Without this the re-anchoring
  // above would pass just as well with one namespace for both.
  // RE-ANCHORED 19 Sep 2026 off the exact one-liner, which gained a third
  // branch for drop rows. The property is that each KIND gets its own drawer,
  // so a value typed into one cannot reappear in another of the same number.
  const draftId = /const draftIdFor = \(ref: SetRef\) => \(([\s\S]*?)\n  \)/.exec(grid)?.[1]
    ?? /const draftIdFor = \(ref: SetRef\) =>([^\n]*)/.exec(grid)?.[1] ?? ''
  check('...and a build-up\'s draft is filed apart from the working set of the same number',
    /isWarm\(ref\)/.test(draftId) && /#warmup/.test(draftId) && /:\s*exerciseId/.test(draftId), draftId)
  check('...and a drop\'s apart from both', /isDrop\(ref\)/.test(draftId) && /#drop/.test(draftId), draftId)
  check('extra set rows come from the record, not component state',
    /const extraSetNumbers = extraSetsFor\(exerciseId\)/.test(grid) &&
    !/useState<number\[\]>\(\[\]\)/.test(grid))
}

console.log('\n4. The screen stays awake while a session is running')
{
  const hook = stripComments(readFileSync(join(ROOT, 'src/hooks/useWakeLock.ts'), 'utf8'))
  // Must match the ADD, not merely the word: an earlier version of this
  // check tested for /visibilitychange/ and stayed green after the listener
  // registration was deleted, because the cleanup's removeEventListener
  // still mentions it.
  check('the wake lock is re-acquired when the tab becomes visible again',
    /document\.addEventListener\('visibilitychange'/.test(hook))
  check('...by actually re-requesting it, not just re-rendering',
    /const onVisibility = \(\) => \{ void acquire\(\) \}/.test(hook))
  check('...because the browser releases it on hide — that is the contract, not a failure',
    /document\.visibilityState !== 'visible'/.test(hook))
  check('an unsupported browser is handled silently', /if \(!nav\.wakeLock\) return/.test(hook))
  check('the lock is released on cleanup', /sentinel\.release\(\)/.test(hook))

  const panel = stripComments(readFileSync(join(ROOT, 'src/components/exercise/TodayPanel.tsx'), 'utf8'))
  check('it is held only while the session is running, never idle or finished',
    /useWakeLock\(status === 'running'\)/.test(panel))
}

console.log('\n5. The shopping list buys what you actually chose')
{
  const grocery = stripComments(readFileSync(join(ROOT, 'src/lib/grocery-store.ts'), 'utf8'))
  // RE-ANCHORED 27 Sep 2026, the day strip. Today's picks are now PINS on
  // today's date, handed to the tab's own day function like every other
  // date's — so the property is read off the pins, not off a day-0 branch.
  check('today\'s real picks override the re-derived day',
    /\[input\.startDate\]: \{ \.\.\.\(input\.pinsByDate\?\.\[input\.startDate\] \?\? \{\}\), \.\.\.\(input\.todaysPicks \?\? \{\}\) \}/.test(grocery))
  // Every line that reads today's picks keys them to today's date and no
  // other — on Rebuild, on adding a day and on taking one off.
  const todaysLines = grocery.split('\n').filter(l => /input\.todaysPicks/.test(l))
  check('...only today — the rest of the week is genuinely undecided',
    todaysLines.length >= 3 && todaysLines.every(l => /\[input\.(startDate|today)\]: \{/.test(l)), todaysLines)
  // CORRECTED, not re-anchored. This said "the override also feeds variety, so
  // tomorrow does not repeat today": the list threaded today's actual picks
  // into tomorrow's history. The TAB never did — its tomorrow is the
  // rotation's own tomorrow, and a pin is a fact about one date — so the list
  // was shopping for a tomorrow the screen would not serve. The strip made
  // that visible. The property now is the one that matters: the list's days
  // are the tab's days, which test:meal-days §3 compares all seven of.
  // RE-ANCHORED 28 Sep 2026: the tab's day function is now serveDates, over a
  // run of days, because tomorrow's lunch can be tonight's dinner (so the
  // tab's tomorrow DOES follow today's actual dinner now, and the list's with
  // it, by the same call). test:meal-days §3b holds the list after a gap.
  check('the list builds every day with the tab\'s own day function, so its tomorrow is the tab\'s tomorrow',
    // Re-anchored 10 Oct 2026 (M34): with the dates where Undo kept a swap's
    // planned sizes, so the list buys what the screen shows.
    /serveDates\(\{ dates: run, pools, targets, softLikedFoods, shape, pinsByDate, keepHeldSizes(?:, targetsFor)? \}\)/.test(grocery))

  const app = stripComments(readFileSync(join(ROOT, 'src/App.tsx'), 'utf8'))
  check('App passes the same chosenMeals the Nutrition tab renders',
    /todaysPicks=\{chosenMeals\}/.test(app))
}

if (failures > 0) { console.error(`\n${failures} failure(s)`); process.exit(1) }
console.log('\nAll session-continuity checks passed.')
