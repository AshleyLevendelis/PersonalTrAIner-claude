// ---------------------------------------------------------------------------
// test:qa-walk-q3 — WHAT QA WALKER Q3 FOUND BY LIVING THROUGH WEEKS OF THE REAL APP (11 Dec 2026, Ashley: "find the
// issues and fix them ... keep iterating to make it better and better").
//
// Each section is one defect seen on the whole-app harness page at 390x844, held where it BINDS:
//   [1] a hold's seconds and a carry's metres reached Session history as bare numbers: Side Plank "30, 30, 30",
//       a carry "24kg×40".
//   [2] stored dates were printed as stored: "Upper Pull & Core · 2026-09-17" on What happened, "2026-09-17" on an
//       exercise's History, the strength chart's axis, the didn't-save list.
//
// The screens themselves are verify:qa-walk-q3's. A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------
import { formatCompletedSummary } from '../src/lib/session-derive'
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

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`qa-walk-q3: ${failures} FAILED`); process.exit(1) }
console.log('qa-walk-q3: all checks passed')
