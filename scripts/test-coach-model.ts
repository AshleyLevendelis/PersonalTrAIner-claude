// THE COACH-MODEL COMPARISON RUN, GATED (18 Dec 2026, Ashley's "exam first, prepare the comparison run").
//
// [1] coachModelFor: TEST alone may answer with another model; production never, whatever is set; a malformed name,
//     a missing URL or an empty override is the app's own model.
// [2] the coach reaches every model call through it: the main call, its cache, the second (voice) pass, and "whoami".
// [3] the side-by-side table reads the model that ANSWERED and refuses to rank a folder it cannot compare.
import fs from 'fs'
import os from 'os'
import { join } from 'path'
import { coachModelFor, TEST_PROJECT_REF } from '../supabase/functions/_shared/coach-model'
import { readFolder, compareTable } from './compare-coach-exam'

let failures = 0, ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.log(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) }
}

const APP = 'gemini-app-default'
const TEST_URL = `https://${TEST_PROJECT_REF}.supabase.co`
const PROD_URL = 'https://anotherprojectref0000.supabase.co' // any project that is not TEST: production's own ref may only be named in db-target.mjs (test:deploy-path)

console.log('[1] which model answers')
check('TEST with an override answers with it', coachModelFor(APP, 'gemini-candidate-1', TEST_URL) === 'gemini-candidate-1')
check('any project but TEST (production included) ignores an override', coachModelFor(APP, 'gemini-candidate-1', PROD_URL) === APP)
check('a look-alike host is not TEST', coachModelFor(APP, 'gemini-candidate-1', `https://${TEST_PROJECT_REF}.supabase.co.evil.example`) === APP)
check('no URL is not TEST', coachModelFor(APP, 'gemini-candidate-1', undefined) === APP)
check('no override is the app\'s own', coachModelFor(APP, undefined, TEST_URL) === APP && coachModelFor(APP, '   ', TEST_URL) === APP)
check('a name that is not a plain Gemini model is ignored', ['claude-x', 'gemini-1/../x', 'gemini-a b', 'GEMINI-x'].every(n => coachModelFor(APP, n, TEST_URL) === APP))
check('surrounding spaces are trimmed', coachModelFor(APP, ' gemini-candidate-1 ', TEST_URL) === 'gemini-candidate-1')

console.log('\n[2] every coach model call goes through it')
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const coach = strip(fs.readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
check('the model is chosen by coachModelFor from the override and the project URL', /COACH_MODEL\s*=\s*coachModelFor\(\s*GEMINI_MODEL\s*,\s*Deno\.env\.get\("COACH_MODEL_OVERRIDE"\)\s*,\s*Deno\.env\.get\("SUPABASE_URL"\)\s*\)/.test(coach))
check('the main call asks that model', /models\/\$\{COACH_MODEL\}:generateContent/.test(coach))
check('...and no coach reply call asks the fixed one', !/models\/\$\{GEMINI_MODEL\}:generateContent/.test(coach))
check('the cached rulebook is cached for that model', /explicitCacheFor\(\{\s*model:\s*COACH_MODEL/.test(coach))
check('the second (voice) pass asks that model', /coachShortLine\(prompt, detailTurn[^)]*model:\s*COACH_MODEL/.test(coach))
const who = coach.match(/body\?\.mode === "whoami"\)\s*\{([\s\S]{0,400}?)\n\s{4}\}/)
check('"whoami" answers with the same choice', !!who && /coachModelFor\(GEMINI_MODEL, Deno\.env\.get\("COACH_MODEL_OVERRIDE"\), Deno\.env\.get\("SUPABASE_URL"\)\)/.test(who[1]) && /JSON\.stringify\(\{ model \}\)/.test(who[1]), who?.[1]?.slice(0, 200))
const gem = strip(fs.readFileSync('supabase/functions/_shared/gemini.ts', 'utf8'))
check('the short-line helper sends the model it is given', /models\/\$\{opts\.model \?\? GEMINI_MODEL\}:generateContent/.test(gem))

console.log('\n[3] the side-by-side table')
const tmp = fs.mkdtempSync(join(os.tmpdir(), 'coach-compare-'))
const mk = (name: string, scores: Record<string, unknown> | null, run: Record<string, unknown>) => {
  const d = join(tmp, name); fs.mkdirSync(d)
  fs.writeFileSync(join(d, 'run.json'), JSON.stringify(run))
  if (scores) fs.writeFileSync(join(d, 'coach-exam-scores.json'), JSON.stringify(scores))
  return d
}
const cases = (n: number, marked = n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, { marks: i < marked ? { correct: 2 } : null }]))
const a = mk('a', { model: 'gemini-a', overall: 2.1, dimensionAverages: { voice: 1.8, correct: 2.4 }, hardRuleBreaches: 1, judge: 'J', cases: cases(3) }, { model: 'gemini-a', transportFailures: 0 })
const b = mk('b', { model: 'gemini-b', overall: 2.5, dimensionAverages: { voice: 2.2, correct: 2.6 }, hardRuleBreaches: 0, judge: 'J', cases: cases(3) }, { model: 'gemini-b', transportFailures: 0 })
const c = mk('folder-named-gemini-z', { model: 'gemini-c', overall: 2.9, dimensionAverages: {}, hardRuleBreaches: 0, judge: 'J', cases: cases(3) }, { model: 'gemini-c', transportFailures: 2 })
const d = mk('d', null, { model: 'gemini-d', transportFailures: 0 })
const e = mk('e', { model: 'mixed:gemini-a+gemini-b', overall: 3, dimensionAverages: {}, hardRuleBreaches: 0, judge: 'J', cases: cases(3) }, { model: 'gemini-a', transportFailures: 0 })
const f = mk('f', { model: 'gemini-f', overall: 3, dimensionAverages: {}, hardRuleBreaches: 0, judge: 'J', cases: cases(3, 1) }, { model: 'gemini-f', transportFailures: 0 })
const rows = [a, b, c, d, e, f].map(readFolder)
const table = compareTable(rows)
const lineOf = (m: string) => table.split('\n').findIndex(l => l.startsWith(m))
check('the model shown is the one that answered, not the folder name', rows[2].model === 'gemini-c' && !table.includes('folder-named'), rows[2].model)
check('the higher overall ranks first among comparable runs', lineOf('gemini-b') >= 0 && lineOf('gemini-b') < lineOf('gemini-a'), { b: lineOf('gemini-b'), a: lineOf('gemini-a') })
check('turns lost in transport are not comparable, and rank below every comparable run', !!rows[2].problem && lineOf('gemini-c') > lineOf('gemini-a'), rows[2].problem)
check('an ungraded folder says so', !!rows[3].problem && /not graded/.test(rows[3].problem), rows[3].problem)
check('a folder answered by two models is not comparable', !!rows[4].problem && /more than one model/.test(rows[4].problem), rows[4].problem)
check('cases the judge did not mark are not comparable', !!rows[5].problem && /unmarked/.test(rows[5].problem), rows[5].problem)
check('the comparable runs carry no problem', rows[0].problem === null && rows[1].problem === null, [rows[0].problem, rows[1].problem])
check('different judges are warned about', /different judges/.test(compareTable([readFolder(a), readFolder(mk('g', { model: 'gemini-g', overall: 2, dimensionAverages: {}, hardRuleBreaches: 0, judge: 'K', cases: cases(3) }, { model: 'gemini-g', transportFailures: 0 }))])))

console.log(`\ncoach-model: ${ran} checks ran`)
if (failures > 0) { console.log(`coach-model: ${failures} check(s) failed`); process.exit(1) }
console.log('coach-model: all checks passed')
