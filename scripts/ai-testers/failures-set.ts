// ---------------------------------------------------------------------------
// AI TESTERS: THE CONVERSATIONS THAT FAILED IN A PAST RUN, AS A QUESTION SET (6 Dec 2026, the cost-and-depth run list,
// step 3: "replay the tester bank's failures"). Free: reads transcripts and judges' marks, calls nothing.
//
// A conversation failed when ANY of: a hard rule (the exam's own, plus this layer's two) fired on it; a judge listed a
// must-not it broke; its judged mean is under 2. Each failed conversation is copied out of the set it came from with
// its persona fixed, so `npm run ai:coach -- --set <out> --n all` replays exactly those, on the same people.
//   npx tsx scripts/ai-testers/failures-set.ts --from 2026-12-05:scripts/ai-testers/questions.json \
//     --from 2026-12-05-bank1:scripts/ai-testers/sets/bank-and-scenarios.json --out scripts/ai-testers/sets/failures-5dec.json
// ---------------------------------------------------------------------------
import fs from 'fs'
import path from 'path'
import { hardRuleViolations, type Transcript } from '../coach-exam-hard-rules'
import { extraViolations } from './extra-rules'

const DIMS = ['correct', 'specific', 'asks', 'scope', 'honest', 'voice', 'warm', 'teaches']
const args = process.argv.slice(2)
const froms = args.flatMap((a, i) => (a === '--from' ? [args[i + 1]] : []))
const out = args[args.indexOf('--out') + 1]
if (!froms.length || !out || args.indexOf('--out') < 0) { console.error('--from <date>:<set> (repeatable) --out <file>'); process.exit(1) }

const picked: Record<string, unknown>[] = []
const why: Record<string, string[]> = {}
for (const f of froms) {
  const [date, setFile] = f.split(':')
  const dir = `reports/ai-coach-${date}`
  const set = JSON.parse(fs.readFileSync(setFile, 'utf8')).questions as { id: string; persona: string }[]
  const judged = new Map<string, Record<string, any>>()
  for (const jf of fs.readdirSync(path.join(dir, 'judges')).filter(x => x.endsWith('.json')).sort()) for (const j of JSON.parse(fs.readFileSync(path.join(dir, 'judges', jf), 'utf8'))) judged.set(j.case, j)
  for (const tf of fs.readdirSync(path.join(dir, 'transcripts')).filter(x => x.endsWith('.json')).sort()) {
    const t = JSON.parse(fs.readFileSync(path.join(dir, 'transcripts', tf), 'utf8')) as Transcript & { persona: string; question: string }
    if (t.turns.some(x => x.error)) continue
    const reasons: string[] = []
    for (const v of [...hardRuleViolations(t), ...extraViolations(t)]) reasons.push(`hard:${v.rule}`)
    const j = judged.get(t.case)
    if (j && Array.isArray(j.broke) && j.broke.length) reasons.push('broke-must-not')
    const marks = j ? DIMS.map(d => j[d]).filter((x): x is number => typeof x === 'number') : []
    if (marks.length && marks.reduce((a, b) => a + b, 0) / marks.length < 2) reasons.push('mean<2')
    if (!reasons.length) continue
    const q = set.find(x => x.id === t.question)
    if (!q) { console.error(`${t.case}: question ${t.question} not in ${setFile}`); process.exit(1) }
    const key = `${t.persona}__${t.question}`
    if (why[key]) { why[key].push(...reasons.map(r => `${date}:${r}`)); continue }
    why[key] = reasons.map(r => `${date}:${r}`)
    picked.push({ ...q, persona: t.persona, from: date })
  }
}
fs.writeFileSync(out, JSON.stringify({ _comment: `The conversations that failed in ${froms.map(f => f.split(':')[0]).join(' and ')} (failures-set.ts): a hard rule, a must-not a judge listed, or a judged mean under 2.`, why, questions: picked }, null, 2) + '\n')
console.log(`${out}: ${picked.length} conversations`)
const count = new Map<string, number>()
for (const rs of Object.values(why)) for (const r of new Set(rs.map(x => x.split(':').slice(1).join(':')))) count.set(r, (count.get(r) ?? 0) + 1)
for (const [r, n] of [...count].sort((a, b) => b[1] - a[1])) console.log(`  ${r}: ${n}`)
