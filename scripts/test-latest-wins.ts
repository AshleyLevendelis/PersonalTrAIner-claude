// ---------------------------------------------------------------------------
// THE LATEST DUE-DATE REBUILD WINS IN THE DATABASE TOO (the lead's #15, 12 Dec 2026; rebuild-guards.ts makeLatestWins).
// U1 discarded an earlier result before it wrote; two writes could still interleave. Now writes run in turn and each
// asks "still the latest?" immediately before it starts.
//   1. A's write is under way when B begins: B waits for A, then writes; the store ends on B
//   2. B begins before A's turn: A never writes
//   3. a write that throws does not block the next
//   4. wiring: App's automatic rebuild writes through it, with the check inside the turn, before the save
// One exit, at the bottom.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { makeLatestWins, REBUILD_SUPERSEDED } from '../src/lib/rebuild-guards'

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms))

async function main() {
  console.log('\n1. A is saving when B begins')
  {
    const lw = makeLatestWins()
    const log: string[] = []
    let store = 'start'
    // A slow two-step save (delete then insert), the shape that could interleave.
    const save = (who: string, ms: number) => async () => { log.push(`${who}:begin`); await tick(ms); store = `${who}-half`; await tick(ms); store = who; log.push(`${who}:end`); return who }
    const a = lw.begin()
    const pa = lw.write(a, save('A', 20))
    await tick(5)
    const b = lw.begin()
    const pb = lw.write(b, save('B', 5))
    const [ra, rb] = await Promise.all([pa, pb])
    check('A finished its save (it began while it was the latest)', ra === 'A')
    check('B wrote after A ended, never alongside it', log.join(',') === 'A:begin,A:end,B:begin,B:end', log)
    check('the store ends on B', store === 'B' && rb === 'B', store)
  }

  console.log('\n2. B begins before A\'s turn')
  {
    const lw = makeLatestWins()
    const log: string[] = []
    const blocker = lw.begin()
    const pz = lw.write(blocker, async () => { await tick(15); log.push('Z'); return 'Z' })
    await tick(1)
    const a = lw.begin()
    const pa = lw.write(a, async () => { log.push('A'); return 'A' })
    const b = lw.begin()
    const pb = lw.write(b, async () => { log.push('B'); return 'B' })
    const [rz, ra, rb] = await Promise.all([pz, pa, pb])
    check('a write already under way finishes', rz === 'Z')
    check('A is superseded and never writes', ra === REBUILD_SUPERSEDED && !log.includes('A'), log)
    check('B writes', rb === 'B' && log[log.length - 1] === 'B', log)
  }

  console.log('\n3. A write that throws does not block the next')
  {
    const lw = makeLatestWins()
    const a = lw.begin()
    const pa = lw.write(a, async () => { await tick(5); throw new Error('network') })
    await tick(1)
    const b = lw.begin()
    const pb = lw.write(b, async () => 'B')
    let threw = false
    try { await pa } catch { threw = true }
    check('the failed write reports its failure', threw)
    check('the next write still runs', (await pb.catch(() => 'threw')) === 'B')
  }

  console.log('\n4. App wiring')
  const app = strip(readFileSync('src/App.tsx', 'utf8'))
  const fn = app.slice(app.indexOf('const rebuildPlanFrom = async'), app.indexOf('const lastRebuilt = useRef'))
  check('the automatic rebuild\'s save goes through the in-turn writer', /return run\.isCurrent \? autoRebuildWrites\.current\.write\(run\.isCurrent, write\) : write\(\)/.test(fn))
  const w = fn.slice(fn.indexOf('const write = async'), fn.indexOf('return run.isCurrent ?'))
  check('...and the plan is set and saved only inside the turn', /drawPlan\(p\.id!, rebuilt\)/.test(w) && !/drawPlan\(|setMesocycle\(/.test(fn.replace(w, '')) && /await saveMesocycle\(/.test(w) && !/saveMesocycle\(/.test(fn.replace(w, '')))
  check('each automatic rebuild begins a new request', /const isCurrent = autoRebuildWrites\.current\.begin\(\)/.test(app))

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}

main().catch(e => { console.error(e); process.exit(1) })
