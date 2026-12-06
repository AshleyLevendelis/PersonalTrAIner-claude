// ---------------------------------------------------------------------------
// AI TESTERS: THE TWO CHEAP CHECKS OF THE COST-AND-DEPTH RUN LIST (docs/plans/coach-cost-depth-t1-runlist.md, 6 Dec 2026).
// Spends nothing without --yes.
//
//   --step deploy   His typo'd conditioning statement ("I want to fit some cardio in to improve my mauy thai cardio.")
//                   from Ashley's persona, to TEST's DEPLOYED coach and to this checkout's coach. Passes when the reply is
//                   the app's conditioning week as the phone sent it (context.conditioning_turn), word for word. When it
//                   is, the server made NO model call (it returns the turn before the model); when it is not, one call.
//   --step cache    Local coach (coach-server.ts, the model's own usageMetadata): three messages from ONE person, --gap
//                   seconds apart (default 60), then one from a DIFFERENT person --gap later. Prints each call's prompt,
//                   cached, output and thinking. Expect cached ~75-80k of ~84k on calls 2 and 3; on the other person,
//                   ~79k means the tool list sits before the per-person part, ~45k that only the rulebook is shared.
//   npx tsx scripts/ai-testers/cost-depth-checks.ts --step deploy --yes     (NODE_USE_ENV_PROXY=1 for TEST)
// ---------------------------------------------------------------------------
import fs from 'fs'
import { spawn } from 'child_process'

const args = process.argv.slice(2)
const arg = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined)
const step = arg('--step'), yes = args.includes('--yes'), gap = Number(arg('--gap') ?? 60), port = Number(arg('--port') ?? 8788)
const persona = (id: string) => JSON.parse(fs.readFileSync(`scripts/ai-testers/personas/${id}.json`, 'utf8')).context
const TEST_FN = 'https://vswuurrtbzbrgubddefv.supabase.co/functions/v1/chat-gemini'
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

// npx starts deno as a child: kill the whole group, or the server outlives the run (seen 6 Dec 2026)
const killTree = (p: ReturnType<typeof spawn>) => { try { process.kill(-p.pid!, 'SIGTERM') } catch { /* gone */ } }
async function startLocal() {
  const server = spawn('npx', ['-y', 'deno@2.9.6', 'run', '--allow-net', '--allow-env', '--allow-read', '--no-lock', '--quiet', 'scripts/ai-testers/coach-server.ts'],
    { env: { ...process.env, AI_COACH_PORT: String(port), AI_MAX_MODEL_CALLS: '20' }, stdio: ['ignore', 'inherit', 'inherit'], detached: true })
  const t0 = Date.now()
  while (Date.now() - t0 < 120000) { try { if ((await fetch(`http://127.0.0.1:${port}/__stats`)).ok) return server } catch { /* not up */ } await sleep(500) }
  killTree(server); throw new Error('coach-server did not start')
}
const post = async (url: string, headers: Record<string, string>, body: unknown) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
  return { status: r.status, j: await r.json().catch(() => ({})) as Record<string, any> }
}

if (step === 'deploy') {
  const ctx = persona('ashley'), message = 'I want to fit some cardio in to improve my mauy thai cardio.'
  console.log(`EXPECTED (the app's week, context.conditioning_turn):\n${ctx.conditioning_turn}\n`)
  if (!yes) { console.log('--yes to send it (TEST: at most one model call if the deploy is NOT live; local: none if right).'); process.exit(0) }
  let failed = 0
  const server = await startLocal()
  try {
    const targets = [['TEST deployed', TEST_FN, { apikey: 'proxy-injected', Authorization: 'Bearer proxy-injected' }], ['this checkout (local)', `http://127.0.0.1:${port}/`, {}]] as const
    // --local-only: this checkout alone, which spends nothing when it is right (the prep proof before TEST is asked)
    for (const [name, url, headers] of targets.filter(t => !args.includes('--local-only') || t[0].startsWith('this'))) {
      const before = name.startsWith('this') ? (await (await fetch(`http://127.0.0.1:${port}/__stats`)).json()).modelCalls : null
      const { status, j } = await post(url, headers, { message, history: [], context: ctx })
      const same = norm(String(j.reply ?? '')) === norm(ctx.conditioning_turn)
      const calls = before === null ? '(not visible)' : (await (await fetch(`http://127.0.0.1:${port}/__stats`)).json()).modelCalls - before
      console.log(`${same ? 'PASS' : 'FAIL'} ${name}: HTTP ${status}, model calls ${calls}, reply is the app's week: ${same}`)
      if (!same) { failed++; console.log(`  REPLY: ${String(j.reply ?? j.error ?? '').slice(0, 800)}`) }
    }
  } finally { killTree(server) }
  process.exit(failed ? 1 : 0)
}

if (step === 'cache') {
  const plan: [string, string][] = [
    ['ashley', 'what should I focus on in my next session?'],
    ['ashley', 'how much protein should I aim for at dinner?'],
    ['ashley', 'any tips to make my squats feel better?'],
    ['pregnant-intermediate', 'is it ok to keep doing planks this week?'],
  ]
  console.log(`${plan.length} messages, ${gap}s apart, local coach (this checkout, the real model).`)
  if (!yes) { for (const [p, m] of plan) console.log(`  ${p}: ${m}`); console.log('--yes to send (about 4-8 model calls).'); process.exit(0) }
  const server = await startLocal()
  try {
    for (let i = 0; i < plan.length; i++) {
      if (i) await sleep(gap * 1000)
      const [p, m] = plan[i]
      const from = (await (await fetch(`http://127.0.0.1:${port}/__stats`)).json()).modelCalls
      const { status, j } = await post(`http://127.0.0.1:${port}/`, {}, { message: m, history: [], context: persona(p) })
      const calls = await (await fetch(`http://127.0.0.1:${port}/__calls?from=${from}`)).json() as Record<string, number | boolean | null>[]
      console.log(`\n#${i + 1} ${p}: "${m}" -> HTTP ${status}${j.error ? ` ${j.error}` : ''}`)
      for (const c of calls) console.log(`  ${c.tools ? 'MAIN ' : 'short'} prompt=${c.prompt} cached=${c.cached} output=${c.output} thinking=${c.thinking}${c.thinkingBudget ? ` budget=${c.thinkingBudget}` : ''} status=${c.status}`)
      if (calls.some(c => c.status === 402 || c.status === 429)) { console.log('402/429: stopping'); break }
    }
  } finally { killTree(server) }
  process.exit(0)
}
console.error('--step deploy|cache'); process.exit(1)
