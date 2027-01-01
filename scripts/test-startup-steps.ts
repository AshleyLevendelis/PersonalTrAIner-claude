// ---------------------------------------------------------------------------
// ONE START-UP CHECK THAT FAILS NEVER SKIPS THE REST (the lead's #11, 12 Dec 2026; startup-step.ts). App's load runs
// its plan checks in a chain with one catch at the end, so a check that threw skipped every check after it.
//   1. startupStep: a value passes through; a throw or a rejection becomes the step's "nothing", logged by name
//   2. a chain built like App's runs every later step when an early one throws
//   3. App: every check in the chain runs inside its own startupStep
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { noLongerThan, startupStep } from '../src/lib/startup-step'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

async function main() {
  console.log('\n1. startupStep')
  const logged: string[] = []
  const err = console.error
  console.error = (...a: unknown[]) => { logged.push(String(a[0])) }
  const ok = await startupStep('a', async () => 7, 0)
  const threw = await startupStep('block review', () => { throw new Error('boom') }, 0).catch(() => 'threw')
  const rejected = await startupStep('stated ceilings', () => Promise.reject(new Error('read failed')), -1).catch(() => 'threw')
  console.error = err
  check('a value passes through', ok === 7)
  check('a throw becomes the step\'s "nothing"', threw === 0)
  check('a rejection becomes it too', rejected === -1)
  check('...each logged with the check\'s name', logged.some(l => l.includes('"block review"')) && logged.some(l => l.includes('"stated ceilings"')), logged)

  console.log('\n2. A chain built like App\'s')
  const ran2: string[] = []
  console.error = () => {}
  await startupStep('first', async () => { ran2.push('first'); return 1 }, 0)
    .then(() => startupStep('second', async () => { ran2.push('second'); throw new Error('REBUILD_READ_FAILED') }, null))
    .then(() => startupStep('third', async () => { ran2.push('third'); return 3 }, 0))
    .then(() => startupStep('fourth', async () => { ran2.push('fourth'); return 4 }, 0))
    .catch(() => undefined)
  console.error = err
  check('the steps after a failing one still run', ran2.join(',') === 'first,second,third,fourth', ran2)

  // A read that never answers (1 Jan 2027): what comes after the chain still gets its turn.
  const went: string[] = [], began = Date.now()
  await Promise.race([noLongerThan(startupStep('hung', () => new Promise(() => {}), 0).then(() => went.push('chain')), 50).then(() => went.push('after')), new Promise(r => setTimeout(r, 1000))])
  console.error = () => {}
  await noLongerThan(Promise.reject(new Error('boom')), 50).then(() => went.push('threw'))
  console.error = err
  check('a check that never answers, or a chain that throws, does not hold back what follows', went.join() === 'after,threw' && Date.now() - began < 2000, went)
  const quick = Date.now(); await noLongerThan(Promise.resolve(1), 5000)
  check('...and nothing waits when the chain is done', Date.now() - quick < 1000)

  console.log('\n3. App')
  const app = strip(readFileSync('src/App.tsx', 'utf8'))
  const chain = app.slice(app.indexOf("startupStep('adaptation sweep'"), app.indexOf('.catch(console.error)', app.indexOf("startupStep('adaptation sweep'")))
  check('the chain starts from the adaptation sweep, inside its own step', chain.length > 0 && /startupStep\('adaptation sweep', \(\) => adaptationSweep \?\? null, null\)/.test(chain))
  check('the safety fix waits for the chain no longer than that, and the first session back no longer for the fix',
    /void noLongerThan\(chain\)\.then\(\(\) => \{ if \(chainShown\(\)\) setStartupStage\(\{ id: restoredProfile\.id!, at: 'safety' \}\) \}\)/.test(app) && /void noLongerThan\(planUpdate\.applySafetyFix\(\)\)\.then\(/.test(app) && (app.match(/at: 'safety' \}\)/g) ?? []).length === 1)
  for (const name of ['checkForBlockReview', 'checkForConsistencyHold', 'reconcileToStatedCeilings', 'checkForLoadSuggestions', 'checkForWeightBasisOffer']) {
    const at = chain.indexOf(`${name}(`)
    const before = at < 0 ? '' : chain.slice(Math.max(0, at - 400), at)
    const step = before.lastIndexOf('startupStep(')
    check(`${name} runs inside its own startupStep`, at > 0 && step >= 0 && !/\.then\(/.test(before.slice(step).replace(/getActiveFacts\(restoredProfile\.id!\)\s*\.catch\(\(\) => \[\] as UserFactRow\[\]\)\s*\.then\(/, '')), name)
  }

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
