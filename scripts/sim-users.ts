// ---------------------------------------------------------------------------
// sim:users — THOUSANDS OF SIMULATED PEOPLE TRAINING ON THE APP (his "Can we not simulate thousands of tests on
// different scenarios?", 4 Dec 2026; layer 1, offline: no database, no model).
//
// Each person (people.ts) gets the app's own plan and trains it for 8 to 16 weeks through the app's own today's card,
// progression, set nudge, effort question, testing-week rewrite and swap (sim.ts), as a lifter with a hidden true
// strength (truth.ts) and one habit (a persona). Every coaching rule in invariants.ts is asked of every person; the
// report counts how many people each one hits, with examples reproducible by person number.
//
// It REPORTS, it does not gate (test:sim-users is the gate: the detectors fire on planted faults and the run is clean).
//
//   npm run sim:users                     4 shards, 3,000 people (about 5 minutes)
//   npm run sim:users -- --n 400          a quick run
//   npm run sim:users -- --only 1234      one person, every session printed
// ---------------------------------------------------------------------------
process.env.TZ = 'UTC'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { setSupabaseClient } from '../src/lib/supabase'
import { FakeDb } from './sim-users/fake-db'
import { personFor } from './sim-users/people'
import { simulate, type SimRecord } from './sim-users/sim'
import { profileProblems } from './sim-users/profile-check'
import { INVARIANTS, type Breach } from './sim-users/invariants'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { prescribeLoad, categorize } from '../src/lib/load-prescription'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)

const arg = (name: string, d?: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : d }
const N = Number(arg('n', process.env.SIM_N ?? '3000'))
const SHARDS = Number(arg('shards', process.env.SIM_SHARDS ?? '4'))
const SHARD = arg('shard')
const ONLY = arg('only')
const FIRST = Number(arg('first', '0'))
const OUT_DIR = arg('out', 'scratch-sim-users')!
/** 8 to 16 weeks, by person, so every length of plan is lived through. */
export const weeksFor = (i: number) => 8 + (i % 9)

export interface FirstWeight { cat: string; level: string; ratio: number; name: string; testing: boolean }
export interface Row {
  i: number; group: string; persona: string; sessions: number; crash?: string
  applies: string[]; breaches: Record<string, Breach[]>; summary: string
  /** Each loaded lift's first working weight over his true ten-rep weight (the lead's view, 4 Dec 2026). */
  first?: FirstWeight[]
  /** Fields the app's own types would not accept, or targets that are not finite (profile-check.ts). */
  invalid?: string[]
}

/** The first card of every loaded lift he did, as a share of his true weight for ten reps at that moment. */
export function firstWeights(rec: SimRecord): FirstWeight[] {
  const out: FirstWeight[] = []
  const seen = new Set<string>()
  const p = rec.person.profile
  const level = rec.person.trueExperience !== p.training_experience ? `says ${p.training_experience}, is ${rec.person.trueExperience}` : String(p.training_experience)
  for (const s of rec.sessions) for (const l of s.lifts) {
    if (l.kind !== 'loaded' || l.cardKg == null || !l.true10Kg || seen.has(l.name)) continue
    seen.add(l.name)
    const e = getExerciseEntry(l.name)
    if (!e) continue
    out.push({ cat: categorize(e) ?? e.movement_pattern, level, ratio: Math.round((l.cardKg / l.true10Kg) * 1000) / 1000, name: l.name, testing: s.isCalib })
  }
  return out
}

function firstWeightLines(rows: Row[]): string[] {
  type Cell = { r: number; name: string; i: number }
  const groups = new Map<string, Cell[]>()
  const add = (k: string, c: Cell) => { if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(c) }
  for (const row of rows) for (const f of row.first ?? []) { add(`${f.cat} | ${f.level}`, { r: f.ratio, name: f.name, i: row.i }); add(`(all) | ${f.level}`, { r: f.ratio, name: f.name, i: row.i }) }
  const q = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor(p * (xs.length - 1)))]
  const lines = ['---- FIRST WORKING WEIGHT ÷ HIS TRUE 10-REP WEIGHT, by category and level [leans on the strength model]',
    '  1.00 = his true ten-rep weight; the testing week is meant to sit low (about 0.55-0.85). Groups of 5 or more.',
    `  ${'category | level'.padEnd(52)} ${'n'.padStart(5)} median   p90   heaviest                                lightest`]
  for (const [k, cs] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (cs.length < 5) continue
    const xs = cs.map(c => c.r).sort((a, b) => a - b)
    const hi = cs.reduce((m, c) => (c.r > m.r ? c : m)), lo = cs.reduce((m, c) => (c.r < m.r ? c : m))
    lines.push(`  ${k.padEnd(52)} ${String(cs.length).padStart(5)}  ${q(xs, 0.5).toFixed(2)}  ${q(xs, 0.9).toFixed(2)}   ${`${hi.r.toFixed(2)} ${hi.name} #${hi.i}`.slice(0, 38).padEnd(38)}  ${lo.r.toFixed(2)} ${lo.name} #${lo.i}`)
  }
  return lines
}

/** One line: each rule's people against the last committed report (git HEAD), so a run says what moved. */
export function deltaLine(rows: Row[], report: string): string {
  let file = '', old = ''
  try {
    const cp = require('node:child_process') as typeof import('node:child_process')
    const files = cp.execSync('git ls-files "reports/sim-users-*.txt"').toString().trim().split('\n').filter(Boolean).sort()
    file = files[files.length - 1] ?? ''
    if (file) old = cp.execSync(`git show HEAD:${file}`).toString()
  } catch { /* not a checkout */ }
  if (!old) return 'delta: no committed report to compare with'
  const parse = (t: string) => new Map([...t.matchAll(/^(\S+)\s+(\d+) of\s+(\d+) people/gm)].map(m => [m[1], { hit: +m[2], of: +m[3] }]))
  const was = parse(old), now = parse(report)
  const pop = (t: string) => Number(t.match(/^(\d+) simulated people/m)?.[1] ?? 0)
  const moved: string[] = []
  for (const [id, n] of now) {
    const o = was.get(id)
    if (!o) { moved.push(`${id} new ${n.hit}/${n.of}`); continue }
    const d = n.of && o.of ? 100 * (n.hit / n.of - o.hit / o.of) : 0
    if (n.hit !== o.hit || n.of !== o.of) moved.push(`${id} ${o.hit}/${o.of}->${n.hit}/${n.of}${Math.abs(d) >= 0.05 ? ` (${d > 0 ? '+' : ''}${d.toFixed(1)}pp)` : ''}`)
  }
  for (const id of was.keys()) if (!now.has(id)) moved.push(`${id} gone`)
  const popNote = pop(old) !== pop(report) ? ` [different population: ${pop(old)} -> ${pop(report)} people, rates only]` : ''
  return `delta vs ${file} (committed): ${moved.length ? moved.join(', ') : 'no rule moved'}${popNote}`
}

export function describe(r: SimRecord): string {
  const p = r.person.profile
  return [`#${r.person.i}`, p.gender, `${p.age}y`, `${p.weight_kg}kg`, r.person.group, `says ${p.training_experience}${r.person.trueExperience !== p.training_experience ? ` (is ${r.person.trueExperience})` : ''}`,
    p.equipment_access, p.fitness_goal, p.training_style, `${(p.training_days ?? []).filter(d => d.available).length}d`, p.session_duration_preference,
    (p.injuries ?? []).join('+') || '', (p.health_conditions ?? []).join('+') || '', `persona ${r.person.persona}`, r.person.habits.length ? `habits ${r.person.habits.join('+')}` : '', `${r.weeks}w`].filter(Boolean).join(' · ')
}

export async function runOne(i: number, db: FakeDb): Promise<{ row: Row; rec: SimRecord | null }> {
  const person = personFor(i, { weeks: weeksFor(i) })
  db.reset()
  const invalid = profileProblems(person.profile as never)
  try {
    const rec = await simulate(person, db)
    const row: Row = { i, group: person.group, persona: person.persona, sessions: rec.sessions.length, applies: [], breaches: {}, summary: describe(rec), first: firstWeights(rec), ...(invalid.length ? { invalid } : {}) }
    for (const inv of INVARIANTS) {
      if (!inv.applies(rec)) continue
      row.applies.push(inv.id)
      const b = inv.check(rec)
      if (b.length) row.breaches[inv.id] = b
    }
    return { row, rec }
  } catch (e) {
    return { row: { i, group: person.group, persona: person.persona, sessions: 0, crash: String((e as Error)?.stack ?? e).slice(0, 600), applies: [], breaches: {}, summary: `#${i}` }, rec: null }
  }
}

async function shard(k: number, of: number): Promise<void> {
  const db = new FakeDb()
  setSupabaseClient(db.client() as never)
  const rows: Row[] = []
  for (let i = FIRST + k; i < FIRST + N; i += of) rows.push((await runOne(i, db)).row)
  writeFileSync(`${OUT_DIR}/shard-${k}.json`, JSON.stringify(rows))
}

export function report(rows: Row[], header: string): string {
  const lines: string[] = [header, '']
  const crashes = rows.filter(r => r.crash)
  const invalid = rows.filter(r => r.invalid?.length)
  lines.push(`${rows.length} simulated people, ${rows.reduce((n, r) => n + r.sessions, 0)} sessions trained, ${crashes.length} crashed, ${invalid.length} with a profile the app would not hold`)
  for (const r of invalid.slice(0, 5)) lines.push(`  INVALID #${r.i}: ${r.invalid!.slice(0, 3).join('; ')}`)
  lines.push(`Reproduce one: npm run sim:users -- --only <number>   (the person's number is the seed)`, '')
  lines.push('RANKED BY HOW MANY PEOPLE EACH ONE HITS', '')
  const ranked = INVARIANTS.map(inv => {
    const applied = rows.filter(r => r.applies.includes(inv.id))
    const hit = applied.filter(r => r.breaches[inv.id]?.length)
    return { inv, applied: applied.length, hit, breaches: hit.reduce((n, r) => n + r.breaches[inv.id].length, 0) }
  }).sort((a, b) => b.hit.length - a.hit.length)
  for (const x of ranked) {
    const pct = x.applied ? (100 * x.hit.length / x.applied).toFixed(1) : '0.0'
    lines.push(`${x.inv.id.padEnd(4)} ${String(x.hit.length).padStart(5)} of ${String(x.applied).padStart(5)} people (${pct.padStart(5)}%), ${x.breaches} breaches  ${x.inv.modelDependent ? '[leans on the strength model] ' : ''}${x.inv.text}`)
  }
  for (const x of ranked) {
    if (!x.hit.length) continue
    lines.push('', `---- ${x.inv.id}: ${x.inv.text}`)
    // By person, the people with the most breaches first, one line each: up to 20.
    const worst = [...x.hit].sort((a, b) => b.breaches[x.inv.id].length - a.breaches[x.inv.id].length || a.i - b.i).slice(0, 20)
    for (const r of worst) lines.push(`  ${r.summary}`, ...r.breaches[x.inv.id].slice(0, 2).map(b => `      ${b.detail}`))
    // And which lifts or details recur, so a single cause shows as one line.
    const byLift = new Map<string, number>()
    for (const r of x.hit) for (const b of r.breaches[x.inv.id]) if (b.lift) byLift.set(b.lift, (byLift.get(b.lift) ?? 0) + 1)
    if (byLift.size) lines.push(`  most often: ${[...byLift].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => `${k} (${n})`).join(', ')}`)
  }
  lines.push('', ...firstWeightLines(rows))
  lines.push('', ...knownBugLines(rows))
  if (crashes.length) { lines.push('', '---- CRASHES'); for (const c of crashes.slice(0, 10)) lines.push(`  #${c.i}: ${c.crash}`) }
  return lines.join('\n')
}

/**
 * THE SIMULATOR'S OWN PROOF (the lead's brief, step 5): three faults found by hand on 4 Dec 2026. Run on the code that
 * had them, each must show; run on the code that fixed them, each should fall.
 */
export function knownBugLines(rows: Row[]): string[] {
  const hits = (id: string, test: (b: Breach) => boolean) => rows.filter(r => (r.breaches[id] ?? []).some(test)).length
  const chin = hits('P2', b => /chin|pull-up/i.test(b.lift ?? ''))
  const shrug = hits('L3', b => /shrug/i.test(b.lift ?? ''))
  const ankle = hits('W1', b => /ankle/i.test(b.lift ?? '') && !/knee_dominant|hip_hinge|single_leg|calf/.test(b.detail.split(' on a day of ')[1] ?? ''))
  const probe = shrugProbe()
  return ['---- THE THREE KNOWN BUGS OF 4 DEC 2026 (does the simulator see them?)',
    `  (a) a bodyweight chin-up / pull-up beaten 3 sessions running and never answered from his log: ${chin} people (P2)`,
    `  (b) a dumbbell shrug pair priced at the bar's figure: ${shrug} people (L3); probe, advanced 85 kg man, 15-18 at RPE 6-7: ${probe}`,
    `  (c) an ankle drill as the warm-up on a day with no leg work: ${ankle} people (W1)`]
}
function shrugProbe(): string {
  const shrug = getExerciseEntry('Dumbbell Shrugs')
  if (!shrug) return 'no Dumbbell Shrugs in the catalogue'
  const man = { id: 'probe', age: 35, gender: 'male', weight_kg: 85, height_cm: 180, training_experience: 'advanced', equipment_access: 'full_gym', fitness_goal: 'hypertrophy' } as never
  const d = console.debug, w = console.warn, l = console.log
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}
  try { return `${prescribeLoad(shrug, man, { repRangeLabel: '15-18', targetRpeLabel: 'RPE 6-7' }).starting_weight_kg} kg a hand` } finally { console.debug = d; console.warn = w; console.log = l }
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true })
  if (SHARD != null) { const [k, of] = SHARD.split('/').map(Number); await shard(k, of); return }
  if (ONLY != null) {
    const db = new FakeDb(); setSupabaseClient(db.client() as never)
    const { row, rec } = await runOne(Number(ONLY), db)
    console.log(row.summary)
    if (rec) for (const s of rec.sessions) {
      console.log(`w${s.week} ${s.date} ${s.day} ${s.focus}${s.isCalib ? ' [testing week]' : ''}${s.isDeload ? ' [deload]' : ''}${s.layoff !== 'none' ? ` [back after a break: ${s.layoff}]` : ''}`)
      for (const l of s.lifts) console.log(`   ${l.name} [${l.kind}] ${l.sets} x ${l.repsLabel} ${l.display ?? ''}${l.cardAdded ? ` +${l.cardAdded}kg` : ''} -> ${l.loggedReps.map((r, k) => `${l.loggedKg[k] || 'bw'}x${r}`).join(' ')} ${l.effort ?? ''}${l.note ? `  «${l.note}»` : ''}`)
    }
    if (rec?.missed.length) console.log('missed:', rec.missed.join(', '))
    if (rec?.swaps.length) console.log('swaps:', JSON.stringify(rec.swaps))
    if (rec?.moves.length) console.log('moves:', JSON.stringify(rec.moves))
    if (rec?.own.length) console.log('own workouts:', JSON.stringify(rec.own))
    if (rec?.offers.length) console.log('block offers:', JSON.stringify(rec.offers))
    for (const [id, b] of Object.entries(row.breaches)) { console.log(`\n${id}:`); for (const x of b) console.log(`  ${x.detail}`) }
    if (row.crash) console.log(row.crash)
    return
  }
  const t0 = Date.now()
  await Promise.all(Array.from({ length: SHARDS }, (_, k) => new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, [...process.execArgv, process.argv[1], '--shard', `${k}/${SHARDS}`, '--n', String(N), '--first', String(FIRST), '--out', OUT_DIR], { stdio: 'inherit', env: process.env })
    child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`shard ${k} exited ${code}`))))
  })))
  const rows: Row[] = []
  for (let k = 0; k < SHARDS; k++) if (existsSync(`${OUT_DIR}/shard-${k}.json`)) rows.push(...JSON.parse(readFileSync(`${OUT_DIR}/shard-${k}.json`, 'utf8')))
  rows.sort((a, b) => a.i - b.i)
  const date = new Date().toISOString().slice(0, 10)
  let commit = ''
  try { commit = (await import('node:child_process')).execSync('git rev-parse --short HEAD').toString().trim() } catch { /* not a checkout */ }
  const text = report(rows, `sim:users ${date} at ${commit || 'unknown commit'}, people ${FIRST}-${FIRST + N - 1}, ${((Date.now() - t0) / 1000).toFixed(0)}s`)
  mkdirSync('reports', { recursive: true })
  const file = arg('report', `reports/sim-users-${date}.txt`)!
  const delta = deltaLine(rows, text)
  writeFileSync(file, text.replace('\n\n', `\n${delta}\n\n`) + '\n')
  console.log(text.split('\n').slice(0, 40).join('\n'))
  console.log(`\n${delta}`)
  console.log(`\nfull report: ${file}`)
}

if (/(^|[\/])sim-users.ts$/.test(process.argv[1] ?? '')) await main()
