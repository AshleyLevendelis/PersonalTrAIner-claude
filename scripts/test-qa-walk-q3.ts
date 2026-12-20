// ---------------------------------------------------------------------------
// test:qa-walk-q3 — WHAT QA WALKER Q3 FOUND BY LIVING THROUGH WEEKS OF THE REAL APP (11 Dec 2026, Ashley: "find the
// issues and fix them ... keep iterating to make it better and better").
//
// Each section is one defect seen on the whole-app harness page at 390x844, held where it BINDS:
//   [1] a hold's seconds and a carry's metres reached Session history as bare numbers: Side Plank "30, 30, 30",
//       a carry "24kg×40".
//   [3] "Log 3 slice · 825 kcal": a food logged by hand named more than one in the singular.
//   [4] his own workout asked a Farmer's Walk for "reps" and saved its metres as reps.
//   [6] Change sets, reps or weight let + run to 287.5 kg on a 100 kg cable stack.
//   [5] with the coach down, "what should I do today?" on a rest day left out the plan's optional cardio.
//   [2] stored dates were printed as stored: "Upper Pull & Core · 2026-09-17" on What happened, "2026-09-17" on an
//       exercise's History, the strength chart's axis, the didn't-save list.
//
// The screens themselves are verify:qa-walk-q3's. A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------
import { formatCompletedSummary } from '../src/lib/session-derive'
import { amountLabel, extraName, readExtraName, amountUnits } from '../src/lib/food-quick-log'
import { FOOD_DB } from '../src/lib/food-db'
import { ownSetUnit } from '../src/lib/own-workout'
import { todayAnswer } from '../src/lib/coach-down-answer'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name} — ${JSON.stringify(detail)?.slice(0, 500)}`) }
}
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
const src = (f: string) => strip(readFileSync(join(process.cwd(), f), 'utf8'))

// ---------------------------------------------------------------------------
console.log('\n[1] A HOLD\'S SECONDS AND A CARRY\'S METRES KEEP THEIR UNIT')
const set = (n: number, kg: number, amount: number, unit: 'reps' | 'seconds' | 'meters', bw = false) =>
  ({ set_number: n, weight_kg: kg, reps_completed: amount, is_bodyweight: bw, unit })
const plank = formatCompletedSummary([set(1, 0, 30, 'seconds', true), set(2, 0, 30, 'seconds', true), set(3, 0, 35, 'seconds', true)])
check('a 30-second Side Plank reads "Bodyweight × 30s, 30s, 35s"', plank === 'Bodyweight × 30s, 30s, 35s', plank)
const carry = formatCompletedSummary([set(1, 24, 40, 'meters'), set(2, 24, 40, 'meters')])
check('a 40 m carry at 24 kg reads "24kg × 40 m, 40 m"', carry === '24kg × 40 m, 40 m', carry)
const lift = formatCompletedSummary([set(1, 30, 11, 'reps'), set(2, 30, 10, 'reps')])
check('...and a lift still reads "30kg × 11, 10"', lift === '30kg × 11, 10', lift)
const noUnit = formatCompletedSummary([{ set_number: 1, weight_kg: 30, reps_completed: 11, is_bodyweight: false }])
check('...and a row with no unit reads as reps', noUnit === '30kg × 11', noUnit)
// Session history now says a session's sets through the shared summary, with the unit from the row or, for an older
// row with none, the catalogue's own prescription type (the same map every logger writes).
const history = src('src/components/exercise/SessionHistoryDialog.tsx')
check('Session history says each exercise\'s sets through formatCompletedSummary(', /formatCompletedSummary\(/.test(history) && !/`\$\{s\.weight_kg\}kg×/.test(history))
check('...with the unit from the row, else the catalogue\'s prescription type', /unit:\s*s\.unit\s*\?\?\s*prescriptionUnit\(getExerciseEntry\(name\)\?\.prescription_type\)/.test(history))
const detail = src('src/components/exercise/ExerciseDetailDialog.tsx')
check('an exercise\'s History passes the lift\'s unit to the summary', /formatCompletedSummary\([\s\S]{0,300}unit:\s*prescriptionUnit\(entry\?\.prescription_type\)/.test(detail))

// ---------------------------------------------------------------------------
console.log('\n[2] NO SCREEN PRINTS A STORED DATE AS IT IS STORED ("2026-09-17")')
// A rendered text child that is a bare date field: `>{x.date}<`, `>{date}<`, or ` · ${date}` inside a template the JSX
// prints. A date said to him goes through day-labels (shortDate, dayAndMonth, longDate ...).
const files: string[] = []
const walk = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx$/.test(f)) files.push(p) } }
walk(join(process.cwd(), 'src/components'))
const RAW = /(>\s*\{\s*[\w?.]*\b(?:date|dateIso|isoDate|iso)\s*\}\s*<)|(· \$\{(?:[\w?.]*\.)?(?:date|dateIso|isoDate)\}`)/g
const raw: string[] = []
for (const f of files) {
  if (/DevTestPage\.tsx$/.test(f)) continue // the developer's own clock page, never shown to him
  const t = strip(readFileSync(f, 'utf8'))
  for (const m of t.matchAll(RAW)) raw.push(`${f.replace(process.cwd() + '/', '')}: ${m[0].trim()}`)
}
check('the detector reads the components (more than 100 files)', files.length > 100, files.length)
check('no component prints a stored date raw', raw.length === 0, raw)
// THE DETECTOR FIRES on each shape that shipped.
const shipped = [
  "<DialogDescription>{focus}{isToday ? '' : ` · ${date}`}</DialogDescription>",
  '<p className="text-xs text-muted-foreground">{session.date}</p>',
  '<span>{first.date}</span>',
  '{item.date && <span className="text-[0.625rem] text-foreground/75 shrink-0">{item.date}</span>}',
]
check('...and it fires on all four shapes that shipped', shipped.every(s => new RegExp(RAW.source).test(s)), shipped.filter(s => !new RegExp(RAW.source).test(s)))
check('...but not on a date passed through day-labels', !new RegExp(RAW.source).test('<span>{dayAndMonth(first.date)}</span>') && !new RegExp(RAW.source).test('` · ${shortDate(date)}`'))

// ---------------------------------------------------------------------------
console.log('\n[3] MORE THAN ONE IS PLURAL ("Log 3 slices")')
check('3 slices of pizza', amountLabel('pizza', 3, 'slice') === '3 slices', amountLabel('pizza', 3, 'slice'))
const twos = [amountLabel('egg', 2, 'large'), amountLabel('banana', 2, 'medium'), amountLabel('milk whole', 2, 'glass'), amountLabel('avocado', 2, 'half')]
check('2 large eggs, 2 bananas, 2 glasses, 2 halves', JSON.stringify(twos) === JSON.stringify(['2 large eggs', '2 bananas', '2 glasses', '2 halves']), twos)
check('one stays singular ("1 slice", "½ slice")', amountLabel('pizza', 1, 'slice') === '1 slice' && amountLabel('pizza', 0.5, 'slice') === '½ slice')
const allTwos = FOOD_DB.flatMap(f => amountUnits(f.name).filter(u => u.key !== 'g').map(u => amountLabel(f.name, 2, u.key))).join(' | ')
check('a fish and a cooked name stay as they are ("2 salmon", "2 bacon")', /\b2 salmon\b/.test(allTwos) && !/salmons|bacons|bakeds|tbsps/.test(allTwos), allTwos.match(/\w*(salmons|bacons|bakeds|tbsps)/g))
// Every extra the sheet can write reads back to the same food, amount and unit (the edit sheet reopens on it).
let n = 0
const broken: string[] = []
for (const f of FOOD_DB) for (const u of amountUnits(f.name).filter(x => x.key !== 'g')) for (const a of [0.5, 1, 2, 3]) {
  n++
  const name = extraName(f.name, a, u.key)
  const back = readExtraName(name)
  if (!back || back.unit !== u.key || back.amount !== a) broken.push(name)
}
check('the case binds: more than 2,000 food, unit and amount cases', n > 2000, n)
check('every one reads back as written', broken.length === 0, broken.slice(0, 8))

// ---------------------------------------------------------------------------
console.log('\n[4] HIS OWN WORKOUT ASKS A CARRY FOR METRES AND A HOLD FOR SECONDS')
check('Farmer\'s Walk: metres', ownSetUnit("Farmer's Walk").unit === 'meters' && ownSetUnit("Farmer's Walk").word === 'metres', ownSetUnit("Farmer's Walk"))
check('Side Plank: seconds', ownSetUnit('Side Plank').unit === 'seconds', ownSetUnit('Side Plank'))
check('Barbell Squats and a name the catalogue does not know: reps', ownSetUnit('Barbell Squats').unit === 'reps' && ownSetUnit('My odd lift').unit === 'reps')
const own = src('src/components/exercise/OwnWorkoutSheet.tsx')
check('the box asks for the lift\'s own amount', own.includes('aria-label={`${lift.name} set ${i + 1} ${amount.word}`}') && own.includes('placeholder={amount.placeholder}'))
// The live tick moved to own-workout-tick.ts (WA1: one road with a set from the watch); the sheet saves through it.
check('a set logged now saves the unit', /logOwnSet\(\{[\s\S]{0,300}unit:\s*ownSetUnit\(lift\.name\)\.unit/.test(src('src/lib/own-workout-tick.ts')) && /tickOwnSet\(w, /.test(own))
check('a workout saved for a past day saves the unit', /writeHistoricalSession\(\{[\s\S]{0,400}unit:\s*ownSetUnit\(l\.name\)\.unit/.test(own))

// ---------------------------------------------------------------------------
console.log('\n[5] COACH DOWN: A REST DAY NAMES ITS OPTIONAL CARDIO')
// Ravi's rest day, "what should I do today?" with no coach: "Today is a rest day on your plan." while Home and Exercise
// showed the plan's optional 28-minute walk or swim.
const restDay = { focus: 'Rest day · optional cardio', exercises: [], recommendedCardio: { activity: 'Active Recovery Walk or Light Swim — easy, conversational pace: you can talk in full sentences', duration: 28, timing: 'rest_day' } }
const said = todayAnswer(restDay)
check('it names the optional walk or swim and its minutes', said === "Today is a rest day on your plan. If you feel like moving, there's an optional Active Recovery Walk or Light Swim (28 min) on the Exercise tab; skip it and nothing is missed.", said)
check('...never a filler, and a plain rest day stays plain', todayAnswer({ ...restDay, recommendedCardio: { ...restDay.recommendedCardio, is_filler: true } }) === 'Today is a rest day on your plan.' && todayAnswer(null) === 'Today is a rest day on your plan.')

// ---------------------------------------------------------------------------
console.log('\n[6] CHANGE SETS, REPS OR WEIGHT: THE PLUS STOPS AT THE KIT\'S CEILING')
// + took a Cable Pull-Through from 37.5 to 287.5 kg; only the save said "over 100 kg ... can't be saved". The screen half
// is verify:qa-walk-q3 [6]; this holds the sheet to the one ceiling every other path asks (weight-ceiling.ts).
const dose = src('src/components/exercise/DoseSheet.tsx')
check('the sheet asks plannedWeightCeiling( for the lift', /plannedWeightCeiling\(ex\.name, profile\)/.test(dose))
check('...and the weight stepper\'s end is that ceiling, never a flat 500', /label="Weight"[^\n]*max=\{kgMax\}/.test(dose) && !/max=\{500\}/.test(dose))

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`qa-walk-q3: ${failures} FAILED`); process.exit(1) }
console.log('qa-walk-q3: all checks passed')
