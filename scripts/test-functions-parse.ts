// ---------------------------------------------------------------------------
// test:functions-parse — every edge function file is valid TypeScript syntax (18 Nov 2026).
//
// `npx tsc --noEmit` covers `src` only, so nothing type-checks or even parses `supabase/functions`. On 17 Nov 2026 the
// photo build left one stray "` : ''}" in the coach's system prompt (chat-gemini/index.ts). The file no longer parsed,
// every `chat-gemini` deploy from that commit on would have failed at the bundle step, and it was merged to main: the
// source checks read the file as TEXT and passed, and the only gates that import it (the deno smokes) run in a full
// sweep. This parses every file in seconds, so the derived set catches it at the commit.
//
// It proves SYNTAX only: not types, not imports resolving, not behaviour. The deno smokes still do that.
// ---------------------------------------------------------------------------
import { readdirSync, readFileSync, statSync } from 'fs'
import { join } from 'path'
import { transformSync } from 'esbuild'
import ts from 'typescript'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) }
}

const ROOT = 'supabase/functions'
const files: string[] = []
const walk = (dir: string) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p) } }
walk(ROOT)

const parseError = (source: string, file: string): string | null => {
  try { transformSync(source, { loader: file.endsWith('.tsx') ? 'tsx' : 'ts', logLevel: 'silent' }); return null }
  catch (e) { const err = (e as { errors?: { text: string; location?: { line: number; column: number } }[] }).errors?.[0]; return err ? `${err.text} at ${err.location?.line}:${err.location?.column}` : String(e).slice(0, 200) }
}

console.log('\n1. The detector works')
check('it reads valid TypeScript as valid', parseError('const a: number = 1\nexport const p = `x ${a ? `y` : \'\'} z`\n', 'a.ts') === null)
check('...and an unescaped apostrophe inside a single-quoted string (a why-sheet line, 28 Nov 2026)', parseError("export const r = [{ why: 'you\\'re warm' }, { why: 'you're warm' }]\n", 'a.ts') !== null)
check('...and catches the very slip that shipped: a doubled "` : \'\'}" after a conditional block in a template', parseError('const c = { a: 1, b: 2 }\nexport const p = `x ${c.a ? `\ny\n` : \'\'}` : \'\'}${c.b ? `z` : \'\'}`\n', 'a.ts') !== null)

console.log('\n2. Every edge function file parses')
check('the functions were found: each of the deployed functions has an index.ts (20 or more files in all)',
  files.length >= 20 && ['chat-gemini', 'generate-meals', 'onboarding-chat', 'coach-reach-out'].every(fn => files.includes(join(ROOT, fn, 'index.ts'))), files.length)
// THE SHARED FILES THE COACH IMPORTS ARE PARSED TOO (28 Nov 2026): an apostrophe slip in _shared/app-decisions.ts
// was reported as missed. Stated as a check, so the walk can never quietly stop reaching them: every file a deployed
// function imports from ../_shared is in the list parsed below.
const sharedImports = [...new Set(['chat-gemini', 'generate-meals', 'onboarding-chat', 'coach-reach-out'].flatMap(fn => {
  const src = readFileSync(join(ROOT, fn, 'index.ts'), 'utf8')
  return [...src.matchAll(/from\s+["']\.\.\/_shared\/([\w.-]+\.ts)["']/g)].map(m => join(ROOT, '_shared', m[1]))
}))]
check('every _shared file a deployed function imports is among the files parsed (and there are some: 5 or more)',
  sharedImports.length >= 5 && sharedImports.every(f => files.includes(f)), { imported: sharedImports.length, missing: sharedImports.filter(f => !files.includes(f)) })
const broken = files.map(f => ({ f, e: parseError(readFileSync(f, 'utf8'), f) })).filter(x => x.e != null)
check('none has a syntax error', broken.length === 0, broken.slice(0, 5))
const coach = readFileSync(join(ROOT, 'chat-gemini/index.ts'), 'utf8')
check('the coach\'s file is the big one it should be (over 3,000 lines), so the parse above read the real thing', coach.split('\n').length > 3000, coach.split('\n').length)

// A NAME NOBODY IMPORTED PARSES FINE AND FAILS ON EVERY MESSAGE (31 Dec 2026, three times in one day): the compiler's own
// "cannot find name", over each function and all it imports. Deno's globals are the only ones it may not know.
console.log('\n3. Every name used exists')
const program = ts.createProgram(files.filter(f => f.endsWith('index.ts')), { noEmit: true, skipLibCheck: true, allowImportingTsExtensions: true, module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], types: [] })
const unknown = ts.getPreEmitDiagnostics(program).filter(d => [2304, 2552, 2448].includes(d.code)).map(d => `${d.file?.fileName.split('/').slice(-2).join('/')}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`)
check('the compiler really read them (it does not know Deno)', unknown.some(m => m.includes("'Deno'")))
const lost = unknown.filter(m => !/'(?:Deno|EdgeRuntime)'/.test(m))
check('no function uses a name it never imported', lost.length === 0, lost.slice(0, 6))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exitCode = 1 } else console.log('Every edge function file parses.')
