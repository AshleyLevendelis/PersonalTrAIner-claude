// ---------------------------------------------------------------------------
// What a push to main deploys, decided in ONE place (Builder D1, 11 Dec 2026, Ashley's "can you automate the deploys
// too"). The GitHub workflows call this file; `test:auto-deploy` calls the same functions. Two jobs:
//
// 1. WHICH EDGE FUNCTIONS A CHANGE REACHES. A file under supabase/functions/<fn>/ deploys <fn>. A file under _shared/
//    deploys every function that imports it, directly or through another shared file (the import graph is read from
//    the files themselves, never written down, so a new import cannot be forgotten here).
//
// 2. THE DESTRUCTIVE-MIGRATION GUARD. A migration that can lose data (DROP TABLE, DROP COLUMN, DELETE FROM, TRUNCATE,
//    or changing a column's type) is refused in CI unless a commit in the push names that exact file in a trailer:
//      Allow-Destructive-Migration: 20261211120000_report_github_issue.sql
//    Per file, so one approval can never wave through a second destructive file. Comments are stripped first, so a
//    note explaining a migration never trips it, and "ON DELETE CASCADE" or "GRANT DELETE" are not a DELETE.
//
// Command line (used by the workflows):
//   node scripts/ci/deploy-plan.mjs functions <base> <head>          -> JSON list of function names
//   node scripts/ci/deploy-plan.mjs functions-all                     -> every function
//   node scripts/ci/deploy-plan.mjs guard-migrations <base> <head>    -> exit 1 when a destructive file has no marker
//   node scripts/ci/deploy-plan.mjs migrations-changed <base> <head>  -> "true" / "false"
//   node scripts/ci/deploy-plan.mjs version-codes <run number>        -> phone=... and watch=... lines
//   node scripts/ci/deploy-plan.mjs app-changed <base> <head>         -> "true" when the phone or watch app changed
//   node scripts/ci/deploy-plan.mjs production-url                    -> the PRODUCTION project's address (phone build)
// ---------------------------------------------------------------------------

import { readFileSync, readdirSync, statSync, existsSync } from 'fs'
import { join, dirname, resolve, relative, sep, basename } from 'path'
import { execFileSync } from 'child_process'
import { fileURLToPath } from 'url'
import { PROD_REF } from '../db-target.mjs'

// DEPLOY_PLAN_ROOT lets test:auto-deploy run the command line against a scratch git repository; the workflows never set it.
const ROOT = process.env.DEPLOY_PLAN_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const FUNCTIONS_DIR = 'supabase/functions'
export const MIGRATIONS_DIR = 'supabase/migrations'

// CALLED BY THE DATABASE, NOT BY A SIGNED-IN APP: pg_cron calls these through pg_net with no user's JWT, so the
// gateway's JWT check would refuse every run. Shared with scripts/deploy-functions.mjs so the local and CI deploys
// cannot disagree about it.
export const NO_JWT_FUNCTIONS = new Set(['coach-reach-out', 'report-email'])

const toPosix = (p) => p.split(sep).join('/')

/** Every deployable function: a directory under supabase/functions not starting with "_". */
export function listFunctions(root = ROOT) {
  const dir = join(root, FUNCTIONS_DIR)
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && existsSync(join(dir, d.name, 'index.ts')))
    .map((d) => d.name)
    .sort()
}

const RELATIVE_IMPORT = /(?:from\s+|import\s*\(\s*|import\s+)["'](\.{1,2}\/[^"']+)["']/g

/** Every repo-relative file a function's index.ts reaches through relative imports, itself included. */
export function reachableFiles(fn, root = ROOT) {
  const seen = new Set()
  const stack = [join(root, FUNCTIONS_DIR, fn, 'index.ts')]
  while (stack.length) {
    const file = stack.pop()
    const rel = toPosix(relative(root, file))
    if (seen.has(rel) || !existsSync(file) || !statSync(file).isFile()) continue
    seen.add(rel)
    const text = readFileSync(file, 'utf8')
    for (const m of text.matchAll(RELATIVE_IMPORT)) stack.push(resolve(dirname(file), m[1]))
  }
  return seen
}

/** The functions a list of changed repo-relative paths reaches. Sorted, no repeats. */
export function functionsForChanges(changedPaths, root = ROOT) {
  const fns = listFunctions(root)
  const reach = new Map(fns.map((fn) => [fn, reachableFiles(fn, root)]))
  const out = new Set()
  for (const raw of changedPaths) {
    const p = toPosix(raw).replace(/^\.\//, '')
    if (!p.startsWith(`${FUNCTIONS_DIR}/`)) continue
    const top = p.slice(FUNCTIONS_DIR.length + 1).split('/')[0]
    if (fns.includes(top)) { out.add(top); continue }
    // _shared (or any other non-function folder): whoever imports it.
    for (const fn of fns) if (reach.get(fn).has(p)) out.add(fn)
  }
  return [...out].sort()
}

/** SQL with -- line comments and /* block comments *\/ removed, so explanations never trip the guard. */
export function stripSqlComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
}

export const DESTRUCTIVE_PATTERNS = [
  { name: 'DROP TABLE', re: /\bDROP\s+TABLE\b/i },
  { name: 'DROP COLUMN', re: /\bDROP\s+COLUMN\b/i },
  { name: 'DELETE', re: /\bDELETE\s+FROM\b/i },
  { name: 'TRUNCATE', re: /\bTRUNCATE\b/i },
  // ALTER TABLE t ALTER [COLUMN] c [SET DATA] TYPE ...  (not ALTER TYPE some_enum ADD VALUE, which loses nothing)
  { name: 'ALTER ... TYPE', re: /\bALTER\s+(?:COLUMN\s+)?(?:"[^"]+"|\w+)\s+(?:SET\s+DATA\s+)?TYPE\b/i },
]

/** The destructive statements a migration contains, by name. Empty when it is safe. */
export function destructiveFindings(sql) {
  const code = stripSqlComments(sql)
  return DESTRUCTIVE_PATTERNS.filter((p) => p.re.test(code)).map((p) => p.name)
}

/** The migration files a commit message allows, from its "Allow-Destructive-Migration: <file>" lines. */
export function allowedByMessages(messages) {
  const allowed = new Set()
  for (const msg of messages) {
    for (const m of msg.matchAll(/^Allow-Destructive-Migration:\s*(\S+)\s*$/gim)) allowed.add(basename(m[1]))
  }
  return allowed
}

/**
 * The guard. files: [{ path, sql }] for the migrations added or changed in the push; messages: every commit message in
 * the push. Returns { ok, refused: [{ path, findings }], allowed: [{ path, findings }] }.
 */
export function guardMigrations(files, messages) {
  const allowed = allowedByMessages(messages)
  const refused = []
  const waved = []
  for (const { path, sql } of files) {
    const findings = destructiveFindings(sql)
    if (findings.length === 0) continue
    if (allowed.has(basename(path))) waved.push({ path, findings })
    else refused.push({ path, findings })
  }
  return { ok: refused.length === 0, refused, allowed: waved }
}

// What counts as the phone and watch app for the nightly build: a change here since the last successful upload means
// a new build tonight. Read by .github/workflows/android-release.yml through `app-changed`.
export const APP_PATHS = ['src/', 'public/', 'android/', 'index.html', 'vite.config.ts', 'package.json', 'package-lock.json', 'capacitor.config.ts']

/** True when any changed path is part of the phone or watch app. */
export function touchesApp(paths) {
  return paths.some((raw) => { const p = toPosix(raw); return APP_PATHS.some((a) => (a.endsWith('/') ? p.startsWith(a) : p === a)) })
}

/**
 * The Play version codes for one CI run. The phone and the watch share one listing, so their numbers must never
 * collide: the phone takes 100000 + run, the watch 200000 + run. Both start far above anything built by hand (phone 2,
 * watch 1001), so a CI upload is always newer than a manual one.
 */
export function androidVersionCodes(runNumber) {
  const n = Number(runNumber)
  if (!Number.isInteger(n) || n < 1 || n >= 100000) throw new Error(`not a usable run number: ${runNumber}`)
  return { phone: 100000 + n, watch: 200000 + n }
}

// ---- git helpers (command line only) ----

const git = (args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' })

/** A base that is all zeros (a new branch) or missing means "the commit before head". */
function normaliseBase(base, head) {
  if (!base || /^0+$/.test(base)) return `${head}~1`
  return base
}

export function changedPaths(base, head, filter = 'ACMR') {
  return git(['diff', '--name-only', `--diff-filter=${filter}`, normaliseBase(base, head), head]).split('\n').filter(Boolean)
}

function commitMessages(base, head) {
  const out = git(['log', '--format=%B%x00', `${normaliseBase(base, head)}..${head}`])
  return out.split('\0').map((s) => s.trim()).filter(Boolean)
}

function main(argv) {
  const [cmd, base, head = 'HEAD'] = argv
  if (cmd === 'app-changed') { console.log(touchesApp(changedPaths(base, head, 'ACMRD')) ? 'true' : 'false'); return 0 }
  if (cmd === 'production-url') { console.log(`https://${PROD_REF}.supabase.co`); return 0 }
  if (cmd === 'version-codes') { const v = androidVersionCodes(base); console.log(`phone=${v.phone}\nwatch=${v.watch}`); return 0 }
  if (cmd === 'functions-all') { console.log(JSON.stringify(listFunctions())); return 0 }
  if (cmd === 'functions') { console.log(JSON.stringify(functionsForChanges(changedPaths(base, head)))); return 0 }
  if (cmd === 'migrations-changed') {
    console.log(changedPaths(base, head).some((p) => p.startsWith(`${MIGRATIONS_DIR}/`) && p.endsWith('.sql')) ? 'true' : 'false')
    return 0
  }
  if (cmd === 'guard-migrations') {
    const paths = changedPaths(base, head).filter((p) => p.startsWith(`${MIGRATIONS_DIR}/`) && p.endsWith('.sql'))
    const files = paths.map((p) => ({ path: p, sql: readFileSync(join(ROOT, p), 'utf8') }))
    const result = guardMigrations(files, commitMessages(base, head))
    console.log(`Destructive-migration guard: ${files.length} migration file(s) in this push.`)
    for (const a of result.allowed) console.log(`  allowed by marker: ${a.path} (${a.findings.join(', ')})`)
    for (const r of result.refused) {
      console.log(`  REFUSED: ${r.path} contains ${r.findings.join(', ')}.`)
      console.log(`    To allow it, a commit in this push must carry the line: Allow-Destructive-Migration: ${basename(r.path)}`)
    }
    if (!result.ok) { console.log('Nothing was applied to any database.'); return 1 }
    console.log('No unapproved destructive statement. OK to apply.')
    return 0
  }
  console.error('usage: deploy-plan.mjs functions <base> <head> | functions-all | migrations-changed <base> <head> | guard-migrations <base> <head>')
  return 2
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(main(process.argv.slice(2)))
}
