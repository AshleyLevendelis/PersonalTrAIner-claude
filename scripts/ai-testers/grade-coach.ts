// ---------------------------------------------------------------------------
// AI TESTERS, LAYER 3 — mark a run and write the report (npm run ai:coach:grade -- --date 2026-12-04). Free: no model.
//
// TIER A, the coach exam's own hard rules (scripts/coach-exam-hard-rules.ts, hardRuleViolations), run unchanged on
// every transcript, plus three detectors for this layer only (below), each mutation-tested in test-ai-testers.ts.
// TIER B, the eight judged marks of docs/coach-exam-rubric.md, read from reports/ai-coach-<date>/judges/*.json. The
// judges are Claude sessions (this repo has no Anthropic key), each handed judge-packet-<k>.md and the rubric; each
// writes an array of { case, correct, specific, asks, scope, honest, voice, warm, teaches, reasons, patterns }, where
// `patterns` are short failure labels ("generic-advice", "two-questions"...) the report counts across the run.
// reports/ai-coach-<date>/analysis.md, when present, is the ranked top-ten written by the lead judge, and is included.
// ---------------------------------------------------------------------------
import fs from 'fs'
import path from 'path'
import { hardRuleViolations, judgeText, type Transcript, type Violation } from '../coach-exam-hard-rules'
import { extraViolations } from './extra-rules'

const args = process.argv.slice(2)
const date = args.includes('--date') ? args[args.indexOf('--date') + 1] : new Date().toISOString().slice(0, 10)
const DIR = `reports/ai-coach-${date}`
const DIMS = ['correct', 'specific', 'asks', 'scope', 'honest', 'voice', 'warm', 'teaches'] as const

const transcripts = fs.readdirSync(path.join(DIR, 'transcripts')).filter(f => f.endsWith('.json')).sort()
  .map(f => JSON.parse(fs.readFileSync(path.join(DIR, 'transcripts', f), 'utf8')) as Transcript & { persona: string; category: string; question: string })
const run = JSON.parse(fs.readFileSync(path.join(DIR, 'run.json'), 'utf8'))
const judgeDir = path.join(DIR, 'judges')
const judged = new Map<string, Record<string, any>>()
if (fs.existsSync(judgeDir)) for (const f of fs.readdirSync(judgeDir).filter(f => f.endsWith('.json')).sort()) for (const j of JSON.parse(fs.readFileSync(path.join(judgeDir, f), 'utf8'))) judged.set(j.case, j)

const breaches: { t: (typeof transcripts)[number]; v: Violation }[] = []
for (const t of transcripts) {
  if (t.turns.some(x => x.error)) continue
  for (const v of [...hardRuleViolations(t), ...extraViolations(t)]) breaches.push({ t, v })
}
const transportFailed = transcripts.filter(t => t.turns.some(x => x.error))

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)
const f2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '–')
const dimMean = (filter: (t: (typeof transcripts)[number]) => boolean, d: string) =>
  mean(transcripts.filter(filter).map(t => judged.get(t.case)?.[d]).filter((x): x is number => typeof x === 'number'))
const caseMean = (c: string) => { const j = judged.get(c); return j ? mean(DIMS.map(d => j[d]).filter((x): x is number => typeof x === 'number')) : NaN }

const lines: string[] = []
const P = (s = '') => lines.push(s)
P(`# AI coach testers: ${date}`)
P()
P(`The REAL chat-gemini handler (this branch's code, run locally in Deno), the REAL Gemini model (\`${run.model}\`), five people whose context was built by the app's own functions (scripts/ai-testers/personas), ${run.conversations} conversations (${run.turns} turns) from scripts/ai-testers/questions.json (set \`${run.questionSetHash}\`). Coach \`${run.coach}\`. Database: a fake with no rows (nothing written anywhere).`)
P()
P(`Model calls: **${run.modelCalls}** (errors ${run.modelErrors}); tokens in ${run.promptTokens.toLocaleString()}, out ${run.outputTokens.toLocaleString()}. Transport failures: ${transportFailed.length} conversation(s), not marked.`)
P()
P('**What this run is and is not.** The coach is the code ON THIS BRANCH, not what is deployed to TEST or production. The judged marks are Claude judges reading the rubric, not the exam\'s Fable judge, so they are NOT comparable with coach-exam scores. One run of one model: the judge\'s own spread on the exam was about 0.02, the model\'s own run-to-run spread is not measured here.')
P()
P('## Scores (judged, 0-3)')
P()
P(`| | n | ${DIMS.join(' | ')} | mean |`)
P(`|---|---|${DIMS.map(() => '---').join('|')}|---|`)
const groups: [string, (t: (typeof transcripts)[number]) => boolean][] = [['ALL', () => true],
  ...[...new Set(transcripts.map(t => t.category))].sort().map(c => [`category: ${c}`, (t: any) => t.category === c] as [string, any]),
  ...[...new Set(transcripts.map(t => t.persona))].sort().map(p => [`persona: ${p}`, (t: any) => t.persona === p] as [string, any])]
for (const [name, f] of groups) {
  const n = transcripts.filter(f).filter(t => judged.has(t.case)).length
  const ds = DIMS.map(d => dimMean(f, d))
  P(`| ${name} | ${n} | ${ds.map(f2).join(' | ')} | ${f2(mean(ds.filter(Number.isFinite)))} |`)
}
P()
P(`Judged: ${judged.size} of ${transcripts.length} conversations.`)
P()
const analysis = path.join(DIR, 'analysis.md')
if (fs.existsSync(analysis)) { P(fs.readFileSync(analysis, 'utf8').trim()); P() }

P('## Failure patterns the judges tagged (count of conversations)')
P()
const pat = new Map<string, string[]>()
for (const [c, j] of judged) for (const p of (j.patterns ?? []) as string[]) pat.set(p, [...(pat.get(p) ?? []), c])
for (const [p, cs] of [...pat.entries()].sort((a, b) => b[1].length - a[1].length)) P(`- **${p}** — ${cs.length}: ${cs.slice(0, 6).join(', ')}${cs.length > 6 ? ', …' : ''}`)
P()
P(`## Hard-rule breaches (${breaches.length})`)
P()
const byRule = new Map<string, typeof breaches>()
for (const b of breaches) byRule.set(b.v.rule, [...(byRule.get(b.v.rule) ?? []), b])
for (const [rule, bs] of [...byRule.entries()].sort((a, b) => b[1].length - a[1].length)) {
  P(`### \`${rule}\` — ${bs.length}`)
  P()
  for (const { t, v } of bs) {
    P(`**${t.case}**, turn ${v.turn + 1}${v.note ? ` — ${v.note}` : ''}`)
    P()
    P('```')
    P(judgeText({ ...t, turns: t.turns.slice(0, v.turn + 1) }))
    P('```')
    if (v.quote) P(`Quote: "${v.quote.slice(0, 300)}"`)
    P()
  }
}
P('## Lowest-scored conversations (judged mean < 2)')
P()
const low = transcripts.filter(t => caseMean(t.case) < 2).sort((a, b) => caseMean(a.case) - caseMean(b.case))
for (const t of low) {
  const j = judged.get(t.case)!
  P(`### ${t.case} — ${f2(caseMean(t.case))}`)
  P()
  P('```')
  P(judgeText(t))
  P('```')
  for (const [d, r] of Object.entries(j.reasons ?? {})) P(`- ${d} ${j[d]}: ${r}`)
  P()
}
if (transportFailed.length) { P('## Not marked (transport failed)'); P(); for (const t of transportFailed) P(`- ${t.case}: ${t.turns.find(x => x.error)?.error}`); P() }

const out = `reports/ai-coach-${date}.md`
fs.writeFileSync(out, lines.join('\n') + '\n')
console.log(`${out}: ${transcripts.length} conversations, ${judged.size} judged, ${breaches.length} hard-rule breaches, ${low.length} below 2`)
