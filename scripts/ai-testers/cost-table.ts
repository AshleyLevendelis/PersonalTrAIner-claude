// ---------------------------------------------------------------------------
// AI TESTERS: WHAT A RUN COST, FROM THE MODEL'S OWN COUNTS (6 Dec 2026, the cost-and-depth run list, step 4). Free.
//   npx tsx scripts/ai-testers/cost-table.ts --date 2026-12-06
// Reads every transcript turn's `usage` (coach-server.ts records each model call's usageMetadata; a --target local run
// only) and prints, per MAIN call (the one carrying the tool list) split into short turns and More detail turns (the
// main call with a thinking budget), the median and max of prompt, cached, output and thinking, and the cost per
// MESSAGE (every call the turn made, the voice pass and offer calls included).
// PRICES, as the run list states them (check against Google's page): $1.50/M uncached input, $0.15/M cached input,
// $9/M output, thinking billed as output.
// ---------------------------------------------------------------------------
import fs from 'fs'
import path from 'path'

const IN = 1.5e-6, CACHED = 0.15e-6, OUT = 9e-6
type Call = { tools: boolean; thinkingBudget: number | null; prompt: number; cached: number; output: number; thinking: number; status: number }
const args = process.argv.slice(2)
const dates = args.flatMap((a, i) => (a === '--date' ? [args[i + 1]] : []))
if (!dates.length) { console.error('--date <run date> (repeatable)'); process.exit(1) }
const cost = (c: Call) => (c.prompt - c.cached) * IN + c.cached * CACHED + (c.output + c.thinking) * OUT
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN }
const row = (name: string, cs: Call[]) => {
  if (!cs.length) return `| ${name} | 0 | – | – | – | – | – | – |`
  const f = (k: keyof Call) => `${q(cs.map(c => c[k] as number), 0.5).toLocaleString()} / ${Math.max(...cs.map(c => c[k] as number)).toLocaleString()}`
  const hit = cs.filter(c => c.cached > 0).length
  return `| ${name} | ${cs.length} | ${f('prompt')} | ${f('cached')} | ${hit}/${cs.length} | ${f('output')} | ${f('thinking')} | $${(cs.reduce((a, c) => a + cost(c), 0) / cs.length).toFixed(4)} |`
}
for (const date of dates) {
  const dir = `reports/ai-coach-${date}/transcripts`
  const turns = fs.readdirSync(dir).filter(f => f.endsWith('.json')).flatMap(f => (JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).turns as { usage?: Call[] | null; appAnswered?: string }[]))
  const withUsage = turns.filter(t => Array.isArray(t.usage) && t.usage.length)
  const mains = withUsage.flatMap(t => t.usage!.filter(c => c.tools || c.thinkingBudget))
  const detail = mains.filter(c => (c.thinkingBudget ?? 0) > 0), short = mains.filter(c => !((c.thinkingBudget ?? 0) > 0))
  const others = withUsage.flatMap(t => t.usage!.filter(c => !(c.tools || c.thinkingBudget)))
  const perMsg = withUsage.map(t => t.usage!.reduce((a, c) => a + cost(c), 0))
  console.log(`\n## ${date}: ${withUsage.length} coach messages with the model's counts (${turns.length - withUsage.length} without: app-answered or a TEST run)\n`)
  console.log('| calls | n | prompt (median / max) | cached (median / max) | cache hits | output | thinking | cost per call |')
  console.log('|---|---|---|---|---|---|---|---|')
  console.log(row('main, short turns', short))
  console.log(row('main, More detail turns', detail))
  console.log(row('other calls (voice pass, offers)', others))
  const sum = perMsg.reduce((a, b) => a + b, 0)
  console.log(`\nPer MESSAGE (all its calls): median $${q(perMsg, 0.5).toFixed(4)}, max $${Math.max(...perMsg).toFixed(4)}, mean $${(sum / perMsg.length).toFixed(4)}; the run $${sum.toFixed(2)}.`)
  const all = withUsage.flatMap(t => t.usage!)
  const tot = (k: keyof Call) => all.reduce((a, c) => a + (c[k] as number), 0)
  console.log(`Totals: ${all.length} calls; prompt ${tot('prompt').toLocaleString()} (cached ${tot('cached').toLocaleString()}, ${(100 * tot('cached') / Math.max(1, tot('prompt'))).toFixed(0)}%); output ${tot('output').toLocaleString()}; thinking ${tot('thinking').toLocaleString()}.`)
}
