// ---------------------------------------------------------------------------
// The CI path for applying migrations to ONE project (11 Dec 2026). scripts/db-push-both.mjs stays the laptop route
// with its typed phrase; this is called by .github/workflows/deploy-migrations.yml, once for TEST, and for PRODUCTION
// only inside the job that waits on the "production" environment, which only Ashley can approve.
//
//   node scripts/ci/push-migrations-ci.mjs <test|production> [--dry-run]
//
// Named by word; the ref comes from scripts/db-target.mjs, the one file allowed to hold it.
//
// Needs the Supabase CLI on PATH, SUPABASE_ACCESS_TOKEN, and SUPABASE_DB_PASSWORD (that project's database password)
// in the environment. Never reads or prints either.
// ---------------------------------------------------------------------------

import { spawnSync } from 'child_process'
import { rmSync } from 'fs'
import { PROD_REF, TEST_REF, nameOf } from '../db-target.mjs'

const [target, ...flags] = process.argv.slice(2)
const ref = target === 'production' ? PROD_REF : target === 'test' ? TEST_REF : null
const dryRun = flags.includes('--dry-run')

if (!ref) {
  console.error(`Refusing: "${target}" is neither "test" (TEST, ${TEST_REF}) nor "production" (PRODUCTION, ${PROD_REF}). Nothing applied.`)
  process.exit(1)
}
for (const name of ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_DB_PASSWORD']) {
  if (!process.env[name]) {
    console.error(`${name} is not set (a GitHub secret is missing). Nothing applied to ${nameOf(ref)}.`)
    process.exit(1)
  }
}

const label = nameOf(ref)
const run = (args) => (spawnSync('supabase', args, { stdio: 'inherit' }).status ?? 1)

rmSync('supabase/.temp', { recursive: true, force: true })
console.log(`== Linking ${label} (${ref}) ==`)
if (run(['link', '--project-ref', ref]) !== 0) {
  console.error(`Could not link ${label} (${ref}). Nothing applied. (A free project pauses after a quiet week: restore it in the Supabase dashboard.)`)
  process.exit(1)
}

// --include-all for the same reason as db-push-both.mjs: two branches merged in either order can leave a migration
// dated before the newest one applied.
console.log(`== ${dryRun ? 'DRY RUN: migrations that WOULD be applied to' : 'Applying migrations to'} ${label} (${ref}) ==`)
const status = run(['db', 'push', '--linked', '--include-all', ...(dryRun ? ['--dry-run'] : ['--yes'])])
if (status !== 0) {
  console.error(`\nMIGRATIONS FAILED on ${label} (${ref}).`)
  process.exit(status)
}
console.log(`== ${label} (${ref}) ${dryRun ? 'dry run done, nothing applied' : 'is up to date'} ==`)
