/**
 * THE SETUP COACH ANSWERS INSIDE THE PHONE'S 45 SECONDS, AND SAYS WHICH LEG WAS SLOW (29 Nov 2026, the lead's ask).
 *
 * The setup coach twice took over 45 s on the test database and the phone showed its standard fallback. Traced: up to
 * four model calls in a row with no limit of their own, and two usage counts one after the other before any of them.
 * This gate holds: each call's own limit, the turn's budget, a call never started without room, the two counts run at
 * once with a limit of their own, the worst case adds up to less than the phone's wait, every model call in
 * onboarding-chat goes through the clock, and a slow turn is logged with every leg.
 *
 * What this CANNOT prove: how fast the real model is. The function's own log line says that, after the deploy.
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` -- ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

;(globalThis as unknown as { Deno: unknown }).Deno = { env: { get: (k: string) => ({ SUPABASE_URL: 'http://db.test', SUPABASE_SERVICE_ROLE_KEY: 'k' } as Record<string, string>)[k] } }
const td = await import('../supabase/functions/_shared/turn-deadline.ts')
const cap = await import('../supabase/functions/_shared/spend-cap.ts')

/** A fetch that never answers until its signal gives up, as a stalled model call does. */
const stalled: typeof fetch = (_u, init) => new Promise((_r, reject) => {
  init?.signal?.addEventListener('abort', () => reject(init!.signal!.reason ?? new DOMException('aborted', 'AbortError')), { once: true })
})

// AbortSignal.timeout's timer does not hold Node open, so a run waiting only on it would end mid-check.
const keepAlive = setInterval(() => {}, 1000)

console.log('\n1. Each call has its own limit, inside the turn\'s budget')
{
  const clock = td.startTurnClock({ fn: 't', budgetMs: 600, perCallMs: 200, minCallMs: 50, fetchImpl: stalled, log: () => {}, warn: () => {} })
  const t0 = Date.now()
  let err = ''
  try { await clock.call('leg 0', 'http://x', {}) } catch (e) { err = e instanceof Error ? e.name : String(e) }
  const took = Date.now() - t0
  check('a stalled call gives up at its own limit (200 ms), not the turn\'s', took >= 180 && took < 400, took)
  check('...as a timeout', err === 'TimeoutError' || err === 'AbortError', err)
  // Two more stalled legs: the second has only what is left of the 600 ms.
  try { await clock.call('leg 1', 'http://x', {}) } catch { /* expected */ }
  const t1 = Date.now()
  try { await clock.call('leg 2', 'http://x', {}) } catch { /* expected */ }
  const took2 = Date.now() - t1
  check('a later call gets only what is left of the turn', took2 < 230 && clock.elapsed() <= 700, { took2, elapsed: clock.elapsed() })
  let fetched = 0
  const spent = td.startTurnClock({ fn: 't', budgetMs: 100, perCallMs: 200, minCallMs: 80, fetchImpl: (async () => { fetched++; return new Response('{}') }) as typeof fetch, now: (() => { let n = 0; return () => (n += 30) })(), log: () => {}, warn: () => {} })
  let skipped = ''
  try { await spent.call('leg 3', 'http://x', {}) } catch (e) { skipped = e instanceof Error ? e.name : '' }
  check('a call is never started with too little of the turn left', skipped === 'TurnBudgetSpent' && fetched === 0, { skipped, fetched })
  const legs = clock.legs()
  check('every leg is kept with its label and outcome', legs.length === 3 && legs[0].label === 'leg 0' && /timed out/.test(legs[0].outcome), legs)
  check('the summary names each leg and its time', /leg 0 \d+ ms \(timed out/.test(clock.summary()) && /leg 2/.test(clock.summary()), clock.summary())
}

console.log('\n2. A slow turn is logged as a warning, with every leg')
{
  const logged: string[] = []
  const warned: string[] = []
  let n = 0
  const now = () => n
  const fast = td.startTurnClock({ fn: 'onboarding-chat', now, fetchImpl: (async () => { n += 2000; return new Response('{}') }) as typeof fetch, log: l => logged.push(l), warn: l => warned.push(l) })
  await fast.call('leg 0 (tools)', 'http://x', {})
  fast.report()
  check('a quick turn is one plain line', logged.length === 1 && warned.length === 0 && /leg 0 \(tools\) 2000 ms \(HTTP 200\)/.test(logged[0]), { logged, warned })
  n = 0
  const slow = td.startTurnClock({ fn: 'onboarding-chat', now, fetchImpl: (async () => { n += 9000; return new Response('{}') }) as typeof fetch, log: l => logged.push(l), warn: l => warned.push(l) })
  await slow.call('leg 0 (tools)', 'http://x', {})
  await slow.call('leg 1 (tools)', 'http://x', {})
  slow.report()
  check('a turn of 15 s or more is a warning naming every leg', warned.length === 1 && /^SLOW onboarding-chat turn 18000 ms: leg 0 \(tools\) 9000 ms \(HTTP 200\), leg 1 \(tools\) 9000 ms/.test(warned[0]), warned)
}

console.log('\n3. The worst case adds up to less than the phone\'s wait')
{
  // Every leg stalls to its limit: the turn ends on its budget, the legs past it are not started.
  let n = 0
  const stallFake: typeof fetch = async (_u, init) => {
    const limitMs = (init?.signal as AbortSignal & { _ms?: number }) ? td.PER_CALL_MS : 0
    n += Math.min(limitMs, td.TURN_BUDGET_MS - n)
    throw new DOMException('timed out', 'TimeoutError')
  }
  const clock = td.startTurnClock({ fn: 't', now: () => n, fetchImpl: stallFake, log: () => {}, warn: () => {} })
  for (const leg of ['leg 0', 'leg 1', 'leg 2', 'leg 3']) { try { await clock.call(leg, 'http://x', {}) } catch { /* expected */ } }
  const legs = clock.legs()
  check('four stalled legs: two run to their limit, the rest are not started', legs.filter(l => /timed out/.test(l.outcome)).length === 2 && legs.filter(l => /skipped/.test(l.outcome)).length === 2, legs)
  check('...and the turn ends on its budget', clock.elapsed() <= td.TURN_BUDGET_MS, clock.elapsed())
  const client = readFileSync(join(ROOT, 'src/components/onboarding/ConversationalOnboarding.tsx'), 'utf8')
  const phoneMs = Number(/const ONBOARDING_TURN_TIMEOUT_MS = (\d+)/.exec(client)?.[1] ?? 'NaN')
  const worst = td.TURN_BUDGET_MS + cap.USAGE_COUNT_TIMEOUT_MS
  check(`the server's worst case (${worst} ms) leaves at least 5 s of the phone's ${phoneMs} ms`, Number.isFinite(phoneMs) && worst + 5000 <= phoneMs, { worst, phoneMs })
  check('the phone\'s wait is the constant the code uses', /setTimeout\(\(\) => \{ timedOut = true; controller\.abort\(\) \}, ONBOARDING_TURN_TIMEOUT_MS\)/.test(client))
}

console.log('\n4. The caller is counted first, the service only for a request not refused, inside one shared limit (round 6, SHOULD 7)')
{
  const realFetch = globalThis.fetch
  const realWarn = console.warn
  const warned: string[] = []
  console.warn = (...a: unknown[]) => { warned.push(a.map(String).join(' ')) }
  const asked: string[] = []
  const signals: (AbortSignal | undefined)[] = []
  let callerValue = 1
  globalThis.fetch = (async (_u: unknown, init?: RequestInit) => {
    const scope = JSON.parse(String(init?.body ?? '{}')).p_scope as string
    asked.push(scope === 'global' ? 'global' : 'caller'); signals.push(init?.signal ?? undefined)
    return new Response(String(scope === 'global' ? 1 : callerValue), { status: 200 })
  }) as typeof fetch
  const req = () => new Request('http://fn.test', { method: 'POST', headers: { 'content-length': '10', 'x-forwarded-for': '203.0.113.9' } })
  const config = { functionName: 'onboarding-chat', maxBodyBytes: 1000, burstWindowMs: 1000, burstMax: 100, dailyPerCaller: 100, dailyGlobal: 100 }
  const r = await cap.checkSpendCap(req(), config as never, {})
  check('under both limits: the caller is counted, then the service', asked.join(',') === 'caller,global', asked)
  check('...both under ONE time limit, so asking in turn adds nothing to the worst case', signals.length === 2 && signals[0] instanceof AbortSignal && signals[0] === signals[1], signals.map(s => typeof s))
  check('...and the turn goes on', r.response === null)
  asked.length = 0; callerValue = 101
  const refused = await cap.checkSpendCap(req(), config as never, {})
  check('a caller over their own limit is refused (429)', refused.response?.status === 429, refused.response?.status)
  check('...and is never counted against the service', asked.join(',') === 'caller', asked)
  check('nothing warned while the store answered', warned.length === 0, warned)
  globalThis.fetch = (async () => new Response('nope', { status: 404 })) as typeof fetch
  await cap.checkSpendCap(req(), config as never, {})
  check('a store that answers with an error is logged, naming the count and the status, never the caller', warned.some(w => /onboarding-chat caller count not read \(HTTP 404\); request allowed/.test(w)) && !warned.some(w => /203\.0\.113\.9/.test(w)), warned)
  warned.length = 0
  globalThis.fetch = stalled
  const t1 = Date.now()
  // A hard stop of the gate's own, so a store with no limit FAILS this check rather than hanging the run.
  const open = await Promise.race([
    cap.checkSpendCap(req(), config as never, {}),
    new Promise<{ response: 'hung' }>(r => setTimeout(() => r({ response: 'hung' }), cap.USAGE_COUNT_TIMEOUT_MS + 3000)),
  ])
  const took1 = Date.now() - t1
  check(`a store that never answers fails open at the shared limit (${cap.USAGE_COUNT_TIMEOUT_MS} ms), both counts included`, open.response === null && took1 >= cap.USAGE_COUNT_TIMEOUT_MS - 100 && took1 < cap.USAGE_COUNT_TIMEOUT_MS + 1000, took1)
  check('...and the time-out is logged, never silent', warned.some(w => /caller count not read \(timed out at \d+ ms\); request allowed/.test(w)), warned)
  console.warn = realWarn
  globalThis.fetch = realFetch
}

console.log('\n5. Every model call in the setup coach goes through the clock')
{
  const src = stripComments(readFileSync(join(ROOT, 'supabase/functions/onboarding-chat/index.ts'), 'utf8'))
  check('the model is reached only through clock.call', /clock\.call\(\s*label,\s*`https:\/\/generativelanguage/.test(src) && !/await fetch\(\s*`https:\/\/generativelanguage/.test(src))
  check('the spend cap is timed on the same clock', /clock\.time\("spend cap", \(\) => checkSpendCap\(/.test(src))
  const leg0 = src.slice(src.indexOf('callGemini("leg 0 (tools)"'), src.indexOf('if (!response.ok)'))
  check('a first leg that runs out of time is a 504 marked "timeout" (round 6, SHOULD 6)', /name === "TimeoutError" \|\| name === "AbortError" \|\| name === "TurnBudgetSpent"\)[\s\S]{0,300}error_type: "timeout"[\s\S]{0,200}status: 504/.test(leg0), leg0.slice(0, 200))
  check('...and any other thrown error is a plain upstream failure, never marked a timeout', /return upstreamFailure\(502,/.test(leg0) && (leg0.match(/error_type: "timeout"/g) ?? []).length === 1)
  const returns = (src.match(/return new Response\(JSON\.stringify\(\{ reply, actions: normalizedActions \}\)/g) ?? []).length
  check('the turn is reported before its answer goes back', returns === 1 && /clock\.report\(\);\s*return new Response\(JSON\.stringify\(\{ reply, actions: normalizedActions \}\)/.test(src))
  check('...and before an error goes back', /console\.error\("onboarding-chat error:", err\);\s*clock\.report\(\);/.test(src))
  check('every leg the resolver makes has its own label', /callGemini\(`leg \$\{\+\+legNo\} \(\$\{withTools \? "tools" : "text"\}\)`/.test(src))
}

clearInterval(keepAlive)
console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
console.log('All turn-deadline checks passed.')
