// ---------------------------------------------------------------------------
// The CI path for deploying edge functions (11 Dec 2026, his "can you automate the deploys too").
//
// scripts/deploy-functions.mjs stays the ONLY way to deploy from a laptop, with its typed 'yes-production'. That
// phrase cannot be typed by a runner, so CI gets its own door, and the protection moves to where an unattended run
// can carry it: it runs only from .github/workflows/deploy-functions.yml on a push to main (or a manual run), with a
// GitHub secret, aimed by --project-ref on every call, and it names each function and the project before and after.
//
//   node scripts/ci/deploy-functions-ci.mjs <test|production> '<json list>' [--dry-run]
//
// The workflow names the project by word; the ref comes from scripts/db-target.mjs, the one file allowed to hold it.
//
// It needs the Supabase CLI on PATH (the workflow installs it) and SUPABASE_ACCESS_TOKEN in the environment. It never
// reads or prints the token.
// ---------------------------------------------------------------------------

import { spawnSync } from 'child_process'
import { PROD_REF, TEST_REF, nameOf } from '../db-target.mjs'
import { listFunctions, NO_JWT_FUNCTIONS } from './deploy-plan.mjs'

const [target, listJson = '[]', ...flags] = process.argv.slice(2)
const ref = target === 'production' ? PROD_REF : target === 'test' ? TEST_REF : null
const dryRun = flags.includes('--dry-run')

if (!ref) {
  console.error(`Refusing: "${target}" is neither "test" (TEST, ${TEST_REF}) nor "production" (PRODUCTION, ${PROD_REF}). Nothing deployed.`)
  process.exit(1)
}

let requested
try { requested = JSON.parse(listJson) } catch { requested = null }
if (!Array.isArray(requested)) {
  console.error(`Refusing: the function list is not a JSON list (${listJson}). Nothing deployed.`)
  process.exit(1)
}

const available = listFunctions()
const unknown = requested.filter((f) => !available.includes(f))
if (unknown.length) {
  console.error(`Refusing: no such edge function: ${unknown.join(', ')}. Available: ${available.join(', ')}. Nothing deployed.`)
  process.exit(1)
}

// A stale generated copy of shared code is refused here exactly as the local deploy refuses it.
{
  const { sharedSyncStates } = await import('../sync-shared-code.mjs')
  const stale = sharedSyncStates().filter((s) => !s.fresh || s.problems.length > 0)
  if (stale.length) {
    for (const s of stale) console.error(`${s.copy} is stale or cannot run on Deno.`)
    console.error('Run `npm run sync:shared` and commit. Nothing deployed.')
    process.exit(1)
  }
}

const label = nameOf(ref)
if (requested.length === 0) {
  console.log(`No edge function changed. Nothing to deploy to ${label} (${ref}).`)
  process.exit(0)
}

console.log(`${dryRun ? 'DRY RUN: would deploy' : 'Deploying'} to ${label} (${ref}):`)
for (const f of requested) console.log(`  - ${f}${NO_JWT_FUNCTIONS.has(f) ? ' (no JWT check: called by the database)' : ''}`)

if (dryRun) {
  console.log('\nDry run: nothing deployed.')
  process.exit(0)
}

if (!process.env.SUPABASE_ACCESS_TOKEN) {
  console.error('\nSUPABASE_ACCESS_TOKEN is not set (the GitHub secret is missing). Nothing deployed.')
  process.exit(1)
}

const done = []
for (const f of requested) {
  console.log(`\n== ${f} -> ${label} (${ref}) ==`)
  const args = ['functions', 'deploy', f, '--project-ref', ref, ...(NO_JWT_FUNCTIONS.has(f) ? ['--no-verify-jwt'] : [])]
  const r = spawnSync('supabase', args, { stdio: 'inherit' })
  if ((r.status ?? 1) !== 0) {
    console.error(`\nDEPLOY FAILED: ${f} to ${label} (${ref}).`)
    console.error(`Deployed before it: ${done.length ? done.join(', ') : 'none'}. Not attempted: ${requested.slice(requested.indexOf(f) + 1).join(', ') || 'none'}.`)
    process.exit(r.status ?? 1)
  }
  done.push(f)
}

console.log(`\n== Deployed to ${label} (${ref}): ${done.join(', ')} ==`)
