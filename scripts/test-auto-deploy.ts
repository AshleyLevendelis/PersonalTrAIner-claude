// ---------------------------------------------------------------------------
// test:auto-deploy — the automatic deploys (Builder D1, 11 Dec 2026, Ashley's "can you automate the deploys too").
//
// Holds the decisions the three GitHub workflows depend on, by CALLING them (scripts/ci/deploy-plan.mjs) and by
// running the CI scripts' refusals, plus the workflow properties that keep production safe:
//   1. which edge functions a change reaches (a _shared file deploys every function that imports it, transitively)
//   2. the destructive-migration guard, its marker, and its command line on a scratch git repository
//   3. the Play version codes
//   4. the CI scripts refuse a wrong project, an unknown function and a missing secret, and never deploy on a dry run
//   5. the workflows: production migrations wait on the "production" environment, the prod password lives only there,
//      gates run before a deploy, every workflow has a dry run, the upload key never reaches the repository
//
// It cannot prove a deploy works: that needs his secrets, and the first real run is the proof (the handover's dry runs).
// ---------------------------------------------------------------------------
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { spawnSync, execFileSync } from 'child_process'
// @ts-expect-error plain JavaScript module
import * as plan from './ci/deploy-plan.mjs'
// @ts-expect-error plain JavaScript module
import { PROD_REF, TEST_REF } from './db-target.mjs'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const read = (p: string) => readFileSync(p, 'utf8')

const scratch = mkdtempSync(join(tmpdir(), 'auto-deploy-'))
try {
  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n1. Which edge functions a change reaches')
  {
    const root = join(scratch, 'fixture')
    const w = (p: string, t: string) => { mkdirSync(join(root, p, '..'), { recursive: true }); writeFileSync(join(root, p), t) }
    w('supabase/functions/alpha/index.ts', "import { x } from '../_shared/x.ts'\nimport { h } from './helper.ts'\n")
    w('supabase/functions/alpha/helper.ts', 'export const h = 1\n')
    w('supabase/functions/alpha/unused.ts', 'export const u = 1\n')
    w('supabase/functions/beta/index.ts', "const m = await import('../_shared/z.ts')\n")
    w('supabase/functions/gamma/index.ts', 'export {}\n')
    w('supabase/functions/_shared/x.ts', "export { y as x } from './y.ts'\n")
    w('supabase/functions/_shared/y.ts', 'export const y = 1\n')
    w('supabase/functions/_shared/z.ts', 'export const z = 1\n')
    w('supabase/functions/_shared/orphan.ts', 'export const o = 1\n')
    const f = (paths: string[]) => plan.functionsForChanges(paths, root)
    check('the functions are the folders with an index.ts, not _shared', same(plan.listFunctions(root), ['alpha', 'beta', 'gamma']), plan.listFunctions(root))
    check("a file in a function's own folder deploys that function (even one it does not import)", same(f(['supabase/functions/alpha/unused.ts']), ['alpha']))
    check('a shared file imported directly deploys its importer only', same(f(['supabase/functions/_shared/x.ts']), ['alpha']))
    check('...and one reached only THROUGH another shared file does too (transitive)', same(f(['supabase/functions/_shared/y.ts']), ['alpha']))
    check('...and one loaded by a dynamic import()', same(f(['supabase/functions/_shared/z.ts']), ['beta']))
    check('a shared file nobody imports deploys nothing', same(f(['supabase/functions/_shared/orphan.ts']), []))
    check('a change outside supabase/functions deploys nothing', same(f(['src/App.tsx', 'supabase/migrations/1_a.sql']), []))
    check('several changes give each function once, sorted', same(f(['supabase/functions/gamma/index.ts', 'supabase/functions/_shared/y.ts', 'supabase/functions/alpha/helper.ts']), ['alpha', 'gamma']))

    const real = plan.listFunctions()
    check('the real repo: the six functions the app deploys are all found',
      ['chat-gemini', 'generate-meals', 'macro-calibration', 'onboarding-chat', 'coach-reach-out', 'report-email'].every((n) => real.includes(n)), real)
    const gem = plan.functionsForChanges(['supabase/functions/_shared/gemini.ts'])
    check('the real repo: _shared/gemini.ts reaches every function that calls the model, and not report-email',
      ['chat-gemini', 'generate-meals', 'macro-calibration', 'onboarding-chat'].every((n) => gem.includes(n)) && !gem.includes('report-email'), gem)
    check('the real repo: _shared/report-issue.ts reaches report-email', plan.functionsForChanges(['supabase/functions/_shared/report-issue.ts']).includes('report-email'))
    check('the real repo: chat-gemini/voice-pass.ts deploys chat-gemini alone', same(plan.functionsForChanges(['supabase/functions/chat-gemini/voice-pass.ts']), ['chat-gemini']))
    check('the database-called functions skip the sign-in check, in the one shared list',
      plan.NO_JWT_FUNCTIONS.has('coach-reach-out') && plan.NO_JWT_FUNCTIONS.has('report-email') && !plan.NO_JWT_FUNCTIONS.has('chat-gemini'))
    check('the laptop deploy reads the same list', /import \{ NO_JWT_FUNCTIONS \} from '\.\/ci\/deploy-plan\.mjs'/.test(read('scripts/deploy-functions.mjs')))
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n2. The destructive-migration guard')
  {
    const d = plan.destructiveFindings
    check('DROP TABLE is caught', same(d('drop table if exists old_things;'), ['DROP TABLE']))
    check('DROP COLUMN is caught', same(d('ALTER TABLE profiles DROP COLUMN age;'), ['DROP COLUMN']))
    check('DELETE FROM is caught', same(d('delete from user_facts where kind = 1;'), ['DELETE']))
    check('TRUNCATE is caught', same(d('TRUNCATE meal_plans;'), ['TRUNCATE']))
    check('a column type change is caught (ALTER COLUMN ... TYPE)', same(d('alter table sets alter column reps type numeric;'), ['ALTER ... TYPE']))
    check('...and the short and SET DATA forms', same(d('ALTER TABLE s ALTER reps SET DATA TYPE int;'), ['ALTER ... TYPE']) && same(d('ALTER TABLE s ALTER COLUMN "reps" TYPE int;'), ['ALTER ... TYPE']))
    check('a migration that only adds is clean', same(d('ALTER TABLE profiles ADD COLUMN due_date date;\nCREATE TABLE x (id int);\ncreate index on x(id);'), []))
    check('"ON DELETE CASCADE" and "GRANT DELETE" are not a DELETE', same(d('create table c (p uuid references profiles(id) on delete cascade);\ngrant select, insert, delete on c to authenticated;'), []))
    check('"ALTER TYPE an_enum ADD VALUE" is not a column type change', same(d("ALTER TYPE meal_slot ADD VALUE 'brunch';"), []))
    check('a comment explaining a removal does not trip it', same(d('-- we never DROP TABLE here, and no DELETE FROM either\n/* TRUNCATE is not used */\nselect 1;'), []))

    const files = [{ path: 'supabase/migrations/20270101_a.sql', sql: 'delete from x;' }, { path: 'supabase/migrations/20270102_b.sql', sql: 'drop table y;' }]
    const none = plan.guardMigrations(files, ['A normal commit'])
    check('with no marker, both destructive files are refused', !none.ok && none.refused.length === 2, none)
    const one = plan.guardMigrations(files, ['Remove x\n\nAllow-Destructive-Migration: 20270101_a.sql'])
    check('a marker naming one file allows that file and STILL refuses the other', !one.ok && same(one.refused.map((r: { path: string }) => r.path), ['supabase/migrations/20270102_b.sql']) && one.allowed.length === 1, one)
    const both = plan.guardMigrations(files, ['x\nAllow-Destructive-Migration: 20270101_a.sql', 'y\nallow-destructive-migration: supabase/migrations/20270102_b.sql'])
    check('a marker on any commit in the push counts, by file name or path, any case', both.ok && both.allowed.length === 2, both)
    check('a marker that only MENTIONS the file mid-sentence does not count', !plan.guardMigrations(files.slice(0, 1), ['I added Allow-Destructive-Migration: 20270101_a.sql to the notes']).ok)
    check('clean files pass with no marker', plan.guardMigrations([{ path: 'm.sql', sql: 'create table a(id int);' }], []).ok)

    // The guard reads real migrations: three existing ones delete rows on purpose (retention, inactive accounts, delete
    // my account). They are already applied, so the guard never sees them, but they prove it reads real SQL.
    const { readdirSync } = await import('fs')
    const flagged = readdirSync('supabase/migrations').filter((f) => plan.destructiveFindings(read(join('supabase/migrations', f))).length > 0)
    check('on the real migrations it flags the known deleting ones (3 measured on 11 Dec 2026), and no more than a handful', flagged.length >= 3 && flagged.length <= 10 && flagged.some((f) => f.includes('delete_my_account')), flagged)

    // End to end, the command line the workflow runs, on a scratch git repository.
    const repo = join(scratch, 'repo')
    mkdirSync(join(repo, 'supabase/migrations'), { recursive: true })
    mkdirSync(join(repo, 'supabase/functions'), { recursive: true })
    const g = (...a: string[]) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' })
    g('init', '-q'); g('config', 'user.email', 't@example.com'); g('config', 'user.name', 'T'); g('config', 'commit.gpgsign', 'false')
    writeFileSync(join(repo, 'supabase/migrations/1_init.sql'), 'create table a (id int);\n')
    g('add', '.'); g('commit', '-q', '-m', 'init')
    const base = g('rev-parse', 'HEAD').trim()
    writeFileSync(join(repo, 'supabase/migrations/2_drop.sql'), 'drop table a;\n')
    g('add', '.'); g('commit', '-q', '-m', 'drop a')
    const cli = (args: string[]) => spawnSync(process.execPath, ['scripts/ci/deploy-plan.mjs', ...args], { encoding: 'utf8', env: { ...process.env, DEPLOY_PLAN_ROOT: repo } })
    const refused = cli(['guard-migrations', base, 'HEAD'])
    check('the command line exits 1 on an unmarked DROP TABLE and names the file and the marker line',
      refused.status === 1 && /REFUSED: supabase\/migrations\/2_drop\.sql/.test(refused.stdout) && /Allow-Destructive-Migration: 2_drop\.sql/.test(refused.stdout), refused.stdout)
    const zero = cli(['guard-migrations', '0000000000000000000000000000000000000000', 'HEAD'])
    check('a push with no "before" (all zeros) guards the last commit, not nothing: it still refuses the drop', zero.status === 1 && /1 migration file/.test(zero.stdout), zero.stdout)
    g('commit', '-q', '--allow-empty', '-m', 'approve\n\nAllow-Destructive-Migration: 2_drop.sql')
    const allowed = cli(['guard-migrations', base, 'HEAD'])
    check('...and exits 0 once a commit in the range carries the marker', allowed.status === 0 && /allowed by marker/.test(allowed.stdout), allowed.stdout)
    check('migrations-changed says true for the push that added one', cli(['migrations-changed', base, 'HEAD']).stdout.trim() === 'true')

    // A PUSH OF SEVERAL COMMITS (the lead, 11 Dec 2026): every function any commit in the range touched is deployed, not
    // only the last commit's. Three commits, three functions; the range must name all three.
    const w = (p: string, t: string) => { mkdirSync(join(repo, p, '..'), { recursive: true }); writeFileSync(join(repo, p), t) }
    for (const fn of ['one', 'two', 'three']) w(`supabase/functions/${fn}/index.ts`, "import { s } from '../_shared/s.ts'\n")
    w('supabase/functions/_shared/s.ts', 'export const s = 1\n')
    g('add', '.'); g('commit', '-q', '-m', 'functions')
    const before = g('rev-parse', 'HEAD').trim()
    w('supabase/functions/one/index.ts', "import { s } from '../_shared/s.ts'\nexport const a = 1\n"); g('add', '.'); g('commit', '-q', '-m', 'one')
    w('supabase/functions/two/index.ts', "import { s } from '../_shared/s.ts'\nexport const b = 2\n"); g('add', '.'); g('commit', '-q', '-m', 'two')
    w('src/app.ts', 'export {}\n'); g('add', '.'); g('commit', '-q', '-m', 'app only')
    const after = g('rev-parse', 'HEAD').trim()
    const ranged = cli(['functions', before, after])
    check('a push of several commits deploys every function any of them touched, not only the last commit\'s', ranged.status === 0 && same(JSON.parse(ranged.stdout), ['one', 'two']), ranged.stdout + ranged.stderr)
    check('...while the last commit alone touched none (so the check above binds)', same(JSON.parse(cli(['functions', `${after}~1`, after]).stdout), []))
    w('supabase/functions/_shared/s.ts', 'export const s = 2\n'); g('add', '.'); g('commit', '-q', '-m', 'shared')
    check('a shared change in the range reaches all three importers', same(JSON.parse(cli(['functions', after, 'HEAD']).stdout), ['one', 'three', 'two'].sort()))
    check('app-changed: true over a range that touched src/', cli(['app-changed', before, after]).stdout.trim() === 'true')
    check('app-changed: false over a range that touched only functions', cli(['app-changed', after, 'HEAD']).stdout.trim() === 'false')
    check('the app paths: src, android, the Capacitor config and the packages count; a function, a doc or a workflow does not',
      plan.touchesApp(['android/wear/build.gradle']) && plan.touchesApp(['capacitor.config.ts']) && plan.touchesApp(['package-lock.json']) && plan.touchesApp(['public/icon.png'])
      && !plan.touchesApp(['supabase/functions/chat-gemini/index.ts', 'docs/x.md', '.github/workflows/a.yml', 'BACKLOG.md', 'src-notes.md']))
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n3. Play version codes')
  {
    const v = plan.androidVersionCodes(42)
    check('run 42 gives phone 100042 and watch 200042', v.phone === 100042 && v.watch === 200042, v)
    check('every CI code is above the hand-built ones (phone 2, watch 1001), so an upload is always newer', plan.androidVersionCodes(1).phone > 2 && plan.androidVersionCodes(1).watch > 1001)
    let collide = false
    const phones = new Set<number>()
    for (let n = 1; n < 100000; n += 37) phones.add(plan.androidVersionCodes(n).phone)
    for (let n = 1; n < 100000; n += 37) if (phones.has(plan.androidVersionCodes(n).watch)) collide = true
    check('a phone code and a watch code never meet', !collide)
    let threw = 0
    for (const bad of [0, -1, 1.5, 'x', 100000]) { try { plan.androidVersionCodes(bad) } catch { threw++ } }
    check('an unusable run number is refused, never turned into a code', threw === 5, threw)
    const app = read('android/app/build.gradle'); const wear = read('android/wear/build.gradle')
    check('both gradle files take -PciVersionCode', [app, wear].every((t) => /hasProperty\('ciVersionCode'\)[\s\S]{0,120}versionCode = project\.property\('ciVersionCode'\)/.test(t)))
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n4. The CI scripts refuse what they should')
  {
    const env = { ...process.env, SUPABASE_ACCESS_TOKEN: '', SUPABASE_DB_PASSWORD: '', PATH: process.env.PATH }
    const run = (script: string, args: string[], extra: Record<string, string> = {}) =>
      spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env: { ...env, ...extra } })
    const FN = 'scripts/ci/deploy-functions-ci.mjs'
    const wrongRef = run(FN, [PROD_REF, '["chat-gemini"]', '--dry-run'])
    check('deploy: a target that is not the word "test" or "production" is refused (even a raw ref)', wrongRef.status === 1 && /is neither "test" .* nor "production" .*Nothing deployed/.test(wrongRef.stderr), wrongRef.stderr)
    const unknown = run(FN, ['test', '["no-such-fn"]', '--dry-run'])
    check('deploy: an unknown function is refused', unknown.status === 1 && /no such edge function: no-such-fn/.test(unknown.stderr), unknown.stderr)
    const notList = run(FN, ['test', 'chat-gemini', '--dry-run'])
    check('deploy: a list that is not JSON is refused', notList.status === 1, notList.stderr)
    const dry = run(FN, ['production', '["chat-gemini","report-email"]', '--dry-run'])
    check('deploy: a dry run names each function and PRODUCTION by ref, deploys nothing, and needs no token',
      dry.status === 0 && dry.stdout.includes(`would deploy to PRODUCTION (${PROD_REF})`) && /- chat-gemini/.test(dry.stdout) && /- report-email \(no JWT/.test(dry.stdout) && /nothing deployed/.test(dry.stdout), dry.stdout + dry.stderr)
    const noToken = run(FN, ['test', '["chat-gemini"]'])
    check('deploy: a real deploy with no token stops before calling the CLI', noToken.status === 1 && /SUPABASE_ACCESS_TOKEN is not set/.test(noToken.stderr), noToken.stderr)
    const empty = run(FN, ['production', '[]'])
    check('deploy: nothing changed means nothing deployed, and success', empty.status === 0 && /Nothing to deploy/.test(empty.stdout), empty.stdout)

    const MG = 'scripts/ci/push-migrations-ci.mjs'
    const mWrong = run(MG, [TEST_REF, '--dry-run'], { SUPABASE_ACCESS_TOKEN: 'x', SUPABASE_DB_PASSWORD: 'x' })
    check('migrations: a target that is not the word "test" or "production" is refused (even a raw ref)', mWrong.status === 1 && /is neither "test" .* nor "production" .*Nothing applied/.test(mWrong.stderr), mWrong.stderr)
    const mNoPw = run(MG, ['production'], { SUPABASE_ACCESS_TOKEN: 'x' })
    check('migrations: no database password stops it before any link', mNoPw.status === 1 && /SUPABASE_DB_PASSWORD is not set/.test(mNoPw.stderr), mNoPw.stderr)
    const parity = run('scripts/ci/schema-parity-ci.mjs', [])
    check('parity: with no token it says it proved nothing and fails, never passes', parity.status === 1 && /proves nothing/.test(parity.stderr), parity.stderr)

    const ciSrc = ['scripts/ci/deploy-functions-ci.mjs', 'scripts/ci/push-migrations-ci.mjs', 'scripts/ci/schema-parity-ci.mjs'].map(read).join('\n')
    check('no CI script prints a secret', !/console\.\w+\([^)]*process\.env\.(SUPABASE_ACCESS_TOKEN|SUPABASE_DB_PASSWORD)/.test(ciSrc) && !/console\.\w+\([^)]*\btoken\b[^)]*\)/.test(ciSrc))
    check('the laptop routes still demand the typed phrase', /confirmProduction\(\)/.test(read('scripts/deploy-functions.mjs')) && /confirmProduction\(\)/.test(read('scripts/db-push-both.mjs')))
  }

  // ---------------------------------------------------------------------------------------------------------------
  console.log('\n5. The workflows')
  {
    const beW = read('.github/workflows/deploy-backend.yml')
    const anW = read('.github/workflows/android-release.yml')
    const code = (y: string) => y.replace(/^\s*#.*$/gm, '')
    const jobBlock = (yml: string, job: string) => { const m = new RegExp(`\\n  ${job}:\\n([\\s\\S]*?)(?=\\n  [a-z][\\w-]*:\\n|$)`).exec(code(yml)); return m ? m[1] : '' }
    const dispatchDry = (yml: string) => /workflow_dispatch:[\s\S]*dry_run:[\s\S]*type: boolean[\s\S]*?default: true/.test(yml)
    check('the two old backend workflows are gone (one workflow orders migrations before functions)',
      !existsSync('.github/workflows/deploy-functions.yml') && !existsSync('.github/workflows/deploy-migrations.yml'))

    const planJ = jobBlock(beW, 'plan'); const mtJ = jobBlock(beW, 'migrations-test'); const mpJ = jobBlock(beW, 'migrations-production')
    const parJ = jobBlock(beW, 'parity'); const fnJ = jobBlock(beW, 'functions')
    check('backend: the five jobs exist', [planJ, mtJ, mpJ, parJ, fnJ].every((b) => b.length > 0))
    check('backend: runs on a push to main touching functions or migrations, and by hand with a dry run by default',
      /on:\s*\n\s+push:\s*\n\s+branches: \[main\]/.test(beW) && beW.includes("- 'supabase/functions/**'") && beW.includes("- 'supabase/migrations/**'") && dispatchDry(beW))
    check('backend: a push reads EVERY commit in it (event.before .. event.after), never only the last',
      /BEFORE: \$\{\{ github\.event\.before \}\}/.test(planJ) && /AFTER: \$\{\{ github\.event\.after \}\}/.test(planJ)
      && /BASE="\$BEFORE"; HEAD="\$AFTER"/.test(planJ) && /functions "\$BASE" "\$HEAD"/.test(planJ) && /migrations-changed "\$BASE" "\$HEAD"/.test(planJ) && !/HEAD~1/.test(planJ))
    check('backend: a push sends functions to PRODUCTION; a hand run defaults to TEST',
      /if \[ "\$EVENT" = "push" \]; then[\s\S]*?TARGET=production[\s\S]*?else/.test(planJ) && /functions_target:[\s\S]*?default: test/.test(beW))
    check('backend: the gates and the destructive-migration guard run in the plan, before anything is applied',
      ['sync-shared-code.mjs --check', 'test:functions-parse', 'test:functions-deployable', 'test:auto-deploy'].every((g) => planJ.includes(g)) && /guard-migrations "\$BASE" "\$HEAD"/.test(planJ))
    check('backend: migrations run only when the push has one, TEST first, then PRODUCTION after TEST, then parity',
      /needs: plan\b/.test(mtJ) && /if: needs\.plan\.outputs\.migrations == 'true'/.test(mtJ) && /needs: \[plan, migrations-test\]/.test(mpJ) && /needs: migrations-production\b/.test(parJ) && /schema-parity-ci\.mjs/.test(parJ))
    check('backend: PRODUCTION migrations wait on the "production" environment (his tap)', /\n    environment: production\n/.test(mpJ))
    check('backend: each migration job is aimed by name at its own project', /push-migrations-ci\.mjs test \$DRY/.test(mtJ) && /push-migrations-ci\.mjs production \$DRY/.test(mpJ) && !/production/.test(mtJ))
    check('backend: the PRODUCTION password is read only inside the job that waits for him',
      (beW.match(/secrets\.PROD_DB_PASSWORD/g) ?? []).length === 1 && /secrets\.PROD_DB_PASSWORD/.test(mpJ))
    check('backend: functions wait for the PRODUCTION migration when the push has one, and go straight out when it has none',
      /needs: \[plan, migrations-production\]/.test(fnJ) && /always\(\)/.test(fnJ) && /needs\.plan\.result == 'success'/.test(fnJ)
      && /\(needs\.plan\.outputs\.migrations != 'true' \|\| needs\.migrations-production\.result == 'success'\)/.test(fnJ) && /needs\.plan\.outputs\.functions != '\[\]'/.test(fnJ))
    check('backend: functions deploy with the token from a secret, to the planned target and list', /SUPABASE_ACCESS_TOKEN: \$\{\{ secrets\.SUPABASE_ACCESS_TOKEN \}\}/.test(fnJ) && /deploy-functions-ci\.mjs "\$TARGET" "\$LIST" \$DRY/.test(fnJ))
    check('backend: no workflow-level concurrency group (it would cancel a queued push while one waits for approval)', !/^concurrency:/m.test(beW))

    const decJ = jobBlock(anW, 'decide'); const bJ = jobBlock(anW, 'build'); const upJ = jobBlock(anW, 'upload')
    check('android: runs NIGHTLY and by hand, never on a push', /schedule:\s*\n\s+- cron: '30 2 \* \* \*'/.test(anW) && !/^\s+push:/m.test(code(anW)) && dispatchDry(anW))
    check('android: a nightly build only when the app changed since the last run whose upload succeeded; a hand run always builds',
      /select\(\.name == "upload" and \.conclusion == "success"\)/.test(decJ) && /CHANGED=\$\(node scripts\/ci\/deploy-plan\.mjs app-changed "\$LAST" "\$GITHUB_SHA"\)/.test(decJ) && /echo "build=\$CHANGED" >> "\$GITHUB_OUTPUT"/.test(decJ) && /if \[ "\$EVENT" != "schedule" \]; then[^\n]*build=true/.test(decJ)
      && /needs: decide/.test(bJ) && /if: needs\.decide\.outputs\.build == 'true'/.test(bJ))
    check('android: both bundles are built with the run\'s version codes', /:app:bundleRelease -PciVersionCode="\$PHONE_CODE"/.test(bJ) && /:wear:bundleRelease -PciVersionCode="\$WATCH_CODE"/.test(bJ) && /version-codes "\$GITHUB_RUN_NUMBER"/.test(bJ))
    check('android: the upload key is written to the runner temp folder, and removed afterwards', /base64 -d > "\$RUNNER_TEMP\/upload\.jks"/.test(bJ) && /if: always\(\)\s+run: rm -f "\$RUNNER_TEMP\/upload\.jks" android\/keystore\.properties/.test(bJ))
    check('android: the build proves each bundle is signed, and the upload is a separate later job', /jarsigner -verify/.test(bJ) && !/upload-google-play/.test(bJ) && /needs: build/.test(upJ))
    check('android: the upload job, with both Play uploads, is skipped on a dry run', /if: github\.event_name == 'schedule' \|\| inputs\.dry_run == false/.test(upJ) && (upJ.match(/r0adkll\/upload-google-play/g) ?? []).length === 2)
    check('android: the phone goes to the closed test track and the watch to its Wear OS track', /PLAY_TRACK: \$\{\{ vars\.PLAY_TRACK \|\| 'alpha' \}\}/.test(anW) && /PLAY_WEAR_TRACK: \$\{\{ vars\.PLAY_WEAR_TRACK \|\| 'wear:alpha' \}\}/.test(anW))
    check('android: the build points at PRODUCTION, as his own phone build does', /VITE_SUPABASE_URL="\$\(node scripts\/ci\/deploy-plan\.mjs production-url\)"/.test(bJ)
      && spawnSync(process.execPath, ['scripts/ci/deploy-plan.mjs', 'production-url'], { encoding: 'utf8' }).stdout.trim() === `https://${PROD_REF}.supabase.co`)
    check('no workflow names either project by ref: scripts/db-target.mjs stays the one place (test:deploy-path)', [beW, anW].every((y) => !y.includes(PROD_REF) && !y.includes(TEST_REF)))
    const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n')
    check('no keystore, keystore.properties or google-services.json is in the repository', !tracked.some((p) => /\.(jks|keystore)$|keystore\.properties$|google-services\.json$/.test(p)))
    check('android/.gitignore still keeps them out', ['*.jks', '*.keystore', 'keystore.properties', 'app/google-services.json'].every((l) => read('android/.gitignore').split('\n').includes(l)))
    check('every workflow can only read the repository', [beW, anW].every((y) => /permissions:\s*\n\s+contents: read/.test(y) && !/contents: write/.test(y)))
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exitCode = 1 } else console.log('The automatic deploys hold.')
