/**
 * Gate: numbers have limits, controls do something, and a crash is not a
 * white screen.
 *
 * The whole-app audit's third and fourth shapes, held in one place because
 * they share a cause: nothing anywhere asserted that a control the user can
 * see is a control that does something, or that a box the user can type into
 * has an answer for what they might type.
 *
 * What was live on 5 Sep 2026:
 *
 *   - The Exercise tab's steps box had no ceiling, while isPlausibleStepCount
 *     sat thirty lines away being used only by the chat door — and the write
 *     REPLACES the day, so a mistyped 900000 became the day's step count
 *     permanently.
 *   - The plate calculator would build 180,000 plate divs and lock the tab.
 *   - Cardio duration and grocery quantity accepted 0 and negatives (`min="1"`
 *     is a hint a browser does not enforce).
 *   - The plate-calculator button in Additional Work did nothing at all.
 *   - The first-ever-log celebration had a firing condition, a prop and a
 *     forwarding chain, and no parent that ever passed one.
 *   - "Load from today's session" in Timers could never render, because its
 *     only mount passed no conditioning.
 *   - Clear chat used window.confirm, which an installed PWA can suppress —
 *     this repo documents that twice, in the two places that stopped using it.
 *   - There was no error boundary anywhere: one render throw took the app to
 *     a blank page with no message and no way back.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { isPlausibleStepCount, MAX_PLAUSIBLE_DAILY_STEPS } from '../src/lib/steps-store'
import { isPlausibleCardioDuration, MAX_PLAUSIBLE_CARDIO_MINUTES } from '../src/lib/cardio-log-store'
import { MAX_BARBELL_TARGET_KG } from '../src/lib/plate-math'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const stripComments = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 240)}` : ''}`) }
}

console.log('\n1. The bounds are real functions, and they say no\n')
// Behavioural, not textual: a constant nothing rejects is decoration.
check('a normal day passes', isPlausibleStepCount(9_000))
check('zero steps is a real answer, not a rejection', isPlausibleStepCount(0))
check('a slipped decimal point does not', !isPlausibleStepCount(900_000))
check('...nor a negative', !isPlausibleStepCount(-1))
check('...nor a fraction of a step', !isPlausibleStepCount(9_000.5))
check(`the ceiling is generous enough for a real walker (${MAX_PLAUSIBLE_DAILY_STEPS.toLocaleString()})`,
  isPlausibleStepCount(80_000))

check('a 45-minute run passes', isPlausibleCardioDuration(45))
check('zero minutes of cardio is not a cardio session', !isPlausibleCardioDuration(0))
check('...and neither is minus five', !isPlausibleCardioDuration(-5))
check(`a day is the ceiling (${MAX_PLAUSIBLE_CARDIO_MINUTES} min)`,
  isPlausibleCardioDuration(MAX_PLAUSIBLE_CARDIO_MINUTES) && !isPlausibleCardioDuration(MAX_PLAUSIBLE_CARDIO_MINUTES + 1))

console.log('\n2. Every typed number goes through one\n')
// Moved to Home with the input, 6 Sep 2026 — the guard travels with the box.
const steps = stripComments(read('src/components/Dashboard.tsx'))
check('the steps box checks plausibility before writing',
  /isPlausibleStepCount\(rounded\)/.test(steps))
check('...and says what the limit is rather than just refusing',
  /MAX_PLAUSIBLE_DAILY_STEPS\.toLocaleString\(\)/.test(steps))

// THE STORE, NOT ONLY THE FORMS. Four writers reach saveCardioLog and two of
// them are typed-entry forms; a rule enforced in the forms alone is a rule
// the other two do not have.
const cardioStore = stripComments(read('src/lib/cardio-log-store.ts'))
check('saveCardioLog refuses an implausible duration itself',
  /if \(!isPlausibleCardioDuration\(input\.durationMinutes\)\)/.test(cardioStore))
check('...and returns null rather than throwing on a tap',
  /export function saveCardioLog\([^)]*\): CardioLogView \| null/.test(cardioStore))
// RE-ANCHORED 24 Sep 2026: every screen that logs cardio by hand now draws
// the shared row (CardioSetRow — Ashley's "like a lifting set"), so the typed
// bound lives there ONCE, on both the planned and the unplanned path, and the
// screens are held to not writing around it.
const cardioRow = stripComments(read('src/components/exercise/CardioSetRow.tsx'))
const planned = cardioRow.slice(cardioRow.indexOf('export function PlannedCardioRow'), cardioRow.indexOf('export interface CardioPick'))
const unplanned = cardioRow.slice(cardioRow.indexOf('export function UnplannedCardioEntry'))
for (const [name, body] of [['the planned cardio row', planned], ['the unplanned cardio entry', unplanned]] as const) {
  check(`${name} checks the typed duration`, /isPlausibleCardioDuration\(mins/.test(body))
  check(`...and shows the refusal`, /setError\(`Enter between 1 and \$\{MAX_PLAUSIBLE_CARDIO_MINUTES\} minutes\.`\)/.test(body))
  check(`...and does not report "logged" when the store refused`, /if \(!view\) \{ setError\(/.test(body))
}
for (const file of ['src/components/exercise/RestDayCard.tsx', 'src/components/exercise/AddUnplannedWork.tsx', 'src/components/exercise/FinisherRow.tsx']) {
  const src = stripComments(read(file))
  check(`${file} logs through the shared row and never writes around it`,
    /<(PlannedCardioRow|UnplannedCardioEntry)\b/.test(src) && !/saveCardioLog\(/.test(src))
}

const grocery = stripComments(read('src/components/GroceryList.tsx'))
check('a grocery quantity must be positive and bounded',
  /quantity <= 0 \|\| quantity > MAX_GROCERY_QUANTITY/.test(grocery))

const plates = stripComments(read('src/components/PlateCalculator.tsx'))
check('the plate calculator has a target ceiling', /MAX_BARBELL_TARGET_KG/.test(plates))
check('...applied to the bar as well as the target', /bar > MAX_BARBELL_TARGET_KG/.test(plates))
// Belt as well as braces: the search itself cannot run away even if a future
// caller reaches it around the input.
//
// RE-ANCHORED 7 Sep 2026 — the loading moved out of the component and into
// src/lib/plate-math.ts when it learned to return several answers instead of
// one. The bound did not weaken; it grew a second half, because an
// enumerating search can run away in a way a single greedy pass cannot.
const plateMath = stripComments(read('src/lib/plate-math.ts'))
check('...and the greedy pass is bounded structurally too',
  /greedyCount < MAX_PLATES_PER_SIDE/.test(plateMath))
check('...as is the search that finds the alternatives',
  /used >= maxPlates/.test(plateMath) && /found\.length >= MAX_ENUMERATED/.test(plateMath))
check('...with the ceiling itself still a real number under 501',
  MAX_BARBELL_TARGET_KG > 0 && MAX_BARBELL_TARGET_KG <= 500, MAX_BARBELL_TARGET_KG)

console.log('\n3. No control is drawn that cannot do anything\n')
const setGrid = stripComments(read('src/components/exercise/SetGrid.tsx'))
// RE-ANCHORED 20 Sep 2026, and it had been red for an hour. The condition
// gained a second clause — a cable machine has no plates to work out, so the
// button is hidden there too — and this check pinned the condition's exact
// TEXT rather than the property, which is that the HANDLER gates the button.
// The new condition is strictly narrower, so the property never weakened.
//
// Anchored on two things instead: the guard opens with the handler (so a
// missing one short-circuits before anything else in the condition can run),
// and the very next thing rendered is the button itself. Whatever else joins
// the condition is free to change.
check('the plate-calculator button only renders where a handler exists',
  // Two since 2 Jan 2027: the card's under its sets, and Additional Work's in the box. Both hang on one rule.
  /const plateLift = !!onOpenPlateCalc && /.test(setGrid) && /\{plateButton && onOpenPlateCalc && \(\s*\n\s*<Button/.test(setGrid) && /\{onCard && plateLift && !catalogEntry\?\.accepts_added_load && \(\s*\n\s*<button/.test(setGrid),
  setGrid.match(/const plateLift[^\n]*/)?.[0])
check('...and Additional Work is given one', /onOpenPlateCalc=\{onOpenPlateCalc\}/.test(stripComments(read('src/components/exercise/AdditionalWorkSection.tsx'))))
check('...threaded from the panel that has it',
  /<AdditionalWorkSection[^>]*onOpenPlateCalc=\{onOpenPlateCalc\}/.test(stripComments(read('src/components/exercise/TodayPanel.tsx'))))

// The dead prop chain, held down by absence so it cannot be re-added
// half-wired. If the celebration is ever built, this check is what forces the
// parent to be built with it.
for (const file of ['src/components/exercise/SetGrid.tsx', 'src/components/exercise/ExerciseRow.tsx']) {
  check(`${file} has no onFirstEverLog with nobody passing it`, !read(file).includes('onFirstEverLog?.('))
}

// RE-ANCHORED 13 Sep 2026 (frame 4a). Today's conditioning no longer reaches
// a panel behind a row — it is the FIRST CHIP on the tab, starred. The
// property is the same one and slightly stronger: what the plan prescribes
// today has to arrive at the timer surface, parsed, rather than being
// something the person has to retype from memory.
// RE-ANCHORED 10 Oct 2026 (4c): the list of cards is built inside the lazy
// sheet now, from the todaysConfig the tab parses and hands it.
check('today\'s conditioning is actually offered on the timer surface',
  /parseConditioningInterval\(todaysConditioning\?\.activity\)/.test(stripComments(read('src/components/ToolsTab.tsx')))
  && /todaysConfig=\{todaysConfig\}/.test(stripComments(read('src/components/ToolsTab.tsx')))
  && /protocolChoices\(todaysConfig,/.test(stripComments(read('src/components/timers/RoundTimerSheet.tsx')))
  && /label: 'Today', config: todaysConfig, fromToday: true/.test(stripComments(read('src/components/timers/ProtocolChips.tsx'))))
// RE-ANCHORED 9 Oct 2026 (H19). This pinned the literal `exercisePlan ?? []`
// from the old lookup, `(exercisePlan ?? []).find(d => d.day === dayName)` —
// the plan's raw weekday row, which is the wrong session on a day one has
// been moved onto and a session being done elsewhere on the day it left. The
// property is the same and now says more: the conditioning comes from the plan
// the tab is given, AS IT RUNS TODAY (the week strip's own resolved cell).
// RE-ANCHORED again 9 Oct 2026: the tab now reads THIS week of the block
// (falling back to the plan it is given) and passes the plan's start date, so
// the strip's cells are the same ones Home resolves.
check('...derived from the plan the tab is given, as it runs today',
  /const liveDays = mesocycle\?\.find\(w => w\.week_number === liveWeek\)\?\.days \?\? exercisePlan \?\? EMPTY_PLAN/.test(stripComments(read('src/components/ToolsTab.tsx')))
  && /useTrainingWeek\(profileId, todayDate, liveDays, planCreatedAt/.test(stripComments(read('src/components/ToolsTab.tsx')))
  && /const todaysConditioning = \(todayCell\?\.movedTo \? null : todayCell\?\.session\)\?\.recommendedCardio/.test(stripComments(read('src/components/ToolsTab.tsx'))))

console.log('\n4. No window.confirm anywhere — it is suppressible in a PWA\n')
{
  const chat = stripComments(read('src/components/ChatAssistant.tsx'))
  check('Clear chat no longer uses window.confirm', !/window\.confirm/.test(chat))
  check('...and arms instead, like every other undoable-nothing delete',
    /clearArmed/.test(chat) && /Tap again to clear/.test(chat))
  // The rule, not the instance: nothing in src may call it.
  const offenders: string[] = []
  const walk = (dir: string) => {
    for (const entry of readdirSyncSafe(dir)) {
      const full = join(dir, entry)
      if (entry === 'node_modules') continue
      if (isDir(full)) walk(full)
      else if (/\.(ts|tsx)$/.test(entry) && /window\.confirm/.test(stripComments(readFileSync(full, 'utf8')))) {
        offenders.push(full.replace(ROOT + '/', ''))
      }
    }
  }
  walk(join(ROOT, 'src'))
  check('no component anywhere calls window.confirm', offenders.length === 0, offenders)
}

console.log('\n5. A render throw is caught, not a white screen\n')
{
  check('the boundary exists', existsSync(join(ROOT, 'src/components/AppErrorBoundary.tsx')))
  const boundary = read('src/components/AppErrorBoundary.tsx')
  check('...it is a real boundary (getDerivedStateFromError)', /static getDerivedStateFromError/.test(boundary))
  check('...it logs rather than swallowing', /componentDidCatch/.test(boundary) && /console\.error/.test(boundary))
  check('...it offers a way out', /Try again/.test(boundary) && /location\.reload/.test(boundary))
  // The most useful true sentence: the queues really do hold the data.
  check('...and tells the user their logged work is safe', /Anything you logged is saved/.test(boundary))
  // A boundary that imports the design system fails in the situations it
  // exists for — if a theme provider is what threw, the fallback throws too.
  check('...with no dependency on the app it is catching',
    !/@\/components\/ui\//.test(boundary) && !/useAppearance/.test(boundary))

  const main = stripComments(read('src/main.tsx'))
  check('it is mounted', /<AppErrorBoundary>/.test(main))
  // OUTSIDE the appearance provider, or a throw in the provider escapes it.
  check('...outside every provider, so nothing escapes it',
    main.indexOf('<AppErrorBoundary>') < main.indexOf('<AppearanceProvider>'))
}

function readdirSyncSafe(dir: string): string[] {
  try { return readdirSync(dir) } catch { return [] }
}
function isDir(p: string): boolean {
  try { return statSync(p).isDirectory() } catch { return false }
}

if (failures > 0) { console.error(`\n${failures} check(s) failed\n`); process.exit(1) }
console.log('\nEvery bound holds, every control does something, and a crash has a screen.\n')
