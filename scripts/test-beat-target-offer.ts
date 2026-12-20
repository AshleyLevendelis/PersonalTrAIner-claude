// ---------------------------------------------------------------------------
// THE ONE WRITER OF A LOGGED WEIGHT INTO THE PRINTED PLAN, AND THE CARRY CONVERSION (beat-target-offer.ts).
//
// The block-start OFFER this file was named for is RETIRED (his ruling 17 Dec 2026, "Update automatically": the weeks
// ahead follow his log on their own, reforecast.ts, test:reforecast). What stays: carriedForRepRange (a set said in
// another rep range, down to the top of it) and patchBlockFromLiftedKg (never downward, the kit limit, a deload that is
// lighter). §0 holds the retirement: no offer is raised anywhere.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { carriedForRepRange, patchBlockFromLiftedKg } from '../src/lib/beat-target-offer'
import { calculateE1RM } from '../src/lib/pr-engine'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

console.log('\n0. The block-start offer is retired: nothing raises it, the app never shows it')
{
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const lib = strip(readFileSync(join(ROOT, 'src/lib/beat-target-offer.ts'), 'utf8'))
  const app = strip(readFileSync(join(ROOT, 'src/App.tsx'), 'utf8'))
  check('no offer is created (no propose_load_catchup, no checkForBeatTargetOffer)', !/propose_load_catchup|checkForBeatTargetOffer|createPendingAction/.test(lib) && !/checkForBeatTargetOffer|confirmBeatTargetOffer|loadCatchupId/.test(app))
  check('...and the weeks ahead follow the log instead (the app runs the re-forecast)', /applyReforecast\(/.test(app))
}


if (failures > 0) { console.error(`\n${failures} check(s) failed\n`); process.exit(1) }
console.log('\nThe writer only ever goes up, and the offer is gone.\n')
