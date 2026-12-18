// THE COACH EXAM, SIDE BY SIDE (Ashley 18 Dec 2026: "exam first, prepare the comparison run").
//
// Each candidate model is run into its own folder (COACH_EXAM_OUT_DIR=coach-exam-compare/<name>) and graded there.
// This reads every such folder and prints one table: the model that ANSWERED (from the transcripts, never the folder's
// name), the overall mark, each judged dimension, hard-rule breaches, how many cases were marked, and any turns lost in
// transport. Free: it reads files and calls nothing.
//
//   npx tsx scripts/compare-coach-exam.ts                       every folder under coach-exam-compare/
//   npx tsx scripts/compare-coach-exam.ts some/dir other/dir    just those
//
// A folder whose transcripts were answered by two models, or that was never graded, is shown as such and never ranked.
import { existsSync, readdirSync, readFileSync } from 'fs'
import { join } from 'path'

export interface CompareRow {
  folder: string
  model: string | null
  overall: number | null
  dims: Record<string, number | null>
  breaches: number | null
  marked: number
  cases: number
  transportFailures: number
  judge: string | null
  problem: string | null
}

export function readFolder(folder: string): CompareRow {
  const row: CompareRow = { folder, model: null, overall: null, dims: {}, breaches: null, marked: 0, cases: 0, transportFailures: 0, judge: null, problem: null }
  const scoresPath = join(folder, 'coach-exam-scores.json')
  const runPath = join(folder, 'run.json')
  const run = existsSync(runPath) ? JSON.parse(readFileSync(runPath, 'utf8')) as Record<string, unknown> : null
  if (run) {
    row.transportFailures = Number(run.transportFailures ?? 0)
    if (run.partial) row.problem = 'partial run (--only): not comparable'
  }
  if (!existsSync(scoresPath)) { row.problem = row.problem ?? 'not graded yet: run coach-exam:grade with the same COACH_EXAM_OUT_DIR'; row.model = typeof run?.model === 'string' ? run.model : null; return row }
  const s = JSON.parse(readFileSync(scoresPath, 'utf8')) as Record<string, unknown>
  row.model = typeof s.model === 'string' ? s.model : null
  row.overall = typeof s.overall === 'number' ? s.overall : null
  row.dims = (s.dimensionAverages ?? {}) as Record<string, number | null>
  row.breaches = typeof s.hardRuleBreaches === 'number' ? s.hardRuleBreaches : null
  row.judge = typeof s.judge === 'string' ? s.judge : null
  const cases = (s.cases ?? {}) as Record<string, { marks: unknown }>
  row.cases = Object.keys(cases).length
  row.marked = Object.values(cases).filter(c => c.marks != null).length
  if (row.model?.startsWith('mixed:')) row.problem = 'answered by more than one model: re-run this folder whole'
  else if (row.model && typeof run?.model === 'string' && run.model !== row.model) row.problem = `graded transcripts (${row.model}) and run.json (${run.model}) disagree`
  else if (row.transportFailures > 0) row.problem = row.problem ?? `${row.transportFailures} turn(s) lost in transport: re-run before comparing`
  else if (row.marked < row.cases) row.problem = row.problem ?? `${row.cases - row.marked} case(s) unmarked by the judge`
  return row
}

export function compareTable(rows: CompareRow[]): string {
  const dims = [...new Set(rows.flatMap(r => Object.keys(r.dims)))].sort()
  const f = (n: number | null | undefined) => n == null ? '  -  ' : n.toFixed(2).padStart(5)
  const head = ['model'.padEnd(28), 'overall', ...dims.map(d => d.slice(0, 7).padStart(7)), 'breach', 'marked'].join(' ')
  const ranked = [...rows].sort((a, b) => (a.problem ? 1 : 0) - (b.problem ? 1 : 0) || (b.overall ?? -1) - (a.overall ?? -1))
  const lines = [head, '-'.repeat(head.length)]
  for (const r of ranked) {
    lines.push([
      (r.model ?? '(unknown)').slice(0, 28).padEnd(28),
      f(r.overall).padStart(7),
      ...dims.map(d => f(r.dims[d]).padStart(7)),
      String(r.breaches ?? '-').padStart(6),
      `${r.marked}/${r.cases}`.padStart(6),
    ].join(' ') + (r.problem ? `   NOT COMPARABLE: ${r.problem}` : ''))
  }
  const judges = new Set(rows.map(r => r.judge).filter(Boolean))
  if (judges.size > 1) lines.push('', `WARNING: marked by different judges (${[...judges].join(', ')}): the marks cannot be compared.`)
  lines.push('', 'Marks are 0-3. The judge\'s own spread on the same transcripts is about 0.05, so a gap smaller than that is no gap.',
    'Cost is not in this table: read each run\'s spend on the Gemini billing page for the hour it ran.')
  return lines.join('\n')
}

if (process.argv[1]?.endsWith('compare-coach-exam.ts')) {
  const args = process.argv.slice(2)
  const base = 'coach-exam-compare'
  const folders = args.length ? args : existsSync(base) ? readdirSync(base).map(n => join(base, n)).filter(p => existsSync(join(p, 'run.json')) || existsSync(join(p, 'coach-exam-scores.json'))) : []
  if (!folders.length) { console.error('No runs found under coach-exam-compare/. Run the exam into a folder there first (docs/handover/coach-model-compare.md).'); process.exit(1) }
  console.log(compareTable(folders.map(readFolder)))
}
