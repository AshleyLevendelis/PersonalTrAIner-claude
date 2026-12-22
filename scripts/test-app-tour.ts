// ---------------------------------------------------------------------------
// Gate for the post-onboarding app tour.
//
// THE FAILURE THIS EXISTS FOR is silent and specific. A tour stop points at a
// DOM element by a `data-tour` string, and NOTHING IN THE COMPILER CHECKS IT.
// Rename a wrapper in Dashboard.tsx, or drop the attribute while refactoring
// a tab, and the tour still runs, still dims the whole screen, still shows the
// brief — pointing at nothing. It is a defect that only a human on a phone
// would ever see, on the one screen a brand-new user meets first.
//
// So the strings are checked in BOTH directions:
//   - every key a step names must exist in the app's source
//   - every `data-tour` in the source must be named by a step
// The second half is what catches the half-finished rename: an attribute left
// behind on a component nobody points at any more is dead weight that reads
// as wired.
//
// The rest is the honesty rule that governs first-run-intro.ts, applied to
// the tour: it is the app's first promise to a new user, made in the app's own
// voice with no model in the loop, so a claim it cannot keep is worse here
// than anywhere else. §4 reuses test-coach-promises.ts's stub list rather than
// restating it.
// ---------------------------------------------------------------------------

import { blankWeightFor, blankWorkingRepsFor } from '../src/lib/set-row'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, dirname, extname, sep } from 'path'
import { existsSync as fileExists } from 'fs'
import { fileURLToPath } from 'url'
import { TOUR_STEPS, SET_STEP_KEY, MEALS_STEP_KEY, tourStepsFor, type TourStep } from '../src/lib/app-tour-steps'
import { TOUR_OPENS, TOUR_ABOUT_TABS, TOUR_PRACTICE_STOPS } from '../src/lib/tour-stage'
import { nextTrainingDay } from '../src/lib/borrowed-day'
import type { WorkoutDay } from '../src/lib/types'
/** Both parts: the short tour and the full one it offers (his ruling 22 Nov 2026). Targets and copy are held for both. */
const ALL_STEPS: TourStep[] = TOUR_STEPS
import { TABS } from '../src/lib/app-route'
import { tickedRepsFor } from '../src/lib/set-row'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

let failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) console.log(`  ✓ ${name}`)
  else { failures++; console.error(`  ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) sourceFiles(full, out)
    else if (['.ts', '.tsx'].includes(extname(full))) out.push(full)
  }
  return out
}

const FILES = sourceFiles(join(ROOT, 'src'))
const SOURCE = FILES.map(f => ({ path: f.slice(ROOT.length + 1), text: readFileSync(f, 'utf8') }))

/**
 * Every `data-tour` value written in the app, and where. Matches both the
 * literal form (`data-tour="hero"`) and the conditional one SetGrid uses
 * (`data-tour={isSaved ? undefined : 'setrow'}`), because the second is a real
 * pattern here — the set stop depends on the attribute DISAPPEARING when the
 * row saves, so it cannot be a plain literal.
 */
const attrsInSource = new Map<string, string[]>()
const addAttr = (key: string, path: string) => {
  const at = attrsInSource.get(key) ?? []
  if (!at.includes(path)) at.push(path)
  attrsInSource.set(key, at)
}
for (const { path, text } of SOURCE) {
  if (path.startsWith('src/lib/app-tour-steps')) continue
  for (const m of text.matchAll(/data-tour=(?:"([\w-]+)"|\{[^}]*?['"]([\w-]+)['"][^}]*?\})/g)) {
    const key = m[1] ?? m[2]
    if (key) addAttr(key, path)
  }
}

/**
 * A COMPONENT MAY BIND THE ATTRIBUTE TO A VARIABLE, and several do. The tab bar
 * writes `data-tour={TOUR_KEY[tab]}` from a map; ToolsTab writes
 * `data-tour={row.tour}` from its row list. No literal appears at the attribute
 * site in either, so the scan above finds nothing there.
 *
 * THIS HAS NOW REPORTED A PHANTOM MISSING TAG TWICE. The first time it was all
 * four nav targets, and a bespoke reader for the tab bar's map was added. On
 * 14 Sep it was `toolstimer`, after the Tools rebuild moved the stop from the
 * round card onto the Timers row — the tag was present and correct the whole
 * time, and the check said the app tour pointed at nothing. A third bespoke
 * reader would just move the next phantom one component along.
 *
 * So the rule is general instead: IN ANY FILE THAT BINDS data-tour TO AN
 * EXPRESSION, every string literal that is a key some stop actually references
 * counts as that file tagging it. Narrow, because it applies only to files that
 * already bind the attribute, and comments are stripped first so a note naming
 * a key cannot satisfy it.
 */
{
  const stripComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([^:])\/\/.*$/gm, '$1')
  let boundFiles = 0
  for (const { path, text } of SOURCE) {
    if (path.startsWith('src/lib/app-tour-steps')) continue
    const bare = stripComments(text)
    // Every expression binding in this file, e.g. `TOUR_KEY[tab]`, `row.tour`.
    const bindings = [...bare.matchAll(/data-tour=\{([^}]+)\}/g)].map(m => m[1].trim())
    const indirect = bindings.filter(b => !/['"]/.test(b))
    if (indirect.length === 0) continue
    boundFiles++
    for (const expr of indirect) {
      // `row.tour` -> the property name; `TOUR_KEY[tab]` -> the object name.
      const prop = /\.(\w+)\s*$/.exec(expr)?.[1]
      const obj = /^(\w+)\s*\[/.exec(expr)?.[1]
      if (prop) {
        // Values given to that property anywhere in the file.
        for (const m of bare.matchAll(new RegExp(`\\b${prop}\\s*:\\s*['"]([\\w-]+)['"]`, 'g'))) addAttr(m[1], path)
      }
      if (obj) {
        const block = new RegExp(`const ${obj}[^=]*=\\s*\\{([\\s\\S]*?)\\n\\}`).exec(bare)
        for (const m of (block?.[1] ?? '').matchAll(/['"]?[\w-]+['"]?\s*:\s*['"]([\w-]+)['"]/g)) addAttr(m[1], path)
      }
    }
  }
  check(`components bind data-tour to an expression, so this rule has teeth (${boundFiles})`, boundFiles > 0, boundFiles)
}

/** Keys the tour actually points at: a stop's spotlight target, its tap target, and the button a menu hangs off. */
function keysOf(step: TourStep): string[] {
  return [step.target, step.nav, step.opener].filter((k): k is string => !!k)
}
const referenced = new Set(ALL_STEPS.flatMap(keysOf))

// ---------------------------------------------------------------------------
console.log('\n1. Every stop points at an element that exists')
// ---------------------------------------------------------------------------
{
  check(`there are stops to check, so this has teeth (${TOUR_STEPS.length})`, TOUR_STEPS.length >= 8, TOUR_STEPS.length)
  for (const step of ALL_STEPS) {
    for (const key of keysOf(step)) {
      const where = attrsInSource.get(key)
      check(`${step.key}: data-tour="${key}" exists${where ? ` (${where[0]})` : ''}`, !!where, key)
    }
  }
}

// ---------------------------------------------------------------------------
console.log('\n2. And nothing is tagged that no stop points at')
// ---------------------------------------------------------------------------
{
  // The other direction. An orphan attribute is not merely untidy — it reads
  // as wired to the next person, so a real stop looks already-handled.
  //
  // navHome is the deliberate exception and is asserted BY NAME rather than
  // skipped by a pattern: BottomTabBar derives a key for all five tabs from
  // one map (so adding a tab cannot forget one), and the tour never needs to
  // spotlight Home because it starts there.
  const EXPECTED_UNREFERENCED = ['navHome']
  const orphans = [...attrsInSource.keys()].filter(k => !referenced.has(k))
  check(`unreferenced tags are exactly the expected ones (${orphans.join(', ') || 'none'})`,
    JSON.stringify(orphans.sort()) === JSON.stringify([...EXPECTED_UNREFERENCED].sort()), orphans)

  // A key must be tagged in exactly one place, or the tour spotlights
  // whichever the DOM happens to return first.
  for (const [key, where] of attrsInSource) {
    if (!referenced.has(key)) continue
    check(`data-tour="${key}" is tagged in one file only`, where.length === 1, where)
  }
}

// ---------------------------------------------------------------------------
console.log('\n3. The step model holds together')
// ---------------------------------------------------------------------------
{
  const keys = TOUR_STEPS.map(s => s.key)
  check('step keys are unique', new Set(keys).size === keys.length, keys)
  for (const s of TOUR_STEPS) {
    check(`${s.key}: tab "${s.tab}" is a real tab`, (TABS as string[]).includes(s.tab), s.tab)
    check(`${s.key}: has copy`, s.copy.trim().length > 20)
    // A gated stop asks the user to do something, so it must SAY what — a
    // pulsing outline with no caption is a puzzle, not an instruction.
    const gated = !!s.nav || !!s.gate
    if (gated) {
      check(`${s.key}: gated, so it has a tap hint`, !!s.tapHint?.trim(), s.tapHint)
      check(`${s.key}: gated, so it has a teaser`, !!s.teaser?.trim(), s.teaser)
    } else {
      check(`${s.key}: not gated, so no tap hint to strand`, !s.tapHint && !s.teaser)
    }
  }
  const last = TOUR_STEPS[TOUR_STEPS.length - 1]
  check('only the final stop is marked last', TOUR_STEPS.filter(s => s.last).length === 1 && last.last === true)
  check('the tour ends in chat, where the first-run intro takes over', last.tab === 'chat', last.tab)
  check('exactly one stop is action-gated', TOUR_STEPS.filter(s => s.gate).length === 1)

  // The rest-day variant renumbers to "N of 9". Asserted as arithmetic on the
  // real list rather than as a hardcoded 9, so it survives a stop being added.
  const setIndex = TOUR_STEPS.findIndex(s => s.key === SET_STEP_KEY)
  check(`the set stop is findable by SET_STEP_KEY (index ${setIndex})`, setIndex > 0, setIndex)
  check('dropping it leaves a whole tour behind', TOUR_STEPS.length - 1 >= 8, TOUR_STEPS.length - 1)
}

// ---------------------------------------------------------------------------
console.log('\n4. Nothing the tour promises is a capability the coach declines')
// ---------------------------------------------------------------------------
{
  // Same rule as first-run-intro.ts's chips. The tour speaks in the app's own
  // voice with no model in the loop, so there is nothing downstream to catch
  // an overclaim — this is the only check between the copy and a new user's
  // first impression.
  //
  // The declining set is DERIVED from the function rather than named here.
  // It used to be a hardcoded pair, and §2.4 wired both of them — so the
  // list became a claim the source no longer made, and its own "does this
  // still mean something" guard went red for being correct.
  const chat = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
  const handlerAt = [...chat.matchAll(/if \(name === "([a-z_]+)"\)/g)]
  const decliningStubs = handlerAt.filter((m, i) => {
    const body = chat.slice(m.index!, handlerAt[i + 1]?.index ?? m.index! + 2000)
    return /coming in an update soon/.test(body)
  }).map(m => m[1])
  // TEETH WITHOUT NEEDING A DEFECT. This asserted at least one tool still
  // declines, so it depended on a declining stub existing. On 14 Sep 2026
  // ban_exercise was wired — Ashley's instruction, the last screen-only
  // capability — and nothing declines any more, so the guard went red for
  // being right. The detector is proved on a synthetic handler instead, and
  // the real count being zero is the property.
  check('the decline detector actually detects (proved on a synthetic stub)',
    /coming in an update soon/.test('reply: "that is coming in an update soon"'))
  check('...and no declared tool declines any more', decliningStubs.length === 0, decliningStubs)

  // Vocabulary that would have the user ask for one of them. Narrower than the
  // chip screen: the tour DESCRIBES rather than puts words in the user's
  // mouth, so "every set" is fine — a change verb next to a plan noun is not.
  const OVERCLAIM: Array<[RegExp, string]> = [
    [/\bre-?schedul/i, 'propose_schedule_change'],
    [/\bchange your (training )?days?\b/i, 'propose_schedule_change'],
    [/\bmove (a|your) (training )?day\b/i, 'propose_schedule_change'],
    [/\b(add|drop|cut|reduce|increase)\s+(\w+\s+)?(sets?|reps?|volume)\b/i, 'propose_volume_change'],
    [/\b(ban|never give you|blacklist)\b/i, 'ban_exercise'],
  ]
  for (const s of ALL_STEPS) {
    const text = [s.copy, s.pendingCopy, s.noStartCopy, s.practiceCopy, s.teaser, s.tapHint, s.title].filter(Boolean).join(' ')
    const hit = OVERCLAIM.find(([re]) => re.test(text))
    check(`${s.key}: promises nothing that lands on a decliner`,
      hit === undefined || !decliningStubs.includes(hit[1]), hit?.[1])
  }
}

// ---------------------------------------------------------------------------
console.log('\n5. The behaviour the copy depends on is still wired')
// ---------------------------------------------------------------------------
{
  const tour = readFileSync(join(ROOT, 'src/components/AppTour.tsx'), 'utf8')
  const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
  const setGrid = readFileSync(join(ROOT, 'src/components/exercise/SetGrid.tsx'), 'utf8')

  check('the tour is mounted in App.tsx', /<AppTour\s/.test(app))
  // Mounted as a SIBLING of <main> — inside a tab's subtree it could not
  // overlay the tab bar, which is what three of its stops spotlight.
  check('...outside <main>, so it can overlay the tab bar',
    // RE-ANCHORED 14 Nov 2026: the page is <DockPaddedMain> (it pads for the floating bars), which renders the <main>.
    app.indexOf('</DockPaddedMain>') > 0 && app.indexOf('<AppTour') > app.indexOf('</DockPaddedMain>'))
  check('...and only after onboarding actually succeeded',
    /armed=\{tourArmed\}/.test(app) && /setTourArmed\(true\)/.test(app))
  // Arming must not sit in the finally block, which also runs on failure.
  const armAt = app.indexOf('setTourArmed(true)')
  const finallyAt = app.indexOf('} finally {', app.indexOf('const handleOnboardingComplete'))
  check('...on the success path, not in the finally that also runs on failure',
    armAt !== -1 && finallyAt !== -1 && armAt < finallyAt, { armAt, finallyAt })

  // The set stop's whole design: the attribute is conditional on the row being
  // unsaved, and the tour advances when it goes away. Either half alone is a
  // tour that congratulates the user for a set that never saved.
  // RE-ANCHORED 24 Sep 2026 on the property rather than one line of JSX. The
  // tag now lives in TWO places — the whole row when it has no weight to
  // offer, so the tour's spotlight covers the box it asks to be typed in, and
  // the ✓ otherwise (Ashley's ruling that day). The old regex pinned the
  // single line and went red at correct code. What must hold: EVERY site is
  // conditional on the row being unsaved, and the two split on the SAME
  // condition, so exactly one element per row carries it.
  const tagSites = [...setGrid.matchAll(/data-tour=\{([^}]*'setrow'[^}]*)\}/g)].map(m => m[1])
  check('the set ✓ is tagged only while the row is open — at every site that tags it',
    tagSites.length >= 1 && tagSites.every(e => /(^|\s)(!isSaved &&|isSaved \|\|)/.test(e) || /^isSaved \?/.test(e.trim())), tagSites)
  check('...and the row and its ✓ split on one condition, so a row carries the tag once',
    tagSites.length === 2 && tagSites.some(e => /!isSaved && offersNoWeight\(ref\)/.test(e)) && tagSites.some(e => /isSaved \|\| offersNoWeight\(ref\)/.test(e)), tagSites)
  check('...and the tour advances on that attribute disappearing',
    /getAttribute\('data-tour'\) !== key/.test(tour))

  check('persistence is keyed per profile', /fitplan_tour_v1:\$\{profileId\}/.test(tour))
  check('halos scale with --glow-strength and motion is respected',
    /tour-breathe/.test(tour) && /tour-echo/.test(tour))

  const css = readFileSync(join(ROOT, 'src/index.css'), 'utf8')
  for (const name of ['tourBreathe', 'tourEcho', 'tourFade']) {
    check(`@keyframes ${name} exists`, new RegExp(`@keyframes ${name}\\b`).test(css))
  }
  check('the pulse scales with --glow-strength like every other halo',
    /@keyframes tourBreathe[\s\S]{0,600}var\(--glow-strength\)/.test(css))
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
  check('reduced motion stops the pulse', /\.tour-breathe/.test(reduced))
  check('...and hides the echo rather than freezing a second static ring',
    /\.tour-echo\s*\{[^}]*opacity:\s*0/.test(reduced))

  // The prototype's hexes must not have come along for the ride: the app has
  // four themes and five accent overrides, so a literal mint is a bug on three
  // of them.
  const HEXES = ['#5BE9C2', '#241E4E', '#9A93C9', '#F5F3FF', '#08281F', '#7DEDCD', '#3ED3AA']
  for (const hex of HEXES) {
    check(`no literal ${hex} — themed tokens only`, !tour.toUpperCase().includes(hex.toUpperCase()))
  }
}

// ---------------------------------------------------------------------------
console.log('\nTHE SET STOP\'S PROMISE HAS TO BE KEEPABLE')
// ---------------------------------------------------------------------------
{
  // FOUND BY DRIVING THE REAL TOUR AGAINST THE REAL SCREENS (verify:tour-real),
  // and invisible to every check above, which reason about the tour's own
  // wiring rather than about whether the app can do what the tour says.
  //
  // The set stop tells the user to tap the ✓ and says "Leave the fields blank
  // and I'll take the prescribed numbers." The weight column had a prescribed
  // fallback; the reps column did not — it fell back to '' and the save was
  // refused with "Enter reps to log this set". The reps box was meanwhile
  // suggesting "0", the one value the save explicitly rejects.
  //
  // It could only ever bite on week 1, and week 1 is the ONLY week the tour
  // runs in: `tourArmed` is set at exactly one call site, the moment
  // onboarding succeeds. Ghost values come from last week, so the tour and
  // the missing fallback were guaranteed to meet.
  const grid = readFileSync(join(ROOT, 'src/components/exercise/SetGrid.tsx'), 'utf8')
  const setStep = TOUR_STEPS.find(s => s.key === SET_STEP_KEY)!

  const promisesBlank = /blank/i.test(setStep.copy)
  check('the set stop still promises blank fields work', promisesBlank, setStep.copy)

  if (promisesBlank) {
    // RE-ANCHORED 17 Sep 2026: the helper takes the ROW now, because a build-up
    // row's reps come from its own prescribed step and not from the working
    // range. The tour's promise is unchanged — a blank box logs the number the
    // app asked for — so the check follows the promise, not the signature.
    check('...and reps has a prescribed fallback to make that true',
      // RE-ANCHORED 22 Dec 2026: the working set's blank is one function (set-row.ts), so it is asked, not read.
      blankWorkingRepsFor({ setNumber: 1, blank: blankWeightFor({ carry: null, planKg: 20, lastTimeKg: null, fallback: '' }), nudged: false, loggedWorkingSets: [], prescribedReps: '8-10' }) === '10'
      && /input\.reps \|\| blankRepsFor\((\w+)\)/.test(grid) && /return blankWorkingRepsFor\(/.test(grid))
    check('...and the reps box no longer suggests the value the save refuses',
      !/placeholder=\{ghost \? String\(ghost\.reps_completed\) : '0'\}/.test(grid))
  }

  // THE GUARD THAT MUST NOT BE REOPENED. A weight-only tap committing "0
  // reps" as a done set fed the dot ladder, the progress bar and the
  // progression engine a set that never happened. The fallback supplies a
  // real target where one exists; it must not become a licence to log zero.
  //
  // MATCHED AS THE CONDITION, NOT AS THE PHRASE. Written first as
  // /reps <= 0/, it went green against a mutation that deleted the guard —
  // because the phrase also appears in the comment I had just written above
  // the fallback explaining the guard. A check that a comment can satisfy is
  // a check on the documentation.
  check('a zero/absent rep count still refuses to log',
    /if \(!Number\.isFinite\(reps\) \|\| reps <= 0\) \{/.test(grid) &&
    /Enter reps to log this set/.test(grid))

  // THE TOP OF THE RANGE for a ticked working set (his 11 Dec 2026 "a ticked set counts as the prescribed reps", over
  // the earlier bottom). The rule is ONE function the box calls (set-row.ts tickedRepsFor); asked here, not restated,
  // and the box must call it.
  check('the fallback is the shared rule, called by the box',
    /return tickedRepsFor\(prescribedReps\)/.test(grid))
  {
    const cases: [string, string][] = [
      ['9-11', '11'], ['8', '8'], ['11-13', '13'], ['18-23', '23'],
      ['33-48s', '33'], ['30-45s', '30'], ['40m', '40'],
    ]
    const wrong = cases.filter(([input, want]) => tickedRepsFor(input) !== want)
    check(`it takes the TOP of a rep range and the first number of a time or distance (${cases.length} checked)`,
      wrong.length === 0, wrong)
    check('a prescription with no number falls through to the refusal',
      tickedRepsFor('') === '' && tickedRepsFor('AMRAP') === '')
  }
}

// ---------------------------------------------------------------------------
console.log('\n6. Skip actually skips')
// ---------------------------------------------------------------------------
// Ashley, with two screenshots: "the skip tour doesn't actually skip it. the
// tour is still at the bottom of the app and won't go away until you fully
// complete it." She was exactly right about the mechanism. skip() wrote the
// current step number and moved to 'skipped', which renders the "Resume the
// tour" pill — and the ONLY route to 'done' was reaching the last of ten
// stops, so nothing a person could do would dismiss it. The pill also sat
// over the weigh-in row, covering the number.
//
// Her ruling was Skip-means-gone WITH a way back, because at the time nothing
// anywhere in the app could restart a finished tour: one mistaken tap would
// have destroyed it permanently. The two halves are gated together here for
// that reason — the permanence is only safe while the Replay row exists.
{
  const tour = readFileSync(join(ROOT, 'src/components/AppTour.tsx'), 'utf8')
  const menu = readFileSync(join(ROOT, 'src/components/ProfileMenu.tsx'), 'utf8')
  const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')

  const skipBody = /const skip = useCallback\(\(\) => \{([\s\S]*?)\}, \[/.exec(tour)?.[1] ?? ''
  check('skip() has a body to read (sanity check on this check)', skipBody.trim().length > 0)
  check('skip() ends the tour rather than parking it',
    /finish\(\)/.test(skipBody), skipBody.trim().slice(0, 120))
  check("...and never re-enters the 'skipped' state that renders the pill",
    !/status:\s*'skipped'/.test(skipBody), skipBody.trim().slice(0, 120))

  // The pill is deliberately KEPT for the one case it is right for: the app
  // was closed part-way through, so offering to pick up where you left off is
  // useful rather than nagging. Asserting it still exists stops a later
  // "simplify" from deleting the resume path along with the skip bug.
  // Matched as the actual render BRANCH, not as two strings that happen to be
  // in the file. The first version of this check grepped for `status ===
  // 'skipped'` and `ResumePill` separately, and stayed green when the whole
  // branch was replaced by `if (false)` — because that comparison also
  // appears in the stepIndex expression higher up. A check that survives the
  // deletion of the thing it checks is worth nothing.
  check('the resume pill still exists for an interrupted tour',
    /if \(state\.status === 'skipped'\) \{[\s\S]{0,400}?<ResumePill/.test(tour))

  // In tour-stage.ts since 4 Dec 2026, re-exported by the tour, so App fetches the tour after first paint.
  check('a replay trigger is exported', /export function replayAppTour/.test(readFileSync(join(ROOT, 'src/lib/tour-stage.ts'), 'utf8')) && /export \{ replayAppTour \} from '@\/lib\/tour-stage'/.test(tour))
  check('...the tour listens for it', /TOUR_REPLAY_EVENT/.test(tour) && /addEventListener\(TOUR_REPLAY_EVENT/.test(tour))
  check('...the settings menu offers it', /Replay the tour/.test(menu) && /onReplayTour/.test(menu))
  check('...and App.tsx wires the two together',
    /onReplayTour=\{replayAppTour\}/.test(app) && /replayAppTour/.test(app))

  // THE PROMISE THE BEHAVIOUR CHANGE LEFT BEHIND. The opener said "Skip
  // anytime; I'll keep your place" — true when Skip parked the tour, false
  // the moment Skip started ending it. Nothing failed: the copy and the
  // behaviour live in different files and no check joined them, so the app
  // went on making a promise it had just stopped keeping. VISION.md's rule
  // is "never claims a capability it doesn't have", and this is the cheapest
  // possible way to break it — by fixing a bug.
  // Read from TOUR_STEPS itself, never from the file's text. The first
  // version of this check grepped the source and went red on its OWN comment,
  // which happens to quote the retired promise — the same "a check satisfied
  // by its own comment" failure this repo keeps producing. The copy a user
  // reads is data; check the data.
  const allCopy = ALL_STEPS.map(t => `${t.title ?? ''} ${t.copy ?? ''} ${t.teaser ?? ''}`).join(' ')
  check('no stop promises to keep your place after Skip',
    !/keep your place/i.test(allCopy), /.{0,50}keep your place.{0,20}/i.exec(allCopy)?.[0])
  check('...and the opener says where the tour lives instead',
    /settings menu/i.test(allCopy))
  check('...with copy to read at all (sanity check on this check)', allCopy.length > 200, allCopy.length)

  const steps = readFileSync(join(ROOT, 'src/lib/app-tour-steps.ts'), 'utf8')

  // Found while fixing the copy: app-tour-steps.ts held TWO step arrays, an
  // unexported `STEPS` and the live `TOUR_STEPS`, byte-identical at 2,411
  // characters. Nothing referenced the first. Editing it — the obvious one,
  // being first in the file — would have changed precisely nothing on screen
  // while reading as a fix. Deleted; this stops it coming back.
  // ONE array again since 22 Nov 2026 (his ruling, "one tour only"), and it is the one the tour reads.
  const stepArrays = (steps.match(/TourStep\[\] = \[/g) ?? []).length
  const tourSrc = readFileSync(join(ROOT, 'src/components/AppTour.tsx'), 'utf8')
  // RE-ANCHORED 4 Dec 2026 (tidy-up): the tour reads it through tourStepsFor, which leaves out the phone-only stop on
  // the website and is otherwise the array itself.
  check('there is exactly ONE step array, and it is the one the tour reads',
    stepArrays === 1 && /const STEPS = tourStepsFor\(isPhoneApp\(\)\)/.test(tourSrc), `${stepArrays} arrays`)
  check('...the website tour is every stop but the phone-only ones, the phone app\'s every stop',
    tourStepsFor(true).length === TOUR_STEPS.length && tourStepsFor(false).length === TOUR_STEPS.length - TOUR_STEPS.filter(t => t.phoneOnly).length
    && TOUR_STEPS.filter(t => t.phoneOnly).map(t => t.key).join() === 'phonewatch', TOUR_STEPS.filter(t => t.phoneOnly).map(t => t.key))
  check('27 stops in the phone app, 26 on the website (his 4 Dec ruling)', tourStepsFor(true).length === 27 && tourStepsFor(false).length === 26, [tourStepsFor(true).length, tourStepsFor(false).length])
}

// ---------------------------------------------------------------------------
console.log('\n6b. ONE tour, and every stop shows what it describes (his ruling 22 Nov 2026)')
// ---------------------------------------------------------------------------
// Source checks: a screen READS the stop that opens its thing. That the thing is then on screen, in sight and not
// under the card, on a training day, a rest day and in the whole app, is verify:tour-real's to show.
{
  const strip = (f: string) => readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const tourSrc = strip('src/components/AppTour.tsx')
  const menuSrc = strip('src/components/ProfileMenu.tsx')
  const keys = new Set(TOUR_STEPS.map(s => s.key))
  check('one tour: exactly one last stop, and it is the final one', TOUR_STEPS.filter(s => s.last).length === 1 && TOUR_STEPS[TOUR_STEPS.length - 1].last === true)
  check('...no offer of a second tour is left in the tour', !/Show me everything|Maybe later|offersMore|MORE_TOUR/.test(tourSrc))
  check('...and no "full tour" row in the settings menu', !/full tour/i.test(menuSrc) && !/onReplayTour\('more'\)/.test(menuSrc))
  check('no key is shared between two stops', keys.size === TOUR_STEPS.length)
  const opens = [...Object.values(TOUR_OPENS), ...Object.keys(TOUR_ABOUT_TABS)]
  check('every stop a screen opens for is a real stop', opens.every(k => keys.has(k)), opens.filter(k => !keys.has(k)))
  check('the About stops show all three tabs: How to, Muscles, History', JSON.stringify(Object.values(TOUR_ABOUT_TABS).sort()) === JSON.stringify(['history', 'howto', 'summary']))
  const readers: [string, RegExp][] = [
    ['src/components/Dashboard.tsx', /TOUR_OPENS\.progress\b/],
    ['src/components/MealPlan.tsx', /TOUR_OPENS\.mealSheet\b/],
    ['src/components/exercise/ExerciseRow.tsx', /TOUR_OPENS\.exerciseMenu\b/],
    ['src/components/exercise/ExerciseRow.tsx', /TOUR_OPENS\.effort\b/],
    ['src/components/exercise/WeekContextRow.tsx', /TOUR_OPENS\.dayMenu\b/],
    ['src/components/exercise/TodayPanel.tsx', /TOUR_OPENS\.whatHappened\b/],
    ['src/App.tsx', /TOUR_OPENS\.settingsMenu\b/],
    ['src/App.tsx', /TOUR_OPENS\.profile\b/],
    ['src/components/exercise/ExerciseTab.tsx', /TOUR_ABOUT_TABS\[/],
    // The tidy-up's stops (4 Dec 2026).
    ['src/App.tsx', /TOUR_OPENS\.grocery\b/],
    ['src/components/exercise/OwnWorkoutDay.tsx', /TOUR_OPENS\.startWorkout\b/],
    ['src/App.tsx', /TOUR_OPENS\.reminders\b/],
    ['src/components/ProfileScreen.tsx', /TOUR_OPENS\.reminders\) setSheet\('reminders'\)/],
    ['src/components/ProfileScreen.tsx', /TOUR_OPENS\.phoneWatch\) setSheet\(healthPlatform \? 'watch' : 'phoneapp'\)/],
  ]
  for (const [file, re] of readers) check(`${file.split('/').pop()} opens its thing for its stop (${re.source.replace(/\\b/g, '')})`, re.test(strip(file)))
  const exerciseStops = TOUR_STEPS.filter(s => s.tab === 'exercise').map(s => s.key)
  check('every Exercise stop gets a session to show on a day with nothing to log (the practice day)',
    exerciseStops.every(k => TOUR_PRACTICE_STOPS.has(k)) && TOUR_PRACTICE_STOPS.has(SET_STEP_KEY), exerciseStops.filter(k => !TOUR_PRACTICE_STOPS.has(k)))
  check('...and the Exercise tab reads the practice stops to put it up', /TOUR_PRACTICE_STOPS\.has\(tourStage\)/.test(strip('src/components/exercise/TodayPanel.tsx')))
  check('the tour says where it is, for every screen to read', /setTourStage\(running \? step\.key : null\)/.test(tourSrc))

  // THE PRACTICE DAY IS A DATE IN ITS OWN WEEK (device test, 29 Nov 2026, B2): on Sunday "Monday's session" was the
  // Monday just gone (last week's Smith bench, 90 kg). Two plan weeks that differ, today the Sunday between them.
  const dayOf = (day: string, focus: string, n = 3) => ({ day, focus, exercises: Array.from({ length: n }, (_, i) => ({ name: `${focus} ${i}` })) }) as unknown as WorkoutDay
  const weekA = [dayOf('Monday', 'Week A Push'), dayOf('Thursday', 'Week A Legs'), dayOf('Sunday', 'Rest', 0)]
  const weekB = [dayOf('Monday', 'Week B Push'), dayOf('Thursday', 'Week B Legs')]
  const planOn = (date: string) => (date >= '2026-11-30' ? weekB : weekA)
  const next = nextTrainingDay('2026-11-29', planOn)
  check('on a Sunday the practice day is tomorrow, in NEXT week\'s plan', next?.date === '2026-11-30' && next?.dayName === 'Monday' && next?.day.focus === 'Week B Push', next && { date: next.date, focus: next.day.focus })
  const midweek = nextTrainingDay('2026-11-24', planOn)
  check('...and midweek it is the next day this week that trains (Thursday 26th)', midweek?.date === '2026-11-26' && midweek?.day.focus === 'Week A Legs', midweek && { date: midweek.date, focus: midweek.day.focus })
  check('...today only when nothing ahead trains', nextTrainingDay('2026-11-30', d => (d === '2026-11-30' ? [dayOf('Monday', 'Only Monday')] : []))?.date === '2026-11-30')
  const doneToday = nextTrainingDay('2026-11-30', planOn)
  check('...never today while a day ahead trains (today\'s session may be done)', doneToday?.date === '2026-12-03', doneToday?.date)
  check('...and none with nothing to train', nextTrainingDay('2026-11-29', () => []) === null)
  const panel = strip('src/components/exercise/TodayPanel.tsx')
  check('the Exercise tab finds its practice day by date, each in its own plan week', /nextTrainingDay\(today, planOn\)/.test(panel) && /const planOn = \(date: string\) => planDaysForDate\(/.test(panel))
  check('...and puts up THAT day\'s session, not today\'s week\'s row of the same name', /tourPractice \? tourPractice\.day :/.test(panel))
  check('the rest day\'s "Tomorrow" preview is found by date, never by weekday name', /weekTrain\.days\.find\(d => d\.date === tomorrowDate\)/.test(panel) && !/d\.dayName === tomorrowName/.test(panel))
}

// ---------------------------------------------------------------------------
console.log('\n7. The copy still describes the app it is pointing at')
// ---------------------------------------------------------------------------
// Ashley, after the Home restructure shipped: "i think the tour needs updating
// since we changed the app layout." She was right, and §1-2 could not see it.
// Those check that every spotlight TARGET exists — which it did. Three steps
// were meanwhile describing a screen that no longer existed: "calories and
// water" over a row of three tiles, a Nutrition step that never mentioned the
// steps row that had just moved onto it, and a settings step listing
// everything behind the gear except the two things the gear had gained.
//
// A tour is the app's first description of itself. Being out of date is not a
// cosmetic problem there; it is the app telling a new user something false
// about where their things are.
//
// So each claim is tied to the source fact it depends on. Not "the copy says
// steps" in isolation — "the copy says steps IF the tile renders steps".
{
  const steps = readFileSync(join(ROOT, 'src/lib/app-tour-steps.ts'), 'utf8')
  const dash = readFileSync(join(ROOT, 'src/components/Dashboard.tsx'), 'utf8')
  const nutri = readFileSync(join(ROOT, 'src/components/NutritionDisplay.tsx'), 'utf8')
  const prof = readFileSync(join(ROOT, 'src/components/ProfileScreen.tsx'), 'utf8')
  const copyOf = (key: string) => TOUR_STEPS.find(t => t.key === key)?.copy ?? ''

  // Read from TOUR_STEPS as DATA, never by grepping the file — the last two
  // copy checks in this repo went red on their own explanatory comments.
  const tiles = copyOf('tiles')
  check('the tiles step has copy to read (sanity check on this check)', tiles.length > 20)
  const homeHasStepsTile = /steps\?\.steps/.test(dash)
  check('Home renders a steps tile (the fact the copy depends on)', homeHasStepsTile)
  check('...so the tiles step names steps, not just calories and water',
    !homeHasStepsTile || /steps/i.test(tiles), tiles)

  // RE-POINTED TWICE: Nutrition -> Exercise (5 Sep) -> Home (6 Sep). Tied to
  // the source fact rather than hard-coded, which is why each move costs one
  // line here instead of a red gate on correct copy.
  const homeLogsSteps = /logStepsManual/.test(dash)
  check('Home owns step logging (the fact the copy depends on)', homeLogsSteps)
  check('...so the tiles step says they are logged there',
    !homeLogsSteps || /logged right here|logged here/i.test(tiles), tiles)
  // And every tab it LEFT must stop claiming them, or the tour sends someone
  // to a screen the row is no longer on — the exact failure this section
  // exists for, just pointed the other way.
  check('...and the Nutrition step no longer claims them',
    !/logStepsManual/.test(nutri) && !/steps/i.test(copyOf('nutrition')), copyOf('nutrition'))
  check('...nor the Exercise one',
    !/logStepsManual/.test(readFileSync(join(ROOT, 'src/components/exercise/TodayPanel.tsx'), 'utf8'))
    && !/steps/i.test(copyOf('exercise')), copyOf('exercise'))

  // WATER, the same shape, moved Nutrition -> Home on 6 Sep 2026. The
  // Nutrition step promised "+250 / +500 log water in one tap" for as long as
  // that row was there and would have kept promising it afterwards; §1-2
  // cannot see copy, only targets.
  // AND BACK, 17 Oct 2026 (one-page Nutrition, her ruling): the water cell on Nutrition opens the quick-add
  // and Home no longer logs water. The property is unchanged — the step on the tab that logs water says so,
  // and the other one does not promise it.
  // RE-ANCHORED 4 Dec 2026 (batch 1): the "+ Water" pill opens the water sheet NutritionDisplay loads, which is the writer.
  const nutriLogsWater = /logWater\b/.test(nutri) || (/import\('@\/components\/nutrition\/WaterSheet'\)/.test(nutri) && /logWater\b/.test(readFileSync(join(ROOT, 'src/components/nutrition/WaterSheet.tsx'), 'utf8')))
  check('Nutrition owns water logging (the fact the copy depends on)', nutriLogsWater && !/logWater\b/.test(dash))
  check('...so the Nutrition step says water is logged there',
    !nutriLogsWater || /water/i.test(copyOf('nutrition')) && /log/i.test(copyOf('nutrition')), copyOf('nutrition'))
  check('...and the Home tiles step no longer promises water logging',
    !/water[^.]*logged right here|logged right here[^.]*water/i.test(tiles) && !/\+250|one tap/i.test(tiles), tiles)

  const gearHasAppearance = /<AppearanceSection/.test(prof)
  check('the gear carries Appearance (the fact the copy depends on)', gearHasAppearance)
  // Behind the gear is Profile, and the Profile stop (22 Nov 2026) is where the tour opens it and names what is there.
  check('...so the gear or Profile stop mentions how the app looks',
    !gearHasAppearance || /how the app looks|appearance|theme/i.test(`${copyOf('settings')} ${copyOf('profile')}`), copyOf('profile'))

  // The welcome step now promises a way back to the tour. Whichever step shows
  // the settings menu has to actually point at it, or that promise dead-ends.
  const promisesSettings = /settings menu/i.test(copyOf('welcome'))
  check('the welcome step promises the tour is in settings', promisesSettings)
  check('...and the settings step closes that loop',
    !promisesSettings || /tour/i.test(copyOf('settings')), copyOf('settings'))
}

// ---------------------------------------------------------------------------
console.log('\n8. The meals stop survives meals that have not arrived yet')
// ---------------------------------------------------------------------------
{
  // WHY THIS SECTION EXISTS. On 6 Sep 2026 onboarding stopped waiting for the
  // meal build and started handing the app over first, so this stop can now be
  // reached while the meals are still being generated. Two things had to hold
  // for that to be safe, and neither did before:
  //
  //  - the spotlight needs a target on EVERY branch of MealPlan, not just the
  //    populated one. Section 1 above only asks whether the key appears in the
  //    source at all, so a key tagged on one branch of a component that returns
  //    early passes it while pointing at nothing at runtime. That is exactly
  //    the hole this stop fell through.
  //  - the copy has to stop promising "open one to log it" while there is
  //    nothing to open, WITHOUT moving that wording out of app-tour-steps.ts,
  //    where section 4's honesty scan can still read it.
  const mealPlan = readFileSync(join(ROOT, 'src/components/MealPlan.tsx'), 'utf8')
  const tour = readFileSync(join(ROOT, 'src/components/AppTour.tsx'), 'utf8')
  const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
  const step = TOUR_STEPS.find(s => s.key === MEALS_STEP_KEY)

  check('the meals stop still exists to reason about', !!step)

  // Scoped to the MealPlan component's OWN body — the file also defines
  // EmptySlotRow, TotalsHero and MealSlotRow below it, and their returns are
  // not branches of this stop's target. Sliced from its signature to the next
  // top-level declaration.
  const bodyStart = mealPlan.indexOf('export function MealPlan(')
  const after = mealPlan.slice(bodyStart + 1)
  const nextTop = after.search(/\n(?:export )?function /)
  const body = nextTop === -1 ? after : after.slice(0, nextTop)
  check('the MealPlan component body was located (sanity check on this check)', bodyStart > 0 && body.length > 500)

  // JSX tags only: the file also explains itself in a comment, and a comment
  // is not a spotlight.
  const tags = body.match(/<\w[^>]*\sdata-tour="meals"/g) ?? []
  // A RENDER BRANCH RETURNS JSX. `return \(` also matches `return () => {...}`
  // — an effect cleanup — and on 19 Sep 2026 a new useEffect in MealPlan added
  // exactly one of those and reddened this check while every render branch was
  // correctly tagged and nothing about the tour had changed. Counting the
  // returns whose value actually opens a tag is the property; `return (` was
  // the mechanism.
  const jsxReturns = (src: string) => (src.match(/^[ \t]*return \(\s*</gm) ?? []).length
  // Proven on a synthetic body so it cannot go vacuous later: one render
  // branch and one cleanup must count as one.
  check('the render-branch detector counts JSX and ignores an effect cleanup (proving this check)',
    jsxReturns('  return (\n    <div />\n  )\n    return () => { live = false }\n') === 1)
  const returns = jsxReturns(body)
  check(`MealPlan has more than one render branch, so this check has teeth (${returns})`, returns >= 2, returns)
  check('...and every one of them carries data-tour="meals"', tags.length >= returns, { tags: tags.length, returns })

  check('the meals stop has a line for when the meals are not there yet', !!step?.pendingCopy, step?.pendingCopy)
  check('...that does not promise what it cannot deliver right then',
    !/\bopen one\b|\bswap it\b|\bregenerate it\b/i.test(step?.pendingCopy ?? ''), step?.pendingCopy)
  check('...while the real copy still does, for once they have landed',
    /open one/i.test(step?.copy ?? ''), step?.copy)
  check('the waiting line is authored in app-tour-steps.ts, where the honesty scan reads it',
    !tour.includes(step?.pendingCopy ?? ' '))

  // Section 3 asserts this stop is un-gated and carries no tapHint/teaser, so
  // the wait cannot be expressed as either. It is a held Next instead.
  check('AppTour holds the stop while the meals are pending', /holdingForMeals/.test(tour))
  // Asserted on the BODY derivation, not merely on the identifier appearing
  // somewhere: a first version of this check passed while the ternary that
  // actually chooses the line had been deleted, because the `showPending`
  // declaration above it still mentioned pendingCopy.
  check('...showing the pending line rather than the real one',
    /const body = [^\n]*showPending \? step\.pendingCopy/.test(tour))
  check('...bounded, so a slow or failed build can never trap anyone',
    /MEALS_WAIT_MS/.test(tour) && /setMealsWaitExpired\(true\)/.test(tour))
  check('App tells the tour whether the meals are still coming', /mealsPending=\{/.test(app))
}

// ---------------------------------------------------------------------------
console.log('\n9. No stop claims a feature that is not on the tab it is pointing at')
// ---------------------------------------------------------------------------
// THE HOLE CLAUDE.md NAMES, AND IT HAS ALREADY COST US ONCE. The must-have
// list records the APP TOUR's copy as UNGUARDED "for exactly this class of
// claim", with the receipt: the Tools stop told every new user the grocery
// list was there for a day after grocery moved off that tab (12 -> 13 Sep
// 2026). It was found by a spotlight overflowing the screen, not by a check.
//
// §7 above already ties FOUR claims to the source facts behind them — steps,
// water, appearance, the settings loop. Each is a hand-written row, and the
// grocery move fell through because nobody wrote a fifth. So this section is
// the GENERAL form of §7 rather than a fifth row: for each named feature,
// work out WHICH TAB PROVIDES IT from the app's own wiring, then require that
// no stop on any other tab claims it.
//
// HOW THE OWNER IS DERIVED, because the derivation is the check. App.tsx
// renders each tab inside `<TabsContent value="...">`; the components named in
// that block, plus the components THEY import directly, are that tab. Nothing
// here is a list of files someone has to remember to update: move a component
// from one tab to another and the owner moves with it, which is exactly what
// did not happen when grocery moved.
//
// TWO THINGS THAT ARE NOT LIES, both learned by running this against correct
// copy and watching it fail:
//
//  - NAMING A FEATURE IS NOT CLAIMING IT. The Nutrition stop says the targets
//    "calories, macros, water" are set on that tab. True — Nutrition sets the
//    water TARGET; Home does the logging. A bare /water/ test called that a
//    lie. So a feature's pattern matches the ACTION, not the noun.
//  - POINTING SOMEWHERE ELSE IS NOT CLAIMING IT EITHER. The Home stop says
//    "Start session hands you to Exercise, where every set gets logged" — it
//    names the other tab, on purpose, and then says "Home shows; it never
//    logs". A sentence that names a different tab is a signpost, not a claim
//    about here, and is skipped.
{
  const appSrc = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
  const SRC_DIR = join(ROOT, 'src')

  // COMMENTS STRIPPED BEFORE ANY MARKER IS TESTED — CLAUDE.md's rule, and it
  // caught this check rather than the other way round. Replaying the real 12
  // Sep grocery move (rename the import out of ToolsTab, leave the Tools copy
  // naming the grocery list) left this section GREEN, because ToolsTab still
  // carries a COMMENT saying "subscribeGroceryStore is the same seam the
  // grocery screen itself listens on". The note explaining the wiring
  // satisfied the check that the wiring was there.

  const codeOf = (file: string) => readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')

  const findComponentFile = (name: string): string | null => {
    const walk = (dir: string): string | null => {
      for (const e of readdirSync(dir)) {
        const full = join(dir, e)
        if (statSync(full).isDirectory()) { const hit = walk(full); if (hit) return hit }
        else if (e === `${name}.tsx`) return full
      }
      return null
    }
    return walk(join(SRC_DIR, 'components'))
  }

  // Direct imports only, and never the shared ui/ primitives: a transitive
  // crawl reaches the design system and then every tab "owns" everything,
  // which is a check that can never fail.
  const directComponentImports = (file: string): string[] => {
    const src = readFileSync(file, 'utf8')
    const out: string[] = []
    // AND A LAZY ONE (4 Dec 2026, batch 1): a sheet the tab loads on first tap (lazyWithReload(() => import(...))) is
    // on that tab as much as one it imports at the top; the water sheet moved water logging into one.
    for (const m of src.matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)) {
      const spec = m[1]
      let p: string
      if (spec.startsWith('@/')) p = join(SRC_DIR, spec.slice(2))
      else if (spec.startsWith('.')) p = join(dirname(file), spec)
      else continue
      if (p.includes(`components${sep}ui${sep}`)) continue
      for (const ext of ['.tsx', '.ts']) {
        const cand = p + ext
        if (cand.includes(`${sep}components${sep}`) && fileExists(cand)) out.push(cand)
      }
    }
    return out
  }

  const filesForTab = (tab: string): string[] => {
    const at = appSrc.indexOf(`<TabsContent value="${tab}"`)
    if (at === -1) return []
    const rest = appSrc.slice(at + 1)
    const nextTab = rest.indexOf('<TabsContent value="')
    const endTabs = rest.indexOf('</Tabs>')
    const stop = [nextTab, endTabs].filter(i => i !== -1).sort((a, b) => a - b)[0] ?? rest.length
    const body = rest.slice(0, stop)
    const files = new Set<string>()
    for (const m of new Set([...body.matchAll(/<([A-Z]\w+)/g)].map(x => x[1]))) {
      const f = findComponentFile(m)
      if (!f) continue
      files.add(f)
      for (const d of directComponentImports(f)) files.add(d)
    }
    return [...files]
  }

  const TAB_FILES = new Map(TABS.map(t => [t as string, filesForTab(t as string)]))
  for (const t of TABS) {
    check(`the "${t}" tab resolves to real components (sanity check on this check)`,
      (TAB_FILES.get(t as string) ?? []).length > 0, TAB_FILES.get(t as string)?.length)
  }

  // The name the USER sees, read from the tab bar rather than spelled here —
  // the same move test:chat-app-reality makes, and for the same reason: the
  // route id is `dashboard` and the label is "Home".
  const tabBar = readFileSync(join(ROOT, 'src/components/BottomTabBar.tsx'), 'utf8')
  const TAB_LABEL: Record<string, string> = { chat: 'Chat' }
  for (const t of TABS) {
    TAB_LABEL[t as string] ??= new RegExp(`tab: '${t}', label: '([^']+)'`).exec(tabBar)?.[1] ?? ''
  }
  for (const t of TABS) {
    check(`the tab bar labels "${t}" (sanity check on this check)`, !!TAB_LABEL[t as string], TAB_LABEL[t as string])
  }

  // `marker` is how the app PROVIDES the feature — a component the tab
  // renders, or the writer it calls. `claim` is the tour asserting you can do
  // it. Rows are cheap; the point is that the OWNER is never written down.
  const FEATURES: { label: string; marker: RegExp; claim: RegExp }[] = [
    // The one that actually went wrong. Grocery lives on Nutrition (its own
    // screen) and on Tools (a counted row) today; when it left Tools on 12 Sep
    // the Tools stop kept naming it, and this is the check that would have
    // said so.
    { label: 'the grocery list', marker: /<GroceryScreen|<GroceryList|subscribeGroceryStore/, claim: /grocer|shopping list/i },
    { label: 'the interval timers', marker: /<RoundCard/, claim: /tabata|emom|round timer/i },
    { label: 'weigh-in logging', marker: /<WeighInCard|logWeight/, claim: /weigh[- ]in[^.]{0,40}\b(log|logged|tap)/i },
    { label: 'step logging', marker: /logStepsManual/, claim: /steps[^.]{0,40}\b(log|logged|tap)|\blog[^.]{0,20}steps/i },
    { label: 'water logging', marker: /logWater\b/, claim: /water[^.]{0,40}\b(log|logged|tap)|\blog[^.]{0,20}water|\+250/i },
    { label: 'the plate calculator', marker: /<PlateCalculator/, claim: /plate calculator|plate math/i },
    { label: 'the technique screen', marker: /form_cues/, claim: /form cue|technique|how to do/i },
  ]

  for (const f of FEATURES) {
    const owners = TABS.filter(t => (TAB_FILES.get(t as string) ?? []).some(file => f.marker.test(codeOf(file))))
    // A FEATURE NO TAB PROVIDES means the marker has gone stale, and a stale
    // marker makes the rest of this row pass vacuously — the exact shape
    // CLAUDE.md warns a mechanism-pinned check takes when the mechanism moves.
    check(`${f.label}: some tab provides it (sanity check on this row)`, owners.length > 0, owners)
    // ...and a feature EVERY tab provides is equally useless: nothing could
    // ever violate it.
    check(`...and not every tab does, or the row proves nothing`, owners.length < TABS.length, owners)

    for (const step of TOUR_STEPS) {
      const copy = step.copy ?? ''
      for (const sentence of copy.split(/(?<=[.!?])\s+/)) {
        if (!f.claim.test(sentence)) continue
        // A sentence naming another tab is a signpost, not a claim about here.
        const pointsElsewhere = TABS.some(t =>
          t !== step.tab && new RegExp(`\\b${TAB_LABEL[t as string]}\\b`).test(sentence))
        if (pointsElsewhere) continue
        check(`the "${step.key}" stop may claim ${f.label} — ${TAB_LABEL[step.tab as string]} provides it`,
          owners.includes(step.tab as never), { sentence, owners })
      }
    }
  }
}

// ---------------------------------------------------------------------------
console.log('\n10. No stop says its tab "never logs" something that tab logs')
// ---------------------------------------------------------------------------
// A DENIAL IS A CLAIM TOO, and §9 could not see one. It reads a sentence for
// the feature being OFFERED ("water ... logged right here") and skips any
// sentence that names another tab as a signpost. So the Home stop's "Start
// session hands you to Exercise ... Home shows; it never logs." was skipped
// twice over — while the very next stop said water, steps and the weigh-in
// "are logged right here". Both were on screen, one card apart, from 6 Sep to
// 9 Oct 2026 (test log L7). The first line was written when Home was a
// read-out and never revisited when Home became the place the day is logged.
//
// The rule: when a stop says its tab never / doesn't / can't log, then every
// kind of logging the denial covers must be one that tab's own files do not
// do. "never logs a set" covers sets. A bare "never logs" covers everything.
// Owners are derived from App.tsx exactly as in §9 — nothing here says which
// tab logs what.
{
  const appSrc = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
  const SRC_DIR = join(ROOT, 'src')
  const codeOf = (file: string) => readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
  const findComponentFile = (name: string): string | null => {
    const walk = (dir: string): string | null => {
      for (const e of readdirSync(dir)) {
        const full = join(dir, e)
        if (statSync(full).isDirectory()) { const hit = walk(full); if (hit) return hit }
        else if (e === `${name}.tsx`) return full
      }
      return null
    }
    return walk(join(SRC_DIR, 'components'))
  }
  const fileExists = (f: string) => { try { return statSync(f).isFile() } catch { return false } }
  const directComponentImports = (file: string): string[] => {
    const out: string[] = []
    for (const m of readFileSync(file, 'utf8').matchAll(/from ['"]([^'"]+)['"]/g)) {
      const spec = m[1]
      let p: string
      if (spec.startsWith('@/')) p = join(SRC_DIR, spec.slice(2))
      else if (spec.startsWith('.')) p = join(dirname(file), spec)
      else continue
      if (p.includes(`components${sep}ui${sep}`)) continue
      for (const ext of ['.tsx', '.ts']) {
        const cand = p + ext
        if (cand.includes(`${sep}components${sep}`) && fileExists(cand)) out.push(cand)
      }
    }
    return out
  }
  const filesForTab = (tab: string): string[] => {
    const at = appSrc.indexOf(`<TabsContent value="${tab}"`)
    if (at === -1) return []
    const rest = appSrc.slice(at + 1)
    const stop = [rest.indexOf('<TabsContent value="'), rest.indexOf('</Tabs>')].filter(i => i !== -1).sort((a, b) => a - b)[0] ?? rest.length
    const files = new Set<string>()
    for (const m of new Set([...rest.slice(0, stop).matchAll(/<([A-Z]\w+)/g)].map(x => x[1]))) {
      const f = findComponentFile(m)
      if (!f) continue
      files.add(f)
      for (const d of directComponentImports(f)) files.add(d)
    }
    return [...files]
  }
  const tabBar = readFileSync(join(ROOT, 'src/components/BottomTabBar.tsx'), 'utf8')
  const labelOf = (t: string) => new RegExp(`tab: '${t}', label: '([^']+)'`).exec(tabBar)?.[1] ?? t

  // What can be logged, how the app does it, and the word a denial would use.
  const LOGGED: { label: string; marker: RegExp; noun: RegExp }[] = [
    // The loggable set row, not the writer: owners are read one import deep
    // (see §9 for why), and the row that takes the tick is at that depth
    // while saveSet itself is two below it. PeekPanel and ExerciseLine draw a
    // set WITHOUT a tick, deliberately, and do not match.
    { label: 'a set', marker: /<SetGrid\b|<ExerciseRow\b|\bsaveSet\b/, noun: /\bsets?\b/i },
    { label: 'water', marker: /logWater\b/, noun: /water/i },
    { label: 'steps', marker: /logStepsManual/, noun: /steps/i },
    { label: 'a weigh-in', marker: /<WeighInCard|logWeight/, noun: /weigh|weight/i },
  ]
  const ownersOf = (marker: RegExp) => TABS.filter(t => filesForTab(t as string).some(f => marker.test(codeOf(f))))
  for (const l of LOGGED) {
    const owners = ownersOf(l.marker)
    check(`logging ${l.label}: some tab does it, and not every tab (sanity check on this row)`,
      owners.length > 0 && owners.length < TABS.length, owners)
  }

  /** Every kind of logging a sentence DENIES. Empty when it denies none. */
  const deniedBy = (sentence: string) => {
    const m = /\b(?:never|doesn'?t|does not|won'?t|can'?t|cannot)\s+logs?\b([^.;!?]*)/i.exec(sentence)
    if (!m) return []
    const named = LOGGED.filter(l => l.noun.test(m[1]))
    return named.length > 0 ? named : LOGGED
  }
  // Proven on synthetic lines, so the detector cannot go vacuous later.
  check('the detector reads a bare denial as covering everything (proving this check)',
    deniedBy('Home shows; it never logs.').length === LOGGED.length)
  check('...a scoped one as covering only what it names',
    deniedBy('Home shows your training; it never logs a set.').map(l => l.label).join() === 'a set')
  check('...and an offer as denying nothing',
    deniedBy('Water, steps and your weigh-in are logged right here.').length === 0)

  let denials = 0
  for (const step of TOUR_STEPS) {
    for (const line of [step.copy, step.pendingCopy, step.typedWeightCopy, step.noStartCopy, step.practiceCopy]) {
      for (const sentence of (line ?? '').split(/(?<=[.!?])\s+/)) {
        for (const l of deniedBy(sentence)) {
          denials++
          check(`the "${step.key}" stop may say ${labelOf(step.tab as string)} never logs ${l.label}`,
            !ownersOf(l.marker).includes(step.tab as never), { sentence, loggedOn: ownersOf(l.marker) })
        }
      }
    }
  }
  // If the tour stops denying anything this section has nothing to hold, and
  // should say so rather than pass silently on zero rows.
  console.log(`  (${denials} denial(s) read from the tour's own copy)`)
}

console.log(failures === 0 ? '\nAll app-tour checks passed.\n' : `\n${failures} FAILED\n`)
process.exit(failures === 0 ? 0 : 1)
