// ---------------------------------------------------------------------------
// Deploy edge functions to ONE named project, in one command.
//
// WHY THIS EXISTS. Deploying used to be two steps: link the CLI, then run
// `npx supabase functions deploy`. That shape has a failure mode with no
// warning attached -- if step one fails, step two still runs, against
// whatever project was linked before. It happened twice with the onboarding
// voice: the first time because the docs said the ambient link was
// PRODUCTION when it is TEST, the second because `db:link-prod` could not
// run on Windows at all. Both times the deploy printed a confident success
// line naming the WRONG project, and both times it read as a success.
//
// Here the link and the deploy are the same command, so the deploy cannot
// outlive a failed link, and the CLI always comes back to TEST afterwards.
//
//   npm run deploy:functions:test                    all functions -> TEST
//   npm run deploy:functions:prod                    all functions -> PRODUCTION
//   npm run deploy:functions:prod -- onboarding-chat  just one -> PRODUCTION
// ---------------------------------------------------------------------------

import { readdirSync } from 'fs'
import { PROD_REF, TEST_REF, nameOf, link, supabase, relinkTestOnExit, confirmProduction } from './db-target.mjs'
import { NO_JWT_FUNCTIONS } from './ci/deploy-plan.mjs'

const target = process.argv[2] === 'prod' ? PROD_REF : TEST_REF
const label = nameOf(target)

// `--` survives npm's argument forwarding on some shells; drop it.
const requested = process.argv.slice(3).filter((a) => a && a !== '--')

const available = readdirSync('supabase/functions', { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
  .map((d) => d.name)
  .sort()

const unknown = requested.filter((f) => !available.includes(f))
if (unknown.length) {
  console.error(`No such edge function: ${unknown.join(', ')}`)
  console.error(`Available: ${available.join(', ')}`)
  process.exit(1)
}

const functions = requested.length ? requested : available

// THE COACH'S COPIES OF SHARED CODE ARE GENERATED from the app's files, and a
// stale one is exactly what logged two eggs as two grams of egg (9 Oct 2026).
// Refused here, before any confirmation is asked for, so a stale copy cannot
// ship.
{
  const { sharedSyncStates } = await import('./sync-shared-code.mjs')
  const stale = sharedSyncStates().filter((state) => !state.fresh || state.problems.length > 0)
  if (stale.length > 0) {
    for (const state of stale) console.error(`${state.copy} is stale or cannot run on Deno${state.problems.length ? ` (${state.problems.join('; ')})` : ''}.`)
    console.error('Run `npm run sync:shared`, commit, and deploy again. Nothing was deployed, nothing was linked.')
    process.exit(1)
  }
}

console.log(`About to deploy to ${label} (${target}):`)
for (const f of functions) console.log(`  - ${f}`)
console.log('')

if (target === PROD_REF) {
  console.log('This is the LIVE project. Users are on it right now.')
  if (!(await confirmProduction())) {
    console.log('Not confirmed -- nothing deployed, nothing linked.')
    process.exit(1)
  }
  console.log('')
}

// Registered only now, so a declined confirmation does not pointlessly
// relink; from here on every exit path returns the CLI to TEST.
relinkTestOnExit()

link(target)

// --project-ref names the target on the deploy call itself, so the deploy is
// aimed by argument rather than by ambient link state. The link above is what
// keeps a follow-up command consistent with what was just deployed; this flag
// is what makes the deploy itself impossible to misaim.
// CALLED BY THE DATABASE, NOT BY A SIGNED-IN APP. coach-reach-out is invoked
// hourly by pg_cron through pg_net, which carries no user's JWT, so the
// gateway's JWT check would refuse every run. It checks its own shared secret
// (REACH_OUT_SECRET) instead, and its only other door is the public push key.
// One list for this script and the CI deploy (scripts/ci/deploy-plan.mjs), so the two cannot disagree.
const NO_JWT = NO_JWT_FUNCTIONS

for (const f of functions) {
  const status = supabase(['functions', 'deploy', f, '--project-ref', target, ...(NO_JWT.has(f) ? ['--no-verify-jwt'] : [])])
  if (status !== 0) {
    console.error(`\nDeploy of ${f} to ${label} FAILED. Later functions in the list were not attempted.`)
    process.exit(status)
  }
}

console.log('')
console.log(`== Deployed to ${label} (${target}) ==`)
console.log(`Check the Supabase line above: it must say "on project ${target}".`)
console.log('CLI relinked to TEST.')
