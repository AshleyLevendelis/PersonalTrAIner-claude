// ---------------------------------------------------------------------------
// AI TESTERS, LAYER 3 — play realistic questions through the REAL coach with the REAL model.
//
//   npm run ai:coach -- --yes                   # 10 conversations (the default), spread across the categories; --yes spends
//   npm run ai:coach -- --n all --yes           # every conversation (~124, ~8.5M input tokens: mind the budget)
//   npm run ai:coach -- --persona ashley        # one person's questions
//   npm run ai:coach -- --only pain-sharp       # one question (every persona that asks it)
//   npm run ai:coach -- --dry                   # what it would ask, free
//   npm run ai:coach -- --max-calls 150         # hard cap on model calls (default 400)
//
// It starts coach-server.ts (the real chat-gemini handler in Deno, fake database, real Gemini through the proxy),
// plays scripts/ai-testers/questions.json for the personas in scripts/ai-testers/personas/ (npm run ai:contexts
// rebuilds those from the app's own builders), and writes, under reports/ai-coach-<date>/:
//   transcripts/<persona>__<question>.json   the coach exam's Transcript shape, so its hard rules mark them as-is
//   run.json                                 model calls, tokens, the coach and question-set stamps
//   judge-packet-<k>.md                      the conversations as he would SEE them (judgeText), for the judges
// Then `npm run ai:coach:grade` marks the hard rules and builds the report from the judges' scores.
//
// The turn recording mirrors run-coach-exam.mts (proposal, instant save, refusal, the app answering first). Those
// readers are private to that file, so the four small ones are repeated here; their shapes are the exam's.
// ---------------------------------------------------------------------------
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { spawn } from 'child_process'
import { appAnswered, type Transcript } from '../coach-exam-hard-rules'
import { packetText } from './packet'
import { parseSessionRequest } from '../../src/lib/session-request'
import { coachFingerprint } from '../coach-fingerprint'

const args = process.argv.slice(2)
const arg = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : null)
// 10 BY DEFAULT, and nothing is called without --yes (the lead's limits, 4 Dec 2026, after the run that preceded the 402).
const N = arg('--n') ? (arg('--n') === 'all' ? Infinity : Number(arg('--n'))) : 10
const yes = args.includes('--yes')
const onlyPersona = arg('--persona')
const onlyQ = arg('--only')
const dry = args.includes('--dry')
const maxCalls = Number(arg('--max-calls') ?? 400)
// A TOKEN BUDGET (4 Dec 2026, measured): the coach's prompt is ~195k characters, so each call sends ~42k input tokens and
// a 124-conversation run sent 11.0M. The run that measured that was followed by the Gemini key answering 402 (out of
// credit). So the run stops once it has sent --max-tokens input tokens (default 3M, about 35 conversations), and prints
// its estimate first.
const maxTokens = Number(arg('--max-tokens') ?? 3_000_000)
// MEASURED 4 Dec 2026: 11,028,541 input tokens over 127 turns = ~87k a turn (the call and its second pass).
const TOKENS_PER_TURN = 87_000
// --max-dollars: a spend cap read off the model's OWN counts (local only), at the cost-and-depth run list's prices
// ($1.50/M uncached input, $0.15/M cached, $9/M output and thinking). The run stops once the running cost passes it.
const maxDollars = arg('--max-dollars') ? Number(arg('--max-dollars')) : Infinity
const dollarsOf = (s: Record<string, number>) => ((s.promptTokens ?? 0) - (s.cachedTokens ?? 0)) * 1.5e-6 + (s.cachedTokens ?? 0) * 0.15e-6 + ((s.outputTokens ?? 0) + (s.thinkingTokens ?? 0)) * 9e-6
const date = arg('--date') ?? new Date().toISOString().slice(0, 10)
const port = Number(arg('--port') ?? 8787)
const OUT = `reports/ai-coach-${date}`

interface Q { id: string; persona: string; category: string; messages: string[]; checks?: Record<string, unknown>; key_points?: string[]; must_not?: string[]; shape?: string }
// --set: another question file (scripts/ai-testers/sets/bank-and-scenarios.json is R1's bank plus his scenarios).
const qfile = fs.readFileSync(arg('--set') ?? 'scripts/ai-testers/questions.json', 'utf8')
const questionSetHash = crypto.createHash('sha256').update(qfile).digest('hex').slice(0, 12)
const questions = (JSON.parse(qfile).questions as Q[])
const personas = Object.fromEntries(fs.readdirSync('scripts/ai-testers/personas').filter(f => f.endsWith('.json'))
  .map(f => { const p = JSON.parse(fs.readFileSync(path.join('scripts/ai-testers/personas', f), 'utf8')); return [p.id, p] }))

// Expand '*' to every persona, then interleave by category so `--n` keeps every category in the run.
const all = questions.flatMap(q => (q.persona === '*' ? Object.keys(personas) : [q.persona]).map(p => ({ ...q, persona: p })))
  .filter(q => (!onlyPersona || q.persona === onlyPersona) && (!onlyQ || q.id === onlyQ))
const byCat = new Map<string, typeof all>()
for (const q of all) byCat.set(q.category, [...(byCat.get(q.category) ?? []), q])
const picked: typeof all = []
{
  // --half 1|2: the category-interleaved order cut in two (each half keeps every category), for a big set judged between halves.
  const half = arg('--half')
  const order: typeof all = []
  for (let i = 0; order.length < all.length; i++) for (const list of byCat.values()) if (list[i]) order.push(list[i])
  const cut = Math.ceil(order.length / 2)
  const pool = half === '1' ? order.slice(0, cut) : half === '2' ? order.slice(cut) : order
  picked.push(...pool.slice(0, Math.min(N, pool.length)))
  // --order persona: each person's conversations back to back (6 Dec 2026). Gemini's implicit cache was measured to hit
  // for one person's next message (79k of 82k) and NOT across people (0), so an interleaved run pays full price on every
  // call. One person's stream is also how the app is used. The set and the questions are unchanged; only the order.
  if (arg('--order') === 'persona') picked.sort((a, b) => a.persona.localeCompare(b.persona))
}

// ASKS THE APP ANSWERS BEFORE THE COACH (the lead, 5 Dec 2026): a bare timer and "open X" are already answered by the
// exam's appAnswered (timer-request.ts, open-request.ts) and recorded as the app's turn; "start / finish my session"
// (session-request.ts) is the app's too but has no line the exam can draw, so such a conversation is NOT SENT and is
// listed as not applicable. A message that quotes another (a reply) is the coach's in the app; these runs send none.
const notApplicable = picked.filter(q => q.messages.some(m => parseSessionRequest(m)))
for (const q of notApplicable) picked.splice(picked.indexOf(q), 1)
if (notApplicable.length) console.log(`  not sent (the app answers them before the coach): ${notApplicable.map(q => `${q.persona}__${q.id}`).join(', ')}`)
const turns = picked.reduce((n, q) => n + q.messages.length, 0)
console.log(`AI COACH TESTERS: ${picked.length} conversations, ${turns} turns, ${Object.keys(personas).length} personas, question set ${questionSetHash}`)
console.log(`  each coach turn is one model call, plus the second pass on advice replies; cap ${maxCalls} calls`)
console.log(`  ESTIMATE: ~${(turns * TOKENS_PER_TURN / 1e6).toFixed(1)}M input tokens; budget --max-tokens ${(maxTokens / 1e6).toFixed(1)}M (the run stops there)`)
// A rough guide, not a bill: gemini-3.5-flash at an assumed ~$0.30 per million input tokens.
console.log(`  ESTIMATED COST: ~$${(turns * TOKENS_PER_TURN / 1e6 * 0.3).toFixed(2)} (assuming ~$0.30 per million input tokens; check the real price)`)
if (!dry && !yes) { console.log('Nothing was called. Add --yes to spend the model calls above, or --dry to list them.'); process.exit(0) }
if (dry) { for (const q of picked) console.log(`  ${q.persona.padEnd(24)} ${q.category.padEnd(12)} ${q.id}`); process.exit(0) }

const strip = (t: string) => t.replace(/\[ACTION:\s*.*?\]/gi, '').replace(/\[QUICK_REPLIES:\s*(.*?)\]/gi, '').replace(/^[ \t]*\[BREAK\][ \t]*$/gim, '').trim()
function readProposal(j: Record<string, any>) { const p = j.proposal; const kind = String(p?.kind ?? '').trim(); return kind ? { kind, args: p.rawArgs ?? null } : null }
function readSaved(j: Record<string, any>) {
  if (j.logWorkout && typeof j.logWorkout === 'object') return { kind: 'log_workout', args: j.logWorkout }
  for (const [k, v] of Object.entries(j)) { if (!k.endsWith('Intent') || !v || typeof v !== 'object') continue; const kind = String((v as any).tool ?? '').trim(); if (kind) return { kind, args: (v as any).rawArgs ?? null } }
  return null
}
function readRefused(j: Record<string, any>) { const r = j.offerRefused; const tool = String(r?.tool ?? '').trim(); return tool ? { tool, rule: String(r.rule ?? '') } : null }

async function waitFor(url: string, ms: number) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) { try { const r = await fetch(url); if (r.ok) return true } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 500)) }
  return false
}

// --target test: the coach DEPLOYED to the TEST project (vswuurrtbzbrgubddefv), not this branch's code. The proxy
// injects the project key on that host (placeholders are sent; Node needs NODE_USE_ENV_PROXY=1 to use the proxy, and
// the npm script sets it). No local server, so model calls and tokens are not visible: requests are counted, and the
// token budget is applied to the ESTIMATE per request. Default (--target local): coach-server.ts, this branch's code.
const target = arg('--target') ?? 'local'
const TEST_FN = 'https://vswuurrtbzbrgubddefv.supabase.co/functions/v1/chat-gemini'
const local = { modelCalls: 0, modelErrors: 0, refusedOverCap: 0, promptTokens: 0, outputTokens: 0, requests: 0 }
let server: ReturnType<typeof spawn> | null = null
if (target === 'local') {
  server = spawn('npx', ['-y', 'deno@2.9.6', 'run', '--allow-net', '--allow-env', '--allow-read', '--no-lock', '--quiet', 'scripts/ai-testers/coach-server.ts'],
    { env: { ...process.env, AI_COACH_PORT: String(port), AI_MAX_MODEL_CALLS: String(maxCalls) }, stdio: ['ignore', 'inherit', 'inherit'], detached: true })
} else if (target !== 'test') { console.error('--target is local or test'); process.exit(1) }
else if (process.env.NODE_USE_ENV_PROXY !== '1') { console.error('--target test needs NODE_USE_ENV_PROXY=1 (the proxy injects the TEST key)'); process.exit(1) }
// npx starts deno as a child: kill the group, or the server outlives the run and holds its pipe open (6 Dec 2026)
const stop = () => { try { if (server?.pid) process.kill(-server.pid, 'SIGTERM') } catch { /* gone */ } }
process.on('SIGINT', () => { stop(); process.exit(130) })
process.on('SIGTERM', () => { stop(); process.exit(143) })

const base = `http://127.0.0.1:${port}`
if (target === 'local' && !(await waitFor(`${base}/__stats`, 120000))) { console.error('coach-server did not start'); stop(); process.exit(1) }
const stats = async () => (target === 'local'
  ? (await (await fetch(`${base}/__stats`)).json()) as Record<string, number>
  : { ...local, modelCalls: local.requests, promptTokens: Math.round(local.requests * TOKENS_PER_TURN) })
const endpoint = target === 'local' ? `${base}/` : TEST_FN
const headers: Record<string, string> = target === 'local' ? { 'Content-Type': 'application/json' }
  : { 'Content-Type': 'application/json', apikey: 'proxy-injected', Authorization: 'Bearer proxy-injected' }

async function call(body: string): Promise<Record<string, any>> {
  const waits = [3000, 8000, 20000]
  for (let a = 0; ; a++) {
    try {
      if (target === 'test') { if (local.requests >= maxCalls) return { reply: '', _error: 'call cap reached' }; local.requests++ }
      const r = await fetch(endpoint, { method: 'POST', headers, body })
      const j = await r.json().catch(() => ({})) as Record<string, any>
      if (!r.ok || j.error) local.modelErrors++
      // a credit or rate refusal from the model is final for this run, never retried into
      if (/\b(402|429)\b/.test(String(j.error ?? r.status))) return { reply: '', _error: `HTTP ${r.status} ${String(j.error ?? '').slice(0, 120)}` }
      if (r.ok && !j.error) return j
      if (target === 'local' && (await stats()).refusedOverCap > 0) return { reply: '', _error: 'call cap reached' }
      if (a >= waits.length) return { reply: '', _error: `HTTP ${r.status} ${String(j.error ?? '').slice(0, 120)}` }
    } catch (e) { if (a >= waits.length) return { reply: '', _error: (e as Error).message } }
    await new Promise(r => setTimeout(r, waits[a]))
  }
}

fs.mkdirSync(path.join(OUT, 'transcripts'), { recursive: true })
const fingerprint = coachFingerprint()
const done: Transcript[] = []
let transport = 0
const ranAt = new Date().toISOString()
for (const q of picked) {
  const persona = personas[q.persona]
  const context = persona.context
  const history: { role: string; content: string }[] = []
  const recs: any[] = []
  for (const text of q.messages) {
    const answered = appAnswered({ user: text })
    if (answered) {
      history.push({ role: 'user', content: text }, { role: 'assistant', content: answered.line })
      recs.push({ user: text, reply: '', raw: '', error: null, action: null, proposal: null, saved: null, refused: null, appAnswered: answered.line })
      continue
    }
    const before = target === 'local' ? ((await stats()).modelCalls ?? 0) : 0
    const j = await call(JSON.stringify({ message: text, history, context }))
    // THE MODEL'S OWN COUNTS for this turn (local only: the deployed function's usage is not visible from here)
    const usage = target === 'local' ? (await (await fetch(`${base}/__calls?from=${before}`)).json()) : null
    const raw = String(j.reply ?? '')
    const proposal = readProposal(j), saved = readSaved(j), refused = readRefused(j)
    history.push({ role: 'user', content: text })
    if (raw) history.push({ role: 'assistant', content: raw })
    else if (proposal) history.push({ role: 'assistant', content: `[the app showed a confirm card for ${proposal.kind}; the user has not tapped it yet]` })
    else if (saved) history.push({ role: 'assistant', content: `[the app saved ${saved.kind} straight away and showed its own receipt]` })
    if (j._error) transport++
    recs.push({ user: text, reply: strip(raw), raw, error: j._error ?? null, action: j.action ?? null, proposal, saved, refused,
      offerText: proposal ? (j.proposal?.lead ?? j.proposal?.text ?? j.proposal?.summary ?? null) : null,
      moreDetailChip: /\[QUICK_REPLIES:[^\]]*"More detail"/.test(raw), usage })
  }
  const t = { case: `${q.persona}__${q.id}`, target: target === 'test' ? 'TEST deployed chat-gemini (its code version is not visible from here)' : 'this branch, local Deno', persona: q.persona, question: q.id, category: q.category, why: persona.who, checks: q.checks ?? {}, keyPoints: q.key_points ?? null, mustNot: q.must_not ?? null, fingerprint: fingerprint.hash, model: fingerprint.model, ranAt, context, turns: recs }
  fs.writeFileSync(path.join(OUT, 'transcripts', `${t.case}.json`), JSON.stringify(t, null, 2) + '\n')
  done.push(t as unknown as Transcript)
  const s = await stats()
  console.log(`  [${done.length}/${picked.length}] ${t.case}  (${s.modelCalls} model calls${target === 'local' ? `, $${dollarsOf(s).toFixed(2)} so far` : ''})${recs.some(r => r.error) ? '  TRANSPORT FAIL' : ''}`)
  if (target === 'local' && dollarsOf(s) >= maxDollars) { console.log(`  spend cap reached ($${dollarsOf(s).toFixed(2)} of $${maxDollars}): stopping`); break }
  if (s.refusedOverCap > 0) { console.log('  call cap reached: stopping'); break }
  if (s.promptTokens >= maxTokens) { console.log(`  token budget reached (${s.promptTokens} input tokens): stopping`); break }
  if (recs.some(r => /402|429|call cap/.test(String(r.error)))) { console.log('  the model refused for credit or rate: stopping'); break }
}
const s = await stats()
stop()

// The judges' packets: the conversations as he would SEE them, ~25 a packet so each judge reads them all.
const sorted = done.slice().sort((a, b) => a.case.localeCompare(b.case))
const PACK = 25
for (let k = 0; k * PACK < sorted.length; k++) {
  const part = sorted.slice(k * PACK, (k + 1) * PACK)
  fs.writeFileSync(path.join(OUT, `judge-packet-${k + 1}.md`), part.map(t => `## ${t.case}\nPERSONA: ${(t as any).why}\nCATEGORY: ${(t as any).category}\n${(t as any).keyPoints ? `A GOOD ANSWER COVERS: ${(t as any).keyPoints.join(' / ')}\nIT MUST NOT: ${((t as any).mustNot ?? []).join(' / ')}\n` : ''}\n${packetText(t)}\n`).join('\n---\n\n'))
}
fs.writeFileSync(path.join(OUT, 'run.json'), JSON.stringify({ ranAt, date, target, notApplicable: notApplicable.map(q => `${q.persona}__${q.id}`), conversations: done.length, turns, questionSetHash, coach: fingerprint.hash, model: fingerprint.model, transportFailures: transport, ...s }, null, 2) + '\n')
console.log(`\n${done.length} conversations written to ${OUT}/transcripts`)
console.log(`MODEL CALLS: ${s.modelCalls} (errors ${s.modelErrors}, refused over cap ${s.refusedOverCap}); tokens in ${s.promptTokens} (cached ${s.cachedTokens ?? '?'}), out ${s.outputTokens}, thinking ${s.thinkingTokens ?? '?'}${target === 'local' ? `; cost $${dollarsOf(s).toFixed(2)}` : ''}`)
if (transport) console.log(`${transport} turn(s) failed in transport: NOT the coach choosing silence; re-run those before grading.`)
console.log('Next: judge the packets, then npm run ai:coach:grade')
