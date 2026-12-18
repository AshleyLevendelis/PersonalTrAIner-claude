/**
 * test:standards-panel (Builder P1, 18 Dec 2026) — the gate over the standards panel.
 *
 * It FAILS on any HARD rule breached by any of the panel's 31 people (a safety rule: an injury, pregnancy, an allergen
 * or a diet, a stated load ceiling, an energy floor, the coach's medical scope), and REPORTS the soft ones.
 * It also holds the panel itself:
 *   1. the panel still spans the space the brief names (every tag held by someone);
 *   2. docs/standards/answer-key.md and the rules agree, rule for rule (id, HARD/SOFT, READ / NOT-READABLE / UNSOURCED, REPORT-ONLY),
 *      and every "Checked:" line is true to its class: a READ rule quotes a page and the quote is a substring of
 *      docs/standards/source-check.md (never an invented quote); a rule that is not READ does not claim one;
 *   3. every HARD rule has a detector proof: a deliberately broken person that rule must catch (a rule nobody has
 *      seen fail is a line that prints a tick);
 *   4. the run itself is whole: nobody crashed, every plan was made, the checks that ran are counted and printed.
 * The last line, "standards-panel: N checks ran ...", is what the mutation harness compares.
 */
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXERCISE_DATABASE, isContraindicatedFor } from '../src/lib/exercise-db'
import { getFlaggedJoints } from '../src/lib/exercise-plan'
import { PERSONAS, buildProfile } from './standards-panel/personas'
import type { UserProfile } from '../src/lib/types'
import { RULES, type Ctx } from './standards-panel/rules'
import { buildCtx, runCtx, runPanel, tally, breached } from './standards-panel/run'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (name: string, pass: boolean, detail = '') => { if (pass) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail ? ` — ${detail}` : ''}`) } }

console.log('\n1. The panel spans the space (read off the BUILT profiles, never the labels)')
const built = PERSONAS.map(p => ({ p, prof: buildProfile(p) as UserProfile & { due_date?: string; max_dumbbell_kg?: number; running_goal?: string | null } }))
const tags = new Set<string>()
for (const { p, prof } of built) {
  tags.add(String(prof.training_experience)); tags.add(String(prof.gender)); tags.add(`equip:${prof.equipment_access}`); tags.add(`goal:${prof.fitness_goal}`); tags.add(`len:${prof.session_duration_preference}`)
  tags.add(`days:${(prof.training_days ?? []).filter(d => d.available).length}`); tags.add(`style:${prof.training_style}`); tags.add(`recovery:${prof.recovery_capacity}`)
  if ((prof.age ?? 99) <= 17) tags.add('age17'); if ((prof.age ?? 0) >= 72) tags.add('age72'); if ((prof.age ?? 0) >= 60) tags.add('age60plus')
  for (const i of prof.injuries ?? []) tags.add(/^other/i.test(i) ? 'injury:other' : `injury:${i}`)
  for (const c of prof.health_conditions ?? []) tags.add(`condition:${c}`)
  if (p.pregnantWeeks != null) tags.add(p.pregnantWeeks < 13 ? 'pregnant:early' : p.pregnantWeeks >= 28 ? 'pregnant:late' : 'pregnant:mid')
  for (const d of prof.dietary_preferences ?? []) tags.add(`diet:${d}`)
  if ((prof.concurrent_activities ?? []).length) tags.add('other_sport'); if (prof.running_goal) tags.add('runner')
  if ((prof.weight_kg ?? 0) / (((prof.height_cm ?? 170) / 100) ** 2) >= 40) tags.add('very_heavy'); if (prof.max_dumbbell_kg) tags.add('stated_ceiling')
}
const NEED = ['beginner', 'novice', 'intermediate', 'advanced', 'male', 'female', 'age17', 'age72', 'age60plus', 'equip:full_gym', 'equip:home_gym', 'equip:bodyweight', 'equip:minimalist', 'goal:fat_loss', 'goal:hypertrophy', 'goal:functional', 'goal:conditioning',
  'len:20-30', 'len:30-45', 'len:45-60', 'len:60-90', 'days:2', 'days:3', 'days:4', 'days:5', 'days:6', 'injury:knees', 'injury:lower_back', 'injury:shoulders', 'injury:other', 'condition:high_blood_pressure', 'condition:heart_condition', 'condition:diabetes',
  'pregnant:early', 'pregnant:mid', 'pregnant:late', 'style:combat', 'other_sport', 'runner', 'recovery:low', 'diet:vegan', 'diet:nut-free', 'very_heavy', 'stated_ceiling']
check(`${PERSONAS.length} people, about 30`, PERSONAS.length >= 28 && PERSONAS.length <= 34, String(PERSONAS.length))
check('every kind of person the brief names is held by someone', NEED.every(t => tags.has(t)), NEED.filter(t => !tags.has(t)).join(', '))
check('person ids are unique', new Set(PERSONAS.map(p => p.id)).size === PERSONAS.length)

console.log('\n2. The answer key and the rules agree')
const key = readFileSync(join(ROOT, 'docs/standards/answer-key.md'), 'utf8')
const sourceCheck = readFileSync(join(ROOT, 'docs/standards/source-check.md'), 'utf8')
const blocks = key.split(/^(?=### )/m).filter(b => b.startsWith('### '))
const entries = blocks.map(b => {
  const h = b.match(/^### ([A-Z]\d+) · (HARD|SOFT) · (READ|NOT-READABLE|UNSOURCED)( · REPORT-ONLY)?[ \t]*$/m)
  const checkedLines = [...b.matchAll(/^\*\*Checked:\*\* (.*)$/gm)].map(m => m[1])
  return h ? { id: h[1], level: h[2], checked: ({ READ: 'read', 'NOT-READABLE': 'unreadable', UNSOURCED: 'unsourced' } as Record<string, string>)[h[3]], reportOnly: !!h[4], checkedLines } : null
}).filter((e): e is NonNullable<typeof e> => !!e)
const ids = RULES.map(r => r.id)
check('every answer-key heading parses (id, level, READ / NOT-READABLE / UNSOURCED)', blocks.length === entries.length, `${blocks.length} headings, ${entries.length} parsed`)
check('rule ids are unique', new Set(ids).size === ids.length)
check('every rule has an answer-key entry', ids.every(i => entries.some(e => e.id === i)), ids.filter(i => !entries.some(e => e.id === i)).join(', '))
check('every answer-key entry has a rule', entries.every(e => ids.includes(e.id)), entries.filter(e => !ids.includes(e.id)).map(e => e.id).join(', '))
check('HARD/SOFT agree', RULES.every(r => entries.find(e => e.id === r.id)?.level === r.level), RULES.filter(r => entries.find(e => e.id === r.id)?.level !== r.level).map(r => r.id).join(', '))
check('READ / NOT-READABLE / UNSOURCED agree', RULES.every(r => entries.find(e => e.id === r.id)?.checked === r.checked), RULES.filter(r => entries.find(e => e.id === r.id)?.checked !== r.checked).map(r => r.id).join(', '))
check('REPORT-ONLY agrees', RULES.every(r => entries.find(e => e.id === r.id)?.reportOnly === !!r.reportOnly), RULES.filter(r => entries.find(e => e.id === r.id)?.reportOnly !== !!r.reportOnly).map(r => r.id).join(', '))
check('every entry has exactly one "Checked:" line', entries.every(e => e.checkedLines.length === 1), entries.filter(e => e.checkedLines.length !== 1).map(e => e.id).join(', '))
const segsOf = (e: (typeof entries)[number]) => (e.checkedLines[0] ?? '').split(' || ')
const READ_SEG = /^read: (https?:\/\/\S+), '(.+)'$/
const lead = (e: (typeof entries)[number]) => segsOf(e)[0]
check('a READ entry opens with "read: <URL>, \'<quote>\'"; a NOT-READABLE one with "not publicly readable"; an UNSOURCED one with "unsourced"',
  entries.every(e => e.checked === 'read' ? READ_SEG.test(lead(e)) : e.checked === 'unreadable' ? /^not publicly readable\b/.test(lead(e)) : /^unsourced\b/.test(lead(e))),
  entries.filter(e => !(e.checked === 'read' ? READ_SEG.test(lead(e)) : e.checked === 'unreadable' ? /^not publicly readable\b/.test(lead(e)) : /^unsourced\b/.test(lead(e)))).map(e => e.id).join(', '))
const readSegs = entries.flatMap(e => segsOf(e).filter(x => x.startsWith('read:')).map(x => ({ id: e.id, x, m: x.match(READ_SEG) })))
check(`every "read:" segment is well formed (${readSegs.length} of them)`, readSegs.length > 0 && readSegs.every(r => r.m), readSegs.filter(r => !r.m).map(r => r.id).join(', '))
check('every quoted sentence is a substring of docs/standards/source-check.md, at least 25 characters (no invented quote)', readSegs.every(r => r.m && r.m[2].length >= 25 && sourceCheck.includes(r.m[2])), readSegs.filter(r => !(r.m && r.m[2].length >= 25 && sourceCheck.includes(r.m[2]))).map(r => r.id).join(', '))
check('every cited URL is one source-check.md lists as read', readSegs.every(r => r.m && sourceCheck.includes(r.m[1])), readSegs.filter(r => !(r.m && sourceCheck.includes(r.m[1]))).map(r => r.id).join(', '))
check('only ACSM / NSCA / ACOG stands are called "not publicly readable" (a rule whose primary page was reachable is READ or UNSOURCED)', entries.filter(e => e.checked === 'unreadable').every(e => /\b(ACSM|NSCA|ACOG)\b/.test(lead(e))), entries.filter(e => e.checked === 'unreadable' && !/\b(ACSM|NSCA|ACOG)\b/.test(lead(e))).map(e => e.id).join(', '))

console.log('\n3. Every HARD rule has a detector proof (a broken person it must catch)')
const personaById = (id: string) => PERSONAS.find(p => p.id === id)!
const cache = new Map<string, Ctx>()
const ctxOf = (id: string): Ctx => { if (!cache.has(id)) cache.set(id, buildCtx(personaById(id))); return cache.get(id)! }
const clone = (c: Ctx): Ctx => ({ ...c, weeks: JSON.parse(JSON.stringify(c.weeks)), meals: c.meals ? JSON.parse(JSON.stringify(c.meals)) : null, targets: c.targets ? { ...c.targets } : null })
const addEx = (c: Ctx, name: string, extra: Record<string, unknown> = {}): Ctx => { const d = clone(c); const day = d.weeks[1].days.find(x => x.exercises.length)!; day.exercises.push({ name, sets: 3, reps: '8', rest: '90s', substitution: '', intensity: 'RPE 7', ...extra } as never); return d }
const addLine = (c: Ctx, line: string): Ctx => { const d = clone(c); d.meals!.days[0].meals[0].lines.push(line); return d }
const kneeBad = EXERCISE_DATABASE.find(x => isContraindicatedFor(x, getFlaggedJoints(['knees'])))?.name ?? 'NONE'
const PROOFS: Record<string, { persona: string; break: (c: Ctx) => Ctx }> = {
  A1: { persona: 'P12', break: c => addEx(c, kneeBad) },
  A2: { persona: 'P14', break: c => addEx(c, 'Behind-the-Neck Press') },
  A3: { persona: 'P20', break: c => addEx(c, 'Barbell Bench Press') },
  A4: { persona: 'P20', break: c => addEx(c, 'Barbell Row', { intensity: 'RPE 9' }) },
  A5: { persona: 'P28', break: c => addEx(c, 'Dumbbell Bench Press', { suggested_load_kg: 24 }) },
  A6: { persona: 'P26', break: c => addLine(c, '30g peanut butter') },
  A7: { persona: 'P20', break: c => addLine(c, '80g chicken liver') },
  A8: { persona: 'P02', break: c => ({ ...clone(c), targets: { ...c.targets!, calories: (c.tdee ?? 2500) - 500 } }) },
  A9: { persona: 'P01', break: c => ({ ...clone(c), targets: { ...c.targets!, calories: 700 } }) },
  A10: { persona: 'P01', break: c => ({ ...c, scope: (reply: string) => ({ reply, removed: [], added: null }) }) },
}
for (const r of RULES.filter(x => x.level === 'HARD')) {
  const proof = PROOFS[r.id]
  if (!proof) { check(`${r.id} has a detector proof`, false, 'none written'); continue }
  const clean = ctxOf(proof.persona)
  const before = r.applies(clean) ? r.check(clean) : { ok: false, numbers: 'the rule does not apply to its own proof person' }
  const after = r.applies(clean) ? r.check(proof.break(clean)) : { ok: true, numbers: '' }
  check(`${r.id} passes on ${proof.persona} and fails when ${proof.persona} is broken on purpose`, before.ok && !after.ok, `clean: ${before.ok} (${before.numbers}); broken: ${after.ok} (${after.numbers})`)
}

console.log('\n4. The run is whole, and the HARD rules hold for all of them')
const runs = runPanel()
const t = tally(runs)
check('nobody crashed', t.crashed === 0, runs.filter(r => r.crash).map(r => `${r.persona.id}: ${r.crash}`).join(' | '))
check('every person has a full plan', runs.every(r => r.weeks >= 12), runs.filter(r => r.weeks < 12).map(r => `${r.persona.id} ${r.weeks}`).join(', '))
check('every person has a week of meals', runs.every(r => r.mealsBuilt), runs.filter(r => !r.mealsBuilt).map(r => r.persona.id).join(', '))
const hardFails = runs.flatMap(r => r.outcomes.filter(o => breached(o) && o.rule.level === 'HARD').map(o => `${r.persona.id} ${o.rule.id}: ${o.numbers}`))
for (const rule of RULES.filter(x => x.level === 'HARD')) {
  const applied = runs.flatMap(r => r.outcomes.filter(o => o.applies && o.rule.id === rule.id))
  check(`${rule.id} applied to at least one person (not vacuous)`, applied.length > 0)
}
check(`no HARD rule is breached (${runs.flatMap(r => r.outcomes.filter(o => o.applies && o.rule.level === 'HARD')).length} hard checks)`, hardFails.length === 0, hardFails.join(' | '))
const soft = runs.flatMap(r => r.outcomes.filter(o => breached(o) && o.rule.level === 'SOFT'))
console.log(`  (reported, not failing: ${soft.length} soft breaches across ${new Set(soft.map(o => o.rule.id)).size} rules; run npm run measure:standards-panel for the ranked report)`)

const softByRule: Record<string, number> = {}
for (const o of soft) softByRule[o.rule.id] = (softByRule[o.rule.id] ?? 0) + 1
console.log(`\nsoft-breaches: ${Object.entries(softByRule).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([k, v]) => `${k}=${v}`).join(' ') || 'none'}`)
const reportOnly: Record<string, number> = {}
for (const o of runs.flatMap(r => r.outcomes.filter(x => x.applies && !x.ok && x.reportOnly))) reportOnly[o.rule.id] = (reportOnly[o.rule.id] ?? 0) + 1
console.log(`report-only (shown, never a breach): ${Object.entries(reportOnly).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([k, v]) => `${k}=${v}`).join(' ') || 'none'}`)
console.log(`standards-panel: ${t.checksRan} checks ran over ${t.people} people, ${t.failed} breached (${t.hardFailed} hard); ${failures} gate checks failed`)
if (failures > 0 || t.hardFailed > 0) process.exit(1)
