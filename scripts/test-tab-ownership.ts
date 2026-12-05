/**
 * Gate: one fact, one owner.
 *
 * VISION-ARCHITECTURE §5.1a now states the rule — Nutrition owns what you
 * accumulate through the day, Exercise owns the program and the session,
 * Tools owns nothing, Home owns the progress facts and points at everything
 * else. A rule in a document is a wish; this is the part that holds.
 *
 * The failure class it exists for is already in PROJECT-LOG: "Dashboard and
 * the Exercise tab disagree about…". Two surfaces showing one number, each
 * computing it its own way, drift silently and are found by a user.
 */
import { readFileSync, existsSync } from 'fs'
import { execSync } from 'child_process'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const home = read('src/components/Dashboard.tsx')
const nutrition = read('src/components/NutritionDisplay.tsx')
const homeStrip = read('src/components/HomeWeekStrip.tsx')
// THE LIVE Exercise strip. This read WeekStrip.tsx until 30 Aug, which is
// dead code no file imports — so every assertion below was passing against a
// component nobody renders. Exactly the failure the M5 mutation in
// test-no-question-beside-generate was written to catch, reached from a
// direction nothing checked: not a deleted call site, but a call site that
// never existed.
const exStrip = read('src/components/exercise/WeekContextRow.tsx')
const exToday = read('src/components/exercise/TodayPanel.tsx')
const glyphs = read('src/lib/week-glyphs.ts')
const arch = read('docs/VISION-ARCHITECTURE.md')

let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 240)}` : ''}`) }
}

console.log("\n1. Home is the day's quick log — and still owns no target\n")
// REVERSED 6 Sep 2026 (design_handoff_app_polish, "Home becomes
// informative"). Home's "Today so far" grid logs water, steps and the
// weigh-in in place. The rule did not change — one fact, one owner — the
// place you tap did: see VISION-ARCHITECTURE §5.1a, which records this as the
// third move steps have made and says why the destination changed and the
// invariant did not.
check('Home logs steps', /logStepsManual/.test(home))
// WATER LEFT HOME, 17 Oct 2026 (one-page layout, her ruling): it is logged on Nutrition's water cell.
check('...but no longer water', !/logWater/.test(home))
check('...and the weigh-in', /WeighInCard/.test(home))
check('...and still READS steps, or the cell would show nothing', /getStepsForDate/.test(home))
// THE HALF THAT KEEPS IT AN OWNERSHIP RULE RATHER THAN A FREE-FOR-ALL. Home
// may log, but it must not invent a target: every one of these still belongs
// to the tab that sets it.
check('Home sets no target of its own',
  !/setWaterTargetMl|setDailyStepTarget|daily_step_target:/.test(home))
check('...and derives the step target from the shared rule, not a second copy',
  /stepsTargetFor/.test(home))
check('the reversal is written down, not just done', /quick log came back to Home/i.test(arch))

// MOVED AGAIN, 6 Sep 2026. Home -> Nutrition -> Exercise -> Home. The checks
// below are the ones that guarded the row on each previous tab, re-pointed at
// the one it now lives on. §5.1a records every move and why the destination
// changed while the rule did not, rather than pretending it never said
// otherwise.
console.log('\n2. Steps are logged in exactly one place\n')
check('...and Home says where the target override lives', /override it in your profile/.test(home))
check('no second step-target setter was invented',
  !/setDailyStepTarget|daily_step_target:/.test(home))
// THE OTHER HALF, and the one that would otherwise let two tabs own it. A
// move that only adds is a copy: the row has to be GONE from the tab it left,
// or two screens log one number and this file's whole premise is broken.
check('Nutrition no longer logs steps', !/logStepsManual/.test(nutrition))
check('Exercise no longer logs steps either', !/logStepsManual|StepsRow/.test(exToday))
check('...and the deleted row is really deleted, not just unmounted',
  !existsSync(join(ROOT, 'src/components/exercise/StepsRow.tsx')))
check('...and no longer draws a step ring of its own', !/STEP_RING/.test(nutrition))
// AN IMPORT IS NOT A RENDER. This block used to assert that StepsRow was both
// imported AND drawn somewhere — added after deleting a `<StepsRow />` call
// site left the import line behind and kept the check green against a tab
// that no longer showed the row. The component is gone now (the input moved
// into Home's Steps cell), so the same lesson is pointed at the thing that
// replaced it: importing logStepsManual proves nothing if no control calls it.
{
  const callsIt = /onClick=\{\(\) => void handleLogSteps\(\)\}/.test(home)
    && /onKeyDown=\{e => \{ if \(e\.key === 'Enter'\) void handleLogSteps\(\) \}\}/.test(home)
  check('Home does not merely import the writer — a control calls it', callsIt)
  // Since 17 Oct 2026 (one-page Home, her ruling) the Steps row of the key toggles the entry open.
  // RE-ANCHORED 31 Oct 2026 (tab polish 2c): the key row became the steps ring itself, one button.
  const stepsAt = home.indexOf('<RingCell k="steps"')
  const stepsCell = stepsAt < 0 ? '' : home.slice(stepsAt, home.indexOf(' />\n', stepsAt))
  check('...from an input the user can actually reach', /onClick=\{\(\) => setStepsOpen\(o => !o\)\}/.test(stepsCell) && /type="number"/.test(home))
}

console.log('\n3. One glyph vocabulary, two strips\n')
check('the vocabulary has its own module', /export const GLYPH/.test(glyphs))
check('Home imports it rather than copying', /from '@\/lib\/week-glyphs'/.test(homeStrip) && !/const GLYPH\s*[:=]/.test(homeStrip))
check('Exercise imports it too', /from '@\/lib\/week-glyphs'/.test(exStrip) && !/const GLYPH\s*[:=]/.test(exStrip))
// The distinction is the whole point: same marks, different affordance.
// RE-ANCHORED 4 Dec 2026 (tidy-up, his "Build as recommended"): Home's cells looked tappable and did nothing. Each now
// OPENS that date on Exercise and does nothing else: Home still logs nothing and holds no selected day.
check("Home's strip cell opens that date on Exercise, and only that", /onClick=\{\(\) => openExerciseOnDate\(d\.date\)\}/.test(homeStrip) && (homeStrip.match(/onClick/g) ?? []).length === 1)
check('...and keeps no selected day of its own', !/useState/.test(homeStrip))
check("Exercise's strip IS interactive", /onClick/.test(exStrip) && /<button/.test(exStrip))
// RE-ANCHORED 10 Oct 2026 (design handoff 2a): Home's cells are 26px CIRCLES
// now (size-[26px]); the point is unchanged — the record is small, the
// navigator is not.
// RE-ANCHORED 31 Oct 2026 (tab polish 2c + 2a): both strips now draw a 26px cell (Home inside the session card,
// Exercise over the day's letter). The point is unchanged: Home's is a record, Exercise's day is a button of at least
// 44px, so the navigator is still the bigger target.
// RE-ANCHORED 12 Nov 2026 (Exercise Week X1): the day cell is 58px tall (name, date, mark), still at least 44.
check('Home cells are 26px; Exercise\'s day is a 44px button', /(size|h)-\[26px\]/.test(homeStrip) && /className="relative flex min-h-(11|\[(4[4-9]|[5-9]\d)px\]) flex-col/.test(exStrip) && !/min-h-11/.test(homeStrip))
// RE-ANCHORED 9 Oct 2026 (M14). This asserted that Exercise's strip contains
// the text `STATE_LABEL[d.state]` — the mechanism. Both strips now take their
// sentence from one function in the shared vocabulary (dayLabel), which is what
// lets a swapped day say what it was swapped for on both; the old check went
// red on that, on correct code. The property is unchanged and now covers Home
// too: the label is the vocabulary's English, never the raw state.
check('the spoken label is English, not the raw state — one sentence for both strips',
  /aria-label=\{dayLabel\(d\)\}/.test(exStrip) && /aria-label=\{dayLabel\(d\)\}/.test(homeStrip)
  && /STATE_LABEL\[d\.state\]/.test(glyphs) && !/\$\{d\.state\}/.test(exStrip + homeStrip + glyphs))

// A COMPONENT NOTHING IMPORTS PROVES NOTHING. The checks above read a file and
// assert what it renders; that is worthless if no screen mounts it. Verified
// for every strip this gate speaks for, so a future extraction cannot be wired
// into a copy again.
for (const rel of ['src/components/exercise/WeekContextRow.tsx', 'src/components/HomeWeekStrip.tsx']) {
  const base = rel.split('/').pop()!.replace('.tsx', '')
  const importers = execSync(
    `grep -rl "from '[^']*${base}'" src/ --include=*.tsx --include=*.ts || true`,
    { cwd: ROOT, encoding: 'utf8' },
  ).split('\n').filter(l => l.trim() && !l.endsWith(rel))
  check(`${base} is actually imported by something`, importers.length > 0, importers)
}

// SAME SHAPE AS §2, for water. The quick-adds moved Nutrition -> Home on
// 6 Sep 2026 (design_handoff_app_polish, Nutrition §6). §1 already asserts
// Home logs it; this is the half that stops the row existing in two places,
// which is the only way "one fact, one owner" can be broken by an addition.
console.log('\n2b. Water is logged in exactly one place\n')
// MOVED BACK 17 Oct 2026 (one-page Nutrition, her ruling): the water cell opens the quick-add. §1 asserts
// Home no longer logs it; this is the half that says where it went.
// RE-ANCHORED 4 Dec 2026 (batch 1): through the water sheet Nutrition opens.
const waterSheet = read('src/components/nutrition/WaterSheet.tsx')
check('Nutrition logs water', /<WaterSheet open/.test(nutrition) && /logWater\(/.test(waterSheet))
check('...and undoes a water log', /deleteLog\(last\.row\)/.test(waterSheet) && /restoreLog\(r\)/.test(waterSheet))
// AND STILL OWNS THE TARGET. Home logs the day; Nutrition sets what the day
// is measured against. Losing this would make the move a deletion.
check('...but still sets the water target', /setWaterTargetMl/.test(nutrition))
check('...from a control the user can reach', /setEditingWaterTarget\(true\)/.test(nutrition))
// RE-ANCHORED 15 Sep 2026: this named getAllLogs, which no longer exists —
// the read is bounded to one date now, because the old one downloaded every
// row a person had ever logged. The PROPERTY is that Nutrition still reads
// the day's water from the water store, whatever the reader is called.
check('...and still READS the day, or the H2O ring would show nothing',
  /from '@\/lib\/water-store'/.test(nutrition) && /WaterLogs?ForDate|getLogsForDate/.test(nutrition))

console.log('\n4. Water is one colour everywhere — status never follows the accent\n')
check('Home draws water in --chart-3, not the mint accent', /--chart-3/.test(home))
check('Nutrition already did', /--chart-3/.test(nutrition))

console.log('\n5. Home derives session state, never re-implements it\n')
// Home shows a status label and a CTA word; both must come from the one
// status value, not from a second reading of the logs.
check('Home reads session.status rather than counting logs itself',
  /data\.session\.status/.test(home) && !/workout_sessions/.test(home))
check('the CTA word is derived from that same status',
  /status === 'not_started' \? \(data\.session\.focus \? `Start \$\{data\.session\.focus\}` : 'Start session'\) : 'Continue session'/.test(home))

console.log('\n6. The rule is written down where the next person will look\n')
check('§5.1a exists', /5\.1a Cross-tab ownership/.test(arch))
check('...and names all four tabs', ['Nutrition', 'Exercise', 'Tools', 'Home'].every(t => new RegExp(`\\*\\*${t}\\*\\* owns`).test(arch)))
check('...and states the derive-from-one-value rule',
  /derive it from one value/i.test(arch))

if (failures > 0) { console.error(`\n${failures} check(s) failed\n`); process.exit(1) }
console.log('\nOne fact, one owner.\n')
