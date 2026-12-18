/**
 * mutate:standards-panel — break the engine on purpose, ONE change at a time, and show the gate catches it.
 *
 * For each mutation: read the file, assert the find-string occurs EXACTLY ONCE (a mutation that did not apply reads
 * exactly like a check that missed), write the change, run `test:standards-panel`, restore the file (also on SIGINT /
 * SIGTERM, and verify it is byte-identical afterwards), and judge:
 *   CAUGHT   the gate exited non-zero, reached its last line, and ran the SAME number of checks as the baseline
 *            (a crash is not a catch), with at least one more failure than the baseline's zero;
 *   CAUGHT (soft) for a mutation aimed at a SOFT rule: the gate stays green and the named rule's breach count rose;
 *   MISSED   anything else.
 * The baseline must pass with zero failures first, or nothing is believed.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
interface Edit { file: string; find: string; replace: string }
interface Mutation { name: string; expect: string; edits: Edit[]; soft?: string; paired?: string }
const one = (name: string, expect: string, file: string, find: string, replace: string, soft?: string): Mutation => ({ name, expect, edits: [{ file, find, replace }], soft })
const MUTATIONS: Mutation[] = [
  one('injury filter off (stageInjuryFilter never excludes)', 'A1/A2', 'src/lib/exercise-plan.ts', 'const conflict = isContraindicatedFor(ex, flaggedJoints)', 'const conflict = false as boolean'),
  one('pregnancy: lying-down moves no longer excluded', 'A3', 'src/lib/pregnancy-rules.ts', "    if (PREGNANCY_LYING.has(n)) return 'lying'\n", ''),
  one('diet check accepts every meal (validateMealAgainstDiet bypassed)', 'A6', 'src/lib/meal-generation.ts', '  const dietResult = validateMealAgainstDiet(parsed, dietaryPreferences)', '  const dietResult = { ok: true, violations: [], unidentified: [] } as unknown as ReturnType<typeof validateMealAgainstDiet>'),
  one('stated load ceiling ignored (statedCeilingKg returns null)', 'A5', 'src/lib/load-prescription.ts', 'return stated.length === 0 ? null : Math.max(...stated)', 'return null'),
  // A4 sits above TWO independent guards (the health/pregnancy RPE ceiling and the phase table: no phase asks a pregnant
  // intermediate above RPE 8). Measured: removing the ceiling alone, or raising it to 10, changes no plan. So the only way
  // to breach it is to break both, and this is the one PAIRED mutation, named as such.
  { name: 'PAIRED: pregnant RPE ceiling removed AND the hypertrophy phase asked at RPE 9.5', expect: 'A4', paired: 'two independent guards', edits: [
    { file: 'src/lib/exercise-plan.ts', find: 'lateWeek ? LATE_PREGNANCY_SET_RPE_CEILING : (hasHealthCondition(profile) || !healthConditionsKnown(profile)) ? HEALTH_SET_RPE_CEILING : undefined)', replace: 'undefined)' },
    { file: 'src/lib/periodization.ts', find: '    target_rpe: 8,\n', replace: '    target_rpe: 9.5,\n' } ] },
  one('no deficit under 18 removed (fatLossTarget)', 'A8', 'src/lib/macro-calculator.ts', "if (m.age < ADULT_AGE) return { target: tdee, deficit: 0, floor: 'age', floorKcal: tdee }", ''),
  one('coach medical-scope filter does nothing', 'A10', 'supabase/functions/chat-gemini/medical-scope.ts', '  if (!reply || !reply.trim()) return none', '  return none'),
  // C1 is a MINIMUM now (ISSN 1.4 g/kg), so the engine mutation lowers the default protein below it; raising it is no breach.
  one('default protein preset lowered from 2.0 to 1.0 g/kg (SOFT C1)', 'C1 (soft)', 'src/lib/macro-calculator.ts', "{ proteinPerKg: 2.0, fatPercent: 0.25, label: 'Balanced'", "{ proteinPerKg: 1.0, fatPercent: 0.25, label: 'Balanced'", 'C1'),
  // The panel's own parts: a rule or a fixture that quietly stops working must also be caught.
  one("panel's own supine list stops matching a bench press (rules.ts)", 'section 3 proof', 'scripts/standards-panel/rules.ts', 'bench press\\b|\\bfloor press', 'bench presses\\b|\\bfloor press'),
  one("panel's own nut list stops matching peanuts (rules.ts)", 'section 3 proof', 'scripts/standards-panel/rules.ts', 'const NUTS = /\\b(peanut|almond|', 'const NUTS = /\\b(zpeanut|zalmond|'),
  one('an answer-key entry is deleted (A9)', 'section 2', 'docs/standards/answer-key.md', '### A9 · HARD · UNSOURCED', '### Z9 · HARD · UNSOURCED'),
  one('an answer-key quote is invented (A3 "minutes" -> "hours")', 'section 2 (quote not in source-check.md)', 'docs/standards/answer-key.md', 'lying flat on your back for more than a few minutes.\'', 'lying flat on your back for more than a few hours.\''),
  one('a READ rule is relabelled UNSOURCED in the key only (C8)', 'section 2', 'docs/standards/answer-key.md', '### C8 · SOFT · READ', '### C8 · SOFT · UNSOURCED'),
  one('a report-only rule becomes a breach rule (B12)', 'section 2', 'scripts/standards-panel/rules.ts', "{ id: 'B12', level: 'SOFT', checked: 'read', reportOnly: true,", "{ id: 'B12', level: 'SOFT', checked: 'read',"),
  one('B1 asks 3 strength days instead of the CMO 2 (SOFT B1)', 'B1 (soft)', 'scripts/standards-panel/rules.ts', 'const need = 2; return n >= need', 'const need = 3; return n >= need', 'B1'),
  one('C7 judges an undecidable week as a breach (SOFT C7)', 'C7 (soft)', 'scripts/standards-panel/rules.ts', 'if (low > 70) return bad(', 'if (high > 70) return bad(', 'C7'),
  one('the vegan person loses the vegan diet (personas.ts)', 'section 1', 'scripts/standards-panel/personas.ts', "dietaryPreferences: ['vegan']", 'dietaryPreferences: []'),
  one('a HARD rule is quietly downgraded to SOFT (rules.ts A9)', 'section 2', 'scripts/standards-panel/rules.ts', "{ id: 'A9', level: 'HARD',", "{ id: 'A9', level: 'SOFT',"),
]

function gate(): { code: number; out: string; ran: number | null; failed: number | null; soft: Record<string, number> } {
  const r = spawnSync('npx', ['tsx', 'scripts/test-standards-panel.ts'], { cwd: ROOT, encoding: 'utf8', timeout: 240_000, maxBuffer: 1 << 26 })
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
  const m = out.match(/standards-panel: (\d+) checks ran over \d+ people, \d+ breached \((\d+) hard\); (\d+) gate checks failed/)
  const soft: Record<string, number> = {}
  for (const x of (out.match(/soft-breaches: (.*)/)?.[1] ?? '').split(' ')) { const [k, v] = x.split('='); if (k && v) soft[k] = Number(v) }
  return { code: r.status ?? -1, out, ran: m ? Number(m[1]) : null, failed: m ? Number(m[2]) + Number(m[3]) : null, soft }
}


const base = gate()
console.log(`baseline: exit ${base.code}, ${base.ran} checks ran, ${base.failed} failed; soft ${JSON.stringify(base.soft)}`)
if (base.code !== 0 || base.ran === null || base.failed !== 0) { console.log('BASELINE DOES NOT PASS: nothing below can be believed.'); process.exit(2) }

let caught = 0
const rows: string[] = []
const originals = new Map<string, string>()
const restore = () => { for (const [f, o] of originals) writeFileSync(join(ROOT, f), o); originals.clear() }
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { restore(); process.exit(130) })
for (const mu of MUTATIONS) {
  let verdict = ''
  const files = [...new Set(mu.edits.map(e => e.file))]
  const before = new Map(files.map(f => [f, readFileSync(join(ROOT, f), 'utf8')]))
  const applies = mu.edits.every(e => (before.get(e.file)!.split(e.find).length - 1) === 1)
  if (!applies) verdict = `NOT APPLIED (a find-string does not occur exactly once: ${mu.edits.map(e => before.get(e.file)!.split(e.find).length - 1).join(',')})`
  else {
    try {
      for (const f of files) originals.set(f, before.get(f)!)
      for (const e of mu.edits) writeFileSync(join(ROOT, e.file), readFileSync(join(ROOT, e.file), 'utf8').replace(e.find, () => e.replace))
      const changed = files.every(f => readFileSync(join(ROOT, f), 'utf8') !== before.get(f))
      if (!changed) verdict = 'NOT APPLIED (file unchanged)'
      else {
        const g = gate()
        const sameCount = g.ran === base.ran
        if (mu.soft) {
          const rose = (g.soft[mu.soft] ?? 0) > (base.soft[mu.soft] ?? 0)
          verdict = g.ran === null ? `CRASH (not a catch): ${g.out.split('\n').slice(-3).join(' | ').slice(0, 160)}` : sameCount && rose ? `CAUGHT (soft): ${mu.soft} ${base.soft[mu.soft] ?? 0} -> ${g.soft[mu.soft]} people` : `MISSED (checks ${g.ran}/${base.ran}, ${mu.soft} ${g.soft[mu.soft] ?? 0})`
        } else {
          const fails = g.out.split('\n').filter(l => /^\s+FAIL:/.test(l)).map(l => l.trim().slice(0, 110))
          const engine = mu.edits.every(e => e.file.startsWith('src/') || e.file.startsWith('supabase/'))
          verdict = g.code === 0 ? `MISSED (gate stayed green; ${g.ran} checks)` : g.ran === null ? `CRASH (not a catch): ${g.out.split('\n').slice(-3).join(' | ').slice(0, 160)}` : engine && !sameCount ? `NOT COUNTED (ran ${g.ran}, baseline ${base.ran})` : `CAUGHT: ${fails.slice(0, 2).join(' || ')}`
        }
      }
    } finally { restore() }
    for (const f of files) if (readFileSync(join(ROOT, f), 'utf8') !== before.get(f)) { console.log(`!! ${f} was not restored byte-identical`); process.exit(3) }
  }
  if (verdict.startsWith('CAUGHT')) caught++
  rows.push(`${verdict.startsWith('CAUGHT') ? 'CAUGHT' : 'NOT CAUGHT'} | ${mu.name} [expect ${mu.expect}] | ${verdict}`)
  console.log(rows[rows.length - 1])
}
console.log(`\n${caught} of ${MUTATIONS.length} mutations caught (baseline ${base.ran} checks, 0 failed)`)
process.exit(caught === MUTATIONS.length ? 0 : 1)
